import { useEffect, useState } from 'react';
import { Badge, Card } from './ui';
import API from '../lib/api';
import { worst } from '../lib/engine';

export function StageSelect({ value, onChange, disabled }) {
  return <label className="text-sm font-medium">Monitoring stage
    <select value={value} disabled={disabled} onChange={e => onChange(e.target.value)}>
      <option value="unspecified">Unspecified</option>
      <option value="inlet">Inlet</option>
      <option value="treatment">Treatment</option>
      <option value="outlet">Outlet</option>
    </select>
  </label>;
}

export default function StageFlow({ readings, cfg }) {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    setData(null);
    API.get('/readings/latest-by-stage', { signal: controller.signal })
      .then(r => { if (!controller.signal.aborted) setData(r.data.stages); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [readings]);
  return <Card className="p-5 sm:p-6">
    <h2 className="font-semibold text-navy-900">Wastewater Treatment Flow</h2>
    <p className="mt-1 mb-4 text-sm text-slate-500">Latest saved observations. Stale after 24 hours. No physical sensors connected.
      Historical readings without a stage remain unspecified. Independent industrial validation by stage is pending.</p>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {['inlet', 'treatment', 'outlet'].map(stage => {
        const r = data?.[stage];
        const time = Date.parse(r?.recordedAt);
        const valid = r && [time, r.ph, r.temperature, r.turbidity].every(Number.isFinite);
        const condition = valid && worst({ ph: r.ph, temp: r.temperature, turb: r.turbidity }, cfg);
        return <article key={stage} className="rounded-2xl border border-slate-200 bg-slate-50 p-5 text-sm space-y-2">
          <h3 className="capitalize font-semibold text-navy-900">{stage}</h3>
          {failed ? <p>Stage records unavailable</p> : !data ? <p>Loading…</p> : !r ? <p>No data available</p>
            : !valid ? <p>Incomplete observation</p> : <>
              <p>Configured limits <Badge v={condition}/></p>
              <p>pH {r.ph} · {r.temperature} °C · {r.turbidity} NTU</p>
              <p>{r.source || 'Unknown source'} · {new Date(time).toLocaleString()}</p>
              <strong>{time > now + 60000 ? 'Check timestamp' : now - time > 86400000 ? 'Stale' : 'Recorded'}</strong>
            </>}
        </article>;
      })}
    </div>
  </Card>;
}
