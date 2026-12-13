/*
 * Ready-made payloads for the "Send test event" panel and the curl snippets.
 * Each one exercises a different path through the simulated processor.
 */
export const SAMPLE_PAYLOADS = [
  {
    id: 'payment-success',
    label: 'payment.success',
    hint: 'Valid payment: processes successfully',
    payload: { event: 'payment.success', paymentId: 'pay_123', amount: 2000, currency: 'INR', orderId: 'order_1001' },
  },
  {
    id: 'payment-invalid',
    label: 'payment.success (missing amount)',
    hint: 'Fails validation with 422 on every attempt',
    payload: { event: 'payment.success', paymentId: 'pay_124', currency: 'INR' },
  },
  {
    id: 'payment-failed',
    label: 'payment.failed',
    hint: 'Card declined notification',
    payload: { event: 'payment.failed', paymentId: 'pay_125', reason: 'card_declined', orderId: 'order_1002' },
  },
  {
    id: 'order-created',
    label: 'order.created',
    hint: 'New order',
    payload: { event: 'order.created', orderId: 'order_1003', items: 2, total: 1499 },
  },
  {
    id: 'github-push',
    label: 'github.push',
    hint: 'Repository push (GitHub-style)',
    payload: {
      event: 'github.push',
      ref: 'refs/heads/main',
      repository: { full_name: 'acme/storefront' },
      commits: [{ id: '9f2c1a', message: 'Fix checkout total' }],
    },
  },
];

/**
 * Escapes a value for use inside a bash single-quoted string: every `'`
 * becomes `'\''`. Only valid inside single quotes; inside double quotes bash
 * would still expand `$`, backticks and `\`, so callers must wrap the result
 * in single quotes.
 */
export function escapeSingleQuote(s) {
  return String(s).replace(/'/g, "'\\''");
}
/** Builds a copy-pasteable curl command (bash syntax) for an endpoint URL. */
export function curlCommand(url, payload, { simulate, signed } = {}) {
  const body = escapeSingleQuote(JSON.stringify(payload));
  const lines = [`curl -X POST "${url}"`, `  -H "Content-Type: application/json"`];
  if (simulate) lines.push(`  -H "X-HookTrace-Simulate: ${simulate}"`);
  if (signed) lines.push(`  -H "X-HookTrace-Signature: sha256=$(printf '%s' '${body}' | openssl dgst -sha256 -hmac "$SECRET" | sed 's/^.* //')"`);
  lines.push(`  -d '${body}'`);
  return lines.join(' \\\n');
}

const EVENT_HEADERS_TO_SKIP = new Set([
  'content-type',
  'host',
  'content-length',
  'connection',
  'accept-encoding',
  'x-hooktrace-signature',
]);

/**
 * Builds a bash curl command that re-sends one stored event to its endpoint.
 * Every argument is single-quoted via escapeSingleQuote, so the result is
 * safe to paste into bash even when the payload or a header contains single
 * quotes, $(...), or backticks. Excluded headers: content-type (always sent,
 * below), value "[REDACTED]", x-forwarded-* / x-real-ip (proxy-added),
 * hop-by-hop headers, and x-hooktrace-signature: the stored signature is an
 * HMAC of the original raw request bytes, which JSON.stringify(payload) may
 * not reproduce exactly (key order, spacing), so a copied signature would
 * fail verification. Re-sign with the endpoint secret if needed.
 */
export function eventToCurl(event, baseUrl) {
  const url = `${String(baseUrl).replace(/\/$/, '')}/api/webhooks/${event.endpoint.id}`;
  const lines = [
    `curl -X POST '${escapeSingleQuote(url)}'`,
    `  -H 'Content-Type: application/json'`,
  ];
  for (const [name, value] of Object.entries(event.headers ?? {})) {
    const lower = name.toLowerCase();
    if (EVENT_HEADERS_TO_SKIP.has(lower)) continue;
    if (lower.startsWith('x-forwarded-') || lower === 'x-real-ip') continue;
    if (value === '[REDACTED]') continue;
    lines.push(`  -H '${escapeSingleQuote(`${name}: ${value}`)}'`);
  }
  lines.push(`  -d '${escapeSingleQuote(JSON.stringify(event.payload))}'`);
  return lines.join(' \\\n');
}

/** Same request for Windows PowerShell (Invoke-RestMethod), optionally HMAC-signed. */
export function powershellCommand(url, payload, { simulate, signed } = {}) {
  const body = JSON.stringify(payload).replace(/'/g, "''");
  const lines = [`$body = '${body}'`];
  const headers = [];
  if (simulate) headers.push(`'X-HookTrace-Simulate' = '${simulate}'`);
  if (signed) {
    lines.push(
      `$secret = $env:HOOKTRACE_SECRET  # whsec_…`,
      `$hmac = [System.Security.Cryptography.HMACSHA256]::new([Text.Encoding]::UTF8.GetBytes($secret))`,
      `$sig = 'sha256=' + (-join ($hmac.ComputeHash([Text.Encoding]::UTF8.GetBytes($body)) | ForEach-Object { $_.ToString('x2') }))`,
    );
    headers.push(`'X-HookTrace-Signature' = $sig`);
  }
  const headerArg = headers.length ? ` -Headers @{ ${headers.join('; ')} }` : '';
  lines.push(`Invoke-RestMethod -Method Post -Uri '${url}' -ContentType 'application/json' -Body $body${headerArg}`);
  return lines.join('\n');
}

/** Node.js 18+ sender using fetch and node:crypto. */
export function nodeSnippet(url, payload, { simulate, signed } = {}) {
  const lines = [];
  if (signed) lines.push(`import { createHmac } from 'node:crypto';`, '');
  lines.push(`const body = JSON.stringify(${JSON.stringify(payload)});`);
  const headers = [`'Content-Type': 'application/json'`];
  if (simulate) headers.push(`'X-HookTrace-Simulate': '${simulate}'`);
  if (signed) {
    lines.push(`const signature = 'sha256=' + createHmac('sha256', process.env.HOOKTRACE_SECRET).update(body).digest('hex');`);
    headers.push(`'X-HookTrace-Signature': signature`);
  }
  lines.push(
    '',
    `const res = await fetch('${url}', {`,
    `  method: 'POST',`,
    `  headers: { ${headers.join(', ')} },`,
    `  body,`,
    `});`,
    `console.log(res.status, await res.json()); // 202 { eventId, status: 'pending' }`,
  );
  return lines.join('\n');
}

/** Computes "sha256=<hex>" in the browser with the Web Crypto API (same as the server's HMAC). */
export async function hmacSignature(secret, rawBody) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(rawBody));
  const hex = [...new Uint8Array(signature)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `sha256=${hex}`;
}
