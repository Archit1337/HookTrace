# HookTrace — Architecture

This document explains how HookTrace is put together and why. For setup, see the [README](../README.md). For every endpoint, see [api-documentation.md](api-documentation.md).

---

## 1. High-level overview

```
                        ┌──────────────────────────────────────────────┐
  Third-party service   │                 Express API (Node.js)        │
  (Razorpay, GitHub,    │                                              │
   curl, Postman)       │  /api/webhooks/:endpointId   (public)        │
        │  POST JSON    │     rate limit → express.raw() → controller  │
        └──────────────►│        → ingestion.service  (verify, save)   │──┐
                        │        → 202 Accepted                        │  │
                        │        → setImmediate → processing.service   │  │
                        │                                              │  │   ┌───────────┐
  React SPA (browser)   │  /api/*  (cookie-authenticated JSON API)     │  ├──►│  MongoDB  │
  Vite in dev,          │     helmet → cors → cookieParser → json      │  │   │ users     │
  served by Express     │     → rate limit → requireAuth → validate    │──┘   │ endpoints │
  in production ───────►│     → controller → service → model           │      │ events    │
                        │     → errorHandler (single response format)  │      └───────────┘
                        └──────────────────────────────────────────────┘
```

* **Modular monolith.** One Express process with clear internal layers. Microservices, queues or Kubernetes would add operational cost without benefit at this scale (see §8).
* **Same origin in production.** Express serves the built React app, so the browser only ever talks to one origin. The httpOnly auth cookie needs no cross-site configuration. In development the Vite dev server proxies `/api` to Express for the same effect.

---

## 2. Backend layers

| Layer | Folder | Responsibility | Example |
|---|---|---|---|
| Routes | `server/src/routes` | URL + HTTP method → middleware chain → controller | `apiRouter.post('/events/:id/replay', requireAuth, byEventId, events.replay)` |
| Middleware | `server/src/middleware` | Cross-cutting concerns: auth, validation, rate limiting, error handling | `requireAuth`, `validate(schema)`, `errorHandler` |
| Validators | `server/src/validators` | Zod schemas describing valid input | `createEndpointSchema` |
| Controllers | `server/src/controllers` | Translate HTTP ↔ service calls; no business logic | `replay(req, res)` |
| Services | `server/src/services` | Business logic | `replayEvent()`, `ingestWebhook()`, `getDashboardStats()` |
| Models | `server/src/models` | Mongoose schemas, indexes, DB-level validation | `WebhookEvent` |
| Utils / config | `server/src/utils`, `server/src/config` | Pure helpers (crypto, ids) and validated environment config | `encrypt()`, `env` |

**Why this split?** Each file has one reason to change. Tests can call services directly. Controllers stay a few lines long, so reading a route tells you exactly what runs.

`app.js` builds the Express app without listening on a port. `server.js` connects to MongoDB, runs the recovery sweep, and listens. This lets Supertest import the app in tests without opening a network port.

---

## 3. Frontend architecture

```
client/src
├── main.jsx            providers: BrowserRouter → PreferencesProvider → ToastProvider → AuthProvider → App
├── App.jsx             route table, ProtectedRoute / GuestRoute guards, lazy-loaded pages
├── layouts/AppLayout   collapsible sidebar, system status, top bar + breadcrumbs, mobile drawer, keyboard shortcuts, command palette, <Outlet/>
├── pages/              one component per screen (Dashboard, Events, EventDetail, …)
├── components/
│   ├── common/         design-system primitives (ui.jsx: Button, Panel, Badge, SegmentedControl, Delta, MiniBars…; Modal/Drawer, JsonViewer, …)
│   ├── dashboard/      charts, KPI strip, widgets (live tail, failure queue, endpoint health)
│   ├── events/         events table, filters + status tabs, preview drawer, attempt waterfall
│   ├── endpoints/      create/secret modals, "send test event" panel
│   └── landing/        departures-board hero with scroll journey and delivery receipt, flight-recorder traffic tape, annotated request anatomy
├── context/            AuthContext (session), ToastContext (notifications), PreferencesContext (theme, density)
├── hooks/              useApi (fetch + loading/error + polling), useReplay, useDebounce, useCopy, useHotkey
├── services/           api.js (configured Axios) and hooktrace.js (every API call)
└── utils/              formatting, sample payloads, curl + HMAC helpers
```

Key ideas:

