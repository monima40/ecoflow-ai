import {useState,useMemo} from 'react';import {Download} from 'lucide-react';
import {BarChart,Bar,XAxis,YAxis,Tooltip,ResponsiveContainer,CartesianGrid} from 'recharts';
import {useApp} from '../store';import {KEYS,PARAMS,statusOf,worst,fmt,download} from '../lib/engine';
import {Card,Badge,Btn,Skeleton,useReady,Empty,SimTag,cx} from '../components/ui';import TrendChart from '../components/TrendChart';
const day=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const keyOf=(t,per)=>{const d=new Date(t);if(per==='monthly')return day(d).slice(0,7);if(per==='weekly'){const x=new Date(d);x.setDate(x.getDate()-((x.getDay()+6)%7));return 'Wk '+day(x)}return day(d)};
import { StageSelect } from '../components/StageFlow';
import AlertSummary from '../components/AlertSummary';
export default function Reports(){
 const {readings:allReadings,readingsLoading,readingsError,fetchReadings,backendAlerts:alerts,settings}=useApp(),ready=useReady(),cfg=settings.ai,[per,setPer]=useState('daily'),
  [from,setFrom]=useState(day(new Date(Date.now()-30*864e5))),[to,setTo]=useState(day(new Date()));
 const [stage,setStage]=useState('unspecified');
 const readings=useMemo(()=>allReadings.filter(r=>r.stage===stage),[stage,allReadings]);
 const f=new Date(from+'T00:00:00').getTime(),t=new Date(to+'T00:00:00').getTime()+864e5;
 const buckets=useMemo(()=>{const m={};readings.filter(r=>r.t>=f&&r.t<t).forEach(r=>{const k=keyOf(r.t,per);(m[k]=m[k]||{label:k,n:0,ph:0,temp:0,turb:0,out:0});const b=m[k];b.n++;KEYS.forEach(q=>b[q]+=r[q]);if(worst(r,cfg)!=='Normal')b.out++});
  return Object.values(m).map(b=>({...b,ph:+(b.ph/b.n).toFixed(2),temp:+(b.temp/b.n).toFixed(1),turb:+(b.turb/b.n).toFixed(1)}))},[readings,per,from,to,cfg]);
 if(!ready)return <Skeleton/>;
 if(readingsLoading && readings.length===0) return <Card className="p-5"><p className="text-sm text-slate-500">Loading readings from the server...</p></Card>;
 if(readingsError && readings.length===0) return <Card className="p-5"><p className="text-sm text-red-700">{readingsError}</p><Btn v="secondary" className="mt-3" onClick={fetchReadings}>Try again</Btn></Card>;
 const al=alerts.filter(a=>a.stage===stage&&a.t>=f&&a.t<t),stat=['Critical','Warning','Normal'].map(s=>({s,n:al.filter(a=>a.severity===s).length}));
 const exportCsv=()=>download('ecoflow-ai-'+per+'-report.csv',[['FACTORY READINGS - not verified compliance results',stage],['Period','Readings','Avg pH','Avg temp C','Avg turbidity NTU','Readings outside configured range'],...buckets.map(b=>[b.label,b.n,b.ph,b.temp,b.turb,b.out]),[],['Alert ID','Time','Parameter','Severity','Investigation status'],...al.map(a=>[a.id,fmt(a.t),a.parameter,a.severity,a.status])]);
 return <div className="space-y-6">
  <AlertSummary />
  <StageSelect value={stage} onChange={setStage}/>
  <Card className="p-4 flex flex-wrap items-end gap-3 justify-between"><div className="flex flex-wrap gap-3 items-end">
   <div className="flex rounded-lg border border-slate-300 overflow-hidden">{['daily','weekly','monthly'].map(p=><button key={p} onClick={()=>setPer(p)} className={cx('px-4 py-2 text-sm capitalize',per===p?'bg-navy-900 text-white':'bg-white')}>{p}</button>)}</div>
   <label className="text-xs text-slate-500">From<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label className="text-xs text-slate-500">To<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label></div>
   <div className="flex gap-2 items-center"><Btn onClick={exportCsv} disabled={!buckets.length}><Download size={16}/>Download Report</Btn></div></Card>
  <p className="text-xs text-slate-500">Selected stage within the latest 500 factory readings and 100 backend alerts, including simulated inputs. They are not verified compliance results.</p>
  <Card className="p-5"><h2 className="font-semibold text-navy-900 mb-2 capitalize">{per} monitoring report: average trends</h2>{buckets.length?<TrendChart data={buckets}/>:<Empty text="No readings in this date range."/>}</Card>
  <div className="grid lg:grid-cols-3 gap-6">
   <Card className="p-5"><h2 className="font-semibold text-navy-900 mb-2">Backend alerts by severity</h2>
    <div style={{height:180}}><ResponsiveContainer><BarChart data={stat}><CartesianGrid stroke="#eef2f6" vertical={false}/><XAxis dataKey="s" tick={{fontSize:12}}/><YAxis allowDecimals={false} width={28} tick={{fontSize:12}}/><Tooltip/><Bar dataKey="n" name="Alerts" fill="#0d9488" radius={[6,6,0,0]}/></BarChart></ResponsiveContainer></div>
    <p className="text-sm text-slate-600 mt-2">{al.length} alerts in this period from the latest 100.</p></Card>
   <Card className="lg:col-span-2 overflow-hidden"><div className="p-5 pb-3"><h2 className="font-semibold text-navy-900">Risk and anomaly alerts</h2></div>
    {al.length===0?<Empty text="No alerts in this period."/>:<div className="overflow-x-auto"><table className="w-full"><thead><tr><th>ID</th><th>Time</th><th>Issue</th><th>Severity</th><th>Investigation</th></tr></thead><tbody>{al.map(a=><tr key={a.id}><td>{a.id}</td><td className="whitespace-nowrap">{fmt(a.t)}</td><td>{a.issue}</td><td><Badge v={a.severity}/></td><td><Badge v={a.status}/></td></tr>)}</tbody></table></div>}</Card></div>
  <Card className="overflow-hidden"><div className="p-5 pb-3"><h2 className="font-semibold text-navy-900 capitalize">{per} summary table</h2></div>
   <div className="overflow-x-auto max-h-80"><table className="w-full"><thead><tr><th>Period</th><th>Readings</th>{KEYS.map(k=><th key={k}>Avg {PARAMS[k].label}</th>)}<th>Outside range</th></tr></thead>
    <tbody>{buckets.slice().reverse().map(b=><tr key={b.label}><td>{b.label}</td><td>{b.n}</td>{KEYS.map(k=><td key={k}>{b[k]}</td>)}<td>{b.out}</td></tr>)}</tbody></table></div></Card></div>}
