import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, LogOut, ShieldCheck, UserRound } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { cx } from './ui';

const getInitials = name =>
  String(name || 'User')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part.charAt(0).toUpperCase())
    .join('') || 'U';

/**
 * Small, self-contained account menu for the existing dashboard header.
 * It does not alter the sidebar, navigation, pages or data.
 */
export default function AccountMenu() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  // Close the menu whenever the dashboard route changes (e.g. browser back).
  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!open) return undefined;

    const onPointerDown = event => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const onKeyDown = event => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!user) return null;

  const initials = getInitials(user.name);
  const signOut = () => {
    logout();
    setOpen(false);
    navigate('/login', { replace: true, state: { signedOut: true } });
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen(value => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account menu for ${user.name}`}
        className={cx(
          'flex h-10 items-center gap-2 rounded-xl px-1 text-left transition hover:bg-slate-100 sm:pr-2',
          open && 'bg-slate-100'
        )}
      >
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-teal-700 text-[11px] font-semibold text-white shadow-sm ring-2 ring-white">
          {initials}
        </span>
        <span className="hidden min-w-0 sm:block">
          <span className="block max-w-[128px] truncate text-xs font-semibold text-navy-900">
            {user.name}
          </span>
          <span className="block max-w-[128px] truncate text-[10px] text-slate-500">
            {user.role}
          </span>
        </span>
        <ChevronDown
          size={14}
          className={cx(
            'hidden shrink-0 text-slate-400 transition sm:block',
            open && 'rotate-180'
          )}
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Account"
          className="absolute right-0 z-40 mt-2 w-72 max-w-[calc(100vw_-_1.5rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-navy-900/10"
        >
          <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50/70 px-4 py-3.5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-teal-700 text-xs font-semibold text-white ring-2 ring-white">
              {initials}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-navy-900">
                {user.name}
              </p>
              <p className="truncate text-xs text-slate-500">{user.email}</p>
              <p className="mt-1 inline-flex max-w-full truncate rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 ring-1 ring-slate-200">
                {user.role}
              </p>
            </div>
          </div>

          <div className="p-1.5">
            <Link
              to="/account"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-slate-700 transition hover:bg-slate-100"
            >
              <UserRound size={16} className="text-slate-400" />
              Account &amp; profile
            </Link>
            <button
              type="button"
              role="menuitem"
              onClick={signOut}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm text-red-600 transition hover:bg-red-50"
            >
              <LogOut size={16} />
              Sign out
            </button>
          </div>

          <p className="flex items-center gap-1.5 border-t border-slate-100 px-4 py-2.5 text-[10px] leading-4 text-slate-400">
            <ShieldCheck size={12} className="shrink-0" />
            Demo session — not production authentication.
          </p>
        </div>
      )}
    </div>
  );
}
