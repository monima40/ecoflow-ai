import {useState} from 'react';import {Info} from 'lucide-react';
import {Modal,Badge,Btn} from './ui';import {useApp} from '../store';import {fmt,PARAMS,KEYS} from '../lib/engine';
import Investigation from './Investigation';

export default function AlertModal(props) {
  return props.incident ? <Investigation {...props} /> : <DemoAlert {...props} />;
}

function DemoAlert({alert:a,onClose}){
 const {updateAlert,can,user,toast}=useApp();const [note,setNote]=useState('');
 const addNote=()=>{if(!note.trim())return;updateAlert(a.id,x=>({notes:[...x.notes,{t:Date.now(),by:user.name,text:note.trim()}]}));setNote('');toast('Investigation note added.')};
 const set=(status,msg)=>{updateAlert(a.id,{status,[status.toLowerCase()+'By']:user.name});toast(a.id+' '+msg)};
 return <Modal title={a.id+' · '+a.issue} onClose={onClose}>
  <div className="flex flex-wrap gap-2 mb-3"><Badge v={a.severity}/><Badge v={a.status}/><span className="text-xs text-slate-500 self-center">{fmt(a.t)}</span></div>
  <div className="flex gap-2 text-xs bg-sky-50 text-sky-800 rounded-lg p-3 mb-4"><Info size={16} className="shrink-0"/><p><b>AI anomaly alert — not a confirmed compliance violation.</b> It is an early prompt to investigate. Only verified lab or regulator results can confirm a violation.</p></div>
  {a.values?.ph!==undefined&&<div className="grid grid-cols-3 gap-2 mb-4">{KEYS.map(k=><div key={k} className="border border-slate-200 rounded-lg p-2 text-center"><p className="text-xs text-slate-500">{PARAMS[k].label}</p>
   <p className="font-semibold text-navy-900">{a.values[k]}{PARAMS[k].unit}</p><p className="text-xs text-slate-400">baseline {a.base[k]}</p></div>)}</div>}
  {a.analysis?.severityReason&&<p className="mb-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm"><b>Severity rationale:</b> {a.analysis.severityReason}</p>}
  <h4 className="text-sm font-semibold mb-1">Why this was flagged</h4>
  {a.reasons?.length?<ul className="mb-3 list-disc space-y-1 pl-5 text-sm text-slate-600">{a.reasons.map((reason,i)=><li key={i}>{reason}</li>)}</ul>:<p className="text-sm text-slate-600 mb-1">{a.explanation}</p>}
  {a.patterns?.length>0&&<div className="mb-3 flex flex-wrap gap-2">{a.patterns.map(pattern=><span key={pattern} className="rounded-full bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-800">{pattern}</span>)}</div>}
  {a.reasons?.length>0&&<p className="mb-2 text-sm text-slate-600">{a.explanation}</p>}
  <p className="text-xs text-slate-400 mb-4">Illustrative rule signal: {a.confidence}% (a demo score, not a model probability or accuracy).</p>
  {a.analysis?.method&&<p className="mb-4 text-xs text-slate-500">Simulated rule logic: {a.analysis.method}. Sensitivity: {a.analysis.sensitivity}%.</p>}
  <h4 className="text-sm font-semibold mb-1">Suggested investigation steps</h4>
  <ol className="list-decimal ml-5 text-sm text-slate-600 space-y-1 mb-4">{a.steps.map(s=><li key={s}>{s}</li>)}</ol>
  <h4 className="text-sm font-semibold mb-2">Investigation notes</h4>
  {a.notes.length===0?<p className="text-sm text-slate-400 mb-2">No notes yet.</p>:<ul className="space-y-2 mb-2">{a.notes.map((n,i)=><li key={i} className="text-sm bg-slate-50 rounded-lg p-2"><span className="text-xs text-slate-500">{n.by} · {fmt(n.t)}</span><br/>{n.text}</li>)}</ul>}
  <div className="flex gap-2 mb-5"><input value={note} onChange={e=>setNote(e.target.value)} placeholder="Add a note…" disabled={!can('note')}/><Btn v="secondary" onClick={addNote} disabled={!can('note')||!note.trim()}>Add</Btn></div>
  <div className="flex flex-wrap gap-2 justify-end">
   {a.status==='Open'&&<Btn onClick={()=>set('Acknowledged','acknowledged.')} disabled={!can('ack')} title={can('ack')?'':'Your role cannot acknowledge alerts'}>Acknowledge</Btn>}
   {a.status!=='Resolved'&&<Btn v="secondary" onClick={()=>set('Resolved','marked as resolved.')} disabled={!can('resolve')} title={can('resolve')?'':'Resolving needs Supervisor or Admin role'}>Mark resolved</Btn>}
  </div></Modal>}
