import { detectEventType, jsonDepth, MAX_PAYLOAD_DEPTH, redactHeaders } from '../src/services/ingestion.service.js';

// Pure-function unit tests only: no app import, no DB, no env mutation.
// (jest.config.js already supplies setupFiles + testTimeout.)

describe('redactHeaders', () => {
  test.each([
    'authorization',
    'proxy-authorization',
    'cookie',
    'set-cookie',
    'x-api-key',
    'x-auth-token',
  ])('redacts the sensitive header %s', (headerName) => {
    expect(redactHeaders({ [headerName]: 'secret-value' })).toEqual({
      [headerName]: '[REDACTED]',
    });
  });

  test.each([
    ['Authorization', 'Bearer token123'],
    ['AUTHORIZATION', 'Bearer token123'],
    ['CoOkIe', 'session=abc123'],
    ['Proxy-Authorization', 'Basic dXNlcjpwYXNz'],
    ['X-API-KEY', 'secret-key'],
    ['SET-COOKIE', 'session=abc123; HttpOnly'],
    ['X-Auth-Token', 'secret-token'],
  ])(
    'redacts %s case-insensitively and preserves the original key casing',
    (headerName, value) => {
      const result = redactHeaders({ [headerName]: value });
      expect(result).toEqual({ [headerName]: '[REDACTED]' });
      expect(Object.keys(result)).toEqual([headerName]);
    },
  );

  test('leaves non-sensitive headers unchanged, including non-string values', () => {
    const tags = ['alpha', 'beta'];
    const result = redactHeaders({
      'content-type': 'application/json',
      'x-request-id': 'req-123',
      'x-github-event': 'push',
      'x-count': 42,
      'x-enabled': true,
      'x-absent': null,
      'x-tags': tags,
    });

    expect(result).toEqual({
      'content-type': 'application/json',
      'x-request-id': 'req-123',
      'x-github-event': 'push',
      'x-count': 42,
      'x-enabled': true,
      'x-absent': null,
      'x-tags': ['alpha', 'beta'],
    });
    // Non-sensitive values are copied by reference (shallow copy).
    expect(result['x-tags']).toBe(tags);
  });

  test.each([
    ['empty string', ''],
    ['null', null],
    ['number 0', 0],
    ['number 12345', 12345],
    ['boolean false', false],
    ['array (e.g. set-cookie)', ['session=abc']],
  ])(
    'redacts authorization regardless of its value (%s)',
    (_label, value) => {
      expect(redactHeaders({ authorization: value })).toEqual({
        authorization: '[REDACTED]',
      });
    },
  );

  test('returns a new empty object for an empty object', () => {
    const input = {};
    const result = redactHeaders(input);
    expect(result).toEqual({});
    expect(result).not.toBe(input);
  });

  test('does not mutate the input and returns a new object', () => {
    const input = {
      authorization: 'Bearer secret-token',
      cookie: 'session=abc123',
      'content-type': 'application/json',
    };
    const snapshot = JSON.parse(JSON.stringify(input));

    const result = redactHeaders(input);

    expect(input).toEqual(snapshot);
    expect(result).not.toBe(input);

    result.authorization = 'changed-on-result';
    result['content-type'] = 'text/plain';
    result['x-new-header'] = 'added-on-result';

    expect(input).toEqual(snapshot);
    expect(input.authorization).toBe('Bearer secret-token');
  });

  // documents current behaviour; intuitively should be '[REDACTED]' — the key is lowercased but not trimmed, so a padded sensitive name slips through with its secret value.
  test('quirk E: whitespace-padded sensitive key is not redacted', () => {
    expect(redactHeaders({ ' authorization': 'Bearer x' })).toEqual({
      ' authorization': 'Bearer x',
    });
  });

  // documents current behaviour; intuitively should be {} — Object.entries on a nullish argument throws instead of treating it as no headers.
  test.each([
    ['null', null],
    ['undefined', undefined],
  ])('quirk F: throws TypeError for %s headers', (_label, headers) => {
    expect(() => redactHeaders(headers)).toThrow(TypeError);
  });

  // documents current behaviour; intuitively should be '[REDACTED]' — the denylist is an exact match against six names only, so other common credential-bearing header spellings are stored in full.
  test.each([
    'x-gitlab-token', // GitLab's plaintext webhook shared-secret header
    'x-access-token',
    'api-key',
    'x-goog-api-key',
    'ocp-apim-subscription-key',
  ])('quirk G: non-listed credential header %s is stored unredacted', (headerName) => {
    expect(redactHeaders({ [headerName]: 'secret-value' })).toEqual({
      [headerName]: 'secret-value',
    });
  });

  // documents current behaviour; intuitively should be '[REDACTED]' — underscore variants are not normalised to hyphens before the lookup.
  test.each([
    'x_api_key',
    'proxy_authorization',
    'x_auth_token',
  ])('quirk H: underscore variant %s is stored unredacted', (headerName) => {
    expect(redactHeaders({ [headerName]: 'secret-value' })).toEqual({
      [headerName]: 'secret-value',
    });
  });

  // documents current behaviour; intuitively should be '[REDACTED]' — signature headers are not in the sensitive list, so authentication proof for the stored payload is persisted in full.
  test.each([
    'x-hooktrace-signature',
    'stripe-signature',
    'x-hub-signature-256',
    'x-shopify-hmac-sha256',
  ])('quirk I: signature header %s is stored unredacted', (headerName) => {
    const value = 'sha256=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    expect(redactHeaders({ [headerName]: value })).toEqual({
      [headerName]: value,
    });
  });
});

