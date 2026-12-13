import { Activity, Droplets, Leaf, ShieldCheck, Sparkles } from 'lucide-react';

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

/**
 * Shared split-screen shell for Login and Sign Up.
 * The visual styling intentionally matches the original login design.
 */
export default function AuthShell({ children }) {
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
            Demo preview — not production authentication.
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

          {children}

          <p className="mt-6 text-center text-[11px] text-slate-400">
            © {new Date().getFullYear()} EcoFlow AI. Built for a cleaner
            Bangladesh.
          </p>
        </div>
      </main>
    </div>
  );
}
