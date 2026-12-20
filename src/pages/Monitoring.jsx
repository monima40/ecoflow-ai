import { useMemo, useState } from 'react';
import { Droplets, Thermometer, Waves, Zap, PlusCircle } from 'lucide-react';
import { useApp } from '../store';
import { useAuth } from '../auth/AuthContext';
import { KEYS, PARAMS, statusOf, worst, fmt } from '../lib/engine';
import { Card, Badge, Btn, Tip, Skeleton, useReady, Empty } from '../components/ui';
import TrendChart from '../components/TrendChart';
import TrendIndicator from '../components/TrendIndicator';


const ICON = { ph: Droplets, temp: Thermometer, turb: Waves };

const toLocalDateTimeInput = (date = new Date()) => {
  const pad = (n) => String(n).padStart(2, '0');
  const d = new Date(date);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const initialManual = () => ({
  ph: '',
  temperature: '',
  turbidity: '',
  recordedAt: toLocalDateTimeInput(),
});

import { StageSelect } from '../components/StageFlow';

export default function Monitoring() {
  const {
    readings: allReadings,
    aiAnalyzing,
    readingsLoading,
    readingsError,
    fetchReadings,
    settings,
    simulateReading,
    createReading,
    canCreateReading,
    toast,
  } = useApp();
  const { user } = useAuth();
  const ready = useReady();
  const cfg = settings.ai;

  const [p, setP] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const [manual, setManual] = useState(initialManual);
  const [manualErrors, setManualErrors] = useState({});
  const [manualSaving, setManualSaving] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [formMessage, setFormMessage] = useState(null); // { type: 'ok'|'err', text }

  const [stage, setStage] = useState('unspecified');
  const readings = allReadings.filter(r => r.stage === stage);
  const last = readings.at(-1);

  const rows = useMemo(() => {
    const f = from ? new Date(from + 'T00:00:00').getTime() : 0;
    const t = to ? new Date(to + 'T00:00:00').getTime() + 864e5 : Infinity;
    return readings
      .filter((r) => r.t >= f && r.t <= t && (p === 'all' || statusOf(p, r[p], cfg) !== undefined))
      .slice()
      .reverse();
  }, [readings, from, to, p, cfg]);

  const cols = p === 'all' ? KEYS : [p];

  const canCreate = canCreateReading;

  const handleSimulate = async kind => {
    if (simulating) return;
    setFormMessage(null);
    setSimulating(true);
    try {
      setFormMessage(null);
      const result = await simulateReading(kind, stage);
      if (result?.ok) setFormMessage({ type: 'ok', text: 'Simulated input saved and analyzed. See AI Insights.' });
      // simulateReading already shows toast messages; we keep button feedback here.
      if (result?.ok === false && result.message) {
        setFormMessage({ type: 'err', text: result.message });
      }
    } finally {
      setSimulating(false);
    }
  };

  const validateManual = () => {
    const errors = {};
    const ph = Number(manual.ph);
    const temperature = Number(manual.temperature);
    const turbidity = Number(manual.turbidity);

    if (manual.ph === '' || !Number.isFinite(ph)) errors.ph = 'Enter a valid pH number.';
    else if (ph < 0 || ph > 14) errors.ph = 'pH must be between 0 and 14.';

    if (manual.temperature === '' || !Number.isFinite(temperature))
      errors.temperature = 'Enter a valid temperature number.';
    else if (temperature < -10 || temperature > 100)
      errors.temperature = 'Temperature must be between -10 and 100 °C.';

    if (manual.turbidity === '' || !Number.isFinite(turbidity))
      errors.turbidity = 'Enter a valid turbidity number.';
    else if (turbidity < 0) errors.turbidity = 'Turbidity cannot be negative.';

    if (manual.recordedAt) {
      const d = new Date(manual.recordedAt);
      if (Number.isNaN(d.getTime())) errors.recordedAt = 'Enter a valid date and time.';
    }

    return errors;
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    setFormMessage(null);

    const errors = validateManual();
    setManualErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setManualSaving(true);
    try {
      const result = await createReading({
        ph: Number(manual.ph),
        temperature: Number(manual.temperature),
        turbidity: Number(manual.turbidity),
        source: 'manual',
        stage,
        recordedAt: manual.recordedAt ? new Date(manual.recordedAt).toISOString() : undefined,
      });

      if (!result.ok) {
        setFormMessage({ type: 'err', text: result.message || 'Unable to save the reading.' });
        toast(result.message || 'Unable to save the reading.', 'err');
        return;
      }

      setFormMessage({ type: 'ok', text: 'Manual reading saved successfully.' });
      toast('Manual reading saved successfully.');
      setManual(initialManual());
      setManualErrors({});
    } finally {
      setManualSaving(false);
    }
  };

  if (!ready) return <Skeleton />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">Manual entry, simulation, chart and history use the selected stage. Showing up to 500 recent factory readings.</p>
          <p className="mt-1 text-xs text-slate-500">
            Signed in as <span className="font-medium text-slate-700">{user?.name || 'User'}</span>
            {user?.role ? <span className="text-slate-400"> · {user.role}</span> : null}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Btn v="secondary" onClick={fetchReadings} disabled={readingsLoading}>
            {readingsLoading ? 'Refreshing...' : 'Refresh'}
          </Btn>
          <StageSelect value={stage} onChange={setStage} disabled={manualSaving || simulating}/>
        </div>
      </div>

      {canCreate && <div className="flex flex-wrap gap-2 items-center">
        <p className="w-full text-xs text-slate-600">Each simulation saves a labelled input for {stage} and requests real ML analysis. Scenario names describe inputs only.</p>
        {['normal', 'abnormal', 'recovery'].map(kind =>
          <Btn key={kind} v="secondary" disabled={simulating || aiAnalyzing || manualSaving || readingsLoading}
            onClick={() => handleSimulate(kind)}><Zap size={16}/>Simulate {kind} reading</Btn>)}
        {simulating && <span role="status">Saving and analyzing. Cloud services may be starting…</span>}
      </div>}

      {readingsError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{readingsError}</span>
            <button type="button" className="font-medium underline" onClick={fetchReadings}>
              Try again
            </button>
          </div>
        </div>
      )}

      {formMessage && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            formMessage.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {formMessage.text}
        </div>
      )}

      {/* Manual reading entry */}
      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-semibold text-navy-900">
              <PlusCircle size={18} className="text-teal-700" />
              Add manual reading
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Enter real water-quality values measured at the ETP. The reading is saved to the database.
            </p>
          </div>
          {!canCreate && (
            <Badge tone="slate">View only for your role</Badge>
          )}
        </div>

        <form onSubmit={handleManualSubmit} className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          <label className="text-xs text-slate-600">
            <span className="mb-1 block font-medium">pH (0–14)</span>
            <input
              type="number"
              step="0.01"
              min="0"
              max="14"
              value={manual.ph}
              onChange={(e) => setManual({ ...manual, ph: e.target.value })}
              placeholder="e.g. 7.20"
              disabled={!canCreate || manualSaving}
            />
            {manualErrors.ph && <span className="mt-1 block text-xs text-red-600">{manualErrors.ph}</span>}
          </label>

          <label className="text-xs text-slate-600">
            <span className="mb-1 block font-medium">Temperature (°C)</span>
            <input
              type="number"
              step="0.1"
              min="-10"
              max="100"
              value={manual.temperature}
              onChange={(e) => setManual({ ...manual, temperature: e.target.value })}
              placeholder="e.g. 29.5"
              disabled={!canCreate || manualSaving}
            />
            {manualErrors.temperature && <span className="mt-1 block text-xs text-red-600">{manualErrors.temperature}</span>}
          </label>

          <label className="text-xs text-slate-600">
            <span className="mb-1 block font-medium">Turbidity (NTU)</span>
            <input
              type="number"
              step="0.1"
              min="0"
              value={manual.turbidity}
              onChange={(e) => setManual({ ...manual, turbidity: e.target.value })}
              placeholder="e.g. 12.3"
              disabled={!canCreate || manualSaving}
            />
            {manualErrors.turbidity && <span className="mt-1 block text-xs text-red-600">{manualErrors.turbidity}</span>}
          </label>

          <label className="text-xs text-slate-600">
            <span className="mb-1 block font-medium">Recorded at</span>
            <input
              type="datetime-local"
              value={manual.recordedAt}
              onChange={(e) => setManual({ ...manual, recordedAt: e.target.value })}
              disabled={!canCreate || manualSaving}
            />
            {manualErrors.recordedAt && <span className="mt-1 block text-xs text-red-600">{manualErrors.recordedAt}</span>}
          </label>

          <div className="flex items-end">
            <Btn type="submit" className="w-full" disabled={!canCreate || manualSaving || simulating}>
              {manualSaving ? 'Saving...' : 'Save Manual Reading'}
            </Btn>
          </div>
        </form>

        {!canCreate && (
          <p className="mt-3 text-xs text-slate-500">
            Only ETP Operator, ETP Supervisor, and System Administrator can create readings.
          </p>
        )}
      </Card>

      {readingsLoading && readings.length === 0 ? (
        <Card className="p-5">
          <p className="text-sm text-slate-500">Loading readings from the server...</p>
        </Card>
      ) : !last ? (
        <Card className="p-5">
          <Empty text="No readings for this stage in the loaded records. Select a different stage or add a reading." />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            {KEYS.map((k) => {
              const I = ICON[k];
              const [lo, hi] = cfg[k];
              return (
                <Card key={k} className="p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm font-medium">
                      <I size={16} />
                      <Tip text={PARAMS[k].tip}>{PARAMS[k].label}</Tip>
                    </div>
                    <Badge v={statusOf(k, last[k], cfg)} />
                  </div>
                  <p className="mt-2 text-3xl font-semibold text-navy-900">
                    {last[k]}
                    <span className="text-sm font-normal text-slate-500">{PARAMS[k].unit}</span>
                  </p>
                  <p className="text-xs text-slate-500">
                    Operating range (illustrative setting): {lo}–{hi}
                    {PARAMS[k].unit}
                  </p>
                  <p className="mb-2 text-xs text-slate-400">Updated {fmt(last.t)}</p>
                  <TrendChart data={readings.slice(-24)} keys={[k]} height={120} legend={false} />
                  <TrendIndicator
                          readings={readings}
                          parameter={k}
                          unit={PARAMS[k].unit}
                        />
                </Card>
              );
            })}
          </div>

          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-end justify-between gap-3 p-5">
              <div>
                <h2 className="font-semibold text-navy-900">Historical readings</h2>
                <p className="mt-1 text-xs text-slate-500">Showing readings saved in the database for your factory.</p>
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <label className="text-xs text-slate-500">
                  Parameter
                  <select value={p} onChange={(e) => setP(e.target.value)}>
                    <option value="all">All</option>
                    {KEYS.map((k) => (
                      <option key={k} value={k}>
                        {PARAMS[k].label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs text-slate-500">
                  From
                  <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                </label>
                <label className="text-xs text-slate-500">
                  To
                  <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
                </label>
              </div>
            </div>

            {rows.length === 0 ? (
              <Empty text="No readings match these filters." />
            ) : (
              <div className="max-h-96 overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr>
                      <th>Time</th>
                      {cols.map((k) => (
                        <th key={k}>{PARAMS[k].label}</th>
                      ))}
                      <th>Status</th>
                      <th>Source</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, 60).map((r) => (
                      <tr key={r.id}>
                        <td className="whitespace-nowrap">{fmt(r.t)}</td>
                        {cols.map((k) => (
                          <td key={k}>
                            {r[k]}
                            {PARAMS[k].unit}
                          </td>
                        ))}
                        <td>
                          <Badge v={worst(r, cfg)} />
                        </td>
                        <td>
                          <Badge tone="slate">
                            {r.source === 'manual' ? 'Manual' : r.source === 'sensor' ? 'Sensor' : 'Simulated'}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
              Showing latest {Math.min(60, rows.length)} of {rows.length} readings.
            </p>
          </Card>
        </>
      )}
    </div>
  );
}

