
import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Droplets,
  Eye,
  EyeOff,
  Leaf,
  Loader2,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

import { useAuth } from '../auth/AuthContext';
import { useApp } from '../store';
import { cx } from '../components/ui';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const FEATURES = [
  {
    icon: Activity,
    title: 'Live ETP visibility',
    text: 'Follow pH, temperature and turbidity across every treatment stage.',
  },
  {
    icon: Droplets,
    title: 'Early anomaly signals',
    text: 'Spot unusual wastewater patterns before they become larger problems.',
  },
  {
    icon: Sparkles,
    title: 'Clearer team decisions',
    text: 'Turn monitoring data into focused alerts, reports and next steps.',
  },
];

export default function Login() {
  const { login, isAuthenticated } = useAuth();
  const { setRole, toast } = useApp();

  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(false);

  const rawFrom = location.state?.from;
  const from =
    typeof rawFrom === 'string' && !rawFrom.startsWith('/login')
      ? rawFrom
      : '/';

  const signedOut = Boolean(location.state?.signedOut);

  if (isAuthenticated) {
    return <Navigate to={from} replace />;
  }

  const updateEmail = value => {
    setEmail(value);
    setErrors(current => ({ ...current, email: undefined }));
    setFormError('');
  };

  const updatePassword = value => {
    setPassword(value);
    setErrors(current => ({ ...current, password: undefined }));
    setFormError('');
  };

  const validate = () => {
    const next = {};
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      next.email = 'Enter your email address.';
    } else if (!EMAIL_RE.test(trimmedEmail)) {
      next.email = 'Enter a valid email address.';
    }

    if (!password) {
      next.password = 'Enter your password.';
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async event => {
    event.preventDefault();
    setFormError('');

    if (!validate()) return;

    setLoading(true);

    try {
      const session = await login({
        email: email.trim(),
        password,
        remember,
      });

      // Use the role returned by the backend.
      setRole(session.user.role);

      toast(`Welcome back, ${session.user.name.split(' ')[0]}.`);

      navigate(from, { replace: true });
    } catch (error) {
      setFormError(
        error?.message ||
          'Unable to sign in. Please check your credentials and try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-slate-50 lg:grid lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-navy-900 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <div className="absolute -left-28 -top-28 h-[26rem] w-[26rem] rounded-full bg-emerald-400/10 blur-3xl" />
          <div className="absolute -bottom-40 -right-24 h-[30rem] w-[30rem] rounded-full bg-teal-400/10 blur-3xl" />
          <div
            className="absolute inset-0 opacity-[0.055]"
            style={{
              backgroundImage:
                'linear-gradient(rgba(255,255,255,.8) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.8) 1px, transparent 1px)',
              backgroundSize: '42px 42px',
            }}
          />
        </div>

        <div className="relative px-10 pt-10 xl:px-14 xl:pt-14">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-emerald-500 shadow-lg shadow-emerald-950/30">
              <Leaf size={22} />
            </span>
            <div>
              <p className="text-lg font-semibold tracking-tight">EcoFlow AI</p>
              <p className="text-[10px] font-medium tracking-[0.18em] text-slate-400">
                SMARTER MONITORING
              </p>
            </div>
          </div>

          <div className="mt-16 max-w-lg">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-[11px] font-medium text-emerald-300">
              <Sparkles size={13} />
              Wastewater intelligence for textile factories
            </span>

            <h1 className="mt-6 text-4xl font-semibold leading-[1.08] tracking-tight xl:text-5xl">
              Cleaner water starts with{' '}
              <span className="text-emerald-400">clearer insight.</span>
            </h1>

            <p className="mt-5 max-w-md text-base leading-7 text-slate-300">
              Monitor ETP performance, detect unusual wastewater patterns early,
              and keep your factory teams aligned — all in one place.
            </p>

            <ul className="mt-10 space-y-5">
              {FEATURES.map(({ icon: Icon, title, text }) => (
                <li key={title} className="flex gap-3.5">
                  <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.06] text-emerald-300">
                    <Icon size={17} />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-white">{title}</p>
                    <p className="mt-0.5 text-xs leading-5 text-slate-400">
                      {text}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="relative px-10 pb-10 xl:px-14 xl:pb-14">
          <div className="flex items-start gap-2.5 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-xs leading-5 text-slate-300">
            <ShieldCheck size={16} className="mt-0.5 shrink-0 text-emerald-400" />
            Secure employee authentication for EcoFlow AI.
          </div>

          <p className="mt-4 text-[11px] text-slate-500">
            Supports SDG 6 · Clean water and sanitation
          </p>
        </div>
      </aside>

      <main className="flex min-h-[100dvh] flex-col justify-center px-4 py-8 sm:px-8 lg:min-h-0 lg:px-10 xl:px-16">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-500 text-white shadow-lg shadow-emerald-950/10">
              <Leaf size={19} />
            </span>

            <div>
              <p className="font-semibold tracking-tight text-navy-900">
                EcoFlow AI
              </p>
              <p className="text-[10px] font-medium tracking-[0.16em] text-slate-400">
                SMARTER MONITORING
              </p>
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_24px_70px_-28px_rgba(10,37,51,0.28)] sm:p-8">
            {signedOut && (
              <div
                role="status"
                className="mb-5 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-800"
              >
                <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
                You have been signed out successfully.
              </div>
            )}

            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-teal-800">
              Account access
            </p>

            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-navy-900 sm:text-3xl">
              Welcome back
            </h2>

            <p className="mt-2 text-sm leading-6 text-slate-500">
              Sign in to continue monitoring your factory&apos;s wastewater
              treatment.
            </p>

            <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="login-email"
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
                    id="login-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={event => updateEmail(event.target.value)}
                    placeholder="you@factory.com"
                    className={cx(
                      '!pl-10',
                      errors.email &&
                        '!border-red-300 focus:!border-red-500 focus:!ring-red-500/10'
                    )}
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={
                      errors.email ? 'login-email-error' : undefined
                    }
                  />
                </div>

                {errors.email && (
                  <p
                    id="login-email-error"
                    className="mt-1.5 text-xs text-red-600"
                  >
                    {errors.email}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Password
                </label>

                <div className="relative">
                  <LockKeyhole
                    size={16}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />

                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={event => updatePassword(event.target.value)}
                    placeholder="Enter your password"
                    className={cx(
                      '!pl-10 !pr-12',
                      errors.password &&
                        '!border-red-300 focus:!border-red-500 focus:!ring-red-500/10'
                    )}
                    aria-invalid={Boolean(errors.password)}
                    aria-describedby={
                      errors.password ? 'login-password-error' : undefined
                    }
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword(value => !value)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>

                {errors.password && (
                  <p
                    id="login-password-error"
                    className="mt-1.5 text-xs text-red-600"
                  >
                    {errors.password}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="remember-me"
                  className="flex cursor-pointer items-center gap-2 text-sm text-slate-600"
                >
                  <input
                    id="remember-me"
                    type="checkbox"
                    checked={remember}
                    onChange={event => setRemember(event.target.checked)}
                  />
                  Keep me signed in
                </label>

                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-medium text-slate-500">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Secure login
                </span>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700"
                >
                  {formError}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="group flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white shadow-sm shadow-teal-900/10 transition hover:bg-teal-800 active:bg-teal-900 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {loading ? (
                  <>
                    <Loader2 size={17} className="animate-spin" />
                    Signing in…
                  </>
                ) : (
                  <>
                    Sign in
                    <ArrowRight
                      size={17}
                      className="transition-transform group-hover:translate-x-0.5"
                    />
                  </>
                )}
              </button>
            </form>
            <a className="text-teal-700" href="/forgot-password">Forgot password?</a>

            <p className="mt-5 flex items-center justify-center gap-1.5 text-center text-[11px] leading-5 text-slate-400">
              <ShieldCheck size={13} className="shrink-0" />
              Authorized EcoFlow AI employee access.
            </p>
          </div>

          <p className="mt-6 text-center text-[11px] text-slate-400">
            © {new Date().getFullYear()} EcoFlow AI. Built for a cleaner
            Bangladesh.
          </p>
        </div>
      </main>
    </div>
  );
}




// import { useState } from 'react';
// import { Navigate, useLocation, useNavigate } from 'react-router-dom';
// import {
//   Activity,
//   ArrowRight,
//   CheckCircle2,
//   Droplets,
//   Eye,
//   EyeOff,
//   Leaf,
//   Loader2,
//   LockKeyhole,
//   Mail,
//   ShieldCheck,
//   Sparkles,
// } from 'lucide-react';
// import { useAuth } from '../auth/AuthContext';
// // import {
// //   DEMO_EMAIL,
// //   DEMO_PASSWORD,
// //   MIN_PASSWORD_LENGTH,
// // } from '../auth/authService';
// import { MIN_PASSWORD_LENGTH } from '../auth/authService';
// import { useApp } from '../store';
// import { ROLES } from '../lib/engine';
// import { cx } from '../components/ui';

// const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// const FEATURES = [
//   {
//     icon: Activity,
//     title: 'Live ETP visibility',
//     text: 'Follow pH, temperature and turbidity across every treatment stage.',
//   },
//   {
//     icon: Droplets,
//     title: 'Early anomaly signals',
//     text: 'Spot unusual wastewater patterns before they become larger problems.',
//   },
//   {
//     icon: Sparkles,
//     title: 'Clearer team decisions',
//     text: 'Turn monitoring data into focused alerts, reports and next steps.',
//   },
// ];

// export default function Login() {
//   const { login, isAuthenticated } = useAuth();
//   const { setRole, toast } = useApp();
//   const navigate = useNavigate();
//   const location = useLocation();

//   const [email, setEmail] = useState('');
//   const [password, setPassword] = useState('');
//   const [remember, setRemember] = useState(true);
//   const [showPassword, setShowPassword] = useState(false);
//   const [errors, setErrors] = useState({});
//   const [formError, setFormError] = useState('');
//   const [loading, setLoading] = useState(false);

//   const rawFrom = location.state?.from;
//   const from =
//     typeof rawFrom === 'string' && !rawFrom.startsWith('/login')
//       ? rawFrom
//       : '/';
//   const signedOut = Boolean(location.state?.signedOut);

//   // Already signed in? Go straight back to the dashboard (or intended page).
//   if (isAuthenticated) return <Navigate to={from} replace />;

//   const updateEmail = value => {
//     setEmail(value);
//     setErrors(current => ({ ...current, email: undefined }));
//     setFormError('');
//   };

//   const updatePassword = value => {
//     setPassword(value);
//     setErrors(current => ({ ...current, password: undefined }));
//     setFormError('');
//   };

//   // const fillDemoAccount = () => {
//   //   setEmail(DEMO_EMAIL);
//   //   setPassword(DEMO_PASSWORD);
//   //   setErrors({});
//   //   setFormError('');
//   // };

//   const validate = () => {
//     const next = {};
//     const trimmedEmail = email.trim();

//     if (!trimmedEmail) {
//       next.email = 'Enter your email address.';
//     } else if (!EMAIL_RE.test(trimmedEmail)) {
//       next.email = 'Enter a valid email address, for example name@factory.com.';
//     }

//     if (!password) {
//       next.password = 'Enter your password.';
//     }
//     // } else if (password.length < MIN_PASSWORD_LENGTH) {
//     //   next.password = `Use at least ${MIN_PASSWORD_LENGTH} characters in this demo.`;
//     // }

//     setErrors(next);
//     return Object.keys(next).length === 0;
//   };

//   const handleSubmit = async event => {
//     event.preventDefault();
//     setFormError('');
//     if (!validate()) return;

//     setLoading(true);
//     try {
//       const session = await login({
//         email: email.trim(),
//         password,
//         remember,
//       });

//       // Keep the existing demo role switcher in sync when the email belongs
//       // to one of the sample profiles. This does not change any other data.
//       if (ROLES.includes(session.user.role)) setRole(session.user.role);
//       toast(`Welcome back, ${session.user.name.split(' ')[0]}.`);
//       navigate(from, { replace: true });
//     } catch (error) {
//       setFormError(
//         error?.message || 'Unable to sign in right now. Please try again.'
//       );
//     } finally {
//       setLoading(false);
//     }
//   };

//   return (
//     <div className="min-h-[100dvh] bg-slate-50 lg:grid lg:grid-cols-[1.05fr_1fr]">
//       <aside className="relative hidden overflow-hidden bg-navy-900 text-white lg:flex lg:flex-col lg:justify-between">
//         <div className="pointer-events-none absolute inset-0" aria-hidden="true">
//           <div className="absolute -left-28 -top-28 h-[26rem] w-[26rem] rounded-full bg-emerald-400/10 blur-3xl" />
//           <div className="absolute -bottom-40 -right-24 h-[30rem] w-[30rem] rounded-full bg-teal-400/10 blur-3xl" />
//           <div
//             className="absolute inset-0 opacity-[0.055]"
//             style={{
//               backgroundImage:
//                 'linear-gradient(rgba(255,255,255,.8) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.8) 1px, transparent 1px)',
//               backgroundSize: '42px 42px',
//             }}
//           />
//         </div>

//         <div className="relative px-10 pt-10 xl:px-14 xl:pt-14">
//           <div className="flex items-center gap-3">
//             <span className="grid h-11 w-11 place-items-center rounded-2xl bg-emerald-500 shadow-lg shadow-emerald-950/30">
//               <Leaf size={22} />
//             </span>
//             <div>
//               <p className="text-lg font-semibold tracking-tight">EcoFlow AI</p>
//               <p className="text-[10px] font-medium tracking-[0.18em] text-slate-400">
//                 SMARTER MONITORING
//               </p>
//             </div>
//           </div>

//           <div className="mt-16 max-w-lg">
//             <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-[11px] font-medium text-emerald-300">
//               <Sparkles size={13} />
//               Wastewater intelligence for textile factories
//             </span>
//             <h1 className="mt-6 text-4xl font-semibold leading-[1.08] tracking-tight xl:text-5xl">
//               Cleaner water starts with{' '}
//               <span className="text-emerald-400">clearer insight.</span>
//             </h1>
//             <p className="mt-5 max-w-md text-base leading-7 text-slate-300">
//               Monitor ETP performance, detect unusual wastewater patterns early,
//               and keep your factory teams aligned — all in one place.
//             </p>

//             <ul className="mt-10 space-y-5">
//               {FEATURES.map(({ icon: Icon, title, text }) => (
//                 <li key={title} className="flex gap-3.5">
//                   <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.06] text-emerald-300">
//                     <Icon size={17} />
//                   </span>
//                   <div>
//                     <p className="text-sm font-semibold text-white">{title}</p>
//                     <p className="mt-0.5 text-xs leading-5 text-slate-400">
//                       {text}
//                     </p>
//                   </div>
//                 </li>
//               ))}
//             </ul>
//           </div>
//         </div>

//         <div className="relative px-10 pb-10 xl:px-14 xl:pb-14">
//           <div className="flex items-start gap-2.5 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-xs leading-5 text-slate-300">
//             <ShieldCheck size={16} className="mt-0.5 shrink-0 text-emerald-400" />
//             Demo preview — no real credentials are stored or verified.
//           </div>
//           <p className="mt-4 text-[11px] text-slate-500">
//             Supports SDG 6 · Clean water and sanitation
//           </p>
//         </div>
//       </aside>

//       <main className="flex min-h-[100dvh] flex-col justify-center px-4 py-8 sm:px-8 lg:min-h-0 lg:px-10 xl:px-16">
//         <div className="mx-auto w-full max-w-md">
//           <div className="mb-8 flex items-center gap-3 lg:hidden">
//             <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-500 text-white shadow-lg shadow-emerald-950/10">
//               <Leaf size={19} />
//             </span>
//             <div>
//               <p className="font-semibold tracking-tight text-navy-900">
//                 EcoFlow AI
//               </p>
//               <p className="text-[10px] font-medium tracking-[0.16em] text-slate-400">
//                 SMARTER MONITORING
//               </p>
//             </div>
//           </div>

//           <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_24px_70px_-28px_rgba(10,37,51,0.28)] sm:p-8">
//             {signedOut && (
//               <div
//                 role="status"
//                 className="mb-5 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-800"
//               >
//                 <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
//                 You have been signed out of your demo session.
//               </div>
//             )}

//             <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-teal-800">
//               Account access
//             </p>
//             <h2 className="mt-2 text-2xl font-semibold tracking-tight text-navy-900 sm:text-3xl">
//               Welcome back
//             </h2>
//             <p className="mt-2 text-sm leading-6 text-slate-500">
//               Sign in to continue monitoring your factory&apos;s wastewater
//               treatment.
//             </p>

//             {/* <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-emerald-200/70 bg-emerald-50/70 p-3.5 sm:flex-row sm:items-center sm:justify-between"> */}
//               <div className="flex items-start gap-2.5">
//                 <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-emerald-600 text-white">
//                   <ShieldCheck size={15} />
//                 </span>
//                 <div>
//                   <p className="text-xs font-semibold text-emerald-900">
//                     Demo access
//                   </p>
//                   <p className="mt-0.5 text-[11px] leading-5 text-emerald-800/80">
//                     Any valid email and a {MIN_PASSWORD_LENGTH}+ character
//                     password works. Credentials are not verified.
//                   </p>
//                 </div>
//               </div>
//               <button
//                 type="button"
//                 onClick={fillDemoAccount}
//                 className="shrink-0 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 shadow-sm transition hover:border-emerald-400 hover:bg-emerald-50"
//               >
//                 Fill demo account
//               </button>
//             </div>

//             <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
//               <div>
//                 <label
//                   htmlFor="login-email"
//                   className="mb-1.5 block text-sm font-medium text-slate-700"
//                 >
//                   Email address
//                 </label>
//                 <div className="relative">
//                   <Mail
//                     size={16}
//                     className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
//                   />
//                   <input
//                     id="login-email"
//                     name="email"
//                     type="email"
//                     autoComplete="email"
//                     value={email}
//                     onChange={event => updateEmail(event.target.value)}
//                     placeholder="you@factory.com"
//                     className={cx(
//                       '!pl-10',
//                       errors.email &&
//                         '!border-red-300 focus:!border-red-500 focus:!ring-red-500/10'
//                     )}
//                     aria-invalid={Boolean(errors.email)}
//                     aria-describedby={
//                       errors.email ? 'login-email-error' : undefined
//                     }
//                   />
//                 </div>
//                 {errors.email && (
//                   <p
//                     id="login-email-error"
//                     className="mt-1.5 text-xs text-red-600"
//                   >
//                     {errors.email}
//                   </p>
//                 )}
//               </div>

//               <div>
//                 <label
//                   htmlFor="login-password"
//                   className="mb-1.5 block text-sm font-medium text-slate-700"
//                 >
//                   Password
//                 </label>
//                 <div className="relative">
//                   <LockKeyhole
//                     size={16}
//                     className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
//                   />
//                   <input
//                     id="login-password"
//                     name="password"
//                     type={showPassword ? 'text' : 'password'}
//                     autoComplete="current-password"
//                     value={password}
//                     onChange={event => updatePassword(event.target.value)}
//                     placeholder="Enter your password"
//                     className={cx(
//                       '!pl-10 !pr-12',
//                       errors.password &&
//                         '!border-red-300 focus:!border-red-500 focus:!ring-red-500/10'
//                     )}
//                     aria-invalid={Boolean(errors.password)}
//                     aria-describedby={
//                       errors.password ? 'login-password-error' : undefined
//                     }
//                   />
//                   <button
//                     type="button"
//                     onClick={() => setShowPassword(value => !value)}
//                     aria-label={
//                       showPassword ? 'Hide password' : 'Show password'
//                     }
//                     aria-pressed={showPassword}
//                     className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
//                   >
//                     {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
//                   </button>
//                 </div>
//                 {errors.password && (
//                   <p
//                     id="login-password-error"
//                     className="mt-1.5 text-xs text-red-600"
//                   >
//                     {errors.password}
//                   </p>
//                 )}
//               </div>

//               <div className="flex flex-wrap items-center justify-between gap-2">
//                 <label
//                   htmlFor="remember-me"
//                   className="flex cursor-pointer items-center gap-2 text-sm text-slate-600"
//                 >
//                   <input
//                     id="remember-me"
//                     type="checkbox"
//                     checked={remember}
//                     onChange={event => setRemember(event.target.checked)}
//                   />
//                   Keep me signed in
//                 </label>
//                 <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-medium text-slate-500">
//                   <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
//                   Demo mode
//                 </span>
//               </div>

//               {formError && (
//                 <div
//                   role="alert"
//                   className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700"
//                 >
//                   {formError}
//                 </div>
//               )}

//               <button
//                 type="submit"
//                 disabled={loading}
//                 className="group flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white shadow-sm shadow-teal-900/10 transition hover:bg-teal-800 active:bg-teal-900 disabled:cursor-not-allowed disabled:opacity-70"
//               >
//                 {loading ? (
//                   <>
//                     <Loader2 size={17} className="animate-spin" />
//                     Signing in…
//                   </>
//                 ) : (
//                   <>
//                     Sign in
//                     <ArrowRight
//                       size={17}
//                       className="transition-transform group-hover:translate-x-0.5"
//                     />
//                   </>
//                 )}
//               </button>
//             </form>

//             <p className="mt-5 flex items-center justify-center gap-1.5 text-center text-[11px] leading-5 text-slate-400">
//               <ShieldCheck size={13} className="shrink-0" />
//               Frontend demo only — replace this with API auth later.
//             </p>
//           </div>

//           <p className="mt-6 text-center text-[11px] text-slate-400">
//             © {new Date().getFullYear()} EcoFlow AI. Built for a cleaner
//             Bangladesh.
//           </p>
//         </div>
//       </main>
//     </div>
//   );
// }
