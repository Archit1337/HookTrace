import axios from 'axios';

/*
 * One configured Axios instance for the whole app.
 *  - baseURL "/api": same origin (Vite proxy in dev, Express in production).
 *  - withCredentials: send the httpOnly auth cookie with every request.
 *  - The response interceptor unwraps our { success, data } envelope and turns
 *    every failure into an ApiError with a readable message, so components
 *    only ever deal with `data` or `error.message`.
 */
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
  timeout: 15000,
});

export class ApiError extends Error {
  constructor(message, { status, code, details } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

api.interceptors.response.use(
  (response) => response.data.data,
  (error) => {
    if (error.response) {
      const { status, data } = error.response;
      const message = data?.error?.message || `Request failed (${status})`;
      if (status === 401) window.dispatchEvent(new CustomEvent('hooktrace:unauthorized'));
      return Promise.reject(new ApiError(message, { status, code: data?.error?.code, details: data?.error?.details }));
    }
    if (error.code === 'ECONNABORTED') {
      return Promise.reject(new ApiError('The server took too long to respond.', { code: 'TIMEOUT' }));
    }
    return Promise.reject(new ApiError('Cannot reach the HookTrace server. Is the backend running?', { code: 'NETWORK' }));
  },
);

/** Drops empty values so the URL only contains filters the user actually set. */
export function cleanParams(params) {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== '' && value !== undefined && value !== null),
  );
}
