// @vitest-environment node
import { createHmac } from 'node:crypto';
import { describe, expect, test } from 'vitest';
import { cleanParams } from '../services/api.js';
import { formatBytes, formatDuration, httpStatusTone } from '../utils/format.js';
import { curlCommand, escapeSingleQuote, eventToCurl, hmacSignature } from '../utils/samples.js';

describe('formatting helpers', () => {
  test('formatDuration', () => {
    expect(formatDuration(null)).toBe('—');
    expect(formatDuration(245)).toBe('245 ms');
    expect(formatDuration(1500)).toBe('1.50 s');
  });

  test('formatBytes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
  });

  test('httpStatusTone groups status codes', () => {
    expect(httpStatusTone(200)).toBe('text-ok');
    expect(httpStatusTone(422)).toBe('text-wait');
    expect(httpStatusTone(503)).toBe('text-fail');
    expect(httpStatusTone(null)).toBe('text-faint');
  });
});

describe('cleanParams', () => {
  test('drops empty filter values so they are not sent to the API', () => {
    expect(cleanParams({ status: 'failed', q: '', endpoint: undefined, page: 1, to: null })).toEqual({ status: 'failed', page: 1 });
  });
});

describe('webhook signing', () => {
  test('browser HMAC (Web Crypto) matches the server HMAC (Node crypto)', async () => {
    const secret = 'whsec_test_secret';
    const body = JSON.stringify({ event: 'payment.success', amount: 2000 });
    const expected = 'sha256=' + createHmac('sha256', secret).update(body).digest('hex');
    expect(await hmacSignature(secret, body)).toBe(expected);
  });

  test('curlCommand includes the URL, JSON body and optional simulate header', () => {
    const cmd = curlCommand('http://localhost:5000/api/webhooks/ep_x', { a: 1 }, { simulate: 'fail-once' });
    expect(cmd).toContain('curl -X POST "http://localhost:5000/api/webhooks/ep_x"');
    expect(cmd).toContain("-d '{\"a\":1}'");
    expect(cmd).toContain('X-HookTrace-Simulate: fail-once');
  });

  test('curlCommand escapes single quotes in the body when signed', () => {
    const cmd = curlCommand('http://localhost:5000/api/webhooks/ep_x', { note: "it's" }, { signed: true });
    expect(cmd).toContain("-d '{\"note\":\"it'\\''s\"}'");
    expect(cmd).toContain('$(printf');
  });
});

describe('escapeSingleQuote', () => {
  test('passes values without single quotes through unchanged', () => {
    expect(escapeSingleQuote('hello world')).toBe('hello world');
  });

  test('escapes a single quote', () => {
    expect(escapeSingleQuote("it's")).toBe("it'\\''s");
  });

  test('escapes multiple single quotes', () => {
    expect(escapeSingleQuote("a'b'c")).toBe("a'\\''b'\\''c");
  });
});

