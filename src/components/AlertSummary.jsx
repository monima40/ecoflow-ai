import { useApp } from '../store';

export default function AlertSummary() {
  const { alertTotals: counts, aiError } = useApp();
  return <div className="flex flex-wrap gap-3 text-sm text-slate-600 my-3" role="status">
    {aiError && <strong>Alert refresh failed. Counts may be stale.</strong>}
    {counts ? <>
      <strong>Factory history · all stages and dates</strong>
      <span>Open {counts.Open}</span>
      <span>Acknowledged {counts.Acknowledged}</span>
      <span>Resolved {counts.Resolved}</span>
      <span>Critical unresolved {counts.criticalUnresolved}</span>
      <span>Total {counts.Open + counts.Acknowledged + counts.Resolved}</span>
    </> : 'Alert counts unavailable'}
  </div>;
}
