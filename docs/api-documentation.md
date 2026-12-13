# HookTrace — API documentation

Base URL: `http://localhost:5000/api` in development. In production, use your deployed origin followed by `/api`.

## Conventions

* **Format:** JSON in, JSON out. Success: `{ "success": true, "data": … }`. Error: `{ "success": false, "error": { "code", "message", "details?" } }`.
* **Auth:** `POST /auth/login` or `/auth/register` sets an httpOnly cookie `ht_token`. Browsers send it automatically. API clients can instead send `Authorization: Bearer <token>`. Routes marked 🔒 need it.
* **Ids:** endpoints use `ep_` + 16 lowercase alphanumerics; events use `evt_` + 16.
* **Data isolation:** 🔒 routes only ever see the caller's own data. Someone else's id returns **404**.

### Common error codes

| HTTP | code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | body/query/params failed validation (`details` lists fields) |
| 400 | `INVALID_JSON`, `EMPTY_BODY`, `INVALID_PAYLOAD`, `PAYLOAD_TOO_DEEP` | webhook body problems (`PAYLOAD_TOO_DEEP`: JSON nested more than 32 levels) |
| 401 | `UNAUTHORIZED`, `INVALID_CREDENTIALS`, `INVALID_SIGNATURE` | missing/expired session, wrong login, bad HMAC |
| 403 | `ENDPOINT_INACTIVE` | webhook sent to a deactivated endpoint |
| 404 | `NOT_FOUND`, `ENDPOINT_NOT_FOUND` | unknown resource or route |
| 405 | `METHOD_NOT_ALLOWED` | non-POST to a webhook URL |
| 409 | `EMAIL_TAKEN`, `NOT_REPLAYABLE`, `REPLAY_IN_PROGRESS`, `MAX_ATTEMPTS_REACHED` | conflicts |
| 413 | `PAYLOAD_TOO_LARGE` | body over the limit (webhooks 256 KB, API 100 KB) |
| 429 | `RATE_LIMITED` | too many requests |
| 500 | `INTERNAL_ERROR` | unexpected server error (details are only in the server log) |

---

## Health

### `GET /health`
```json
200 { "success": true, "data": { "status": "ok", "database": "connected", "uptimeSeconds": 42 } }
503 when MongoDB is disconnected
```

---

## Authentication

### `POST /auth/register`
```json
{ "name": "Asha Dev", "email": "asha@example.com", "password": "Passw0rd!" }
```
Password: 8–72 characters, with at least one letter and one number.
`201` → `{ "user": { "id", "name", "email", "createdAt" } }` plus a `Set-Cookie: ht_token=…; HttpOnly`. Errors: `400`, `409 EMAIL_TAKEN`.

### `POST /auth/login`
```json
{ "email": "asha@example.com", "password": "Passw0rd!" }
```
`200` → `{ "user": … }` + cookie. `401 INVALID_CREDENTIALS` (same message for unknown email and wrong password).

### `POST /auth/logout`
Clears the cookie. `200`.

### `GET /auth/me` 🔒
`200` → `{ "user": … }`.

### `PATCH /auth/profile` 🔒
`{ "name": "New Name" }` → `200 { "user": … }`.

### `POST /auth/change-password` 🔒
`{ "currentPassword": "…", "newPassword": "…" }` → `200`. `400 WRONG_PASSWORD`.

---

## Endpoints 🔒

### `POST /endpoints`
```json
{
  "name": "Razorpay payments",
  "description": "Checkout events",
  "generateSecret": true,
  "simulation": { "failureMode": "first_attempt", "failureRate": 0.3 }
}
```
`failureMode` ∈ `none | always | first_attempt | random`. Only `name` is required.

