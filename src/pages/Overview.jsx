import {useState} from 'react';import {useNavigate} from 'react-router-dom';
import {Droplets,Thermometer,Waves,BellRing,Activity,Sparkles} from 'lucide-react';
import {useApp} from '../store';import {KEYS,PARAMS,statusOf,worst,fmt} from '../lib/engine';
import {Card,Badge,Btn,StatCard,Tip,Skeleton,useReady,SimTag,Empty} from '../components/ui';import TrendChart from '../components/TrendChart';
const ICON={ph:Droplets,temp:Thermometer,turb:Waves};
import AlertSummary from '../components/AlertSummary';
export default function Overview(){
 const {readings,readingsLoading,readingsError,fetchReadings,outstanding:alerts,alertTotals,aiHistory,aiError,settings}=useApp(),nav=useNavigate(),ready=useReady(),[range,setRange]=useState(24),cfg=settings.ai;
 if(!ready)return <Skeleton/>;
 if(readingsLoading && readings.length===0) return <Card className="p-5"><p className="text-sm text-slate-500">Loading readings from the server...</p></Card>;
 if(readingsError && readings.length===0) return <Card className="p-5"><p className="text-sm text-red-700">{readingsError}</p><Btn v="secondary" className="mt-3" onClick={fetchReadings}>Try again</Btn></Card>;
 if(!readings.length) return <Card className="p-5"><Empty text="No water readings found yet. Go to Water Monitoring to add a manual reading or simulate one."/></Card>;
 const last=readings.at(-1),ref=readings.findLast(r=>r.t<=last.t-6*3600000),pending=alertTotals ? alertTotals.Open+alertTotals.Acknowledged : null;
 const crit=alertTotals?.criticalUnresolved>0 || worst(last,cfg)==='Critical';
 const etp=crit?'Action Required':pending||worst(last,cfg)!=='Normal'?'Attention Required':aiError||!alertTotals?'Unknown':'Normal',ai=aiHistory.find(a=>!a.isMock);
 const rows=[['Inlet monitoring',settings.sensors.inlet],['Treatment process',settings.sensors.process],['Outlet monitoring',settings.sensors.outlet]];
 
 const parameterStatuses = KEYS.map(k => ({
  key: k,
  label: PARAMS[k].label,
  status: statusOf(k, last[k], cfg),
}));

const normalCount = parameterStatuses.filter(
  p => p.status === 'Normal'
).length;

const warningCount = parameterStatuses.filter(
  p => p.status === 'Warning'
).length;

const criticalCount = parameterStatuses.filter(
  p => p.status === 'Critical'
).length;

// Indicative demo score based on configured parameter ranges.
const healthScore = Math.round(
  parameterStatuses.reduce((total, p) => {
    return total + (
      p.status === 'Normal' ? 100 :
      p.status === 'Warning' ? 65 : 30
    );
  }, 0) / parameterStatuses.length
);

const healthStatus =
  criticalCount > 0 ? 'Critical' :
  warningCount > 0 ? 'Warning' : 'Good';

const scoreColor =
  criticalCount > 0 ? 'text-red-600' :
  warningCount > 0 ? 'text-amber-600' : 'text-emerald-600';
 
 return <div className="space-y-6 sm:space-y-7">


<Card className="p-5 sm:p-6">
  <div className="mb-5">
    <h2 className="font-semibold text-navy-900">
      Wastewater Treatment Flow
    </h2>
    <p className="mt-1 text-sm text-slate-500">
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
          className="rounded-2xl border border-slate-200 bg-slate-50 p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold text-navy-900">
              {names[index]}
            </h3>

            <Badge v={!online || needsReview ? "Warning" : "Normal"}>
              {status}
            </Badge>
          </div>

          <p className="mt-3 text-sm text-slate-500">
            {descriptions[index]}
          </p>

          <div className="mt-5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className={`h-full rounded-full ${
                !online
                  ? "bg-red-500"
                  : needsReview
                    ? "bg-amber-500"
                    : "bg-emerald-500"
              }`}
              style={{ width: online ? "100%" : "0%" }}
            />
          </div>
        </div>
      );
    })}
  </div>
</Card>

<Card className="overflow-hidden p-5 sm:p-6">
  <div className="mb-5">
    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-teal-800">
      Overall Summary
    </p>

    <h2 className="mt-1 text-lg font-semibold text-navy-900">
      Water Quality Overview
    </h2>

    <p className="mt-1 text-sm text-slate-500">
      Latest reading against your configured monitoring ranges. Score = rounded mean of Normal (100), Warning (65) and Critical (30). Backend risk uses independent limits and ML. This is not a compliance index.
    </p>
  </div>

  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">

    {/* Overall Health Score */}
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <p className="text-sm text-slate-500">
        Indicative Water Quality Score
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className={`text-3xl font-bold ${scoreColor}`}>
          {healthScore}
          <span className="text-base text-slate-400">/100</span>
        </span>

        <Badge v={healthStatus === 'Good' ? 'Normal' : healthStatus}>
          {healthStatus}
        </Badge>
      </div>
    </div>

    {/* Normal Parameters */}
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <p className="text-sm text-slate-500">
        Normal Parameters
      </p>

      <p className="mt-3 text-3xl font-bold text-emerald-600">
        {normalCount}
        <span className="text-base text-slate-400">/3</span>
      </p>
    </div>

    {/* Need Attention */}
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <p className="text-sm text-slate-500">
        Need Attention
      </p>

      <p className="mt-3 text-3xl font-bold text-amber-600">
        {warningCount + criticalCount}
      </p>

      <p className="mt-1 text-xs text-slate-500">
        {warningCount} warning · {criticalCount} critical
      </p>
    </div>

    {/* Active Alerts */}
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <p className="text-sm text-slate-500">
        Unresolved alerts
      </p>

      <p className="mt-3 text-3xl font-bold text-navy-900">
        {pending ?? '—'}
      </p>

      <p className="mt-1 text-xs text-slate-500">
        Open and acknowledged
      </p>
    </div>

  </div>
</Card>

  <AlertSummary/>
  <div className="flex flex-wrap items-end justify-between gap-3">
   <div><p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-teal-800">Plant operations</p><p className="mt-1 text-sm text-slate-500">A clear view of current treatment performance and alerts.</p></div>
   <span className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800"><span className="h-1.5 w-1.5 rounded-full bg-amber-500"/>{last.source === 'simulated' ? 'Simulated reading' : last.source === 'sensor' ? 'Sensor-labelled reading' : 'Manual entry'}</span>
   <p className="w-full text-xs text-slate-500">Physical sensors are not connected. Saved readings can include simulated inputs.</p>
  </div>
  <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-5">
   {KEYS.map(k=>{const d=ref?last[k]-ref[k]:undefined;return <StatCard key={k} icon={ICON[k]} label={PARAMS[k].label} tip={PARAMS[k].tip} value={last[k]} unit={PARAMS[k].unit} status={statusOf(k,last[k],cfg)} trend={d} sub={ref?(d>=0?'+':'')+d.toFixed(1)+' vs '+fmt(ref.t)+' ('+((last.t-ref.t)/3600000).toFixed(1)+' h ago)':'No baseline at least 6 h earlier'}/>})}
   <StatCard icon={BellRing} label="Critical unresolved" value={alertTotals?.criticalUnresolved ?? '—'} status={alertTotals?.criticalUnresolved?'Critical':alertTotals?'Normal':'Warning'} sub="All factory alerts"/>
   <StatCard icon={Activity} label="Overall ETP Status" tip="ETP = Effluent Treatment Plant, which treats factory wastewater." value={<span className="text-lg">{etp}</span>} status={crit?'Critical':etp==='Normal'?'Normal':'Warning'} sub="Based on readings & alerts"/>
  </div>
  <div className="grid lg:grid-cols-3 gap-6">
   <Card className="min-w-0 p-4 sm:p-6 lg:col-span-2"><div className="mb-3 flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold text-navy-900">Water quality trends</h2><p className="mt-1 text-xs text-slate-500">Filtered from the latest 500 factory readings. Selected periods may be incomplete.</p></div>
    <select className="!w-auto" value={range} onChange={e=>setRange(+e.target.value)}><option value={24}>Last 24 hours</option><option value={168}>Last 7 days</option><option value={720}>Last 30 days</option></select></div>
    <TrendChart data={readings.filter(r => r.t >= Date.now() - range * 3600000)}/></Card>
   <div className={'rounded-2xl p-5 text-white shadow-sm sm:p-6 '+(crit?'bg-gradient-to-br from-red-800 to-red-950':'bg-gradient-to-br from-navy-800 to-navy-900')}>
    <div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-white/10 text-emerald-300"><Sparkles size={18}/></span><div><h2 className="font-semibold text-white">AI monitoring insights</h2><p className="mt-0.5 text-[11px] text-slate-300">Backend risk and ML analysis</p></div></div>
    {ai?<><p className="mt-4 text-sm leading-6 text-slate-200">{ai.explanation}</p>
     <dl className="mt-5 space-y-3 border-t border-white/10 pt-4 text-sm"><div className="flex justify-between gap-2"><dt className="text-slate-300">ML classification</dt><dd className="font-medium">{ai.isAnomaly?'Outlier':'Inlier'} · {ai.severity}</dd></div><div className="flex justify-between gap-2"><dt className="text-slate-300">Detected</dt><dd className="text-right">{fmt(ai.t)}</dd></div>
      <div className="flex justify-between gap-2"><dt className="text-slate-300">Raw score</dt><dd>{ai.anomalyScore}</dd></div></dl>
     <Btn v="secondary" className="mt-5 w-full !border-white/15 !bg-white/10 !text-white hover:!bg-white/15" onClick={()=>nav('/insights?ai='+ai.id)}>View detailed analysis</Btn></>:<p className="mt-4 text-sm leading-6 text-slate-200">{aiError?'Analysis unavailable':'No saved ML analysis available.'}</p>}
    <p className="mt-4 text-[11px] leading-5 text-slate-300">Latest saved ML result, including normal readings. Scores are raw model outputs.</p></div>
  </div>
  <div className="grid lg:grid-cols-3 gap-6">
   <Card className="min-w-0 overflow-hidden lg:col-span-2"><div className="p-5 pb-3"><h2 className="font-semibold text-navy-900">Recent unresolved alerts</h2><p className="mt-1 text-xs text-slate-500">Review and follow up on the latest system findings.</p></div>
    {alerts.length===0?<Empty text="No unresolved alerts loaded."/>:<div className="overflow-x-auto"><table className="w-full"><thead><tr>{['ID','Parameter','Detected issue','Severity','Time','ML classification','Investigation',''].map(h=><th key={h}>{h}</th>)}</tr></thead>
     <tbody>{alerts.slice(0,5).map(a=><tr key={a.id}><td className="font-medium">{a.id}</td><td>{a.parameters.join(', ') || 'ML'}</td><td className="min-w-48">{a.explanation}</td><td><Badge v={a.severity}/></td><td className="whitespace-nowrap">{fmt(a.t)}</td><td>{a.isAnomaly?'Outlier':'Inlier'}</td><td><Badge v={a.workflow.status}/></td>
      <td><Btn v="secondary" className="!py-1" onClick={()=>nav('/insights?incident='+a.id)}>Review</Btn></td></tr>)}</tbody></table></div>}</Card>
   <Card className="p-5"><h2 className="font-semibold text-navy-900 mb-1">ETP system status</h2><p className="text-xs text-slate-500">Operational state of configured monitoring points.</p>
    <ul className="mt-3 divide-y divide-slate-100">{rows.map(([l,on])=><li key={l} className="flex justify-between py-3 text-sm"><span>{l}</span><Badge v={on?(l==='Treatment process'?worst(last,cfg):'Normal'):'Warning'}>{on?(l==='Treatment process'&&worst(last,cfg)!=='Normal'?'Needs review':'Online'):'Offline'}</Badge></li>)}
     <li className="flex justify-between py-3 text-sm"><span>Sensor connectivity</span><Badge tone="slate">Simulated</Badge></li></ul>
    <p className="text-xs text-slate-500">No live sensors are connected in this prototype.</p></Card>
  </div></div>}
