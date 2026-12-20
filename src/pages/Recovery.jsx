import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import API from '../lib/api';
import { useAuth } from '../auth/AuthContext';

export default function Recovery({ reset }) {
  const [token] = useState(() => window.location.hash.slice(1));
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const { logout } = useAuth();
  useEffect(() => {
    if (reset) history.replaceState(history.state, '', location.pathname);
  }, [reset]);
  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const value = form.elements.valueInput.value;
    if (busy) return;
    setMessage('');
    setBusy(true);
    try {
      const result = reset
        ? await API.post('/auth/reset-password', { token, password: value })
        : await API.post('/auth/forgot-password', { email: value });
      if (reset) logout();
      form.reset();
      setMessage(result.data.message);
    } catch (err) {
      setMessage(err.response?.data?.message || 'Try again later.');
    } finally { setBusy(false); }
  }
  return <main className="max-w-md mx-auto mt-16 p-6 rounded-xl bg-white shadow">
    <h1 className="font-bold text-xl">EcoFlow AI — Password recovery</h1>
    <form className="space-y-4 my-5" onSubmit={submit}>
      <label>{reset ? 'New password (12 characters minimum)' : 'Account email'}
        <input required name="valueInput" type={reset ? 'password' : 'email'}
          autoComplete={reset ? 'new-password' : 'email'} minLength={reset ? 12 : undefined}/>
      </label>
      <button className="p-3 rounded-lg bg-teal-700 text-white" disabled={busy}>
        {busy ? 'Please wait...' : reset ? 'Reset password' : 'Request reset link'}
      </button>
      <p role="status">{busy ? 'Contacting the service. It may be starting up.' : message}</p>
    </form>
    <Link to="/login">Back to login</Link>
  </main>;
}