`201`:
```json
{
  "endpoint": {
    "id": "ep_qvdw29udx7ypa4rr",
    "name": "Razorpay payments",
    "description": "Checkout events",
    "url": "http://localhost:5000/api/webhooks/ep_qvdw29udx7ypa4rr",
    "isActive": true,
    "hasSigningSecret": true,
    "simulation": { "failureMode": "first_attempt", "failureRate": 0.3 },
    "isDemo": false,
    "createdAt": "…", "updatedAt": "…",
    "stats": { "total": 0, "failed": 0, "lastEventAt": null }
  },
  "signingSecret": "whsec_…"
}
```
`signingSecret` is returned **only here and from rotate-secret**. It is `null` when not requested.

### `GET /endpoints`
`200 { "endpoints": [ …endpoint, with stats computed from events… ] }`

Each endpoint in the list also has `activity`: 24 hourly buckets for the last 24 hours, oldest first, each `{ "total": 3, "failed": 1 }`. The UI draws these as the small bar charts on endpoint cards.

### `GET /endpoints/:id`
`200 { "endpoint": … }` · `404`

### `PATCH /endpoints/:id`
Any of `name`, `description`, `isActive`, `simulation`. Empty body → `400 Nothing to update`.

### `POST /endpoints/:id/rotate-secret`
Creates or replaces the secret. `200 { "endpoint": …, "signingSecret": "whsec_…" }`

### `DELETE /endpoints/:id/secret`
`200 { "endpoint": { …, "hasSigningSecret": false } }`

### `DELETE /endpoints/:id`
Deletes the endpoint **and its events**. `200 { "deletedEvents": 12 }`

---

## Webhook ingestion (public)

### `POST /webhooks/:endpointId`

Called by third-party services. No auth cookie is needed, because the URL itself (plus an optional signature) is the credential.

| Header | Purpose |
|---|---|
| `Content-Type: application/json` | body must be valid JSON (object or array) |
| `X-HookTrace-Signature: sha256=<hex>` | **required if the endpoint has a secret**: `HMAC-SHA256(secret, raw request body)` |
| `X-HookTrace-Simulate: fail \| fail-once` | optional: force a simulated processing failure (demo aid) |
| `X-GitHub-Event`, `X-Event-Type` | optional: used to detect the event type |

`202 Accepted`. This is returned only after the event is saved; processing continues in the background:
```json
{ "success": true, "data": { "eventId": "evt_wmscozp5vurhmcf0", "status": "pending", "receivedAt": "…" } }
```
Errors: `400 INVALID_JSON | EMPTY_BODY | INVALID_PAYLOAD | PAYLOAD_TOO_DEEP`, `401 INVALID_SIGNATURE`, `403 ENDPOINT_INACTIVE`, `404 ENDPOINT_NOT_FOUND`, `405`, `413`, `429`.

**curl (bash / Git Bash):**
```bash
curl -X POST "http://localhost:5000/api/webhooks/ep_qvdw29udx7ypa4rr" \
  -H "Content-Type: application/json" \
  -d '{"event":"payment.success","amount":2000,"currency":"INR","paymentId":"pay_123"}'
```

**Signed request (bash):**
```bash
SECRET='whsec_…'
BODY='{"event":"payment.success","amount":2000,"currency":"INR","paymentId":"pay_123"}'
SIG="sha256=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac "$SECRET" | sed 's/^.* //')"
curl -X POST "http://localhost:5000/api/webhooks/ep_…" -H "Content-Type: application/json" -H "X-HookTrace-Signature: $SIG" -d "$BODY"
```

**PowerShell:**
```powershell
Invoke-RestMethod -Method Post -Uri "http://localhost:5000/api/webhooks/ep_qvdw29udx7ypa4rr" -ContentType "application/json" -Body '{"event":"payment.success","amount":2000,"currency":"INR","paymentId":"pay_123"}'
```

---

## Events 🔒

### `GET /events`
Query parameters (all optional):

