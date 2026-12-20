import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { Card, Btn } from '../components/ui';
import API from '../lib/api';

export default function Plans() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [choice, select] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [sandbox, setSandbox] = useState(null);
  async function refresh() {
    try {
      const info = (await API.get('/subscriptions')).data;
      setData(info);
      if (info.sandbox && user.role === 'System Administrator') {
        setSandbox((await API.get('/subscriptions/sandbox')).data);
      }
    }
    catch { setMessage('Unable to load subscription history.'); }
  }
  useEffect(() => { refresh(); }, []);
  async function gateway(path, body) {
    if (busy) return;
    setBusy(true);
    try {
      const result = await API.post('/subscriptions/sandbox' + path, body);
      if (!path) {
        const url = new URL(result.data.checkout);
        if (url.origin !== 'https://sandbox.sslcommerz.com') throw new Error();
        window.location.assign(url.href);
        return;
      }
      setMessage(result.status === 202 ? 'Awaiting gateway verification.' : 'Sandbox status checked.');
    } catch {
      setMessage('Sandbox unavailable or recently checked. Review history before trying again.');
    } finally {
      await refresh();
      setBusy(false);
    }
  }
  async function confirm() {
    setBusy(true);
    try {
      const result = await API.post('/subscriptions', { plan: choice.id, confirm: true });
      setMessage('Simulated payment recorded. ' + result.data.receipt.reference);
      select(null);
      await refresh();
    } catch { setMessage('Could not confirm. Check history before retrying.'); }
    finally { setBusy(false); }
  }
  return <section className="space-y-5">
    <h2 className="text-xl font-semibold">Subscription — {user.factoryName}</h2>
    <p>Hackathon pricing. All payments are simulated. No money moves, no recurring charges and no enforced limits. Demo access stays open.</p>
    {user.role !== 'System Administrator' && (
      <p className="rounded-xl bg-sky-50 p-4 text-sm text-sky-900">
        You can review plans and factory receipts. Only your System Administrator can select a plan or confirm checkout.
      </p>
    )}
    <p role="status">{message}</p>
    {data && <>
      <b>{data.active ? 'Active demo · ' + data.history[0].plan : data.history.length ? 'Expired demo' : 'No demo plan selected'}</b>
      <div className="grid lg:grid-cols-3 gap-4">{data.plans.map(plan =>
        <Card key={plan.id} className="p-5 space-y-4">
          <h3 className="font-semibold">{plan.name}</h3>
          <p className="text-xl text-teal-700">BDT {plan.price.toLocaleString('en-US')}/month</p>
          <p>{plan.description}</p>
          {user.role === 'System Administrator' && <Btn disabled={busy} onClick={() => select(plan)}>Select {plan.name}</Btn>}
        </Card>)}</div>
      {choice && <Card className="p-5 space-y-3">
        <p>Start {choice.name} today for one month and replace any current demo plan? Simulated amount BDT {choice.price}.</p>
        <Btn disabled={busy} onClick={confirm}>Confirm simulated payment</Btn>
        <Btn disabled={busy} v="secondary" onClick={() => select(null)}>Cancel</Btn>
      </Card>}
      {sandbox && <Card className="p-5 space-y-3">
        <h3 className="font-semibold">SSLCOMMERZ sandbox only</h3>
        <p>Test transactions only. Never enter real payment details. Demo access is unchanged.</p>
        <p>{sandbox.active ? 'Active sandbox plan: ' + sandbox.active.plan : 'No active sandbox plan'}</p>
        {choice && <Btn disabled={busy} onClick={() => gateway('', { plan: choice.id, confirm: true })}>
          Open sandbox checkout for {choice.name} (BDT {choice.price})
        </Btn>}
        <Btn disabled={busy} onClick={refresh}>Refresh sandbox history</Btn>
        {sandbox.transactions.map(x => <div key={x._id} className="break-words">
          {x.plan} · BDT {x.amount} · {x.status} · {x._id}
          {x.status === 'successful'
            ? <p>Sandbox receipt · {new Date(x.paidAt).toLocaleString()} to {new Date(x.expires).toLocaleString()}</p>
            : <Btn disabled={busy} onClick={() => gateway('/' + x._id + '/check', {})}>Check status</Btn>}
        </div>)}
      </Card>}
      <h3>Recent simulated receipts — start and expiry</h3>
      {data.history.map(x => <Card key={x._id} className="p-4 break-words">
        {x.plan} · BDT {x.amountBDT} · {new Date(x.start).toLocaleDateString()} to {new Date(x.expiry).toLocaleDateString()} · {x.reference}
      </Card>)}
    </>}
  </section>;
}
