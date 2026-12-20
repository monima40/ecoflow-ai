import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { Card, Btn } from '../components/ui';
import API from '../lib/api';

const money = amount => 'BDT ' + amount.toLocaleString('en-US');
const cycleLabel = cycle => cycle === 'yearly' ? 'Yearly' : 'Monthly';
const date = value => new Date(value).toLocaleDateString('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric'
});

export default function Plans() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [cycle, setCycle] = useState('monthly');
  const submitting = useRef(false);
  const current = data?.history[0];
  const planName = id => data.plans.find(plan => plan.id === id)?.name || 'Previous plan';
  const price = plan => cycle === 'yearly' ? plan.yearlyPrice : plan.price;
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
    if (submitting.current || !choice || busy) return;
    submitting.current = true;
    setBusy(true);
    setMessage('');
    try {
      await API.post('/subscriptions', {
        plan: choice.id, billingCycle: cycle, requestId: choice.requestId, confirm: true
      });
      setMessage(choice.name + ' preview activated.');
      select(null);
      await refresh();
    } catch {
      setMessage('Could not confirm the change. Check Subscription History before trying again.');
      await refresh();
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  return <section className="space-y-5">
    <h2 className="text-xl font-semibold">Subscription — {user.factoryName}</h2>
    <p>Choose the right subscription plan for your factory's monitoring and operational needs.</p>
    {user.role !== 'System Administrator' && (
      <p className="rounded-xl bg-sky-50 p-4 text-sm text-sky-900">
        You can review plans and history. Only your System Administrator can change the factory plan.
      </p>
    )}
    <p role="status">{message}</p>
    {data && <>
      {current && <Card className="p-4 space-y-1">
        <h3 className="font-semibold text-navy-900">
          {data.active ? 'Active Plan' : 'Expired Plan'}: {planName(current.plan)} — Preview
        </h3>
        <p className="text-sm text-slate-600">
          {cycleLabel(current.billingCycle)} · {data.active ? 'Expires' : 'Expired'} {date(current.expiry)}
        </p>
      </Card>}
      <div className="space-y-2">
        <div role="group" aria-label="Billing cycle" className="inline-flex rounded-xl bg-slate-100 p-1">
          {['monthly', 'yearly'].map(value => (
            <button key={value} type="button" aria-pressed={cycle === value}
              disabled={busy || (value === 'yearly' && !data.plans.every(p => Number.isFinite(p.yearlyPrice)))}
              onClick={() => {
                if (cycle !== value) { setCycle(value); select(null); setMessage(''); }
              }}
              className={`rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-60 ${cycle === value
                ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-600'}`}>
              {cycleLabel(value)}
              {value === 'yearly' && <span className="ml-2 rounded-full bg-teal-100 px-2 py-1 text-xs text-teal-800">Save 20%</span>}
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-600">Preview mode — no payment required.</p>
      </div>
      <div className="grid lg:grid-cols-3 gap-4">{data.plans.map(plan =>
        <Card key={plan.id} className="p-5 space-y-4">
          <h3 className="font-semibold">{plan.name}</h3>
          <p className="text-xl text-teal-700">{money(price(plan))}/{cycle === 'yearly' ? 'year' : 'month'}</p>
          <p>{plan.description}</p>
          {user.role === 'System Administrator' && <Btn disabled={busy} onClick={() => {
            setMessage('');
            select({ ...plan, requestId: crypto.randomUUID() });
          }}>Select {plan.name}</Btn>}
        </Card>)}</div>
      {choice && <Card className="p-5 space-y-3">
        <p>Activate {choice.name} for one {cycle === 'yearly' ? 'year' : 'month'} at {money(price(choice))}?
          {data.active && ' This replaces your current preview.'}</p>
        <Btn disabled={busy} onClick={confirm}>{busy ? 'Saving...' : 'Confirm preview'}</Btn>
        <Btn disabled={busy} v="secondary" onClick={() => select(null)}>Cancel</Btn>
      </Card>}
      {sandbox && <Card className="p-5 space-y-3">
        <h3 className="font-semibold">SSLCOMMERZ sandbox only</h3>
        <p>Test transactions only. Never enter real payment details. Demo access is unchanged.</p>
        <p>{sandbox.active ? 'Active sandbox plan: ' + sandbox.active.plan : 'No active sandbox plan'}</p>
        {choice && cycle === 'monthly' && <Btn disabled={busy} onClick={() => gateway('', { plan: choice.id, confirm: true })}>
          Open sandbox checkout for {choice.name} (BDT {choice.price})
        </Btn>}
        <Btn disabled={busy} onClick={refresh}>Refresh sandbox history</Btn>
        {sandbox.transactions.map(x => <div key={x._id} className="break-words">
          {x.plan} · BDT {x.amount} · {x.status}
          {x.status === 'successful'
            ? <p>Sandbox receipt · {new Date(x.paidAt).toLocaleString()} to {new Date(x.expires).toLocaleString()}</p>
            : <Btn disabled={busy} onClick={() => gateway('/' + x._id + '/check', {})}>Check status</Btn>}
        </div>)}
      </Card>}
      <div className="space-y-3">
        <h3 className="text-lg font-semibold text-navy-900">Subscription History</h3>
        {!current ? <p className="text-sm text-slate-500">No plans selected yet.</p> :
          <Card className="px-4 divide-y divide-slate-100">
            <p className="py-3 text-xs text-slate-500">Preview records · Latest 10 selections</p>
            {data.history.map((entry, index) => {
              const status = index === 0 && data.active ? 'Active'
                : Date.parse(entry.expiry) <= Date.now() ? 'Expired' : 'Replaced';
              return <div key={entry._id} className="grid grid-cols-2 items-center gap-3 py-3 text-sm lg:grid-cols-5">
                <div><strong>{planName(entry.plan)}</strong>
                  <p className="text-xs text-slate-500">{cycleLabel(entry.billingCycle)}</p>
                </div>
                <span>{money(entry.amountBDT)}</span>
                <div><p className="text-xs text-slate-500">Activated</p>{date(entry.start)}</div>
                <div><p className="text-xs text-slate-500">Expiry</p>{date(entry.expiry)}</div>
                <span className={status === 'Active' ? 'font-medium text-teal-700' : 'text-slate-500'}>{status}</span>
              </div>;
            })}
          </Card>}
      </div>
    </>}
  </section>;
}
