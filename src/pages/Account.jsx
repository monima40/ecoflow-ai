import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  CalendarDays,
  HardDrive,
  LogOut,
  Mail,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { useApp } from '../store';
import { Badge, Btn, Card } from '../components/ui';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const getInitials = name =>
  String(name || 'User')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part.charAt(0).toUpperCase())
    .join('') || 'U';

export default function Account() {
  const { user, session, updateProfile, logout } = useAuth();
  const { settings, toast } = useApp();
  const navigate = useNavigate();

  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [errors, setErrors] = useState({});

  if (!user) return null;

  const initials = getInitials(user.name);
  const signedInAt = session?.issuedAt
    ? new Date(session.issuedAt).toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'This session';

  const save = event => {
    event.preventDefault();

    const next = {};
    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedName) next.name = 'Enter a display name.';
    if (!trimmedEmail) next.email = 'Enter an email address.';
    else if (!EMAIL_RE.test(trimmedEmail))
      next.email = 'Enter a valid email address.';

    setErrors(next);
    if (Object.keys(next).length > 0) return;

    updateProfile({ name: trimmedName, email: trimmedEmail });
    toast('Profile updated for this demo session.');
  };

  const resetForm = () => {
    setName(user.name);
    setEmail(user.email);
    setErrors({});
  };

  const signOut = () => {
    logout();
    navigate('/login', { replace: true, state: { signedOut: true } });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-teal-800">
            Account &amp; profile
          </p>
          <h2 className="mt-1 text-lg font-semibold text-navy-900">
            Your account
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Manage the identity used for this demo session.
          </p>
        </div>
        <Badge tone="slate">Demo account</Badge>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.05fr_1.4fr]">
        <Card className="overflow-hidden">
          <div className="bg-gradient-to-br from-navy-800 to-navy-900 p-6 text-white">
            <div className="flex items-center gap-4">
              <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-teal-600 text-xl font-semibold ring-4 ring-white/10">
                {initials}
              </span>
              <div className="min-w-0">
                <p className="truncate text-lg font-semibold">{user.name}</p>
                <p className="truncate text-sm text-slate-300">{user.email}</p>
              </div>
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium text-slate-100 ring-1 ring-white/10">
                <UserRound size={12} />
                {user.role}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300 ring-1 ring-emerald-400/20">
                <ShieldCheck size={12} />
                Demo session
              </span>
            </div>
          </div>

          <dl className="divide-y divide-slate-100 px-6 py-2 text-sm">
            <div className="flex items-start justify-between gap-4 py-3">
              <dt className="flex items-center gap-2 text-slate-500">
                <Building2 size={15} className="shrink-0" />
                Factory
              </dt>
              <dd className="text-right font-medium text-slate-700">
                {user.factoryName || 'Assigned factory'}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-4 py-3">
              <dt className="flex items-center gap-2 text-slate-500">
                <CalendarDays size={15} className="shrink-0" />
                Signed in
              </dt>
              <dd className="text-right font-medium text-slate-700">
                {signedInAt}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-4 py-3">
              <dt className="flex items-center gap-2 text-slate-500">
                <HardDrive size={15} className="shrink-0" />
                Session storage
              </dt>
              <dd className="text-right font-medium text-slate-700">
                {session?.remember ? 'Persistent' : 'This tab only'}
              </dd>
            </div>
          </dl>

          <div className="border-t border-slate-100 p-6">
            <Btn
              v="secondary"
              onClick={signOut}
              className="w-full !text-red-600 hover:!border-red-200 hover:!bg-red-50"
            >
              <LogOut size={16} />
              Sign out
            </Btn>
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <h3 className="font-semibold text-navy-900">Profile details</h3>
          <p className="mt-1 text-sm leading-6 text-slate-500">
            These details are stored only in this browser for the demo. They
            will be replaced by real account data when the backend is
            connected.
          </p>

          <form onSubmit={save} noValidate className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="account-name"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Display name
              </label>
              <input
                id="account-name"
                value={name}
                onChange={event => {
                  setName(event.target.value);
                  setErrors(current => ({ ...current, name: undefined }));
                }}
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? 'account-name-error' : undefined}
              />
              {errors.name && (
                <p
                  id="account-name-error"
                  className="mt-1.5 text-xs text-red-600"
                >
                  {errors.name}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="account-email"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Email address
              </label>
              <div className="relative">
                <Mail
                  size={16}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  id="account-email"
                  type="email"
                  value={email}
                  onChange={event => {
                    setEmail(event.target.value);
                    setErrors(current => ({ ...current, email: undefined }));
                  }}
                  className="!pl-10"
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={
                    errors.email ? 'account-email-error' : undefined
                  }
                />
              </div>
              {errors.email && (
                <p
                  id="account-email-error"
                  className="mt-1.5 text-xs text-red-600"
                >
                  {errors.email}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="account-role"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Role
              </label>
              <input
                id="account-role"
                value={user.role}
                readOnly
                className="!bg-slate-50 text-slate-500"
              />
              <p className="mt-1.5 text-[11px] text-slate-400">
                Roles are managed in User Management and will come from the
                backend later.
              </p>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <Btn type="submit">Save changes</Btn>
              <Btn v="secondary" type="button" onClick={resetForm}>
                Reset
              </Btn>
            </div>
          </form>

          <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs leading-5 text-slate-500">
            <p className="flex items-center gap-1.5 font-semibold text-slate-700">
              <ShieldCheck size={14} className="text-teal-700" />
              Demo authentication
            </p>
            <p className="mt-1">
              Passwords are never stored or checked. This session is a frontend
              demonstration, not production security.
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}