describe('eventToCurl', () => {
  test('builds the endpoint URL and trims a trailing slash from the base URL', () => {
    const cmd = eventToCurl(
      {
        endpoint: { id: 'ep_123' },
        payload: { a: 1 },
        headers: {},
      },
      'http://localhost:5000/',
    );
    expect(cmd).toContain("curl -X POST 'http://localhost:5000/api/webhooks/ep_123'");
    expect(cmd).toContain("-d '{\"a\":1}'");
  });

  test('does not duplicate Content-Type', () => {
    const cmd = eventToCurl(
      {
        endpoint: { id: 'ep_123' },
        payload: { a: 1 },
        headers: { 'Content-Type': 'application/json', 'X-Custom': 'visible' },
      },
      'http://localhost:5000',
    );
    expect(cmd.split('Content-Type: application/json').length - 1).toBe(1);
    expect(cmd).toContain("-H 'X-Custom: visible'");
  });

  test('skips an uppercase CONTENT-TYPE header', () => {
    const cmd = eventToCurl(
      {
        endpoint: { id: 'ep_123' },
        payload: { a: 1 },
        headers: { 'CONTENT-TYPE': 'text/plain', 'X-Custom': 'visible' },
      },
      'http://localhost:5000',
    );
    expect(cmd.split('Content-Type: application/json').length - 1).toBe(1);
    expect(cmd).not.toContain('text/plain');
    expect(cmd).toContain("-H 'X-Custom: visible'");
  });

  test('skips headers whose value is [REDACTED]', () => {
    const cmd = eventToCurl(
      {
        endpoint: { id: 'ep_123' },
        payload: { a: 1 },
        headers: { 'X-Api-Key': '[REDACTED]', 'X-Custom': 'visible' },
      },
      'http://localhost:5000',
    );
    expect(cmd).not.toContain('[REDACTED]');
    expect(cmd).not.toContain('X-Api-Key');
    expect(cmd).toContain("-H 'X-Custom: visible'");
  });

  test('skips x-forwarded-* and x-real-ip headers', () => {
    const cmd = eventToCurl(
      {
        endpoint: { id: 'ep_123' },
        payload: { a: 1 },
        headers: {
          'X-Forwarded-For': '203.0.113.10',
          'x-forwarded-proto': 'https',
          'X-Real-IP': '198.51.100.7',
          'X-Custom': 'visible',
        },
      },
      'http://localhost:5000',
    );
    expect(cmd).not.toContain('X-Forwarded-For');
    expect(cmd).not.toContain('x-forwarded-proto');
    expect(cmd).not.toContain('X-Real-IP');
    expect(cmd).toContain("-H 'X-Custom: visible'");
  });

  test('skips the x-hooktrace-signature header', () => {
    const cmd = eventToCurl(
      {
        endpoint: { id: 'ep_123' },
        payload: { a: 1 },
        headers: { 'X-HookTrace-Signature': 'sha256=deadbeef', 'X-Custom': 'visible' },
      },
      'http://localhost:5000',
    );
    expect(cmd).not.toContain('X-HookTrace-Signature');
    expect(cmd).not.toContain('sha256=deadbeef');
    expect(cmd).toContain("-H 'X-Custom: visible'");
  });

  test('skips hop-by-hop headers, including an uppercase HOST', () => {
    const cmd = eventToCurl(
      {
        endpoint: { id: 'ep_123' },
        payload: { a: 1 },
        headers: {
          HOST: 'example.com',
          Connection: 'keep-alive',
          'Content-Length': '999',
          'Accept-Encoding': 'gzip',
          'X-Custom': 'visible',
        },
      },
      'http://localhost:5000',
    );
    expect(cmd).not.toContain('HOST: example.com');
    expect(cmd).not.toContain('Connection: keep-alive');
    expect(cmd).not.toContain('Content-Length: 999');
    expect(cmd).not.toContain('Accept-Encoding: gzip');
    expect(cmd).toContain("-H 'X-Custom: visible'");
  });

  test('escapes single quotes in the payload', () => {
    const cmd = eventToCurl(
      {
        endpoint: { id: 'ep_123' },
        payload: { note: "it's" },
        headers: {},
      },
      'http://localhost:5000',
    );
    expect(cmd).toContain("-d '{\"note\":\"it'\\''s\"}'");
  });

  test('escapes single quotes in a header value', () => {
    const cmd = eventToCurl(
      {
        endpoint: { id: 'ep_123' },
        payload: { a: 1 },
        headers: { 'X-Custom': "it's" },
      },
      'http://localhost:5000',
    );
    expect(cmd).toContain("-H 'X-Custom: it'\\''s'");
  });

  test('keeps $(whoami) in a header value verbatim inside single quotes', () => {
    const cmd = eventToCurl(
      {
        endpoint: { id: 'ep_123' },
        payload: { a: 1 },
        headers: { 'X-Custom': '$(whoami)' },
      },
      'http://localhost:5000',
    );
    expect(cmd).toContain("-H 'X-Custom: $(whoami)'");
  });
});
