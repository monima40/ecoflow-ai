import {useState} from 'react';import {useSearchParams} from 'react-router-dom';import {Sparkles,FlaskConical,RefreshCw} from 'lucide-react';
import {useApp} from '../store';import {KEYS,PARAMS,fmt} from '../lib/engine';
import {Card,Badge,Btn,Tip,Skeleton,useReady,Empty,cx} from '../components/ui';import AlertModal from '../components/AlertModal';
export default function Insights(){
 const {alerts,runAnalysis}=useApp(),ready=useReady(),[sp,setSp]=useSearchParams(),[sev,setSev]=useState('All');
 if(!ready)return <Skeleton/>;
 const selectedId=sp.get('a'),focus=alerts.find(a=>a.id===selectedId)||alerts.find(a=>a.status!=='Resolved')||alerts[0],list=alerts.filter(a=>sev==='All'||a.severity===sev),opened=alerts.find(a=>a.id===selectedId);
 const rerun=()=>{const id=runAnalysis();if(id)setSp({a:id})};
 const show=id=>setSp({a:id}),closeAlert=()=>setSp({});
 return <div className="space-y-6">
  <div className="flex gap-3 items-start bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-4 text-sm"><FlaskConical size={18} className="shrink-0 mt-0.5"/><p><b>Simulated AI logic — not a trained production model.</b> Rules compare configured limits, a 12-reading baseline, and two six-reading trend windows, then look for combinations such as falling pH with rising turbidity. Results are investigation prompts, not diagnoses or compliance determinations.</p></div>
  <Card className="p-5"><div className="flex flex-wrap justify-between gap-2 items-center"><h2 className="flex items-center gap-2 font-semibold text-navy-900"><Sparkles size={18} className="text-teal-700"/><Tip text="Anomaly detection looks for readings that differ from the normal recent pattern.">AI anomaly detection</Tip></h2>
   <Btn v="secondary" onClick={rerun}><RefreshCw size={15}/>Re-run analysis</Btn></div>
   {!focus?<Empty text="No anomalies detected."/>:<div className="grid lg:grid-cols-3 gap-6 mt-4">
    <div className="lg:col-span-2 space-y-3"><div className="flex flex-wrap gap-2 items-center"><Badge v={focus.severity}/><Badge v={focus.status}/><span className="text-sm text-slate-500">Detected {fmt(focus.t)}</span></div>
     <p className="text-lg font-semibold text-navy-900">{focus.issue}</p>
     {focus.analysis?.severityReason&&<p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm"><b>Severity rationale:</b> {focus.analysis.severityReason}</p>}
     <p className="text-sm text-slate-600">{focus.explanation}</p>
     {focus.reasons?.length>0&&<div className="rounded-xl border border-teal-100 bg-teal-50/60 p-4"><p className="text-sm font-semibold text-teal-950">Why this was flagged</p><ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-slate-700">{focus.reasons.map((reason,i)=><li key={i}>{reason}</li>)}</ul></div>}
     {focus.patterns?.length>0&&<div className="flex flex-wrap gap-2">{focus.patterns.map(pattern=><Badge key={pattern} tone="sky">{pattern}</Badge>)}</div>}
     <p className="text-sm"><b>Parameters involved:</b> {focus.parameter}</p>
     <div><p className="text-sm font-semibold mb-1">Suggested investigation steps</p><ol className="list-decimal ml-5 text-sm text-slate-600 space-y-1">{focus.steps.map(s=><li key={s}>{s}</li>)}</ol></div>
     <Btn onClick={()=>show(focus.id)}>Open alert</Btn></div>
    <div className="space-y-2"><p className="text-sm font-semibold">Reading vs recent baseline</p>{KEYS.map(k=><div key={k} className="border border-slate-200 rounded-lg p-3 flex justify-between text-sm"><span>{PARAMS[k].label}</span>
     <span>{focus.base[k]!==undefined?<><span className="text-slate-400">{focus.base[k]} →</span> <b>{focus.values[k]}{PARAMS[k].unit}</b></>:<span className="text-slate-400">n/a (older alert)</span>}</span></div>)}
     {focus.analysis?.trendChange&&<div className="space-y-1 border-t border-slate-100 pt-2"><p className="text-xs font-semibold text-slate-600">Recent trend shift (prior 6-reading average → latest 6-reading average)</p>{KEYS.map(k=><p key={k} className="flex justify-between gap-2 text-xs text-slate-500"><span>{PARAMS[k].label}</span><span>{focus.analysis.trendChange[k]>0?'+':''}{focus.analysis.trendChange[k]}{PARAMS[k].unit}</span></p>)}</div>}
     <p className="text-xs text-slate-500">Rule logic: configured limits, previous 12 readings, two adjacent six-reading trends, and cross-parameter patterns. Sensitivity setting: {focus.analysis?.sensitivity ?? 'n/a'}.</p></div></div>}</Card>
  <Card className="overflow-hidden"><div className="p-5 flex flex-wrap gap-2 items-center justify-between"><h2 className="font-semibold text-navy-900">Alert management</h2>
   <div className="flex gap-1">{['All','Critical','Warning','Low'].map(s=><button key={s} onClick={()=>setSev(s)} className={cx('px-3 py-1 rounded-full text-sm border',sev===s?'bg-navy-900 text-white border-navy-900':'border-slate-300 text-slate-600')}>{s}</button>)}</div></div>
   {list.length===0?<Empty text="No alerts match this filter."/>:<div className="overflow-x-auto"><table className="w-full"><thead><tr>{['ID','Detected issue','Type','Severity','Time','Status','Notes'].map(h=><th key={h}>{h}</th>)}</tr></thead>
    <tbody>{list.map(a=><tr key={a.id} onClick={()=>show(a.id)} className="cursor-pointer hover:bg-slate-50"><td className="font-medium">{a.id}</td><td className="min-w-52">{a.issue}</td><td><Badge tone="sky">AI anomaly</Badge></td><td><Badge v={a.severity}/></td><td className="whitespace-nowrap">{fmt(a.t)}</td><td><Badge v={a.status}/></td><td>{a.notes.length}</td></tr>)}</tbody></table></div>}</Card>
  {opened&&<AlertModal alert={opened} onClose={closeAlert}/>}</div>}
