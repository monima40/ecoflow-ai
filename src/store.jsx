
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from 'react';

import API from './lib/api';

import {
  analyzeReading,
  fetchAIHistory,
  fetchAIAlerts,
} from './lib/aiService';

import {
  adaptAIRecord,
  adaptAIHistory,
  adaptAIAlerts,
} from './lib/aiAdapter';

import { useAuth } from './auth/AuthContext';

import {
  seedAlerts,
  seedUsers,
  DEFAULT_SETTINGS,
  detect,
  normalReading,
  abnormalReading,
} from './lib/engine';

const Ctx = createContext();
export const useApp = () => useContext(Ctx);

function usePersist(k, d) {
  const [v, s] = useState(() => {
    try {
      const x = localStorage.getItem('eg_' + k);
      return x ? JSON.parse(x) : d();
    } catch {
      return d();
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('eg_' + k, JSON.stringify(v));
    } catch {}
  }, [v]);

  return [v, s];
}

const A = 'System Administrator';
const O = 'ETP Operator';
const S = 'ETP Supervisor';

const canCreateRoles = [
  'ETP Operator',
  'ETP Supervisor',
  'System Administrator',
];

const canViewAIRoles = [
  'ETP Operator',
  'ETP Supervisor',
  'System Administrator',
  'Factory Manager',
];

// Convert a MongoDB water-reading document into the shape the existing
// dashboard components expect (engine.js uses: id, t, ph, temp, turb, sim).
const mapReading = (r) => {
  const recordedAt = r.recordedAt ?? r.createdAt;
  const t = recordedAt ? Date.parse(recordedAt) : NaN;
  const createdAt = r.createdAt;
  const values = [r.ph, r.temperature ?? r.temp, r.turbidity ?? r.turb];
  if (!Number.isFinite(t) || !values.every(Number.isFinite)) return null;

  return {
    recordedAt,
    createdAt,
    id: r._id || r.id,
    t,
    ph: values[0],
    temp: values[1],
    turb: values[2],
    sim: r.source ? r.source === 'simulated' : !!r.sim,

    source: r.source || (r.sim ? 'simulated' : 'manual'),
    recordedBy: r.recordedBy || null,
  };
};

function chronological(a, b) {
  return a.t - b.t || (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0)
    || String(a.id).localeCompare(String(b.id));
}

export function AppProvider({ children }) {
  const { session, user } = useAuth();
  const key = JSON.stringify([session?.issuedAt, user?.id, user?.factoryId, user?.role]);
  return <SessionStore key={key}>{children}</SessionStore>;
}

