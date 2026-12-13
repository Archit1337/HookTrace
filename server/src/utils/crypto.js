import crypto from 'node:crypto';
import env from '../config/env.js';

/*
 * Why encryption and not hashing for signing secrets?
 * --------------------------------------------------
 * To verify an HMAC signature we must recompute HMAC(secret, body), which
 * needs the original secret. A hash is one-way, so a hashed secret could
 * never be used for verification. We therefore encrypt the secret at rest
 * with AES-256-GCM (authenticated encryption) using a server-side key
 * that lives only in environment variables, never in the database.
 */

const KEY = Buffer.from(env.ENCRYPTION_KEY, 'hex');

/** Encrypts text and returns "iv:authTag:ciphertext" (all base64). */
export function encrypt(plainText) {
  const iv = crypto.randomBytes(12); // 96-bit IV is the recommended size for GCM
  const cipher = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return [iv, authTag, encrypted].map((part) => part.toString('base64')).join(':');
}

/** Reverses encrypt(). Throws if the data was tampered with (GCM auth check). */
export function decrypt(payload) {
  const [iv, authTag, encrypted] = payload.split(':').map((part) => Buffer.from(part, 'base64'));
  const decipher = crypto.createDecipheriv('aes-256-gcm', KEY, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
}

/** Computes the signature a sender must put in the X-HookTrace-Signature header. */
export function signPayload(secret, rawBody) {
  return 'sha256=' + crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}

/**
 * Compares a received signature with the expected one in constant time.
 * A normal === comparison returns early on the first different character,
 * which can leak how much of a guess was correct (a timing attack).
 */
export function verifySignature(secret, rawBody, receivedSignature) {
  if (typeof receivedSignature !== 'string') return false;
  const expected = Buffer.from(signPayload(secret, rawBody));
  const received = Buffer.from(receivedSignature.trim());
  if (expected.length !== received.length) return false;
  return crypto.timingSafeEqual(expected, received);
}