* **Server state vs UI state.** Data from the API is loaded with the `useApi` hook, which tracks `{ data, loading, error }` and drops responses from outdated requests. Local UI state such as an open modal or a form value uses `useState`. Global state is only the session (AuthContext) and toasts. No Redux is needed.
* **URL as state.** Event filters (`?status=failed&page=2`) and the "create endpoint" modal (`?new=1`) live in the query string. Views can be bookmarked and shared, and the Back button works.
* **One API module.** Components never build URLs. They call functions like `eventsApi.replay(id)`. An Axios interceptor unwraps `{ success, data }` and turns errors into readable messages.
* **Live updates by polling.** The dashboard, event list and endpoint page re-fetch every 4–10 seconds while the tab is visible, and an event page polls every second while its event is still processing. Polling is simpler than WebSockets and good enough for this use case (see §8).
* **Theming without a flash.** Colours are CSS variables chosen by `<html data-theme="light|dark">` and mapped into Tailwind with `@theme inline`. `public/theme-init.js` sets the attribute before React loads. It is an external file rather than an inline script, because the Helmet CSP blocks inline scripts. `PreferencesContext` stores the choice (light, dark or system) and the table density in `localStorage`.
* **Overlays.** `Modal`, `ConfirmDialog` and the event preview `Drawer` share one `useOverlay` hook: Escape closes, focus moves to the element marked `data-autofocus` and returns afterwards, and the page behind stops scrolling.
* **Code-splitting.** Authenticated pages are loaded with `React.lazy`, so the landing and login pages don't download Recharts.

---

## 4. Data model

### `users`
| Field | Type | Notes |
|---|---|---|
| `name` | String | 2–60 chars |
| `email` | String | **unique index**, lowercased |
| `passwordHash` | String | bcrypt (cost 12), `select: false` |
| `createdAt`, `updatedAt` | Date | Mongoose `timestamps` |

### `endpoints`
| Field | Type | Notes |
|---|---|---|
| `userId` | ObjectId → users | indexed; every query filters by it |
| `endpointId` | String | public id `ep_<16 chars>`, **unique index** |
| `name`, `description` | String | validated lengths |
| `isActive` | Boolean | inactive endpoints answer **403** |
| `signingSecret` | String | AES-256-GCM ciphertext `iv:tag:data`, `select: false` |
| `hasSigningSecret` | Boolean | lets the UI show "Signed" without loading the secret |
| `simulation.failureMode` | enum | `none` · `always` · `first_attempt` · `random` |
| `simulation.failureRate` | Number 0–1 | for `random` |
| `isDemo` | Boolean | marks seed data |

### `webhookevents`
| Field | Type | Notes |
|---|---|---|
| `eventId` | String | public id `evt_<16 chars>`, **unique index** |
| `userId` | ObjectId → users | copied from the endpoint at ingestion, for isolation and indexing |
| `endpoint` | ObjectId → endpoints | |
| `eventType` | String | detected from `event`/`type` in the body or `X-GitHub-Event` |
| `method`, `headers`, `payload`, `sizeBytes`, `sourceIp` | | what was received (sensitive headers redacted) |
| `signatureVerified` | Boolean \| null | null = no secret configured |
| `receivedAt` | Date | |
| `status` | enum | `pending` · `processing` · `success` · `failed` |
| `processedAt`, `responseStatus`, `responseBody`, `errorMessage`, `durationMs` | | **current** state = the latest attempt |
| `attempts[]` | embedded | full, append-only history (see below) |
| `attemptCount` | Number | used for the atomic replay limit check |

**Attempt sub-document:** `attemptNumber`, `type` (`initial` · `replay` · `recovery`), `status`, `startedAt`, `completedAt`, `durationMs`, `responseStatus`, `responseBody`, `errorMessage`.

### Why embed attempts instead of a separate collection?

| | Embedded `attempts[]` (chosen) | Separate `attempts` collection |
|---|---|---|
| Reading the details page | 1 query | 2 queries (or `$lookup`) |
| Adding an attempt and updating status | **one atomic update** (`$push` + `$set`) | two writes, needing a transaction to stay consistent |
| Growth | must be bounded (16 MB document limit), so attempts are capped at `MAX_ATTEMPTS_PER_EVENT` (default 10) | unbounded |
| Querying attempts across events | awkward | easy |

Attempts are always read together with their event and are capped, so embedding fits better. Automatic unlimited retries would change that decision.

### Indexes

```js
users:          { email: 1 } unique
endpoints:      { endpointId: 1 } unique, { userId: 1 }
webhookevents:  { eventId: 1 } unique
                { userId: 1, receivedAt: -1 }                 // list, newest first
                { userId: 1, status: 1, receivedAt: -1 }      // filter by status
                { userId: 1, endpoint: 1, receivedAt: -1 }    // filter by endpoint
                { userId: 1, eventType: 1, receivedAt: -1 }   // filter by type
                { status: 1, updatedAt: 1 }                   // recovery sweep (at startup and every 5 min)
```

