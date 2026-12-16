import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import API from './lib/api';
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

const canCreateRoles = ['ETP Operator', 'ETP Supervisor', 'System Administrator'];

// Convert a MongoDB water-reading document into the shape the existing
// dashboard components expect (engine.js uses: id, t, ph, temp, turb, sim).
const mapReading = (r) => {
  const recordedAt = r.recordedAt || r.createdAt || new Date().toISOString();
  const t = typeof r.t === 'number' ? r.t : new Date(recordedAt).getTime();
  return {
    id: r._id || r.id || 'R' + t,
    t,
    ph: Number(r.ph),
    temp: Number(r.temperature ?? r.temp),
    turb: Number(r.turbidity ?? r.turb),
    // "sim" is used by the UI to show the "Simulated" badge.
    sim: r.source ? r.source === 'simulated' : !!r.sim,
    source: r.source || (r.sim ? 'simulated' : 'manual'),
    recordedBy: r.recordedBy || null,
  };
};

export function AppProvider({ children }) {
  const { session, user: authUser } = useAuth();

  const [readings, setReadings] = useState([]);
  const [readingsLoading, setReadingsLoading] = useState(false);
  const [readingsError, setReadingsError] = useState('');

  const [alerts, setAlerts] = usePersist('alerts', seedAlerts);
  const [users, setUsers] = usePersist('users', seedUsers);
  const [settings, setSettings] = usePersist('settings', () => DEFAULT_SETTINGS);
  const [role, setRole] = usePersist('role', () => O);
  const [toasts, setToasts] = useState([]);

  const toast = useCallback((msg, type = 'ok') => {
    const id = Math.random();
    setToasts((t) => [...t, { id, msg, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3800);
  }, []);

  const user = users.find((u) => u.role === role && u.active) || {
    name: 'Demo User',
    role,
  };

  const can = (a) =>
    ({ users: [A], ack: [A, O, S], note: [A, O, S], resolve: [A, S], settings: [A, S] }[a] || []).includes(role);

  // Real permission from the logged-in backend user (used for API actions).
  const canCreateReading = canCreateRoles.includes(authUser?.role);

  const updateAlert = (id, p) =>
    setAlerts((l) => l.map((x) => (x.id === id ? { ...x, ...(typeof p === 'function' ? p(x) : p) } : x)));

  const fetchReadings = useCallback(async () => {
    if (!session?.token) {
      setReadings([]);
      setReadingsError('');
      return;
    }
    setReadingsLoading(true);
    setReadingsError('');
    try {
      const response = await API.get('/readings', { params: { limit: 500 } });
      const items = Array.isArray(response.data?.readings) ? response.data.readings : [];
      // API returns newest first; the dashboard expects chronological order.
      const mapped = items.map(mapReading).sort((a, b) => a.t - b.t);
      setReadings(mapped);
    } catch (err) {
      const message = err.response?.data?.message || 'Unable to load water readings from the server.';
      setReadingsError(message);
    } finally {
      setReadingsLoading(false);
    }
  }, [session?.token]);

  // Fetch readings when the app loads (and when the logged-in session changes).
  useEffect(() => {
    fetchReadings();
  }, [fetchReadings]);

  const saveDetection = (f) => {
    const existing = alerts.find((a) => a.auto && a.readingId && a.readingId === f.readingId);
    if (existing) {
      toast('The latest reading already has an AI alert.', 'warn');
      return existing.id;
    }
    const latestId = alerts.reduce(
      (max, a) => Math.max(max, Number.parseInt(String(a.id).replace(/^AL-/, ''), 10) || 0),
      1000
    );
    const id = 'AL-' + (latestId + 1);
    setAlerts([{ ...f, id }, ...alerts]);
    toast(id + ': simulated multi-parameter anomaly detected', 'crit');
    return id;
  };

  const runAnalysis = () => {
    const f = detect(readings, settings.ai);
    if (!f) {
      toast('Analysis complete: no unusual combination or trend in the latest reading.');
      return null;
    }
    return saveDetection(f);
  };

  // Save a reading to the backend, then refresh readings from the server.
  // Returns { ok: true, reading } on success, or { ok: false, message } on failure.
  const createReading = async ({ ph, temperature, turbidity, source, recordedAt }) => {
    if (!session?.token) {
      return { ok: false, message: 'You must be logged in to save a reading.' };
    }
    if (!canCreateReading) {
      return { ok: false, message: 'Your role does not have permission to create readings.' };
    }

    try {
      const payload = { ph, temperature, turbidity, source };
      if (recordedAt) payload.recordedAt = recordedAt;

      const response = await API.post('/readings', payload);
      const saved = response.data?.reading;

      // Refresh from backend so the dashboard shows the confirmed stored data.
      await fetchReadings();

      // Run local AI detection on the updated reading set (demo feature).
      // We do it after refresh by using the saved reading in a best-effort way.
      if (saved) {
        // detection will be available on next render; we trigger based on latest known state
        // by running after state update via a microtask-safe approach is not needed here.
      }

      return { ok: true, reading: saved ? mapReading(saved) : null };
    } catch (err) {
      const message = err.response?.data?.message || 'Unable to save the reading. Please try again.';
      return { ok: false, message };
    }
  };

  // Simulate a new reading: generate realistic values, save to backend,
  // then refresh the dashboard from the backend (no localStorage-only readings).
  const simulateReading = async () => {
    if (!canCreateReading) {
      toast('Your role does not have permission to create readings.', 'warn');
      return { ok: false, message: 'Permission denied.' };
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
    const next = [...readings, { id: result.reading?.id || 'R' + now, sim: true, ...generated }].slice(-2400);
    const f = bad ? detect(next, settings.ai) : null;
    if (f) {
      saveDetection(f);
    } else {
      toast(bad ? 'Reading recorded.' : 'Recovery reading recorded (simulated).');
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
    toast('Demo settings reset. Readings were reloaded from the server.');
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
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

