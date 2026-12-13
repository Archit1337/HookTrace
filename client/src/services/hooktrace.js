import { api, cleanParams } from './api.js';

/*
 * Every backend call the UI makes lives here, grouped by resource.
 * Components import these functions instead of building URLs themselves,
 * so an API change only needs updating in one file.
 */

export const authApi = {
  me: () => api.get('/auth/me'),
  login: (credentials) => api.post('/auth/login', credentials),
  register: (details) => api.post('/auth/register', details),
  logout: () => api.post('/auth/logout'),
  updateProfile: (changes) => api.patch('/auth/profile', changes),
  changePassword: (body) => api.post('/auth/change-password', body),
};

export const endpointsApi = {
  list: () => api.get('/endpoints'),
  get: (id) => api.get(`/endpoints/${id}`),
  create: (body) => api.post('/endpoints', body),
  update: (id, changes) => api.patch(`/endpoints/${id}`, changes),
  remove: (id) => api.delete(`/endpoints/${id}`),
  rotateSecret: (id) => api.post(`/endpoints/${id}/rotate-secret`),
  removeSecret: (id) => api.delete(`/endpoints/${id}/secret`),
};

export const eventsApi = {
  list: (filters) => api.get('/events', { params: cleanParams(filters) }),
  get: (id) => api.get(`/events/${id}`),
  attempts: (id) => api.get(`/events/${id}/attempts`),
  replay: (id) => api.post(`/events/${id}/replay`),
  stats: (range = '7d') => api.get('/events/stats', { params: { range } }),
  types: () => api.get('/events/types'),
};

export const systemApi = {
  /** GET /api/health, timed so the sidebar can show real API round-trip latency. */
  health: async () => {
    const started = performance.now();
    const data = await api.get('/health');
    return { ...data, latencyMs: Math.round(performance.now() - started) };
  },
};

export const demoApi = {
  seed: () => api.post('/demo/seed'),
  clear: () => api.delete('/demo'),
};

/**
 * Sends a test webhook exactly like an external service would: a plain POST
 * of raw JSON to the public ingestion URL. Uses fetch (not the api instance)
 * because this request is not part of the authenticated API.
 */
export async function sendTestWebhook(endpointId, rawBody, headers = {}) {
  const base = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
  const response = await fetch(`${base}/webhooks/${endpointId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: rawBody,
    credentials: 'omit',
  });
  const body = await response.json().catch(() => null);
  return { status: response.status, ok: response.ok, body };
}
