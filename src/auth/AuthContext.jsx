import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useEffect,
  useState,
} from 'react';
import * as authService from './authService';

const AuthContext = createContext(null);

/**
 * Frontend-only authentication provider.
 *
 * The session lives outside the dashboard store so it can later be replaced
 * with real API/session handling without touching pages, charts or data.
 */
export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => authService.loadSession());

  const login = useCallback(async ({ email, password, remember = true }) => {
    const nextSession = {
      ...(await authService.login({ email, password })),
      remember,
    };

    authService.saveSession(nextSession);
    setSession(nextSession);
    return nextSession;
  }, []);

  const logout = useCallback(() => {
    authService.clearSession();
    setSession(null);
  }, []);

  useEffect(() => {
    const sync = event => {
      if (event.key === authService.SESSION_KEY || event.key === null) {
        setSession(authService.loadSession());
      }
    };
    window.addEventListener('storage', sync);
    window.addEventListener('ecoflow:expired', logout);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('ecoflow:expired', logout);
    };
  }, [logout]);

  /** Demo-only profile editing; persists in the browser session. */
  const updateProfile = useCallback(patch => {
    setSession(current => {
      if (!current) return current;
      const next = {
        ...current,
        user: { ...current.user, ...patch },
      };
      authService.saveSession(next);
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({
      user: session?.user ?? null,
      session,
      isAuthenticated: Boolean(session?.user),
      login,
      logout,
      updateProfile,
    }),
    [session, login, logout, updateProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }
  return context;
}
