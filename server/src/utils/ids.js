import crypto from 'node:crypto';

const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';

/**
 * Generates a short, URL-safe, random public id such as "evt_k3j9x0q2m1za8b7c".
 * We expose these instead of MongoDB ObjectIds: they are not guessable
 * (ObjectIds partly encode a timestamp and counter) and the prefix tells
 * you what kind of object an id refers to.
 */
export function publicId(prefix, length = 16) {
  let id = '';
  for (let i = 0; i < length; i += 1) {
    // randomInt draws uniformly from [0, 36). The old `byte % 36` was slightly
    // biased: 256 isn't a multiple of 36, so 'a'-'d' came up 8/256 of the time
    // instead of 7/256 (modulo bias).
    id += ALPHABET[crypto.randomInt(ALPHABET.length)];
  }
  return `${prefix}_${id}`;
}

export const newEndpointId = () => publicId('ep');
export const newEventId = () => publicId('evt');
export const newSigningSecret = () => `whsec_${crypto.randomBytes(24).toString('base64url')}`;
