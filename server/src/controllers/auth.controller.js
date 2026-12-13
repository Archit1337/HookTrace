import { AUTH_COOKIE, authCookieOptions, signToken } from '../middleware/auth.js';
import * as authService from '../services/auth.service.js';

/*
 * Controllers translate HTTP <-> service calls. They read validated input
 * (req.validated), call a service, and send a response. No business logic here.
 */

function sendSession(res, status, user) {
  res.cookie(AUTH_COOKIE, signToken(user._id), authCookieOptions);
  res.status(status).json({ success: true, data: { user: user.toPublicJSON() } });
}

export async function register(req, res) {
  const user = await authService.registerUser(req.validated.body);
  sendSession(res, 201, user);
}

export async function login(req, res) {
  const user = await authService.authenticate(req.validated.body);
  sendSession(res, 200, user);
}

export function logout(req, res) {
  const { maxAge, ...clearOptions } = authCookieOptions; // eslint-disable-line no-unused-vars
  res.clearCookie(AUTH_COOKIE, clearOptions);
  res.json({ success: true, data: { message: 'Logged out' } });
}

export function me(req, res) {
  res.json({ success: true, data: { user: req.user.toPublicJSON() } });
}

export async function updateProfile(req, res) {
  req.user.name = req.validated.body.name;
  await req.user.save();
  res.json({ success: true, data: { user: req.user.toPublicJSON() } });
}

export async function changePassword(req, res) {
  await authService.changePassword(req.user._id, req.validated.body);
  res.json({ success: true, data: { message: 'Password updated' } });
}
