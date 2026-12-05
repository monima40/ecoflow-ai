import {createContext,useContext,useEffect,useState,useCallback} from 'react';
import {seedReadings,seedAlerts,seedUsers,DEFAULT_SETTINGS,detect,normalReading,abnormalReading} from './lib/engine';
const Ctx=createContext();export const useApp=()=>useContext(Ctx);
function usePersist(k,d){const [v,s]=useState(()=>{try{const x=localStorage.getItem('eg_'+k);return x?JSON.parse(x):d()}catch{return d()}});
 useEffect(()=>{try{localStorage.setItem('eg_'+k,JSON.stringify(v))}catch{}},[v]);return [v,s]}
const A='System Administrator',O='ETP Operator',S='ETP Supervisor';
export function AppProvider({children}){
 const [readings,setReadings]=usePersist('readings',seedReadings),[alerts,setAlerts]=usePersist('alerts',seedAlerts),
  [users,setUsers]=usePersist('users',seedUsers),[settings,setSettings]=usePersist('settings',()=>DEFAULT_SETTINGS),
  [role,setRole]=usePersist('role',()=>O),[toasts,setToasts]=useState([]);
 const toast=useCallback((msg,type='ok')=>{const id=Math.random();setToasts(t=>[...t,{id,msg,type}]);setTimeout(()=>setToasts(t=>t.filter(x=>x.id!==id)),3800)},[]);
 const user=users.find(u=>u.role===role&&u.active)||{name:'Demo User',role};
 const can=a=>({users:[A],ack:[A,O,S],note:[A,O,S],resolve:[A,S],settings:[A,S]}[a]||[]).includes(role);
 const updateAlert=(id,p)=>setAlerts(l=>l.map(x=>x.id===id?{...x,...(typeof p==='function'?p(x):p)}:x));
 const saveDetection=f=>{
  const existing=alerts.find(a=>a.auto&&a.readingId&&a.readingId===f.readingId);
  if(existing){toast('The latest reading already has an AI alert.','warn');return existing.id}
  const latestId=alerts.reduce((max,a)=>Math.max(max,Number.parseInt(String(a.id).replace(/^AL-/,''),10)||0),1000);
  const id='AL-'+(latestId+1);setAlerts([{...f,id},...alerts]);
  toast(id+': simulated multi-parameter anomaly detected','crit');return id};
 const runAnalysis=()=>{
  const f=detect(readings,settings.ai);
  if(!f){toast('Analysis complete: no unusual combination or trend in the latest reading.');return null}
  return saveDetection(f)};
 const simulateReading=()=>{
  const now=Date.now(),bad=!readings.at(-1).abn;
  const x={id:'R'+now,sim:true,...(bad?abnormalReading(now):normalReading(now,readings.length))};
  const next=[...readings,x].slice(-2400);setReadings(next);
  const f=bad?detect(next,settings.ai):null;
  if(!f){toast(bad?'Reading recorded.':'Recovery reading recorded (simulated).');return}
  saveDetection(f)};
 const resetDemo=()=>{setReadings(seedReadings());setAlerts(seedAlerts());setUsers(seedUsers());setSettings(DEFAULT_SETTINGS);setRole(O);toast('Demo data reset.')};
 return <Ctx.Provider value={{readings,alerts,users,setUsers,settings,setSettings,role,setRole,user,can,toast,toasts,updateAlert,simulateReading,runAnalysis,resetDemo}}>{children}</Ctx.Provider>}
