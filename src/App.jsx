
import { useEffect, useState } from 'react';
import {
  NavLink,
  Route,
  Routes,
  Navigate,
  useLocation,
  useNavigate,
} from 'react-router-dom';

import {
  LayoutDashboard,
  Droplets,
  Sparkles,
  FileText,
  Users,
  Settings as Cog,
  Bell,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Leaf,
} from 'lucide-react';

import { useApp } from './store';
import { useAuth } from './auth/AuthContext';
import { fmt } from './lib/engine';
import { Badge, cx } from './components/ui';

import Overview from './pages/Overview';
import Monitoring from './pages/Monitoring';
import Insights from './pages/Insights';
import Reports from './pages/Reports';
import UsersPage from './pages/Users';
import Plans from './pages/Plans';
import Factories from './pages/Factories';
import SettingsPage from './pages/Settings';
import Account from './pages/Account';
import AccountMenu from './components/AccountMenu';

const NAV = [
  ['/', 'Overview', LayoutDashboard],
  ['/monitoring', 'Water Monitoring', Droplets],
  ['/insights', 'AI Insights & Alerts', Sparkles],
  ['/reports', 'Reports', FileText],
  ['/users', 'User Management', Users],
  ['/plans', 'Subscription', Cog],
  ['/factories', 'Factories', Cog],
  ['/settings', 'Settings', Cog],
];

const ROLE_ACCESS = {
  'System Administrator': [
    '/',
    '/plans',
    '/monitoring',
    '/insights',
    '/reports',
    '/users',
    '/factories',
    '/settings',
  ],
  'ETP Operator': [
    '/',
    '/plans',
    '/monitoring',
    '/insights',
  ],
  'ETP Supervisor': [
    '/',
    '/plans',
    '/monitoring',
    '/insights',
    '/reports',
  ],
  'Factory Manager': [
    '/',
    '/plans',
    '/monitoring',
    '/insights',
    '/reports',
  ],
};

