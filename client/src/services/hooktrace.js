import { api, cleanParams } from './api.js';

/*
 * Fired after anything that changes the set of events or their status
 * (replay, test send, demo data, deleting an endpoint), so always-visible
 * views such as the sidebar's failed badge refresh at once instead of
 * waiting for their next poll.
 */
export const EVENTS_CHANGED = 'hooktrace:events-changed';
const announce = (result) => {
  window.dispatchEvent(new Event(EVENTS_CHANGED));
  return result;
};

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
  remove: (id) => api.delete(`/endpoints/${id}`).then(announce),
  rotateSecret: (id) => api.post(`/endpoints/${id}/rotate-secret`),
  removeSecret: (id) => api.delete(`/endpoints/${id}/secret`),
};

export const eventsApi = {
  list: (filters) => api.get('/events', { params: cleanParams(filters) }),
  get: (id) => api.get(`/events/${id}`),
  attempts: (id) => api.get(`/events/${id}/attempts`),
  replay: (id) => api.post(`/events/${id}/replay`).then(announce, (err) => {
    announce(); // a refused replay (409) can still mean the status moved on
    throw err;
  }),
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
  seed: () => api.post('/demo/seed').then(announce),
  clear: () => api.delete('/demo').then(announce),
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
  // processing runs just after the 202, so refresh once now and once it has had time to finish
  if (response.ok) {
    announce();
    setTimeout(announce, 1500);
  }
  return { status: response.status, ok: response.ok, body };
}
