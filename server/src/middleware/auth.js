import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import User from '../models/User.js';
import ApiError from '../utils/ApiError.js';

export const AUTH_COOKIE = 'ht_token';

export const authCookieOptions = {
  httpOnly: true, // JavaScript in the browser cannot read it -> safe from XSS token theft
  sameSite: 'lax', // not sent on cross-site POSTs -> basic CSRF protection
  secure: env.isProduction, // HTTPS-only in production
  maxAge: 7 * 24 * 60 * 60 * 1000,
  path: '/',
};

export function signToken(userId) {
  return jwt.sign({ sub: userId.toString() }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN });
}

/**
 * Protects a route. Reads the JWT from the httpOnly cookie (browser) or an
 * "Authorization: Bearer <token>" header (API clients like Postman),
 * verifies it, loads the user and attaches it as req.user.
 */
export async function requireAuth(req, res, next) {
  const header = req.get('authorization');
  const bearer = header?.startsWith('Bearer ') ? header.slice(7) : null;
  const token = req.cookies?.[AUTH_COOKIE] || bearer;

  if (!token) throw ApiError.unauthorized();

  let payload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET);
  } catch {
    throw ApiError.unauthorized('Your session has expired. Please log in again.');
  }

  // The token may be valid but the account deleted, so we confirm the user still exists.
  const user = await User.findById(payload.sub);
  if (!user) throw ApiError.unauthorized('Account no longer exists');

  req.user = user;
  next();
}