describe('detectEventType', () => {
  const headersWithEveryCandidate = {
    'x-event-type': 'header.event',
    'x-github-event': 'push',
  };

  // Values that must be skipped at the first four candidate levels.
  const invalidCandidates = [
    ['number', 42],
    ['null', null],
    ['undefined', undefined],
    ['boolean true', true],
    ['boolean false', false],
    ['object', { nested: 'value' }],
    ['array', ['evt']],
    ['empty string', ''],
    ['whitespace-only string', '   '],
  ];

  test('prefers payload.event over payload.type, payload.eventType and both headers', () => {
    expect(
      detectEventType(
        {
          event: 'payment.success',
          type: 'checkout.session.completed',
          eventType: 'invoice.paid',
        },
        headersWithEveryCandidate,
      ),
    ).toBe('payment.success');
  });

  test('uses payload.type when payload.event is absent (stepwise removal)', () => {
    expect(
      detectEventType(
        { type: 'checkout.session.completed', eventType: 'invoice.paid' },
        headersWithEveryCandidate,
      ),
    ).toBe('checkout.session.completed');
  });

  test('uses payload.eventType when payload.event and payload.type are absent', () => {
    expect(
      detectEventType({ eventType: 'invoice.paid' }, headersWithEveryCandidate),
    ).toBe('invoice.paid');
  });

  test('uses x-event-type when no payload candidate is present', () => {
    expect(detectEventType({}, headersWithEveryCandidate)).toBe('header.event');
  });

  test('uses x-github-event prefixed with "github." when it is the only candidate', () => {
    expect(detectEventType({}, { 'x-github-event': 'push' })).toBe('github.push');
  });

  test('returns "unknown" when nothing matches', () => {
    expect(detectEventType({}, {})).toBe('unknown');
    expect(
      detectEventType(
        { event: undefined, type: undefined, eventType: undefined },
        { 'x-event-type': undefined, 'x-github-event': undefined },
      ),
    ).toBe('unknown');
  });

  test('trims surrounding whitespace from the winning value', () => {
    expect(detectEventType({ event: '  payment.success  ' }, {})).toBe('payment.success');
    expect(detectEventType({}, { 'x-event-type': '  custom.event  ' })).toBe('custom.event');
    expect(detectEventType({ type: '\t invoice.paid \n' }, {})).toBe('invoice.paid');
  });

  test.each(invalidCandidates)(
    'skips invalid payload.event (%s) and falls through to payload.type',
    (_label, value) => {
      expect(
        detectEventType(
          { event: value, type: 'fallback.type', eventType: 'fallback.eventType' },
          { 'x-event-type': 'fallback.header', 'x-github-event': 'push' },
        ),
      ).toBe('fallback.type');
    },
  );

  test.each(invalidCandidates)(
    'skips invalid payload.type (%s) and falls through to payload.eventType',
    (_label, value) => {
      expect(
        detectEventType(
          { type: value, eventType: 'fallback.eventType' },
          { 'x-event-type': 'fallback.header', 'x-github-event': 'push' },
        ),
      ).toBe('fallback.eventType');
    },
  );

  test.each(invalidCandidates)(
    'skips invalid payload.eventType (%s) and falls through to x-event-type',
    (_label, value) => {
      expect(
        detectEventType(
          { eventType: value },
          { 'x-event-type': 'fallback.header.event', 'x-github-event': 'push' },
        ),
      ).toBe('fallback.header.event');
    },
  );

  test.each(invalidCandidates)(
    'skips invalid x-event-type (%s) and falls through to x-github-event',
    (_label, value) => {
      expect(
        detectEventType({}, { 'x-event-type': value, 'x-github-event': 'push' }),
      ).toBe('github.push');
    },
  );

  // The x-github-event level does NOT skip every invalid value (see quirks A/B):
  // only falsy ones reach "unknown" here.
  test.each([
    ['number 0', 0],
    ['boolean false', false],
    ['null', null],
    ['undefined', undefined],
    ['empty string', ''],
    ['NaN', NaN],
  ])(
    'skips falsy x-github-event (%s) and returns "unknown"',
    (_label, value) => {
      expect(detectEventType({}, { 'x-github-event': value })).toBe('unknown');
    },
  );

  test('returns "unknown" when every candidate is invalid', () => {
    expect(
      detectEventType(
        { event: 42, type: null, eventType: { nested: true } },
        { 'x-event-type': ['not-a-string'], 'x-github-event': 0 },
      ),
    ).toBe('unknown');
  });

  test('leaves a value of exactly 120 characters unchanged', () => {
    const value = 'a'.repeat(120);
    const result = detectEventType({ event: value }, {});
    expect(result).toBe(value);
    expect(result).toHaveLength(120);
  });

  test('truncates a 121-character value to 120 characters', () => {
    const result = detectEventType({ event: 'a'.repeat(121) }, {});
    expect(result).toBe('a'.repeat(120));
    expect(result).toHaveLength(120);
  });

  test('truncates a 200-character value to its first 120 characters', () => {
    const value = `${'a'.repeat(119)}${'b'.repeat(81)}`;
    expect(value).toHaveLength(200);
    const result = detectEventType({ event: value }, {});
    expect(result).toBe(`${'a'.repeat(119)}b`);
    expect(result).toHaveLength(120);
  });

  test('trims before slicing, so a padded 120-character core is unchanged', () => {
    const result = detectEventType({ event: `   ${'c'.repeat(120)}   ` }, {});
    expect(result).toBe('c'.repeat(120));
    expect(result).toHaveLength(120);
  });

  test('trims before slicing a padded over-long value', () => {
    expect(detectEventType({ event: `  ${'d'.repeat(121)}  ` }, {})).toBe('d'.repeat(120));
  });

  test('counts the "github." prefix towards the 120-character limit', () => {
    const result = detectEventType({}, { 'x-github-event': 'e'.repeat(200) });
    expect(result).toBe(`github.${'e'.repeat(113)}`);
    expect(result).toHaveLength(120);
  });

  test('leaves a github value unchanged when prefix + value is exactly 120 characters', () => {
    const result = detectEventType({}, { 'x-github-event': 'e'.repeat(113) });
    expect(result).toBe(`github.${'e'.repeat(113)}`);
    expect(result).toHaveLength(120);
  });

  test('handles a null payload with fallback headers', () => {
    expect(detectEventType(null, { 'x-event-type': 'custom.event' })).toBe('custom.event');
    expect(detectEventType(null, { 'x-github-event': 'push' })).toBe('github.push');
  });

  test('returns "unknown" for a null payload without fallback headers', () => {
    expect(detectEventType(null, {})).toBe('unknown');
  });

  test('handles an array payload with fallback headers', () => {
    expect(detectEventType([], { 'x-event-type': 'custom.event' })).toBe('custom.event');
    expect(detectEventType([1, 2, 3], { 'x-github-event': 'push' })).toBe('github.push');
  });

  test('returns "unknown" for an array payload without fallback headers', () => {
    expect(detectEventType([], {})).toBe('unknown');
    expect(detectEventType(['payment.success'], {})).toBe('unknown');
  });

  test('handles primitive payloads by falling through to headers', () => {
    expect(detectEventType('raw-string-payload', { 'x-event-type': 'custom.event' })).toBe(
      'custom.event',
    );
    expect(detectEventType(42, {})).toBe('unknown');
    expect(detectEventType(undefined, {})).toBe('unknown');
  });

  // documents current behaviour; intuitively should be 'unknown' — the 'github.' prefix is glued on before the blank check, so 'github.   ' trims to 'github.' and wins.
  test('quirk A: whitespace-only x-github-event returns "github."', () => {
    expect(detectEventType({}, { 'x-github-event': '   ' })).toBe('github.');
  });

  // documents current behaviour; intuitively should be 'github.push' — trim only removes outer whitespace of the prefixed string, so padding after the dot survives.
  test('quirk A: padding inside x-github-event survives after the prefix', () => {
    expect(detectEventType({}, { 'x-github-event': '  push  ' })).toBe('github.  push');
  });

  // documents current behaviour; intuitively should be 'unknown' — truthy non-string x-github-event values should be skipped like the payload candidates, not coerced by the template literal (falsy 0/false still skip, see the falsy test above).
  test.each([
    [['push', 'pull_request'], 'github.push,pull_request'],
    [123, 'github.123'],
  ])(
    'quirk B: truthy non-string x-github-event (%p) is coerced',
    (value, expected) => {
      expect(detectEventType({}, { 'x-github-event': value })).toBe(expected);
    },
  );

  // documents current behaviour; intuitively should be 'payment.success' — the candidates array reads headers['x-event-type'] eagerly, so nullish headers throws even though payload.event would have won.
  test.each([
    ['undefined', undefined],
    ['null', null],
  ])(
    'quirk C: throws TypeError for %s headers even when payload.event is present',
    (_label, headers) => {
      expect(() => detectEventType({ event: 'payment.success' }, headers)).toThrow(TypeError);
    },
  );

  // documents current behaviour; intuitively should be 'github.push' / 'x' if header names matched case-insensitively like redactHeaders — in the real Express flow Node lowercases header names first, so production never sends these casings.
  test('quirk D: capitalised header names are ignored', () => {
    expect(detectEventType({}, { 'X-GitHub-Event': 'push' })).toBe('unknown');
    expect(detectEventType({}, { 'X-Event-Type': 'x' })).toBe('unknown');
  });
});

describe('jsonDepth', () => {
  test.each([
    [42, 0],
    ['text', 0],
    [null, 0],
    [{}, 1],
    [[], 1],
    [{ a: 1 }, 1],
    [{ a: { b: [1, { c: 2 }] } }, 4],
    [[[[]]], 3],
  ])('jsonDepth(%j) is %i', (value, expected) => {
    expect(jsonDepth(value)).toBe(expected);
  });

  test('handles very deep input without a stack overflow', () => {
    let value = {};
    for (let i = 0; i < 100_000; i += 1) value = { next: value };
    expect(jsonDepth(value)).toBeGreaterThan(MAX_PAYLOAD_DEPTH);
  });
});
