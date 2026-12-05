export const KEYS=['ph','temp','turb'];
export const PARAMS={
 ph:{label:'pH',unit:'',color:'#0d9488',dec:2,tip:'pH shows how acidic or alkaline the water is. 7 is neutral.'},
 temp:{label:'Temperature',unit:'°C',color:'#f97316',dec:1,tip:'Water temperature at the sensor.'},
 turb:{label:'Turbidity',unit:' NTU',color:'#6366f1',dec:1,tip:'NTU measures how cloudy the water looks. Higher means cloudier.'}};
export const DEFAULT_AI={ph:[6.5,8.5],temp:[20,35],turb:[0,25],sensitivity:50};
export const STEPS=['Verify sensor readings.','Inspect the treatment process.','Check chemical dosing records.','Escalate to the ETP supervisor if the abnormality persists.'];
const rnd=(a,b)=>a+Math.random()*(b-a), r=(v,d)=>+v.toFixed(d);
export const fmt=t=>new Date(t).toLocaleString('en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});
export const normalReading=(t,i=0)=>({t,ph:r(7.1+Math.sin(i/6)*.2+rnd(-.12,.12),2),temp:r(29+Math.sin(i/12)*1.5+rnd(-.3,.3),1),turb:r(12+rnd(-2.5,2.5),1)});
export const abnormalReading=t=>({t,ph:r(4.8+rnd(-.1,.1),2),temp:r(33.5+rnd(-.4,.4),1),turb:r(38+rnd(-1.5,1.5),1),abn:true});
export function seedReadings(){const n=Date.now(),o=[];for(let i=2159;i>=0;i--)o.push({id:'R'+(2160-i),sim:true,...normalReading(n-i*36e5,i)});return o}
export function statusOf(k,v,c){const [lo,hi]=c[k];if(v>=lo&&v<=hi)return 'Normal';const d=v<lo?lo-v:v-hi;return d>(hi-lo)*.25?'Critical':'Warning'}
export function worst(x,c){const s=KEYS.map(k=>statusOf(k,x[k],c));return s.includes('Critical')?'Critical':s.includes('Warning')?'Warning':'Normal'}
const mean=(a,k)=>a.reduce((s,x)=>s+x[k],0)/a.length;
const average=(a,k)=>a.length?mean(a,k):null;
const metricText=(k,v)=>Number(v).toFixed(PARAMS[k].dec)+(PARAMS[k].unit?' '+PARAMS[k].unit.trim():'');
/* Transparent simulated rules combine configured limits, recent-baseline shifts,
   short trends, and cross-parameter relationships. This is not a trained model. */
export function detect(readings,c){
 const cur=readings.at(-1),previous=readings.slice(-13,-1);
 if(!cur||previous.length<12||KEYS.some(k=>!Number.isFinite(cur[k])||previous.some(x=>!Number.isFinite(x[k]))))return null;
 const sensitivity=Number.isFinite(c.sensitivity)?Math.min(90,Math.max(10,c.sensitivity)):50;
 const multiplier=1.35-sensitivity/100,older=previous.slice(0,6),recent=previous.slice(-6);
 const base={},recentMean={},delta={},statuses={},reasons=[],parameters=new Set(),patterns=[];
 const addReason=(keys,message)=>{keys.forEach(k=>parameters.add(k));reasons.push(message)};
 KEYS.forEach(k=>{
  base[k]=average(previous,k);recentMean[k]=average(recent,k);delta[k]=recentMean[k]-average(older,k);statuses[k]=statusOf(k,cur[k],c);
  const [lo,hi]=c[k],span=hi-lo,shift=cur[k]-base[k];
  if(statuses[k]!=='Normal')addReason([k],`${PARAMS[k].label} is ${statuses[k].toLowerCase()} at ${metricText(k,cur[k])}; configured range is ${metricText(k,lo)}–${metricText(k,hi)}.`);
  const threshold={ph:Math.max(.55,span*.12),temp:Math.max(1.8,span*.14),turb:Math.max(4,span*.2)}[k]*multiplier;
  const baselineShift=k==='ph'?-shift:k==='temp'?Math.abs(shift):shift;
  if(statuses[k]==='Normal'&&baselineShift>threshold)addReason([k],`${PARAMS[k].label} ${shift<0?'fell':'rose'} ${Math.abs(shift).toFixed(PARAMS[k].dec)} ${k==='ph'?'pH unit(s)':PARAMS[k].unit.trim()} from the previous 12-reading average (${metricText(k,base[k])} → ${metricText(k,cur[k])}).`);
  const trendDelta=k==='ph'?-delta[k]:delta[k];
  const trendThreshold={ph:.32,temp:1.25,turb:3}[k]*multiplier;
  if(trendDelta>trendThreshold)addReason([k],`${PARAMS[k].label} showed a sustained ${k==='ph'?'downward':'upward'} trend: the latest six-reading average is ${metricText(k,recentMean[k])}, versus ${metricText(k,average(older,k))} for the six before it.`);
 });
 const fallingPh=-delta.ph,risingTurb=delta.turb,risingTemp=delta.temp;
 const currentPhDrop=base.ph-cur.ph,currentTurbRise=cur.turb-base.turb,currentTempRise=cur.temp-base.temp;
 const phTurbTrend=fallingPh>.18*multiplier&&risingTurb>1.5*multiplier;
 const phTurbCurrent=currentPhDrop>.22*multiplier&&currentTurbRise>1.5*multiplier;
 if(phTurbTrend||phTurbCurrent){
  patterns.push('pH is trending downward while turbidity is trending upward.');
  addReason(['ph','turb'],phTurbTrend?'Combined pattern: pH is falling while turbidity is rising across the recent trend windows. This multi-parameter combination can indicate a change in treatment conditions and warrants process checks.':`Combined pattern: pH fell ${currentPhDrop.toFixed(2)} from its recent average while turbidity rose ${currentTurbRise.toFixed(1)} NTU. The simultaneous changes warrant process checks.`);
 }
 const tempTurbTrend=risingTemp>.8*multiplier&&risingTurb>1.5*multiplier;
 const tempTurbCurrent=currentTempRise>.8*multiplier&&currentTurbRise>1.5*multiplier;
 if(tempTurbTrend||tempTurbCurrent){
  patterns.push('Temperature and turbidity are trending upward together.');
  addReason(['temp','turb'],tempTurbTrend?'Combined pattern: temperature and turbidity are rising together across the recent trend windows, which differs from an isolated change in either parameter.':`Combined pattern: temperature rose ${currentTempRise.toFixed(1)} °C and turbidity rose ${currentTurbRise.toFixed(1)} NTU from their recent averages.`);
 }
 const phTempTrend=fallingPh>.22*multiplier&&risingTemp>.8*multiplier;
 const phTempCurrent=currentPhDrop>.22*multiplier&&currentTempRise>.8*multiplier;
 if(phTempTrend||phTempCurrent){
  patterns.push('pH is trending downward as temperature rises.');
  addReason(['ph','temp'],phTempTrend?'Combined pattern: pH is falling while temperature is rising across recent readings.':`Combined pattern: pH fell ${currentPhDrop.toFixed(2)} from its recent average while temperature rose ${currentTempRise.toFixed(1)} °C.`);
 }
 const limitBreaches=KEYS.filter(k=>statuses[k]==='Critical').length;
 if(!reasons.length)return null;
 const flagged=[...parameters],hasCombination=patterns.length>0;
 const severity=limitBreaches>0?'Critical':hasCombination||flagged.length>1?'Warning':'Low';
 const issue=hasCombination?'Combined wastewater-parameter pattern detected':'Unusual '+flagged.map(k=>PARAMS[k].label).join(' and ')+' reading pattern';
 const explanation=`${reasons.join(' ')} The rules compared the latest reading with configured ranges, a 12-reading baseline, and two consecutive six-reading trend windows. These signals are investigation prompts, not proof of a cause or a compliance violation.`;
 const change={};KEYS.forEach(k=>change[k]=r(delta[k],PARAMS[k].dec));
 return {t:cur.t,readingId:cur.id||null,params:flagged,parameter:flagged.map(k=>PARAMS[k].label).join(' + '),severity,issue,
  explanation,reasons,patterns,steps:STEPS,confidence:Math.min(94,58+flagged.length*9+(hasCombination?10:0)+(limitBreaches?12:0)),
  status:'Open',notes:[],source:'Simulated rule-based analysis',auto:true,
  values:{ph:cur.ph,temp:cur.temp,turb:cur.turb},base:{ph:r(base.ph,2),temp:r(base.temp,1),turb:r(base.turb,1)},
  analysis:{method:'Configured limits + 12-reading baseline + paired six-reading trend windows',sensitivity,trendChange:change,
   trendWindows:{previous:6,recent:6},severityReason:limitBreaches?`${limitBreaches} parameter(s) crossed the configured critical range.`:hasCombination?'A cross-parameter combination or sustained trend was detected.':'A single-parameter deviation from the recent baseline was detected.'}};
 }
export const seedAlerts=()=>{const n=Date.now(),H=36e5;
 const mk=(id,h,p,issue,severity,status,confidence,notes=[])=>({id,t:n-h*H,params:[p],parameter:PARAMS[p].label,issue,severity,status,confidence,source:'AI anomaly',
  explanation:'The reading moved away from the recent baseline. This is an investigation prompt, not a diagnosis. Please verify the sensor and inspect the process.',steps:STEPS,notes,values:{},base:{}});
 return [mk('AL-1005',3,'turb','Turbidity higher than recent baseline','Warning','Open',72),
  mk('AL-1004',20,'temp','Temperature drifting above baseline','Low','Acknowledged',64,[{t:n-18*H,by:'Rahim Uddin',text:'Cooling line checked, continuing to monitor.'}]),
  mk('AL-1003',72,'ph','pH dipped below configured range','Warning','Resolved',78,[{t:n-70*H,by:'Rahim Uddin',text:'Dosing pump recalibrated.'}]),
  mk('AL-1002',150,'turb','Sudden turbidity spike','Warning','Resolved',69),
  mk('AL-1001',300,'ph','pH and turbidity pattern change','Critical','Resolved',88)]};
export const ROLES=['System Administrator','ETP Operator','ETP Supervisor','Factory Manager'];
export const seedUsers=()=>[
 {id:1,name:'Tanvir Ahmed',email:'tanvir@greentex.com.bd',role:'System Administrator',active:true},
 {id:2,name:'Rahim Uddin',email:'rahim@greentex.com.bd',role:'ETP Operator',active:true},
 {id:3,name:'Nusrat Jahan',email:'nusrat@greentex.com.bd',role:'ETP Supervisor',active:true},
 {id:4,name:'Kamal Hossain',email:'kamal@greentex.com.bd',role:'Factory Manager',active:true},
 {id:5,name:'Sabbir Khan',email:'sabbir@greentex.com.bd',role:'ETP Operator',active:false}];
export const DEFAULT_SETTINGS={factory:{name:'GreenTex Garments Ltd.',location:'Ashulia, Savar, Dhaka',type:'Textile & garment dyeing'},
 sensors:{inlet:true,process:true,outlet:true},notif:{dashboard:true,email:true,sms:false},profile:{name:'Rahim Uddin',email:'rahim@greentex.com.bd'},ai:DEFAULT_AI};
export function download(name,rows){const e=v=>'"'+String(v).replace(/"/g,'""')+'"',csv=rows.map(x=>x.map(e).join(',')).join('\n');
 const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');
 a.href=url;a.download=name;a.hidden=true;document.body.appendChild(a);a.click();a.remove();
 window.setTimeout(()=>URL.revokeObjectURL(url),1000)}
