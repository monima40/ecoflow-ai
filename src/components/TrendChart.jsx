import {ResponsiveContainer,LineChart,Line,XAxis,YAxis,Tooltip,CartesianGrid,Legend} from 'recharts';
import {KEYS,PARAMS,fmt} from '../lib/engine';
export default function TrendChart({data,keys=KEYS,height=280,legend=true}){
 const d=data.map(x=>({...x,label:x.label??fmt(x.t)}));
 return <ResponsiveContainer width="100%" height={height}><LineChart data={d} margin={{left:4,right:keys.length>1?48+((keys.length-2)*38):12,top:12,bottom:4}}>
  <CartesianGrid stroke="#e9eef2" strokeDasharray="3 5" vertical={false}/><XAxis dataKey="label" tick={{fontSize:11,fill:'#64748b'}} minTickGap={50} tickLine={false} axisLine={{stroke:'#dbe3e8'}}/>
  {keys.map((k,i)=><YAxis key={k} yAxisId={k} orientation={i===0?'left':'right'} width={38} offset={i>1?(i-1)*38:0} tick={{fontSize:10,fill:PARAMS[k].color}} tickLine={false} axisLine={false} domain={['auto','auto']} tickCount={5}/>)}
  <Tooltip contentStyle={{borderRadius:12,border:'1px solid #e2e8f0',fontSize:12,boxShadow:'0 12px 30px rgba(15, 23, 42, .12)'}} labelStyle={{color:'#334155',fontWeight:600,marginBottom:4}}/>
  {legend&&<Legend wrapperStyle={{fontSize:11,paddingTop:8}} iconType="circle" iconSize={8}/>}
  {keys.map(k=><Line key={k} yAxisId={k} dataKey={k} name={PARAMS[k].label+(PARAMS[k].unit?' ('+PARAMS[k].unit.trim()+')':'')} stroke={PARAMS[k].color} dot={false} activeDot={{r:4,strokeWidth:0}} strokeWidth={2} type="monotone" isAnimationActive={false}/>)}
 </LineChart></ResponsiveContainer>}
