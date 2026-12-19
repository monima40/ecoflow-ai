
import axios from "axios";

const SESSION_KEY = "ecoflow_auth_session";

const API = axios.create({
  timeout: 15000,
  baseURL: `${import.meta.env.VITE_API_URL}/api`,
  headers: {
    "Content-Type": "application/json",
  },
});

function currentToken() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) ||
      sessionStorage.getItem(SESSION_KEY) || 'null')?.token;
  } catch { return null; }
}

API.interceptors.request.use(config => {
  const token = currentToken();
  if (token && !config.headers.Authorization && config.url !== '/auth/login') {
    config.headers.Authorization = 'Bearer ' + token;
  }
  return config;
}, undefined, { synchronous: true });

API.interceptors.response.use(response => response, error => {
  const token = currentToken();
  if (error.response?.status === 401 && token &&
      error.config?.headers?.Authorization === 'Bearer ' + token) {
    window.dispatchEvent(new Event('ecoflow:expired'));
  }
  return Promise.reject(error);
});
export default API;
