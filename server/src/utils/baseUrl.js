import env from '../config/env.js';

/**
 * The public base URL used to build webhook URLs shown to users.
 * Prefer the configured PUBLIC_BASE_URL (correct behind proxies / in production);
 * fall back to the host the request came in on.
 */
export function publicBaseUrl(req) {
  if (env.PUBLIC_BASE_URL) return env.PUBLIC_BASE_URL.replace(/\/$/, '');
  return `${req.protocol}://${req.get('host')}`;
}
