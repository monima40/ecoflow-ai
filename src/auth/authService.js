// /**
//  * EcoFlow AI — DEMO authentication service
//  * ---------------------------------------------------------------------------
//  * This file is intentionally a frontend-only demonstration. It does NOT
//  * verify passwords and must never be treated as production security.
//  *
//  * When the backend is ready, replace the implementation of `login()` with a
//  * real API request (for example POST /api/auth/login) and have `loadSession`
//  * read the resulting token/session. The rest of the app only depends on the
//  * small interface exported here:
//  *
//  *   login({ email, password })  -> Promise<session>
//  *   loadSession()               -> session | null
//  *   saveSession(session)        -> void
//  *   clearSession()              -> void
//  *
//  * Keeping this adapter isolated means no dashboard component needs to know
//  * whether authentication is demo-only or backed by a real API.
//  */
// import { seedUsers } from '../lib/engine';

// export const SESSION_KEY = 'ecoflow_auth_session';
// export const MIN_PASSWORD_LENGTH = 6;
// export const DEMO_EMAIL = 'rahim@greentex.com.bd';
// export const DEMO_PASSWORD = 'ecoflow-demo';

// /**
//  * Demo directory only. These are the existing sample profiles from the
//  * prototype; no passwords are stored. The directory lets the demo show the
//  * person's name/role for a matching email. Unknown emails still work.
//  */
// const DEMO_ACCOUNTS = seedUsers()
//   .filter(user => user.active)
//   .map(({ id, name, email, role }) => ({ id, name, email, role }));

// const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

// const nameFromEmail = email =>
//   email
//     .split('@')[0]
//     .split(/[._-]+/)
//     .filter(Boolean)
//     .map(part => part.charAt(0).toUpperCase() + part.slice(1))
//     .join(' ') || 'Demo User';

// const getStorage = kind => {
//   if (typeof window === 'undefined') return null;
//   try {
//     return kind === 'local' ? window.localStorage : window.sessionStorage;
//   } catch {
//     return null;
//   }
// };

// const readFrom = (storage, remember) => {
//   if (!storage) return null;
//   try {
//     const raw = storage.getItem(SESSION_KEY);
//     if (!raw) return null;
//     const parsed = JSON.parse(raw);
//     if (!parsed || !parsed.user || !parsed.user.email) return null;
//     return { ...parsed, remember };
//   } catch {
//     return null;
//   }
// };

// /**
//  * Demo login. Any valid email and a password of 6+ characters is accepted.
//  * A real backend implementation should assign the session from the API
//  * response instead of building it in the browser.
//  */
// export async function login({ email, password } = {}) {
//   await wait(550); // Simulate a short network request so loading states are visible.

//   const normalizedEmail = String(email || '').trim().toLowerCase();

//   if (!EMAIL_RE.test(normalizedEmail)) {
//     throw new Error('Enter a valid email address to continue.');
//   }
//   if (!password || String(password).length < MIN_PASSWORD_LENGTH) {
//     throw new Error(`In this demo, the password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
//   }

//   const account = DEMO_ACCOUNTS.find(
//     item => item.email.toLowerCase() === normalizedEmail
//   );

//   return {
//     mode: 'demo',
//     issuedAt: new Date().toISOString(),
//     user: {
//       id: account?.id ?? 'demo-user',
//       name: account?.name ?? nameFromEmail(normalizedEmail),
//       email: normalizedEmail,
//       role: account?.role ?? 'Demo User',
//     },
//   };
// }

// /** Read a persisted session, preferring the "remember me" localStorage copy. */
// export function loadSession() {
//   return (
//     readFrom(getStorage('local'), true) ||
//     readFrom(getStorage('session'), false)
//   );
// }

// /**
//  * Persist the session. "Remember me" uses localStorage so it survives a
//  * browser restart; otherwise sessionStorage lasts for the current tab only.
//  * Both stores are cleared first so only one copy can ever exist.
//  */
// export function saveSession(session) {
//   if (!session) return;
//   clearSession();

//   const storage = getStorage(session.remember ? 'local' : 'session');
//   if (!storage) return;

//   try {
//     storage.setItem(SESSION_KEY, JSON.stringify(session));
//   } catch {
//     // Storage may be unavailable (private mode/quota). The in-memory session
//     // still works for the current page, it just will not survive a refresh.
//   }
// }

// /** Remove any persisted demo session from both storage areas. */
// export function clearSession() {
//   for (const storage of [getStorage('local'), getStorage('session')]) {
//     try {
//       storage?.removeItem(SESSION_KEY);
//     } catch {
//       // Ignore storage access errors.
//     }
//   }
// }




import API from '../lib/api';

export const SESSION_KEY = 'ecoflow_auth_session';
export const MIN_PASSWORD_LENGTH = 6;

// Real backend login
export async function login({ email, password } = {}) {
  try {
    const response = await API.post('/auth/login', {
      email: String(email || '').trim().toLowerCase(),
      password,
    });

    return {
      mode: 'api',
      issuedAt: new Date().toISOString(),
      token: response.data.token,
      user: response.data.user,
    };
  } catch (error) {
    const message =
      error.response?.data?.message ||
      'Unable to connect to EcoFlow AI. Please try again.';

    throw new Error(message);
  }
}

// Access browser storage safely
const getStorage = kind => {
  if (typeof window === 'undefined') return null;

  try {
    return kind === 'local'
      ? window.localStorage
      : window.sessionStorage;
  } catch {
    return null;
  }
};

// Read saved login session
const readFrom = (storage, remember) => {
  if (!storage) return null;

  try {
    const raw = storage.getItem(SESSION_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw);

    if (!parsed?.token || !parsed?.user?.email) {
      return null;
    }

    return { ...parsed, remember };
  } catch {
    return null;
  }
};

export function loadSession() {
  return (
    readFrom(getStorage('local'), true) ||
    readFrom(getStorage('session'), false)
  );
}

// Save token and user information
export function saveSession(session) {
  if (!session) return;

  clearSession();

  const storage = getStorage(
    session.remember ? 'local' : 'session'
  );

  if (!storage) return;

  try {
    storage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    console.error('Unable to save login session.');
  }
}

// Clear login session
export function clearSession() {
  for (const storage of [
    getStorage('local'),
    getStorage('session'),
  ]) {
    try {
      storage?.removeItem(SESSION_KEY);
    } catch {
      // Ignore storage errors.
    }
  }
}