Compound indexes follow the **ESR rule** (Equality, Sort, Range). The equality fields (`userId`, `status`) come first and the sort field (`receivedAt`) comes last, so MongoDB can filter and return results already sorted, without an in-memory sort.

---

## 5. The event lifecycle

```
 sender                    HookTrace                                         MongoDB
   │  POST /api/webhooks/ep_x                                                   │
   │ ─────────────────────► rate limit (per IP+endpoint)                         │
   │                        express.raw(limit 256 KB) ── too big → 413          │
   │                        find endpoint ── missing → 404, inactive → 403      │
   │                        HMAC check over RAW bytes (if secret) ── bad → 401   │
   │                        JSON.parse ── invalid → 400                          │
   │                        redact headers, detect event type                    │
   │                        insert { status: 'pending' } ──────────────────────► │
   │ ◄───────────────────── 202 Accepted { eventId }   (only AFTER the insert)    │
   │                        setImmediate:                                         │
   │                          claim: pending → processing (atomic) ────────────► │
   │                          simulated processor (validation / failure modes)   │
   │                          $push attempt + $set status/response ────────────► │
```

**Replay** (`POST /api/events/:id/replay`, authenticated):

1. **Claim atomically:** `findOneAndUpdate({ eventId, userId, status: 'failed', attemptCount < MAX }, { status: 'processing' })`. Only one concurrent request can match. A second click gets **409**.
2. If nothing matched, work out why: not found (404), already processing (409 `REPLAY_IN_PROGRESS`), already succeeded (409 `NOT_REPLAYABLE`), or limit reached (409 `MAX_ATTEMPTS_REACHED`).
3. Run the processor on the **original** payload and headers, then `$push` a new `replay` attempt and `$set` the current state. The original payload and earlier attempts are never modified.

**Crash recovery:** if the process dies between "saved" and "processed", the event stays `pending` or `processing`. On startup, `recoverStuckEvents()` claims anything stuck for more than 60 seconds and processes it with attempt type `recovery`.

### The simulated processor

`processor.service.js` stands in for "your business logic". The spec asks us not to fake a payment integration, so it is a deterministic, side-effect-free function returning `{ status, responseStatus, responseBody, errorMessage }`. It checks, in order:

1. **`X-HookTrace-Simulate` header** on the original request: `fail` fails every attempt, `fail-once` fails only attempt 1.
2. **The endpoint's failure mode:** `always` (500), `first_attempt` (503 once, then OK), `random` (500 at the configured rate).
3. **Per-type payload validation:** for example, `payment.success` needs `paymentId`, a positive `amount` and a 3-letter `currency`, otherwise **422**. Unknown types are accepted with `handled: false`.

A validation failure fails again on replay because the payload is identical. This is a realistic lesson: replay fixes transient failures, not bad data.

---

## 6. Security design

| Concern | Measure |
|---|---|
| Passwords | bcrypt cost 12; generic "Invalid email or password"; dummy-hash compare equalises timing for unknown emails |
| Sessions | JWT (7 days) in an **httpOnly, SameSite=Lax, Secure-in-prod** cookie: unreadable by JS (XSS) and not sent on cross-site POSTs (CSRF) |
| Authorization / data isolation | every query includes `userId`; another user's resource returns **404**, so existence isn't revealed |
| Input validation | Zod at the API, Mongoose at the DB; event-list search is regex-escaped |
| Webhook authenticity | optional HMAC-SHA256 over raw bytes, compared with `crypto.timingSafeEqual` |
| Secrets at rest | signing secrets encrypted (AES-256-GCM), shown once, rotatable; JWT/encryption keys only in env |
| Sensitive data | `Authorization`, `Cookie`, `X-API-Key`… redacted before storage; logs record method/URL/status only |
| Abuse | rate limits (auth 30/15 min, webhooks 300/min per IP+endpoint, API 600/min); 256 KB webhook limit; 100 KB JSON API limit |
| Headers | Helmet (CSP, HSTS, frame-ancestors, no-sniff); `x-powered-by` disabled |
| XSS | payloads rendered as React text nodes; no `dangerouslySetInnerHTML` anywhere |
| Error leakage | unknown errors return a generic 500; full details only in server logs |
| SSRF | not applicable: HookTrace never makes outbound requests (forwarding is listed as future work) |

---

## 7. Error format

Every API response uses one envelope:

```json
{ "success": true,  "data": { ... } }
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "Name is too long", "details": [{ "field": "name", "message": "..." }] } }
```

`code` is stable and machine-readable (the frontend branches on it, for example `WRONG_PASSWORD`). `message` is human-readable.

