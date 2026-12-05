import {useState} from 'react';import {Droplets,Thermometer,Waves,Zap} from 'lucide-react';
import {useApp} from '../store';import {KEYS,PARAMS,statusOf,worst,fmt} from '../lib/engine';
import {Card,Badge,Btn,Tip,Skeleton,useReady,SimTag,Empty} from '../components/ui';import TrendChart from '../components/TrendChart';
const ICON={ph:Droplets,temp:Thermometer,turb:Waves};
export default function Monitoring(){
 const {readings,settings,simulateReading}=useApp(),ready=useReady(),cfg=settings.ai,[p,setP]=useState('all'),[from,setFrom]=useState(''),[to,setTo]=useState('');
 if(!ready)return <Skeleton/>;
 const last=readings.at(-1),f=from?new Date(from+'T00:00:00').getTime():0,t=to?new Date(to+'T00:00:00').getTime()+864e5:Infinity;
 const rows=readings.filter(r=>r.t>=f&&r.t<t&&(p==='all'||statusOf(p,r[p],cfg)!==undefined)).slice().reverse();
 const cols=p==='all'?KEYS:[p];
 return <div className="space-y-6">
  <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm text-slate-500">Live-style view of simulated ETP outlet readings.</p><SimTag/></div>
   <Btn onClick={simulateReading}><Zap size={16}/>Simulate New Reading</Btn></div>
  <div className="grid md:grid-cols-3 gap-4">{KEYS.map(k=>{const I=ICON[k],[lo,hi]=cfg[k];return <Card key={k} className="p-4">
   <div className="flex items-center justify-between"><div className="flex items-center gap-2 text-sm font-medium"><I size={16}/><Tip text={PARAMS[k].tip}>{PARAMS[k].label}</Tip></div><Badge v={statusOf(k,last[k],cfg)}/></div>
   <p className="text-3xl font-semibold text-navy-900 mt-2">{last[k]}<span className="text-sm font-normal text-slate-500">{PARAMS[k].unit}</span></p>
   <p className="text-xs text-slate-500">Operating range (illustrative setting): {lo}–{hi}{PARAMS[k].unit}</p><p className="text-xs text-slate-400 mb-2">Updated {fmt(last.t)}</p>
   <TrendChart data={readings.slice(-24)} keys={[k]} height={120} legend={false}/></Card>})}</div>
  <Card className="overflow-hidden"><div className="p-5 flex flex-wrap gap-3 items-end justify-between"><h2 className="font-semibold text-navy-900">Historical readings</h2>
   <div className="flex flex-wrap gap-2 items-end"><label className="text-xs text-slate-500">Parameter<select value={p} onChange={e=>setP(e.target.value)}><option value="all">All</option>{KEYS.map(k=><option key={k} value={k}>{PARAMS[k].label}</option>)}</select></label>
    <label className="text-xs text-slate-500">From<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label className="text-xs text-slate-500">To<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label></div></div>
   {rows.length===0?<Empty text="No readings match these filters."/>:<div className="overflow-x-auto max-h-96"><table className="w-full"><thead><tr><th>Time</th>{cols.map(k=><th key={k}>{PARAMS[k].label}</th>)}<th>Status</th><th>Source</th></tr></thead>
    <tbody>{rows.slice(0,60).map(r=><tr key={r.id}><td className="whitespace-nowrap">{fmt(r.t)}</td>{cols.map(k=><td key={k}>{r[k]}{PARAMS[k].unit}</td>)}<td><Badge v={worst(r,cfg)}/></td><td><Badge tone="slate">Simulated</Badge></td></tr>)}</tbody></table></div>}
   <p className="px-5 py-3 text-xs text-slate-500 border-t border-slate-100">Showing latest {Math.min(60,rows.length)} of {rows.length} readings.</p></Card></div>}
