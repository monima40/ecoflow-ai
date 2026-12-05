import {useState} from 'react';import {useApp} from '../store';import {Card,Btn,Tip} from '../components/ui';import {DEFAULT_SETTINGS,KEYS,PARAMS} from '../lib/engine';
const Sec=({t,children})=><Card className="p-5"><h2 className="font-semibold text-navy-900 mb-3">{t}</h2><div className="space-y-3">{children}</div></Card>;
const Chk=({l,v,on})=><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={v} onChange={e=>on(e.target.checked)}/>{l}</label>;
export default function SettingsPage(){
 const {settings,setSettings,can,toast,resetDemo}=useApp(),[d,setD]=useState(()=>JSON.parse(JSON.stringify(settings))),ok=can('settings');
 const up=(g,k,v)=>setD(x=>({...x,[g]:{...x[g],[k]:v}})),rng=(k,i,v)=>setD(x=>{const r=[...x.ai[k]];r[i]=v===''?NaN:+v;return {...x,ai:{...x.ai,[k]:r}}});
 const save=()=>{if(KEYS.some(k=>!d.ai[k].every(Number.isFinite)||d.ai[k][0]>=d.ai[k][1])||!Number.isFinite(d.ai.sensitivity)||d.ai.sensitivity<10||d.ai.sensitivity>90){toast('Enter valid minimum/maximum ranges and sensitivity settings.','warn');return}setSettings(d);toast('Settings saved.')};
 return <div className="space-y-6">
  {!ok&&<div className="bg-sky-50 text-sky-800 text-sm rounded-xl p-4">Your role has read-only access to settings.</div>}
  <fieldset disabled={!ok} className="grid lg:grid-cols-2 gap-6">
   <Sec t="Factory information">{[['name','Factory name'],['location','Location'],['type','Industry type']].map(([k,l])=><label key={k} className="block text-sm">{l}<input value={d.factory[k]} onChange={e=>up('factory',k,e.target.value)}/></label>)}</Sec>
   <Sec t="Sensor configuration"><p className="text-xs text-slate-500">Sensors are simulated in this prototype.</p><Chk l="Inlet sensor" v={d.sensors.inlet} on={v=>up('sensors','inlet',v)}/><Chk l="Treatment process sensor" v={d.sensors.process} on={v=>up('sensors','process',v)}/><Chk l="Outlet sensor" v={d.sensors.outlet} on={v=>up('sensors','outlet',v)}/></Sec>
   <Sec t="Notification preferences"><Chk l="In-app notifications" v={d.notif.dashboard} on={v=>up('notif','dashboard',v)}/><Chk l="Email alerts" v={d.notif.email} on={v=>up('notif','email',v)}/><Chk l="SMS alerts" v={d.notif.sms} on={v=>up('notif','sms',v)}/><p className="text-xs text-slate-500">Email and SMS are not sent in this prototype.</p></Sec>
   <Sec t="User profile">{[['name','Name'],['email','Email']].map(([k,l])=><label key={k} className="block text-sm">{l}<input value={d.profile[k]} onChange={e=>up('profile',k,e.target.value)}/></label>)}</Sec>
   <div className="lg:col-span-2"><Sec t="AI monitoring configuration"><p className="text-xs text-slate-500">Operating ranges are illustrative settings, not regulatory standards.</p>
    <div className="grid sm:grid-cols-3 gap-4">{KEYS.map(k=><div key={k}><p className="text-sm font-medium mb-1"><Tip text={PARAMS[k].tip}>{PARAMS[k].label}</Tip>{PARAMS[k].unit}</p><div className="flex gap-2"><input type="number" step="0.1" value={d.ai[k][0]} onChange={e=>rng(k,0,e.target.value)}/><input type="number" step="0.1" value={d.ai[k][1]} onChange={e=>rng(k,1,e.target.value)}/></div></div>)}</div>
    <label className="block text-sm">Detection sensitivity: {d.ai.sensitivity}%<input type="range" min="10" max="90" className="w-full" value={d.ai.sensitivity} onChange={e=>up('ai','sensitivity',+e.target.value)}/></label></Sec></div>
  </fieldset>
  <div className="flex flex-wrap gap-2"><Btn onClick={save} disabled={!ok}>Save settings</Btn><Btn v="secondary" disabled={!ok} onClick={()=>{resetDemo();setD(JSON.parse(JSON.stringify(DEFAULT_SETTINGS)))}}>Reset demo data</Btn></div></div>}
