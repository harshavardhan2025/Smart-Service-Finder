import { getAuthToken } from "./common";

const BASE_URL = "/api";

const apiClient = async (endpoint, options = {}) => {
  const token = getAuthToken();
  const headers = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  try {
    const response = await fetch(`${BASE_URL}${endpoint.startsWith("/") ? "" : "/"}${endpoint}`, {
      ...options,
      headers,
    });
    if (response.status === 204) {
      return { data: null, error: null, status: 204 };
    }
    const text = await response.text();
    let parsed = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = null;
      }
    }
    if (!response.ok) {
      const msg = (parsed && (parsed.error || parsed.message)) || `HTTP ${response.status}`;
      return { data: null, error: msg, status: response.status };
    }
    return { data: parsed, error: null, status: response.status };
  } catch (err) {
    console.error(`[API] ${endpoint}:`, err.message);
    return { data: null, error: err.message, status: 0 };
  }
};

export const api = {
  get: (url, opts) => apiClient(url, { method: "GET", ...opts }),
  post: (url, body, opts) => apiClient(url, { method: "POST", body: JSON.stringify(body), ...opts }),
  put: (url, body, opts) => apiClient(url, { method: "PUT", body: JSON.stringify(body), ...opts }),
  patch: (url, body, opts) => apiClient(url, { method: "PATCH", body: JSON.stringify(body), ...opts }),
  delete: (url, opts) => apiClient(url, { method: "DELETE", ...opts }),
};

export default api;
