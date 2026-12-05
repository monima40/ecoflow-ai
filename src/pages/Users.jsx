import {useState} from 'react';import {Plus,Pencil} from 'lucide-react';
import {useApp} from '../store';import {ROLES} from '../lib/engine';import {Card,Badge,Btn,Modal,Empty} from '../components/ui';
const DESC={'System Administrator':'Manage users, configure factories, manage sensors and system settings.','ETP Operator':'View water readings, receive AI alerts, acknowledge alerts and add investigation notes.','ETP Supervisor':'Monitor treatment performance, review alerts, assign corrective actions and track resolution.','Factory Manager':'View overall performance, monitor unresolved alerts and view reports.'};
export default function UsersPage(){
 const {users,setUsers,can,role,setRole,toast}=useApp(),[m,setM]=useState(null),[err,setErr]=useState('');
 const save=()=>{const name=m.name.trim(),email=m.email.trim();
  if(!name||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){setErr('Enter a name and a valid email.');return}
  if(users.some(u=>u.id!==m.id&&u.email.trim().toLowerCase()===email.toLowerCase())){setErr('A user with this email already exists.');return}
  const updated={...m,name,email};
  if(m.id)setUsers(users.map(u=>u.id===m.id?updated:u));else setUsers([...users,{...updated,id:Date.now(),active:true}]);toast(m.id?'User updated.':'User added.');setM(null);setErr('')};
 const ok=can('users');
 return <div className="space-y-6">
  {!ok&&<div className="bg-sky-50 text-sky-800 text-sm rounded-xl p-4">You are viewing as <b>{role}</b>, so user changes are read-only. <button className="underline" onClick={()=>setRole('System Administrator')}>Switch to System Administrator</button> to edit.</div>}
  <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">{ROLES.map(r=><Card key={r} className="p-4"><p className="font-semibold text-navy-900 text-sm">{r}</p><p className="text-xs text-slate-500 mt-1">{DESC[r]}</p></Card>)}</div>
  <Card className="overflow-hidden"><div className="p-5 flex justify-between items-center"><h2 className="font-semibold text-navy-900">Users</h2><Btn disabled={!ok} onClick={()=>{setErr('');setM({name:'',email:'',role:ROLES[1],active:true})}}><Plus size={16}/>Add user</Btn></div>
   {users.length===0?<Empty text="No users yet."/>:<div className="overflow-x-auto"><table className="w-full"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th></th></tr></thead>
    <tbody>{users.map(u=><tr key={u.id}><td className="font-medium">{u.name}</td><td>{u.email}</td><td>{u.role}</td><td><Badge tone={u.active?'emerald':'slate'}>{u.active?'Active':'Inactive'}</Badge></td>
     <td className="flex gap-2"><Btn v="secondary" className="!py-1" disabled={!ok} onClick={()=>{setErr('');setM(u)}}><Pencil size={14}/>Edit</Btn>
      <Btn v="secondary" className="!py-1" disabled={!ok} onClick={()=>{setUsers(users.map(x=>x.id===u.id?{...x,active:!x.active}:x));toast(u.name+(u.active?' deactivated.':' activated.'))}}>{u.active?'Deactivate':'Activate'}</Btn></td></tr>)}</tbody></table></div>}</Card>
  {m&&<Modal title={m.id?'Edit user':'Add user'} onClose={()=>setM(null)}><div className="space-y-3">
   <label className="block text-sm">Full name<input value={m.name} onChange={e=>setM({...m,name:e.target.value})}/></label>
   <label className="block text-sm">Email<input value={m.email} onChange={e=>setM({...m,email:e.target.value})}/></label>
   <label className="block text-sm">Role<select value={m.role} onChange={e=>setM({...m,role:e.target.value})}>{ROLES.map(r=><option key={r}>{r}</option>)}</select></label>
   <p className="text-xs text-slate-500">{DESC[m.role]}</p>{err&&<p className="text-sm text-red-600">{err}</p>}
   <div className="flex justify-end gap-2"><Btn v="secondary" onClick={()=>setM(null)}>Cancel</Btn><Btn onClick={save}>Save</Btn></div></div></Modal>}</div>}
