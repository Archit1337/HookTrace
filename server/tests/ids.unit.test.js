import { newEndpointId, newEventId, newSigningSecret, publicId } from '../src/utils/ids.js';

describe('publicId', () => {
  test('has the prefix, an underscore and 16 characters from the alphabet', () => {
    expect(newEventId()).toMatch(/^evt_[0-9a-z]{16}$/);
    expect(newEndpointId()).toMatch(/^ep_[0-9a-z]{16}$/);
    expect(publicId('x', 5)).toMatch(/^x_[0-9a-z]{5}$/);
  });

  test('does not repeat across many calls', () => {
    const ids = new Set(Array.from({ length: 5000 }, () => newEventId()));
    expect(ids.size).toBe(5000);
  });

  test('uses every character roughly equally (no modulo bias)', () => {
    // 36 characters x 10,000 expected each = 360,000 draws.
    const counts = new Map();
    for (let i = 0; i < 22_500; i += 1) {
      for (const ch of publicId('t').slice(2)) counts.set(ch, (counts.get(ch) ?? 0) + 1);
    }
    expect(counts.size).toBe(36);
    // The old `byte % 36` gave 'a'-'d' ~11,250 hits vs ~9,840 for the rest.
    // With uniform draws every count stays well inside 10,000 +/- 500 (about 5 standard deviations).
    for (const n of counts.values()) {
      expect(n).toBeGreaterThan(9_500);
      expect(n).toBeLessThan(10_500);
    }
  });
});

describe('newSigningSecret', () => {
  test('is whsec_ followed by 32 base64url characters (24 random bytes)', () => {
    expect(newSigningSecret()).toMatch(/^whsec_[A-Za-z0-9_-]{32}$/);
  });
});
