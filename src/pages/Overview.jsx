import {useState} from 'react';import {useNavigate} from 'react-router-dom';
import {Droplets,Thermometer,Waves,BellRing,Activity,Sparkles} from 'lucide-react';
import {useApp} from '../store';import {KEYS,PARAMS,statusOf,worst,fmt} from '../lib/engine';
import {Card,Badge,Btn,StatCard,Tip,Skeleton,useReady,SimTag,Empty} from '../components/ui';import TrendChart from '../components/TrendChart';
const ICON={ph:Droplets,temp:Thermometer,turb:Waves};
export default function Overview(){
 const {readings,alerts,settings}=useApp(),nav=useNavigate(),ready=useReady(),[range,setRange]=useState(24),cfg=settings.ai;
 if(!ready)return <Skeleton/>;
 const last=readings.at(-1),ref=readings.at(-7),active=alerts.filter(a=>a.status!=='Resolved'),crit=active.some(a=>a.severity==='Critical');
 const etp=crit?'Action Required':active.length||worst(last,cfg)!=='Normal'?'Attention Required':'Normal',ai=active[0];
 const rows=[['Inlet monitoring',settings.sensors.inlet],['Treatment process',settings.sensors.process],['Outlet monitoring',settings.sensors.outlet]];
 
 
 return <div className="space-y-6 sm:space-y-7">


<Card className="p-5 sm:p-6">
  <div className="mb-5">
    <h2 className="font-semibold text-navy-900">
      Wastewater Treatment Flow
    </h2>
    <p className="mt-1 text-xs text-slate-500">
      Monitoring points across the treatment process.
    </p>
  </div>

  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
    {rows.map(([label, online], index) => {
      const names = ["Inlet", "Treatment", "Outlet"];
      const descriptions = [
        "Incoming wastewater",
        "ETP treatment process",
        "Treated wastewater",
      ];

      const needsReview =
        index === 1 && worst(last, cfg) !== "Normal";

      const status = !online
        ? "Offline"
        : needsReview
          ? "Needs review"
          : "Online";

      return (
        <div
          key={label}
          className="rounded-xl border border-slate-200 bg-slate-50 p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-navy-900">
              {names[index]}
            </span>
            <Badge
              v={!online ? "Warning" : needsReview ? "Warning" : "Normal"}
            >
              {status}
            </Badge>
          </div>

          <p className="mt-2 text-xs text-slate-500">
            {descriptions[index]}
          </p>

          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-slate-200">
            <div
              className={`h-full rounded-full ${
                online && !needsReview
                  ? "w-full bg-emerald-500"
                  : "w-1/2 bg-amber-500"
              }`}
            />
          </div>
        </div>
      );
    })}
  </div>
</Card>

  <div className="flex flex-wrap items-end justify-between gap-3">
   <div><p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-teal-800">Plant operations</p><p className="mt-1 text-sm text-slate-500">A clear view of current treatment performance and alerts.</p></div>
   <span className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800"><span className="h-1.5 w-1.5 rounded-full bg-amber-500"/>Demo data</span>
  </div>
  <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-5">
   {KEYS.map(k=>{const d=last[k]-ref[k];return <StatCard key={k} icon={ICON[k]} label={PARAMS[k].label} tip={PARAMS[k].tip} value={last[k]} unit={PARAMS[k].unit} status={statusOf(k,last[k],cfg)} trend={d} sub={(d>=0?'+':'')+d.toFixed(1)+' vs 6 hours ago'}/>})}
   <StatCard icon={BellRing} label="Active AI Alerts" value={active.length} status={crit?'Critical':active.length?'Warning':'Normal'} sub="Open or acknowledged"/>
   <StatCard icon={Activity} label="Overall ETP Status" tip="ETP = Effluent Treatment Plant, which treats factory wastewater." value={<span className="text-lg">{etp}</span>} status={crit?'Critical':etp==='Normal'?'Normal':'Warning'} sub="Based on readings & alerts"/>
  </div>
  <div className="grid lg:grid-cols-3 gap-6">
   <Card className="min-w-0 p-4 sm:p-6 lg:col-span-2"><div className="mb-3 flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold text-navy-900">Water quality trends</h2><p className="mt-1 text-xs text-slate-500">Compare recent pH, temperature and turbidity readings.</p></div>
    <select className="!w-auto" value={range} onChange={e=>setRange(+e.target.value)}><option value={24}>Last 24 hours</option><option value={168}>Last 7 days</option><option value={720}>Last 30 days</option></select></div>
    <TrendChart data={readings.slice(-range)}/></Card>
   <div className={'rounded-2xl p-5 text-white shadow-sm sm:p-6 '+(crit?'bg-gradient-to-br from-red-800 to-red-950':'bg-gradient-to-br from-navy-800 to-navy-900')}>
    <div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-white/10 text-emerald-300"><Sparkles size={18}/></span><div><h2 className="font-semibold text-white">AI monitoring insights</h2><p className="mt-0.5 text-[11px] text-slate-300">Rule-based anomaly detection</p></div></div>
    {ai?<><p className="mt-4 text-sm leading-6 text-slate-200">{ai.explanation}</p>
     <dl className="mt-5 space-y-3 border-t border-white/10 pt-4 text-sm"><div className="flex justify-between gap-2"><dt className="text-slate-300">Anomaly status</dt><dd className="font-medium">{ai.status}</dd></div><div className="flex justify-between gap-2"><dt className="text-slate-300">Detected</dt><dd className="text-right">{fmt(ai.t)}</dd></div>
      <div className="flex justify-between gap-2"><dt className="text-slate-300"><Tip text="Illustrative rule-complexity score only; it is not a probability or measured model accuracy.">Rule signal</Tip></dt><dd>{ai.confidence}% (demo)</dd></div></dl>
     <Btn v="secondary" className="mt-5 w-full !border-white/15 !bg-white/10 !text-white hover:!bg-white/15" onClick={()=>nav('/insights?a='+ai.id)}>View detailed analysis</Btn></>:<p className="mt-4 text-sm leading-6 text-slate-200">No unusual patterns in recent readings.</p>}
    <p className="mt-4 text-[11px] leading-5 text-slate-300">Simulated AI rules, not a trained production model.</p></div>
  </div>
  <div className="grid lg:grid-cols-3 gap-6">
   <Card className="min-w-0 overflow-hidden lg:col-span-2"><div className="p-5 pb-3"><h2 className="font-semibold text-navy-900">Recent alerts</h2><p className="mt-1 text-xs text-slate-500">Review and follow up on the latest system findings.</p></div>
    {alerts.length===0?<Empty text="No alerts yet."/>:<div className="overflow-x-auto"><table className="w-full"><thead><tr>{['ID','Parameter','Detected issue','Severity','Time','Status',''].map(h=><th key={h}>{h}</th>)}</tr></thead>
     <tbody>{alerts.slice(0,5).map(a=><tr key={a.id}><td className="font-medium">{a.id}</td><td>{a.parameter}</td><td className="min-w-48">{a.issue}</td><td><Badge v={a.severity}/></td><td className="whitespace-nowrap">{fmt(a.t)}</td><td><Badge v={a.status}/></td>
      <td><Btn v="secondary" className="!py-1" onClick={()=>nav('/insights?a='+a.id)}>Review</Btn></td></tr>)}</tbody></table></div>}</Card>
   <Card className="p-5"><h2 className="font-semibold text-navy-900 mb-1">ETP system status</h2><p className="text-xs text-slate-500">Operational state of configured monitoring points.</p>
    <ul className="mt-3 divide-y divide-slate-100">{rows.map(([l,on])=><li key={l} className="flex justify-between py-3 text-sm"><span>{l}</span><Badge v={on?(l==='Treatment process'?worst(last,cfg):'Normal'):'Warning'}>{on?(l==='Treatment process'&&worst(last,cfg)!=='Normal'?'Needs review':'Online'):'Offline'}</Badge></li>)}
     <li className="flex justify-between py-3 text-sm"><span>Sensor connectivity</span><Badge tone="slate">Simulated</Badge></li></ul>
    <p className="text-xs text-slate-500">No live sensors are connected in this prototype.</p></Card>
  </div></div>}
