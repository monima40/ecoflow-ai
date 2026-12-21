import { useEffect, useRef, useState } from 'react';
import { Modal, Badge, Btn } from './ui';
import API from '../lib/api';
import { isMockPrediction } from '../lib/aiService';
import { useAuth } from '../auth/AuthContext';
import { useApp } from '../store';
import { fmt } from '../lib/engine';

export default function Investigation({ incident, onClose }) {
  const { user } = useAuth();
  const { refreshAIData } = useApp();
  const [alert, setAlert] = useState(null);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const key = useRef(null);
  const url = '/ai/alerts/' + encodeURIComponent(incident);
  const canResolve = ['ETP Supervisor', 'System Administrator'].includes(user.role);
  const canWrite = canResolve || user.role === 'ETP Operator';

  useEffect(() => {
    const controller = new AbortController();
    API.get(url, { signal: controller.signal, timeout: 90000 })
      .then(r => setAlert(r.data.alert))
      .catch(() => { if (!controller.signal.aborted) setError('Alert unavailable. Close and refresh.'); });
    return () => controller.abort();
  }, [url]);

  async function act(action) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const adding = action === 'notes';
      if (adding && !key.current) key.current = crypto.randomUUID();
      const result = await API.request({
        url: url + '/' + action, method: adding ? 'post' : 'patch',
        data: adding ? { text: note.trim(), requestId: key.current } : {},
      });
      setAlert(result.data.alert);
      if (adding) { setNote(''); key.current = null; }
    } catch {
      setError('Update unconfirmed. Close and reopen this investigation to check before retrying.');
    } finally {
      pending.current = false;
      setBusy(false);
      refreshAIData();
    }
  }

  const workflow = alert?.workflow;
  return <Modal title="Alert investigation" onClose={onClose}>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {!workflow && !error && <p>Loading investigation…</p>}
    {workflow && <div className="space-y-4 text-sm">
      <div className="flex flex-wrap gap-2">
        <Badge v={alert.severity}/><Badge v={workflow.status}/>
        <span>{fmt(alert.createdAt)} · {alert.source} · {alert.readingId?.stage || 'unspecified'}</span>
      </div>
      <p>{isMockPrediction(alert.explanation) ? 'Historical mock prediction' : 'ML classification'}: {alert.isAnomaly ? 'Outlier' : 'Inlier'} · Raw score: {alert.anomalyScore}</p>
      <div className="rounded-xl bg-slate-50 p-4">
        pH {alert.ph} · {alert.temperature} °C · {alert.turbidity} NTU
        <p>{alert.parameters?.join(', ')}</p>
      </div>
      <p>{alert.explanation}</p>
      <p className="text-xs text-slate-500">Resolution closes the investigation only. Measurements and predictions remain unchanged.</p>
      {workflow.acknowledgedAt && <p>Acknowledged {fmt(workflow.acknowledgedAt)}</p>}
      {workflow.resolvedAt && <p>Resolved {fmt(workflow.resolvedAt)}</p>}
      <h4 className="font-semibold">Investigation notes</h4>
      {!workflow.notes.length && <p>No notes yet.</p>}
      {workflow.notes.map(n => <p className="break-words rounded-xl bg-slate-50 p-3" key={n._id}>
        <strong>{n.name} · {fmt(n.at)}</strong><br/>{n.text}
      </p>)}
      {!canWrite && <p>Read-only investigation access.</p>}
      {canWrite && workflow.status !== 'Resolved' && <>
        <textarea aria-label="Investigation note" className="w-full border rounded-xl p-2" value={note}
          disabled={busy} maxLength={1500} onChange={e => { setNote(e.target.value); key.current = null; }}/>
        <div className="flex flex-wrap gap-2">
          <Btn disabled={busy || !note.trim()} onClick={() => act('notes')}>Add note</Btn>
          {workflow.status === 'Open' && <Btn disabled={busy} onClick={() => act('acknowledge')}>Acknowledge</Btn>}
          {canResolve && workflow.status === 'Acknowledged' && <Btn disabled={busy} onClick={() => act('resolve')}>Mark resolved</Btn>}
        </div>
      </>}
    </div>}
  </Modal>;
}