function SessionStore({ children }) {
  const readingRequest = useRef(0);
  const savedId = useRef(null);
  useEffect(() => () => { readingRequest.current += 1; }, []);
  const { session, user: authUser } = useAuth();

  const [readings, setReadings] = useState([]);
  const [readingsLoading, setReadingsLoading] = useState(false);
  const [readingsError, setReadingsError] = useState('');

  // Backend AI state, separate from simulated alerts.
  const [aiHistory, setAIHistory] = useState([]);
  const [summary, setSummary] = useState(null);
  const [aiAlerts, setAIAlerts] = useState([]);
  const [aiLoading, setAILoading] = useState(false);
  const [aiError, setAIError] = useState('');
  const [aiAnalyzing, setAIAnalyzing] = useState(false);
  const [aiAnalysisError, setAIAnalysisError] = useState('');
  const [latestAIAnalysis, setLatestAIAnalysis] = useState(null);

  // Guards for duplicate requests and stale session responses.
  const aiRequestRef = useRef(null);
  const aiRefreshRef = useRef(0);
  const aiSessionRef = useRef(null);

  const [alerts, setAlerts] = useState(seedAlerts);
  const [users, setUsers] = useState(seedUsers);

  const [settings, setSettings] = usePersist(
    'settings_' + authUser?.factoryId + '_' + authUser?.id,
    () => DEFAULT_SETTINGS
  );

  const [role, setRole] = useState(authUser?.role || O);
  const [toasts, setToasts] = useState([]);

  const toast = useCallback((msg, type = 'ok') => {
    const id = Math.random();

    setToasts((t) => [...t, { id, msg, type }]);

    setTimeout(
      () => setToasts((t) => t.filter((x) => x.id !== id)),
      3800
    );
  }, []);

  const user = users.find((u) => u.role === role && u.active) || {
    name: 'Demo User',
    role,
  };

  const can = (a) =>
    (
      {
        users: [A],
        ack: [A, O, S],
        note: [A, O, S],
        resolve: [A, S],
        settings: [A, S],
      }[a] || []
    ).includes(role);

  // Real permission from the logged-in backend user.
  const canCreateReading = canCreateRoles.includes(authUser?.role);

  // Backend AI permissions.
  const canAnalyze =
    Boolean(session?.token) &&
    canCreateRoles.includes(authUser?.role);

  const canViewAI =
    Boolean(session?.token) &&
    canViewAIRoles.includes(authUser?.role);

  // Identify the current authenticated AI session.
  const aiSessionKey = JSON.stringify([
    session?.token ?? null,
    authUser?._id ?? authUser?.id ?? null,
    authUser?.factoryId ?? null,
    authUser?.role ?? null,
  ]);

  // Reset backend AI state whenever the authenticated session changes.
  useEffect(() => {
    const scope = { key: aiSessionKey };

    aiSessionRef.current = scope;

    aiRefreshRef.current += 1;
    aiRequestRef.current = null;

    setAIHistory([]);
    setAIAlerts([]);
    setSummary(null);
    setLatestAIAnalysis(null);
    setAILoading(false);
    setAIAnalyzing(false);
    setAIError('');
    setAIAnalysisError('');

    return () => {
      if (aiSessionRef.current === scope) {
        aiSessionRef.current = null;
        aiRefreshRef.current += 1;
        aiRequestRef.current = null;
      }
    };
  }, [aiSessionKey]);

  const updateAlert = (id, p) =>
    setAlerts((l) =>
      l.map((x) =>
        x.id === id
          ? {
              ...x,
              ...(typeof p === 'function' ? p(x) : p),
            }
          : x
      )
    );

  const fetchReadings = useCallback(async () => {
    if (!session?.token) {
      setReadings([]);
      setReadingsError('');
      return;
    }

    const seq = ++readingRequest.current;
    setReadingsLoading(true);
    setReadingsError('');

    try {
      const response = await API.get('/readings', {
        params: { limit: 500 },
      });

      const items = Array.isArray(response.data?.readings)
        ? response.data.readings
        : [];

      // API returns newest first; the dashboard expects chronological order.
      const mapped = items
        .map(mapReading)
        .filter(Boolean)
        .sort(chronological);

      if (seq === readingRequest.current) setReadings(mapped);
    } catch (err) {
      const message =
        err.response?.data?.message ||
        'Unable to load water readings from the server.';

      if (seq === readingRequest.current) setReadingsError(message);
    } finally {
      if (seq === readingRequest.current) setReadingsLoading(false);
    }
  }, [session?.token]);

  // Fetch readings when the app loads (and when the logged-in session changes).
  useEffect(() => {
    fetchReadings();
  }, [fetchReadings]);





  // Retrieve backend AI history and anomaly alerts.
  const refreshAIData = useCallback(async () => {
    const scope = aiSessionRef.current;

    if (!canViewAI || !scope || scope.key !== aiSessionKey) {
      return { ok: false, message: 'AI access is unavailable.' };
    }

    const requestId = ++aiRefreshRef.current;

    const isCurrent = () =>
      aiSessionRef.current === scope &&
      aiRefreshRef.current === requestId;

    setAILoading(true);
    setAIError('');

    try {
      const [history, anomalies] = await Promise.all([
        fetchAIHistory(1, 100),
        fetchAIAlerts(1, 100),
      ]);

      if (!isCurrent()) {
        return { ok: false, message: 'Request superseded.' };
      }

      if (!history.ok || !anomalies.ok) {
        const message =
          history.message ||
          anomalies.message ||
          'Unable to retrieve AI data.';

        setAIError(message);

        return { ok: false, message };
      }

      const mappedHistory = adaptAIHistory(history.records);
      const mappedAlerts = adaptAIAlerts(anomalies.records);

      // Avoid displaying the same analysis document twice.
      const uniqueHistory = [
        ...new Map(
          mappedHistory.map((item) => [item.id, item])
        ).values(),
      ];

      const uniqueAlerts = [
        ...new Map(
          mappedAlerts.map((item) => [item.id, item])
        ).values(),
      ];

      setAIHistory(uniqueHistory);
      setAIAlerts(uniqueAlerts);
      setSummary(anomalies.totals ? {
        totals: anomalies.totals,
        recent: adaptAIAlerts(anomalies.outstanding),
      } : null);

      return {
        ok: true,
        history: uniqueHistory,
        alerts: uniqueAlerts,
      };
    } catch (error) {
      const message =
        error.message || 'Unable to retrieve AI data.';

      if (isCurrent()) {
        setAIError(message);
      }

      return { ok: false, message };
    } finally {
      if (isCurrent()) {
        setAILoading(false);
      }
    }
  }, [canViewAI, aiSessionKey]);

  // Load backend AI records for the authenticated session.
  useEffect(() => {
    if (canViewAI) {
      refreshAIData();
    }
  }, [canViewAI, refreshAIData]);

  // Request backend analysis for a confirmed saved reading.
  const runMLAnalysis = async (readingId = null) => {
    const scope = aiSessionRef.current;

    if (!canAnalyze || !scope || scope.key !== aiSessionKey) {
      return {
        ok: false,
        message: 'Your role does not have permission to run ML analysis.',
      };
    }

    if (aiRequestRef.current) {
      return {
        ok: false,
        message: 'An analysis is already in progress.',
      };
    }

    const request = {};
    aiRequestRef.current = request;

    const isCurrent = () =>
      aiSessionRef.current === scope &&
      aiRequestRef.current === request;

    setAIAnalyzing(true);
    setAIAnalysisError('');

    const fail = (message) => {
      if (isCurrent()) {
        setAIAnalysisError(message);
        toast(message, 'err');
      }

      return { ok: false, message };
    };

    try {
      // Retrieve confirmed readings from the authenticated factory.
      const response = await API.get('/readings', {
        params: { limit: 500 },
      });

      if (!isCurrent()) {
        return { ok: false, message: 'Session changed.' };
      }

      if (!Array.isArray(response.data?.readings)) {
        return fail('Invalid water readings response.');
      }

      const savedReadings = response.data.readings
        .map(mapReading)
        .filter(Boolean)
        .sort(chronological);

      setReadings(savedReadings);
      const reading = readingId
        ? savedReadings.find((item) => item.id === readingId)
        : savedId.current
          ? savedReadings.find(item => item.id === savedId.current)
          : savedReadings.at(-1);
      if (!readingId) {
        savedId.current = null;
      }

      if (!reading) {
        return fail('No saved water reading is available.');
      }

      // Only actual MongoDB ObjectIds may be linked.
      if (!/^[a-f0-9]{24}$/i.test(String(reading.id))) {
        return fail('The selected reading has an invalid database ID.');
      }

      if (
        ![reading.ph, reading.temp, reading.turb].every(
          Number.isFinite
        )
      ) {
        return fail('The saved reading contains invalid values.');
      }

      if (
        !['manual', 'simulated', 'sensor'].includes(reading.source)
      ) {
        return fail('The saved reading has an invalid source.');
      }

      // Check saved analyses before submitting another prediction.
      let page = 1;
      let existing = null;

      do {
        const history = await fetchAIHistory(page, 100);

        if (!isCurrent()) {
          return { ok: false, message: 'Session changed.' };
        }

        if (!history.ok) {
          return fail(
            history.message ||
            'Unable to check previous AI analyses.'
          );
        }

        existing = history.records.find(
          (item) =>
            String(item.readingId) === String(reading.id) &&
            item.isMock !== true
        );

        if (existing || page >= history.totalPages) {
          break;
        }

        page += 1;
      } while (true);

      if (existing) {
        const analysis = adaptAIRecord(existing);

        if (!analysis) {
          return fail('Invalid existing analysis record.');
        }

        setLatestAIAnalysis(analysis);

        toast(
          'This reading already has a saved analysis.',
          'warn'
        );

        await refreshAIData();

        if (!isCurrent()) {
          return { ok: false, message: 'Session changed.' };
        }

        return {
          ok: true,
          reused: true,
          analysis,
        };
      }

      // Submit the exact values of the saved MongoDB reading.
      const result = await analyzeReading(reading);

      if (!isCurrent()) {
        return { ok: false, message: 'Session changed.' };
      }

      if (result.uncertain) {
        // The server may have persisted the POST even if its response was lost.
        const saved = await refreshAIData();
        if (!isCurrent()) return { ok: false, message: 'Session changed.' };

        const match = saved.history?.find(item =>
          String(item.readingId) === String(reading.id) && !item.isMock
        );
        if (match) {
          setLatestAIAnalysis(match);
          toast('Saved analysis confirmed in history.', 'ok');
          return { ok: true, reused: true, analysis: match };
        }
        return fail('The cloud service timed out or was unavailable. Saving is unconfirmed. Wait and refresh history before submitting again. No automatic retry was made.');
      }

      if (!result.ok) {
        return fail(result.message || 'ML analysis failed.');
      }

      const analysis = adaptAIRecord(result.analysis);

      if (!analysis) {
        return fail('Invalid backend analysis record.');
      }

      setLatestAIAnalysis(analysis);

      if (analysis.isMock) {
        toast(
          'Backend returned a temporary mock prediction.',
          'warn'
        );
      } else if (analysis.severity === 'Critical') {
        toast(
          'Critical water quality risk detected.',
          'crit'
        );
      } else if (analysis.severity === 'Warning') {
        toast(
          'Water quality risk warning detected.',
          'warn'
        );
      } else if (analysis.isAnomaly) {
        toast(
          'ML anomaly detected with Normal risk severity.',
          'warn'
        );
      } else {
        toast(
          'Analysis completed: Normal risk severity.',
          'ok'
        );
      }
      await refreshAIData();

      if (!isCurrent()) {
        return { ok: false, message: 'Session changed.' };
      }

      return {
        ok: true,
        reused: false,
        analysis,
      };
    } catch (error) {
      return fail(
        error.response?.data?.message ||
        error.message ||
        'Unable to complete ML analysis.'
      );
    } finally {
      if (isCurrent()) {
        aiRequestRef.current = null;
        setAIAnalyzing(false);
      }
    }
  };



  const saveDetection = (f) => {
    const existing = alerts.find(
      (a) => a.auto && a.readingId && a.readingId === f.readingId
    );

    if (existing) {
      toast('The latest reading already has an AI alert.', 'warn');
      return existing.id;
    }

    const latestId = alerts.reduce(
      (max, a) =>
        Math.max(
          max,
          Number.parseInt(
            String(a.id).replace(/^AL-/, ''),
            10
          ) || 0
        ),
      1000
    );

    const id = 'AL-' + (latestId + 1);

    setAlerts([{ ...f, id }, ...alerts]);

    toast(
      id + ': simulated multi-parameter anomaly detected',
      'crit'
    );

    return id;
  };

  // Existing simulated rule-based detection.
  const runAnalysis = () => {
    if (readings.length < 13) {
      toast('Insufficient history. The rule demo needs 13 readings.', 'warn');
      return null;
    }
    const f = detect(readings, settings.ai);

    if (!f) {
      toast(
        'Analysis complete: no unusual combination or trend in the latest reading.'
      );

      return null;
    }

    return saveDetection(f);
  };

  // Save a reading to the backend, then refresh readings from the server.
  // Returns { ok: true, reading } on success, or { ok: false, message } on failure.
  const createReading = async ({
    ph,
    temperature,
    turbidity,
    source,
    recordedAt,
  }) => {
    const owner = aiSessionRef.current;
    if (!session?.token) {
      return {
        ok: false,
        message: 'You must be logged in to save a reading.',
      };
    }

    if (!canCreateReading) {
      return {
        ok: false,
        message: 'Your role does not have permission to create readings.',
      };
    }

    try {
      const payload = {
        ph,
        temperature,
        turbidity,
        source,
      };

      if (recordedAt) {
        payload.recordedAt = recordedAt;
      }

      const response = await API.post('/readings', payload);
      if (!owner || owner !== aiSessionRef.current) return { ok: false, message: 'Session changed.' };
      const saved = response.data?.reading;
      savedId.current = saved?._id ?? null;

      // Refresh from backend so the dashboard shows the confirmed stored data.
      await fetchReadings();
      if (owner !== aiSessionRef.current) return { ok: false, message: 'Session changed.' };

      return {
        ok: true,
        reading: saved ? mapReading(saved) : null,
      };
    } catch (err) {
      const message =
        err.response?.data?.message ||
        'Unable to save the reading. Please try again.';

      return {
        ok: false,
        message,
      };
    }
  };

  // Simulate a new reading: generate realistic values, save to backend,
  // then refresh the dashboard from the backend (no localStorage-only readings).
  const simulateReading = async () => {
    if (!canCreateReading) {
      toast(
        'Your role does not have permission to create readings.',
        'warn'
      );

      return {
        ok: false,
        message: 'Permission denied.',
      };
    }

    const now = Date.now();
    const bad = !readings.length || !readings.at(-1).abn;

    const generated = bad
      ? abnormalReading(now)
      : normalReading(now, readings.length);

    const result = await createReading({
      ph: generated.ph,
      temperature: generated.temp,
      turbidity: generated.turb,
      source: 'simulated',
      recordedAt: new Date(generated.t).toISOString(),
    });

    if (!result.ok) {
      toast(result.message, 'err');
      return result;
    }

    // After a successful save, run detection on the latest local view.
    // We re-fetch happened inside createReading; detection uses current state,
    // so we also compute against the new reading for immediate feedback.
    const next = [
      ...readings,
      {
        id: result.reading?.id || 'R' + now,
        sim: true,
        ...generated,
      },
    ].slice(-2400);

    const f = bad ? detect(next, settings.ai) : null;

    if (f) {
      saveDetection(f);
    } else {
      toast(
        bad
          ? 'Reading recorded.'
          : 'Recovery reading recorded (simulated).'
      );
    }

    return { ok: true };
  };

  const resetDemo = () => {
    setReadings([]);
    setAlerts(seedAlerts());
    setUsers(seedUsers());
    setSettings(DEFAULT_SETTINGS);
    setRole(O);
    fetchReadings();

    toast(
      'Demo settings reset. Readings were reloaded from the server.'
    );
  };

  return (
    <Ctx.Provider
      value={{
        readings,
        readingsLoading,
        readingsError,
        fetchReadings,
        alerts,
        users,
        setUsers,
        settings,
        setSettings,
        role,
        setRole,
        user,
        can,
        canCreateReading,
        toast,
        toasts,
        updateAlert,
        simulateReading,
        createReading,
        runAnalysis,
        resetDemo,

        // Backend AI integration.
        alertTotals: canViewAI ? summary?.totals : null,
        outstanding: canViewAI ? summary?.recent || [] : [],
        backendAlerts: canViewAI && aiSessionRef.current?.key === aiSessionKey
          ? aiAlerts.map(a => ({
            ...a, parameter: a.parameters.join(', ') || 'ML',
            issue: a.explanation, status: a.workflow?.status || 'Unavailable',
          })) : [],
        aiHistory:
          canViewAI && aiSessionRef.current?.key === aiSessionKey
            ? aiHistory
            : [],
        aiAlerts:
          canViewAI && aiSessionRef.current?.key === aiSessionKey
            ? aiAlerts
            : [],
        latestAIAnalysis:
          canViewAI && aiSessionRef.current?.key === aiSessionKey
            ? latestAIAnalysis
            : null,
        aiLoading:
          canViewAI && aiSessionRef.current?.key === aiSessionKey
            ? aiLoading
            : false,
        aiError:
          canViewAI && aiSessionRef.current?.key === aiSessionKey
            ? aiError
            : '',
        aiAnalyzing:
          canAnalyze && aiSessionRef.current?.key === aiSessionKey
            ? aiAnalyzing
            : false,
        aiAnalysisError:
          canAnalyze && aiSessionRef.current?.key === aiSessionKey
            ? aiAnalysisError
            : '',
        canAnalyze,
        canViewAI,
        refreshAIData,
        runMLAnalysis,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}