| Param | Example | Notes |
|---|---|---|
| `page`, `limit` | `1`, `20` | limit 1–100 |
| `status` | `failed` | `pending \| processing \| success \| failed` |
| `endpoint` | `ep_qvdw…` | |
| `eventType` | `payment.success` | exact match |
| `q` | `wmsc` | partial event-id search (regex-escaped) |
| `from`, `to` | ISO dates | on `receivedAt`; `from` must be ≤ `to` |
| `sort` | `newest` \| `oldest` | |

Empty values (`?status=`) are ignored.
```json
200 {
  "items": [ { "id": "evt_…", "eventType": "payment.success", "status": "failed", "receivedAt": "…",
               "processedAt": "…", "responseStatus": 503, "attemptCount": 1, "durationMs": 197,
               "isDemo": false, "endpoint": { "id": "ep_…", "name": "Razorpay payments" } } ],
  "pagination": { "page": 1, "limit": 20, "total": 49, "totalPages": 3 },
  "statusCounts": { "all": 49, "success": 29, "failed": 20, "pending": 0, "processing": 0 }
}
```
`statusCounts` uses every filter **except** `status`, so the explorer's status tabs can show how many events each tab would contain.

### `GET /events/:id`
The full event: everything in a list item plus `method`, `headers`, `payload`, `sizeBytes`, `sourceIp`, `signatureVerified`, `responseBody`, `errorMessage`, and `attempts[]`.

### `GET /events/:id/attempts`
`200 { "eventId": "evt_…", "attempts": [ { "attemptNumber": 1, "type": "initial", "status": "failed", "startedAt", "completedAt", "durationMs", "responseStatus": 503, "responseBody", "errorMessage" }, … ] }`

### `POST /events/:id/replay`
Re-processes a **failed** event with its original payload. `200 { "event": …updated details… }`.
`404`, `409 NOT_REPLAYABLE | REPLAY_IN_PROGRESS | MAX_ATTEMPTS_REACHED`.

### `GET /events/stats?range=24h|7d|30d`
```json
200 {
  "range": "7d",
  "totals": { "total": 49, "success": 29, "failed": 20, "pending": 0, "successRate": 59.2,
              "recoveredByReplay": 7, "avgDurationMs": 131 },
  "window":   { "total": 49, "success": 29, "failed": 20, "pending": 0, "successRate": 59.2, "p50Ms": 143, "p95Ms": 225 },
  "previous": { "total": 1, "success": 0, "failed": 1, "pending": 0, "successRate": 0, "p50Ms": 120, "p95Ms": 120 },
  "timeline": [ { "bucket": "2026-12-06T00:00:00.000Z", "success": 3, "failed": 2, "pending": 0, "avgDurationMs": 131 }, … ],
  "byEventType": [ { "eventType": "payment.success", "count": 18 }, … ],
  "byEndpoint": [ { "id": "ep_…", "name": "Orders Service", "total": 15, "failed": 11, "lastEventAt": "…", "isActive": true }, … ],
  "recentEvents": [ … ], "recentFailures": [ …with errorMessage… ]
}
```
`successRate` = success ÷ (success + failed), so in-flight events are excluded. It is `null` when nothing has finished yet.

`window` covers only the selected range; `previous` is the same-length period just before it, which the dashboard uses for "vs prev." comparisons. `p50Ms`/`p95Ms` are percentiles of the latest attempt's duration, computed with MongoDB's `$percentile` (`method: 'approximate'`, MongoDB 7.0+); they are `null` when there is no data. `avgDurationMs` per timeline bucket is `null` for buckets without finished events.

### `GET /events/types`
`200 { "eventTypes": ["order.created", "payment.success", …] }`

---

## Demo data 🔒

### `POST /demo/seed`
Replaces the caller's demo data with 3 endpoints and 48 events, all `isDemo: true`. `201 { "endpoints": 3, "events": 48 }`

### `DELETE /demo`
Removes only demo data. `200 { "endpoints": 3, "events": 48 }`