export default function App() {
  const { settings, outstanding, alertTotals, aiError, toasts } = useApp();
  const { user } = useAuth();

  const role = user?.role;
  const userName = user?.name || 'EcoFlow User';

  const loc = useLocation();
  const nav = useNavigate();

  const [col, setCol] = useState(false);
  const [mob, setMob] = useState(false);
  const [bell, setBell] = useState(false);

  useEffect(() => {
    setMob(false);
    setBell(false);
  }, [loc.pathname]);

  const allowedPaths = ROLE_ACCESS[role] || ['/'];
  const visibleNav = NAV.filter(([path]) =>
    allowedPaths.includes(path)
  );

  const meta = NAV.find(n => n[0] === loc.pathname);

  const title = meta
    ? meta[1]
    : loc.pathname === '/account'
      ? 'Account & Profile'
      : 'Overview';

  const active = outstanding;
  const pendingCount = alertTotals ? alertTotals.Open + alertTotals.Acknowledged : null;

  return (
    <div className="flex h-[100dvh] min-h-0 overflow-hidden bg-slate-50 text-slate-800">

      {mob && (
        <div
          className="fixed inset-0 bg-black/40 z-30 lg:hidden"
          onClick={() => setMob(false)}
        />
      )}

      <aside
        className={cx(
          'fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col bg-navy-900 text-slate-300 shadow-2xl shadow-navy-900/10 transition-all duration-200 lg:static lg:shadow-none',
          mob ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
          col && 'lg:w-[76px]'
        )}
      >
        <div className="flex h-[76px] items-center gap-3 border-b border-white/[0.07] px-5 text-white">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-500 text-white shadow-lg shadow-emerald-950/20">
            <Leaf size={19} />
          </span>

          <div className={col ? 'lg:hidden' : ''}>
            <p className="font-semibold leading-none tracking-tight">
              EcoFlow AI
            </p>
            <p className="mt-1.5 text-[10px] font-medium tracking-wide text-slate-400">
              SMARTER MONITORING
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-6">
          {visibleNav.map(([to, label, Icon]) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              title={label}
              className={({ isActive }) =>
                cx(
                  'group relative flex items-center gap-3 rounded-xl px-3 py-3 text-[13px] font-medium transition-colors',
                  isActive
                    ? 'bg-white/[0.11] text-white shadow-sm before:absolute before:inset-y-2.5 before:left-0 before:w-[3px] before:rounded-full before:bg-emerald-400'
                    : 'text-slate-400 hover:bg-white/[0.06] hover:text-slate-100'
                )
              }
            >
              <Icon size={18} className="shrink-0" />
              <span className={col ? 'lg:hidden' : ''}>
                {label}
              </span>
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-white/[0.08] p-4">
          <div className="flex items-center gap-3">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-teal-700 text-sm font-semibold text-white ring-2 ring-white/10">
              {userName[0]?.toUpperCase()}
            </div>

            <div className={cx('min-w-0', col && 'lg:hidden')}>
              <p className="truncate text-sm font-medium text-white">
                {userName}
              </p>
              <p className="mt-0.5 truncate text-xs text-slate-400">
                {role || 'Loading role...'}
              </p>
            </div>
          </div>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">

        <header className="z-20 flex h-[76px] shrink-0 items-center gap-2 border-b border-slate-200/80 bg-white/95 px-3 backdrop-blur sm:gap-3 sm:px-5">

          <button
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-slate-600 hover:bg-slate-100 lg:hidden"
            onClick={() => setMob(true)}
            aria-label="Open menu"
          >
            <Menu size={20} />
          </button>

          <button
            className="hidden h-10 w-10 shrink-0 place-items-center rounded-xl text-slate-500 hover:bg-slate-100 lg:grid"
            onClick={() => setCol(!col)}
            aria-label="Collapse sidebar"
          >
            {col ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
          </button>

          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold tracking-tight text-navy-900 sm:text-lg">
              {title}
            </h1>

            <p className="mt-0.5 hidden truncate text-xs text-slate-500 md:block">
              {user?.factoryName || 'Factory dashboard'}
              <span className="mx-2 text-slate-300">/</span>
              {new Date().toLocaleDateString('en-GB', {
                weekday: 'short',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
            </p>
          </div>

          <div className="ml-auto flex items-center gap-2 sm:gap-3">

            <span className="hidden sm:inline-block rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
              {role}
            </span>

            <div className="relative">
              <button
                onClick={() => setBell(!bell)}
                className="relative grid h-10 w-10 place-items-center rounded-xl text-slate-600 hover:bg-slate-100"
                aria-label="Notifications"
              >
                <Bell size={19} />

                {pendingCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 min-w-4 h-4 px-1 rounded-full bg-red-500 text-white text-[10px] grid place-items-center">
                    {pendingCount}
                  </span>
                )}
              </button>

              {bell && (
                <div className="absolute right-0 mt-2 w-80 max-w-[85vw] bg-white border border-slate-200 rounded-xl shadow-lg z-30">
                  <p className="px-4 py-3 text-sm font-semibold border-b border-slate-100">
                    Latest unresolved alerts · {aiError ? "Refresh failed" : pendingCount ?? "Loading"}
                  </p>

                  {active.length === 0 ? (
                    <p className="p-4 text-sm text-slate-500">
                      {alertTotals ? 'No unresolved alerts.' : 'Status unavailable.'}
                    </p>
                  ) : (
                    active.slice(0, 5).map(a => (
                      <button
                        key={a.id}
                        onClick={() => nav('/insights?incident=' + a.id)}
                        className="w-full text-left px-4 py-3 hover:bg-slate-50 border-b border-slate-50"
                      >
                        <div className="flex items-center gap-2">
                          <Badge v={a.severity} />
                          <span className="text-xs text-slate-400">
                            {fmt(a.t)}
                          </span>
                        </div>

                        <p className="text-sm mt-1">{a.workflow?.status} · {a.explanation}</p>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            <AccountMenu />
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-auto overscroll-contain px-4 py-5 sm:px-6 sm:py-7 xl:px-8">
          <div className="mx-auto max-w-[1440px]">

            <Routes>
              <Route path="/" element={<Overview />} />
              <Route path="/monitoring" element={
                allowedPaths.includes('/monitoring')
                  ? <Monitoring />
                  : <Navigate to="/" replace />
              } />
              <Route path="/insights" element={
                allowedPaths.includes('/insights')
                  ? <Insights />
                  : <Navigate to="/" replace />
              } />
              <Route path="/reports" element={
                allowedPaths.includes('/reports')
                  ? <Reports />
                  : <Navigate to="/" replace />
              } />
              <Route path="/users" element={
                allowedPaths.includes('/users')
                  ? <UsersPage />
                  : <Navigate to="/" replace />
              } />
              {role === 'System Administrator' && <Route path="/factories" element={<Factories />} />}
              <Route path="/settings" element={
                allowedPaths.includes('/settings')
                  ? <SettingsPage />
                  : <Navigate to="/" replace />
              } />
              <Route path="/plans" element={<Plans />} />
              <Route path="/account" element={<Account />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>

          </div>
        </main>
      </div>

      <div className="fixed bottom-4 right-4 z-[60] space-y-2">
        {toasts.map(t => (
          <div
            key={t.id}
            className={cx(
              'px-4 py-3 rounded-xl shadow-lg text-sm text-white max-w-xs',
              t.type === 'crit'
                ? 'bg-red-600'
                : t.type === 'warn'
                  ? 'bg-orange-500'
                  : 'bg-navy-800'
            )}
          >
            {t.msg}
          </div>
        ))}
      </div>
    </div>
  );
}



// import {useEffect,useState} from 'react';import {NavLink,Route,Routes,Navigate,useLocation,useNavigate} from 'react-router-dom';
// import {LayoutDashboard,Droplets,Sparkles,FileText,Users,Settings as Cog,Bell,Menu,PanelLeftClose,PanelLeftOpen,Leaf} from 'lucide-react';
// import {useApp} from './store';import {ROLES,fmt} from './lib/engine';import {Badge,cx} from './components/ui';
// import Overview from './pages/Overview';import Monitoring from './pages/Monitoring';import Insights from './pages/Insights';import Reports from './pages/Reports';import UsersPage from './pages/Users';import SettingsPage from './pages/Settings';import Account from './pages/Account';import AccountMenu from './components/AccountMenu';
// const NAV=[['/','Overview',LayoutDashboard],['/monitoring','Water Monitoring',Droplets],['/insights','AI Insights & Alerts',Sparkles],['/reports','Reports',FileText],['/users','User Management',Users],['/settings','Settings',Cog]];
// export default function App(){
//  const {settings,role,setRole,alerts,toasts,user}=useApp(),loc=useLocation(),nav=useNavigate();
//  const [col,setCol]=useState(false),[mob,setMob]=useState(false),[bell,setBell]=useState(false);
//  useEffect(()=>{setMob(false);setBell(false)},[loc.pathname]);
//  const meta=NAV.find(n=>n[0]===loc.pathname),title=meta?meta[1]:loc.pathname==='/account'?'Account & Profile':'Overview',active=alerts.filter(a=>a.status!=='Resolved');
//  return <div className="flex h-[100dvh] min-h-0 overflow-hidden bg-slate-50 text-slate-800">
//   {mob&&<div className="fixed inset-0 bg-black/40 z-30 lg:hidden" onClick={()=>setMob(false)}/>}
//   <aside className={cx('fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col bg-navy-900 text-slate-300 shadow-2xl shadow-navy-900/10 transition-all duration-200 lg:static lg:shadow-none',mob?'translate-x-0':'-translate-x-full lg:translate-x-0',col&&'lg:w-[76px]')}>
//    <div className="flex h-[76px] items-center gap-3 border-b border-white/[0.07] px-5 text-white"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-500 text-white shadow-lg shadow-emerald-950/20"><Leaf size={19}/></span>
//     <div className={col?'lg:hidden':''}><p className="font-semibold leading-none tracking-tight">EcoFlow AI</p><p className="mt-1.5 text-[10px] font-medium tracking-wide text-slate-400">SMARTER MONITORING</p></div></div>
//    <nav className="flex-1 space-y-1 px-3 py-6">{NAV.map(([to,l,I])=><NavLink key={to} to={to} end={to==='/'} title={l} className={({isActive})=>cx('group relative flex items-center gap-3 rounded-xl px-3 py-3 text-[13px] font-medium transition-colors',isActive?'bg-white/[0.11] text-white shadow-sm before:absolute before:inset-y-2.5 before:left-0 before:w-[3px] before:rounded-full before:bg-emerald-400':'text-slate-400 hover:bg-white/[0.06] hover:text-slate-100')}>
//     <I size={18} className="shrink-0"/><span className={col?'lg:hidden':''}>{l}</span></NavLink>)}</nav>
//    <div className="border-t border-white/[0.08] p-4"><div className="flex items-center gap-3"><div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-teal-700 text-sm font-semibold text-white ring-2 ring-white/10">{user.name[0]}</div>
//     <div className={cx('min-w-0',col&&'lg:hidden')}><p className="truncate text-sm font-medium text-white">{user.name}</p><p className="mt-0.5 truncate text-xs text-slate-400">{role}</p></div></div></div>
//   </aside>
//   <div className="flex-1 flex flex-col min-w-0">
//    <header className="z-20 flex h-[76px] shrink-0 items-center gap-2 border-b border-slate-200/80 bg-white/95 px-3 backdrop-blur sm:gap-3 sm:px-5">
//     <button className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-slate-600 hover:bg-slate-100 lg:hidden" onClick={()=>setMob(true)} aria-label="Open menu"><Menu size={20}/></button>
//     <button className="hidden h-10 w-10 shrink-0 place-items-center rounded-xl text-slate-500 hover:bg-slate-100 lg:grid" onClick={()=>setCol(!col)} aria-label="Collapse sidebar">{col?<PanelLeftOpen size={19}/>:<PanelLeftClose size={19}/>}</button>
//     <div className="min-w-0"><h1 className="truncate text-base font-semibold tracking-tight text-navy-900 sm:text-lg">{title}</h1><p className="mt-0.5 hidden truncate text-xs text-slate-500 md:block">{settings.factory.name}<span className="mx-2 text-slate-300">/</span>{new Date().toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'long',year:'numeric'})}</p></div>
//     <div className="ml-auto flex items-center gap-2 sm:gap-3">
//      <select className="!w-[118px] !px-2 !py-2 text-xs sm:!w-auto sm:!px-3 sm:text-sm" value={role} onChange={e=>setRole(e.target.value)} aria-label="Switch role">{ROLES.map(r=><option key={r}>{r}</option>)}</select>
//      <div className="relative"><button onClick={()=>setBell(!bell)} className="relative grid h-10 w-10 place-items-center rounded-xl text-slate-600 hover:bg-slate-100" aria-label="Notifications"><Bell size={19}/>
//       {active.length>0&&<span className="absolute top-0.5 right-0.5 min-w-4 h-4 px-1 rounded-full bg-red-500 text-white text-[10px] grid place-items-center">{active.length}</span>}</button>
//       {bell&&<div className="absolute right-0 mt-2 w-80 max-w-[85vw] bg-white border border-slate-200 rounded-xl shadow-lg z-30"><p className="px-4 py-3 text-sm font-semibold border-b border-slate-100">Active alerts</p>
//        {active.length===0?<p className="p-4 text-sm text-slate-500">No active alerts.</p>:active.slice(0,5).map(a=><button key={a.id} onClick={()=>nav('/insights?a='+a.id)} className="w-full text-left px-4 py-3 hover:bg-slate-50 border-b border-slate-50">
//         <div className="flex items-center gap-2"><Badge v={a.severity}/><span className="text-xs text-slate-400">{fmt(a.t)}</span></div><p className="text-sm mt-1">{a.issue}</p></button>)}</div>}</div>
//       <AccountMenu/>
//     </div></header>
//    <main className="min-h-0 flex-1 overflow-auto overscroll-contain px-4 py-5 sm:px-6 sm:py-7 xl:px-8"><div className="mx-auto max-w-[1440px]">
//     <Routes><Route path="/" element={<Overview/>}/><Route path="/monitoring" element={<Monitoring/>}/><Route path="/insights" element={<Insights/>}/><Route path="/reports" element={<Reports/>}/><Route path="/users" element={<UsersPage/>}/><Route path="/settings" element={<SettingsPage/>}/><Route path="/account" element={<Account/>}/><Route path="*" element={<Navigate to="/"/>}/></Routes></div></main>
//   </div>
//   <div className="fixed bottom-4 right-4 z-[60] space-y-2">{toasts.map(t=><div key={t.id} className={cx('px-4 py-3 rounded-xl shadow-lg text-sm text-white max-w-xs',t.type==='crit'?'bg-red-600':t.type==='warn'?'bg-orange-500':'bg-navy-800')}>{t.msg}</div>)}</div>
//  </div>}
