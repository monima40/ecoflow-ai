
import axios from "axios";

const SESSION_KEY = "ecoflow_auth_session";

const API = axios.create({
  baseURL: `${import.meta.env.VITE_API_URL}/api`,
  headers: {
    "Content-Type": "application/json",
  },
});

// Attach the saved JWT token (if any) to every API request.
// This reads the same session storage key used by the auth system.
API.interceptors.request.use((config) => {
  try {
    const raw =
      localStorage.getItem(SESSION_KEY) ||
      sessionStorage.getItem(SESSION_KEY);
    if (raw) {
      const session = JSON.parse(raw);
      if (session?.token) {
        config.headers = config.headers || {};
        if (!config.headers.Authorization) {
          config.headers.Authorization = `Bearer ${session.token}`;
        }
      }
    }
  } catch {
    // If storage is unavailable, continue without a token.
  }
  return config;
});

export default API;
