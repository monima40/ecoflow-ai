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
