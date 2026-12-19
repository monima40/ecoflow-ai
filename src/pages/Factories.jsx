import { useEffect, useState } from 'react';
import API from '../lib/api';
import { Card, Btn } from '../components/ui';
import { useAuth } from '../auth/AuthContext';

function FactoryForm({ record, onSaved }) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setBusy(true);
    try {
      if (record) {
        data.isActive = data.isActive !== 'false';
        await API.patch('/admin/factories/' + record._id, data);
      } else {
        await API.post('/admin/factories', data);
        form.reset();
      }
      setMessage(record ? 'Saved. Sign in again to refresh the header.' : 'Factory created. Sign in separately with its administrator account.');
      onSaved();
    } catch (err) {
      setMessage(err.response?.data?.message || 'Unable to save factory.');
    } finally { setBusy(false); }
  }
  return <Card className="p-5">
    <h2 className="font-semibold">{record ? record.name : 'Create factory and dedicated administrator'}</h2>
    <p className="text-xs text-slate-500">{record?._id}</p>
    <form className="grid md:grid-cols-2 gap-3 mt-3" onSubmit={submit}>
      <label>Factory name<input name="name" defaultValue={record?.name} required /></label>
      <label>Location<input name="location" defaultValue={record?.location} required /></label>
      <label>Type<select name="industry" defaultValue={record?.industry}>
        {['Textile','Garment','Dyeing and Finishing','Other'].map(x => <option key={x}>{x}</option>)}
      </select></label>
      {record ? <label>Status<select name="isActive" disabled={record._id === user.factoryId} defaultValue={String(record.isActive)}>
        <option value="true">Active</option><option value="false">Inactive</option>
      </select></label> : <>
        <label>Admin name<input required name="adminName"/></label>
        <label>Admin email<input type="email" required name="email"/></label>
        <label>Initial password (12+ characters)<input type="password" autoComplete="new-password" required minLength={12} name="password"/></label>
      </>}
      <Btn disabled={busy}>{record ? 'Save settings' : 'Create factory'}</Btn>
      <p role="status">{message}</p>
    </form>
  </Card>;
}

export default function Factories() {
  const [list, setList] = useState([]);
  const [error, setError] = useState('');
  function load() {
    API.get('/admin/factories').then(r => setList(r.data.factories)).catch(() => setError('Unable to load factories.'));
  }
  useEffect(load, []);
  return <section className="space-y-4">
    <p>Manage your factory and those you created. Each account accesses one factory. Add employees in User Management while signed in to that factory.</p>
    {error}
    {list.map(record => <FactoryForm key={record._id} record={record} onSaved={load}/>)}
    <FactoryForm onSaved={load}/>
  </section>;
}
