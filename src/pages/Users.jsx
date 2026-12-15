
import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, ShieldCheck } from 'lucide-react';

import { useAuth } from '../auth/AuthContext';
import { useApp } from '../store';
import API from '../lib/api';
import { ROLES } from '../lib/engine';
import { Card, Badge, Btn, Modal, Empty } from '../components/ui';

const DESC = {
  'System Administrator': 'Manage users, factories, sensors and system settings.',
  'ETP Operator': 'Record water readings, observations and acknowledge alerts.',
  'ETP Supervisor': 'Review treatment performance, alerts and corrective actions.',
  'Factory Manager': 'Monitor factory performance, unresolved alerts and reports.',
};

const EMPLOYEE_ROLES = ROLES.filter(
  role => role !== 'System Administrator'
);

export default function UsersPage() {
  const { user, session } = useAuth();
  const { toast } = useApp();

  const [users, setUsers] = useState([]);
  const [modal, setModal] = useState(null);
  const [error, setError] = useState('');
  const [pageError, setPageError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const isAdmin = user?.role === 'System Administrator';

  const loadUsers = useCallback(async () => {
    if (!session?.token || !isAdmin) {
      setLoading(false);
      return;
    }

    try {
      setPageError('');

      const response = await API.get('/admin/users', {
        headers: {
          Authorization: `Bearer ${session.token}`,
        },
      });

      setUsers(response.data.employees || []);
    } catch (err) {
      setPageError(
        err.response?.data?.message || 'Unable to load employees.'
      );
    } finally {
      setLoading(false);
    }
  }, [session?.token, isAdmin]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const openAddModal = () => {
    setError('');
    setModal({
      name: '',
      email: '',
      password: '',
      role: 'ETP Operator',
      isEdit: false,
    });
  };

  const openEditModal = employee => {
    setError('');
    setModal({
      ...employee,
      password: '',
      isEdit: true,
    });
  };

  const saveUser = async event => {
    event.preventDefault();
    setError('');

    const name = modal.name.trim();
    const email = modal.email.trim().toLowerCase();
    const password = modal.password;

    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Enter a name and a valid email address.');
      return;
    }

    if (!EMPLOYEE_ROLES.includes(modal.role)) {
      setError('Please select a valid employee role.');
      return;
    }

    if (!modal.isEdit && (!password || password.length < 12)) {
      setError('Password must contain at least 12 characters.');
      return;
    }

    if (password && password.length < 12) {
      setError('Password must contain at least 12 characters.');
      return;
    }

    const payload = { name, email, role: modal.role };

    if (password) {
      payload.password = password;
    }

    try {
      setSaving(true);

      if (modal.isEdit) {
        await API.patch(
          `/admin/users/${modal._id}`,
          payload,
          {
            headers: {
              Authorization: `Bearer ${session.token}`,
            },
          }
        );

        toast('Employee updated successfully.');
      } else {
        await API.post('/admin/users', payload, {
          headers: {
            Authorization: `Bearer ${session.token}`,
          },
        });

        toast('Employee created successfully.');
      }

      setModal(null);
      await loadUsers();
    } catch (err) {
      setError(
        err.response?.data?.message || 'Unable to save employee.'
      );
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async employee => {
    try {
      await API.patch(
        `/admin/users/${employee._id}/status`,
        { isActive: !employee.isActive },
        {
          headers: {
            Authorization: `Bearer ${session.token}`,
          },
        }
      );

      toast(
        employee.name +
          (employee.isActive ? ' deactivated.' : ' activated.')
      );

      await loadUsers();
    } catch (err) {
      setPageError(
        err.response?.data?.message || 'Unable to update employee status.'
      );
    }
  };

  const deleteUser = async employee => {
    const confirmed = window.confirm(
      `Are you sure you want to permanently delete ${employee.name}? This action cannot be undone.`
    );

    if (!confirmed) return;

    try {
      await API.delete(`/admin/users/${employee._id}`, {
        headers: {
          Authorization: `Bearer ${session.token}`,
        },
      });

      toast('Employee deleted successfully.');
      await loadUsers();
    } catch (err) {
      setPageError(
        err.response?.data?.message || 'Unable to delete employee.'
      );
    }
  };

  if (!isAdmin) {
    return (
      <Card className="p-6">
        <div className="flex items-center gap-2 text-navy-900">
          <ShieldCheck size={20} />
          <h2 className="font-semibold">Access restricted</h2>
        </div>
        <p className="mt-2 text-sm text-slate-500">
          Only the System Administrator can manage employee accounts.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">

      {/* Role descriptions */}
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {ROLES.map(role => (
          <Card key={role} className="p-4">
            <p className="font-semibold text-navy-900 text-sm">
              {role}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {DESC[role]}
            </p>
          </Card>
        ))}
      </div>

      {/* Employee table */}
      <Card className="overflow-hidden">
        <div className="p-5 flex justify-between items-center gap-3">
          <div>
            <h2 className="font-semibold text-navy-900">
              Employee Management
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Create and manage your factory employees.
            </p>
          </div>

          <Btn onClick={openAddModal}>
            <Plus size={16} />
            Add user
          </Btn>
        </div>

        {pageError && (
          <div className="mx-5 mb-4 rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">
            {pageError}
          </div>
        )}

        {loading ? (
          <p className="p-6 text-sm text-slate-500">
            Loading employees from MongoDB...
          </p>
        ) : users.length === 0 ? (
          <Empty text="No employees found." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {users.map(employee => {
                  const protectedAccount =
                    employee.role === 'System Administrator';

                  return (
                    <tr key={employee._id}>
                      <td className="font-medium">
                        {employee.name}
                      </td>

                      <td>{employee.email}</td>

                      <td>{employee.role}</td>

                      <td>
                        <Badge
                          tone={employee.isActive ? 'emerald' : 'slate'}
                        >
                          {employee.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>

                      <td>
                        {protectedAccount ? (
                          <span className="text-xs text-slate-400">
                            Protected account
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            <Btn
                              v="secondary"
                              className="!py-1"
                              onClick={() => openEditModal(employee)}
                            >
                              <Pencil size={13} />
                              Edit
                            </Btn>

                            <Btn
                              v="secondary"
                              className="!py-1"
                              onClick={() => toggleStatus(employee)}
                            >
                              {employee.isActive ? 'Deactivate' : 'Activate'}
                            </Btn>

                            <Btn
                              v="secondary"
                              className="!py-1 !text-red-600"
                              onClick={() => deleteUser(employee)}
                            >
                              <Trash2 size={13} />
                              Delete
                            </Btn>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Add and edit modal */}
      {modal && (
        <Modal
          title={modal.isEdit ? 'Edit employee' : 'Add new employee'}
          onClose={() => setModal(null)}
        >
          <form onSubmit={saveUser} className="space-y-3">

            <label className="block text-sm">
              Full name
              <input
                type="text"
                value={modal.name}
                onChange={e =>
                  setModal({ ...modal, name: e.target.value })
                }
                placeholder="Enter employee name"
                required
              />
            </label>

            <label className="block text-sm">
              Email address
              <input
                type="email"
                value={modal.email}
                onChange={e =>
                  setModal({ ...modal, email: e.target.value })
                }
                placeholder="employee@greentex.com"
                required
              />
            </label>

            <label className="block text-sm">
              {modal.isEdit
                ? 'New password (optional)'
                : 'Temporary password'}

              <input
                type="password"
                value={modal.password}
                onChange={e =>
                  setModal({ ...modal, password: e.target.value })
                }
                placeholder={
                  modal.isEdit
                    ? 'Leave blank to keep current password'
                    : 'At least 12 characters'
                }
                minLength={12}
                required={!modal.isEdit}
              />
            </label>

            <label className="block text-sm">
              Employee role
              <select
                value={modal.role}
                onChange={e =>
                  setModal({ ...modal, role: e.target.value })
                }
              >
                {EMPLOYEE_ROLES.map(role => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </select>
            </label>

            <p className="text-xs text-slate-500">
              {DESC[modal.role]}
            </p>

            {error && (
              <p className="text-sm text-red-600">{error}</p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Btn
                v="secondary"
                type="button"
                disabled={saving}
                onClick={() => setModal(null)}
              >
                Cancel
              </Btn>

              <Btn type="submit" disabled={saving}>
                {saving
                  ? 'Saving...'
                  : modal.isEdit
                    ? 'Update employee'
                    : 'Create employee'}
              </Btn>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}



// import { useCallback, useEffect, useState } from 'react';
// import { Plus } from 'lucide-react';

// import { useAuth } from '../auth/AuthContext';
// import API from '../lib/api';
// import { ROLES } from '../lib/engine';
// import { Card, Badge, Btn, Modal, Empty } from '../components/ui';

// const DESC = {
//   'System Administrator':
//     'Manage users, configure factories, manage sensors and system settings.',
//   'ETP Operator':
//     'View water readings, receive AI alerts, acknowledge alerts and add investigation notes.',
//   'ETP Supervisor':
//     'Monitor treatment performance, review alerts, assign corrective actions and track resolution.',
//   'Factory Manager':
//     'View overall performance, monitor unresolved alerts and view reports.',
// };

// const EMPLOYEE_ROLES = ROLES.filter(
//   role => role !== 'System Administrator'
// );

// export default function UsersPage() {
//   const { user, session } = useAuth();

//   const [users, setUsers] = useState([]);
//   const [modal, setModal] = useState(null);
//   const [error, setError] = useState('');
//   const [pageError, setPageError] = useState('');
//   const [loading, setLoading] = useState(true);
//   const [saving, setSaving] = useState(false);

//   const isAdmin = user?.role === 'System Administrator';

//   const loadUsers = useCallback(async () => {
//     if (!session?.token || !isAdmin) {
//       setLoading(false);
//       return;
//     }

//     try {
//       setPageError('');

//       const response = await API.get('/admin/users', {
//         headers: {
//           Authorization: `Bearer ${session.token}`,
//         },
//       });

//       setUsers(response.data.employees || []);
//     } catch (err) {
//       setPageError(
//         err.response?.data?.message || 'Unable to load employees.'
//       );
//     } finally {
//       setLoading(false);
//     }
//   }, [session?.token, isAdmin]);

//   useEffect(() => {
//     loadUsers();
//   }, [loadUsers]);

//   const saveUser = async event => {
//     event.preventDefault();
//     setError('');

//     const name = modal.name.trim();
//     const email = modal.email.trim().toLowerCase();
//     const password = modal.password;

//     if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
//       setError('Enter a name and a valid email address.');
//       return;
//     }

//     if (!password || password.length < 12) {
//       setError('Password must contain at least 12 characters.');
//       return;
//     }

//     if (!EMPLOYEE_ROLES.includes(modal.role)) {
//       setError('Please select a valid employee role.');
//       return;
//     }

//     try {
//       setSaving(true);

//       await API.post(
//         '/admin/users',
//         {
//           name,
//           email,
//           password,
//           role: modal.role,
//         },
//         {
//           headers: {
//             Authorization: `Bearer ${session.token}`,
//           },
//         }
//       );

//       setModal(null);
//       await loadUsers();
//     } catch (err) {
//       setError(
//         err.response?.data?.message || 'Unable to create employee.'
//       );
//     } finally {
//       setSaving(false);
//     }
//   };

//   const toggleStatus = async employee => {
//     try {
//       setPageError('');

//       await API.patch(
//         `/admin/users/${employee._id}/status`,
//         {
//           isActive: !employee.isActive,
//         },
//         {
//           headers: {
//             Authorization: `Bearer ${session.token}`,
//           },
//         }
//       );

//       await loadUsers();
//     } catch (err) {
//       setPageError(
//         err.response?.data?.message || 'Unable to update employee status.'
//       );
//     }
//   };

//   if (!isAdmin) {
//     return (
//       <Card className="p-6">
//         <h2 className="font-semibold text-navy-900">
//           Access restricted
//         </h2>
//         <p className="mt-2 text-sm text-slate-500">
//           Only the System Administrator can manage employee accounts.
//         </p>
//       </Card>
//     );
//   }

//   return (
//     <div className="space-y-6">

//       {/* Employee role descriptions */}
//       <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
//         {ROLES.map(role => (
//           <Card key={role} className="p-4">
//             <p className="font-semibold text-navy-900 text-sm">
//               {role}
//             </p>
//             <p className="text-xs text-slate-500 mt-1">
//               {DESC[role]}
//             </p>
//           </Card>
//         ))}
//       </div>

//       {/* Employee management */}
//       <Card className="overflow-hidden">
//         <div className="p-5 flex justify-between items-center gap-3">
//           <div>
//             <h2 className="font-semibold text-navy-900">
//               Employee Management
//             </h2>
//             <p className="text-xs text-slate-500 mt-1">
//               Manage employee accounts for your factory.
//             </p>
//           </div>

//           <Btn
//             onClick={() => {
//               setError('');
//               setModal({
//                 name: '',
//                 email: '',
//                 password: '',
//                 role: 'ETP Operator',
//               });
//             }}
//           >
//             <Plus size={16} />
//             Add user
//           </Btn>
//         </div>

//         {pageError && (
//           <div className="mx-5 mb-4 rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">
//             {pageError}
//           </div>
//         )}

//         {loading ? (
//           <p className="p-6 text-sm text-slate-500">
//             Loading employees from MongoDB...
//           </p>
//         ) : users.length === 0 ? (
//           <Empty text="No employees found." />
//         ) : (
//           <div className="overflow-x-auto">
//             <table className="w-full">
//               <thead>
//                 <tr>
//                   <th>Name</th>
//                   <th>Email</th>
//                   <th>Role</th>
//                   <th>Status</th>
//                   <th>Action</th>
//                 </tr>
//               </thead>

//               <tbody>
//                 {users.map(employee => (
//                   <tr key={employee._id}>
//                     <td className="font-medium">
//                       {employee.name}
//                     </td>

//                     <td>{employee.email}</td>

//                     <td>{employee.role}</td>

//                     <td>
//                       <Badge
//                         tone={employee.isActive ? 'emerald' : 'slate'}
//                       >
//                         {employee.isActive ? 'Active' : 'Inactive'}
//                       </Badge>
//                     </td>

//                     {/* <td>
//                       <Btn
//                         v="secondary"
//                         className="!py-1"
//                         onClick={() => toggleStatus(employee)}
//                       >
//                         {employee.isActive ? 'Deactivate' : 'Activate'}
//                       </Btn>
//                     </td> */}
//                     <td>
//   {employee.role !== 'System Administrator' && (
//     <Btn
//       v="secondary"
//       className="!py-1"
//       onClick={() => toggleStatus(employee)}
//     >
//       {employee.isActive ? 'Deactivate' : 'Activate'}
//     </Btn>
//   )}

//   {employee.role === 'System Administrator' && (
//     <span className="text-xs text-slate-400">
//       Protected account
//     </span>
//   )}
// </td>
//                   </tr>
//                 ))}
//               </tbody>
//             </table>
//           </div>
//         )}
//       </Card>

//       {/* Add employee modal */}
//       {modal && (
//         <Modal
//           title="Add new employee"
//           onClose={() => setModal(null)}
//         >
//           <form onSubmit={saveUser} className="space-y-3">

//             <label className="block text-sm">
//               Full name
//               <input
//                 type="text"
//                 value={modal.name}
//                 onChange={event =>
//                   setModal({
//                     ...modal,
//                     name: event.target.value,
//                   })
//                 }
//                 placeholder="Enter employee name"
//                 required
//               />
//             </label>

//             <label className="block text-sm">
//               Email address
//               <input
//                 type="email"
//                 value={modal.email}
//                 onChange={event =>
//                   setModal({
//                     ...modal,
//                     email: event.target.value,
//                   })
//                 }
//                 placeholder="employee@greentex.com"
//                 required
//               />
//             </label>

//             <label className="block text-sm">
//               Temporary password
//               <input
//                 type="password"
//                 value={modal.password}
//                 onChange={event =>
//                   setModal({
//                     ...modal,
//                     password: event.target.value,
//                   })
//                 }
//                 placeholder="At least 12 characters"
//                 minLength={12}
//                 required
//               />
//             </label>

//             <label className="block text-sm">
//               Employee role
//               <select
//                 value={modal.role}
//                 onChange={event =>
//                   setModal({
//                     ...modal,
//                     role: event.target.value,
//                   })
//                 }
//               >
//                 {EMPLOYEE_ROLES.map(role => (
//                   <option key={role} value={role}>
//                     {role}
//                   </option>
//                 ))}
//               </select>
//             </label>

//             <p className="text-xs text-slate-500">
//               {DESC[modal.role]}
//             </p>

//             {error && (
//               <p className="text-sm text-red-600">
//                 {error}
//               </p>
//             )}

//             <div className="flex justify-end gap-2 pt-2">
//               <Btn
//                 v="secondary"
//                 type="button"
//                 onClick={() => setModal(null)}
//                 disabled={saving}
//               >
//                 Cancel
//               </Btn>

//               <Btn type="submit" disabled={saving}>
//                 {saving ? 'Creating...' : 'Create employee'}
//               </Btn>
//             </div>

//           </form>
//         </Modal>
//       )}

//     </div>
//   );
// }




// // import {useState} from 'react';import {Plus,Pencil} from 'lucide-react';
// // import {useApp} from '../store';import {ROLES} from '../lib/engine';import {Card,Badge,Btn,Modal,Empty} from '../components/ui';
// // const DESC={'System Administrator':'Manage users, configure factories, manage sensors and system settings.','ETP Operator':'View water readings, receive AI alerts, acknowledge alerts and add investigation notes.','ETP Supervisor':'Monitor treatment performance, review alerts, assign corrective actions and track resolution.','Factory Manager':'View overall performance, monitor unresolved alerts and view reports.'};
// // export default function UsersPage(){
// //  const {users,setUsers,can,role,setRole,toast}=useApp(),[m,setM]=useState(null),[err,setErr]=useState('');
// //  const save=()=>{const name=m.name.trim(),email=m.email.trim();
// //   if(!name||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){setErr('Enter a name and a valid email.');return}
// //   if(users.some(u=>u.id!==m.id&&u.email.trim().toLowerCase()===email.toLowerCase())){setErr('A user with this email already exists.');return}
// //   const updated={...m,name,email};
// //   if(m.id)setUsers(users.map(u=>u.id===m.id?updated:u));else setUsers([...users,{...updated,id:Date.now(),active:true}]);toast(m.id?'User updated.':'User added.');setM(null);setErr('')};
// //  const ok=can('users');
// //  return <div className="space-y-6">
// //   {!ok&&<div className="bg-sky-50 text-sky-800 text-sm rounded-xl p-4">You are viewing as <b>{role}</b>, so user changes are read-only. <button className="underline" onClick={()=>setRole('System Administrator')}>Switch to System Administrator</button> to edit.</div>}
// //   <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">{ROLES.map(r=><Card key={r} className="p-4"><p className="font-semibold text-navy-900 text-sm">{r}</p><p className="text-xs text-slate-500 mt-1">{DESC[r]}</p></Card>)}</div>
// //   <Card className="overflow-hidden"><div className="p-5 flex justify-between items-center"><h2 className="font-semibold text-navy-900">Users</h2><Btn disabled={!ok} onClick={()=>{setErr('');setM({name:'',email:'',role:ROLES[1],active:true})}}><Plus size={16}/>Add user</Btn></div>
// //    {users.length===0?<Empty text="No users yet."/>:<div className="overflow-x-auto"><table className="w-full"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th></th></tr></thead>
// //     <tbody>{users.map(u=><tr key={u.id}><td className="font-medium">{u.name}</td><td>{u.email}</td><td>{u.role}</td><td><Badge tone={u.active?'emerald':'slate'}>{u.active?'Active':'Inactive'}</Badge></td>
// //      <td className="flex gap-2"><Btn v="secondary" className="!py-1" disabled={!ok} onClick={()=>{setErr('');setM(u)}}><Pencil size={14}/>Edit</Btn>
// //       <Btn v="secondary" className="!py-1" disabled={!ok} onClick={()=>{setUsers(users.map(x=>x.id===u.id?{...x,active:!x.active}:x));toast(u.name+(u.active?' deactivated.':' activated.'))}}>{u.active?'Deactivate':'Activate'}</Btn></td></tr>)}</tbody></table></div>}</Card>
// //   {m&&<Modal title={m.id?'Edit user':'Add user'} onClose={()=>setM(null)}><div className="space-y-3">
// //    <label className="block text-sm">Full name<input value={m.name} onChange={e=>setM({...m,name:e.target.value})}/></label>
// //    <label className="block text-sm">Email<input value={m.email} onChange={e=>setM({...m,email:e.target.value})}/></label>
// //    <label className="block text-sm">Role<select value={m.role} onChange={e=>setM({...m,role:e.target.value})}>{ROLES.map(r=><option key={r}>{r}</option>)}</select></label>
// //    <p className="text-xs text-slate-500">{DESC[m.role]}</p>{err&&<p className="text-sm text-red-600">{err}</p>}
// //    <div className="flex justify-end gap-2"><Btn v="secondary" onClick={()=>setM(null)}>Cancel</Btn><Btn onClick={save}>Save</Btn></div></div></Modal>}</div>}
