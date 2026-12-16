<div align="center">

# HookTrace

**See every webhook. Replay every failure.**

A full-stack MERN application for capturing, inspecting, and replaying webhooks, built for developers who need to know *did it arrive, what was in it, why did it fail, and what happened when I retried?*

`MongoDB` · `Express 5` · `React 19` · `Node.js` · `Tailwind CSS v4` · `Recharts` · `Jest` · `Vitest`

</div>

---

## Table of contents
1. [Problem statement](#1-problem-statement)
2. [The solution](#2-the-solution)
3. [Features](#3-features)
4. [Tech stack](#4-tech-stack)
5. [Architecture](#5-architecture)
6. [Folder structure](#6-folder-structure)
7. [Database design](#7-database-design)
8. [API overview](#8-api-overview)
9. [Getting started](#9-getting-started)
10. [Running the app](#10-running-the-app)
11. [Demo walkthrough](#11-demo-walkthrough)
12. [Testing](#12-testing)
13. [Screenshots](#13-screenshots)
14. [AI development experience (Code0)](#14-ai-development-experience-code0)
15. [Known limitations](#15-known-limitations)
16. [Future improvements](#16-future-improvements)

---

## 1. Problem statement

Payment gateways (Razorpay, Stripe), GitHub, Shopify and Twilio notify your backend about events through **webhooks**: HTTP POST requests sent *to* you.

Picture a customer who pays ₹2,000. Razorpay sends `payment.success` to your server, but your handler crashes on a database timeout. The customer has paid, yet the order still shows *Payment pending*. To fix it, a developer needs to answer:

1. Did the webhook even reach us?
2. What exactly did it contain?
3. Was it processed? What did our app respond?
4. Why did it fail?
5. Can we run it again, and what happened when we did?

Without a central place to see this, the answers are scattered across logs, if they exist at all.

## 2. The solution

HookTrace gives each integration a **unique endpoint URL**. Every request sent to it is **validated, optionally signature-checked, and stored in MongoDB before it is acknowledged**. Each event is then processed, and the result is recorded as an **attempt**: status, response, error and duration. Failed events can be **replayed** with their original payload, and every attempt is kept in an append-only history. A dashboard shows traffic and reliability computed from the stored data.

> **Honest scope:** HookTrace receives real HTTP webhooks. The *processing* step simulates your business logic and does **not** call Razorpay, Stripe or any other provider. It validates payloads per event type and can be configured to fail on purpose, so success, failure and replay can all be demonstrated.

## 3. Features

| Area | What you can do |
|---|---|
| **Auth** | Register, log in, log out, update profile, change password. bcrypt hashing, JWT in an httpOnly cookie, protected routes, per-user data isolation. |
| **Endpoints** | Create endpoints with a unique URL (`/api/webhooks/ep_…`), copy it, activate or deactivate, edit, delete (cascades to events). Optional **HMAC-SHA256 signing secret**: encrypted at rest, shown once, rotatable. |
| **Ingestion** | Accepts JSON POSTs; captures method, headers (credentials redacted), payload, size and source IP. Rejects invalid JSON (400), unknown endpoints (404), inactive endpoints (403), bad signatures (401), oversized bodies (413). Returns **202 only after the event is saved**. |
| **Simulated processing** | Per-type payload validation (e.g. `payment.success` needs `amount`, `currency`, `paymentId`) plus configurable failure modes per endpoint: *never*, *always*, *first attempt only*, *random %*. Can also be forced per request with the `X-HookTrace-Simulate` header. |
| **Replay** | One-click replay of failed events with a confirmation dialog that warns about duplicate side effects. Uses an atomic claim, so two clicks can't process twice. Capped attempts. **Full history preserved.** |
| **Event explorer** | Status tabs with live counts, server-side search (event id or type), filters (endpoint, type, relative or custom time range) shown as removable chips, sort, pagination with page size, comfortable/compact density, live auto-refresh where new rows flash once. A **preview drawer** opens any event without leaving the list. Filters and the open event live in the URL, so views can be shared. |
| **Event details** | Lifecycle stepper (received → signature → stored → processed), error callout that says whether a replay is likely to help, payload/headers/response tabs, JSON viewer (tree or raw with line numbers, expand/collapse all, copy), and an **attempt waterfall** showing each attempt's duration, HTTP code and time offset, expandable to its error and response body. |
| **Dashboard & analytics** | KPI strip with **comparison to the previous period** and sparklines: events, success rate, failures, **p50/p95 processing time**, events recovered by replay. Stacked traffic chart, success-rate chart with a 90% reference line, processing-time chart, top event types, endpoint health table, a "needs attention" queue with inline replay, and a live tail. All computed with MongoDB aggregation (`$facet`, `$dateTrunc`, `$percentile`). |
| **Developer experience** | Built-in **Send test event** panel (real POST, in-browser HMAC signing, response log) with generated **curl, PowerShell and Node.js** snippets, endpoint cards with 24-hour activity bars, demo data loader, **Ctrl+K command palette**, keyboard-first navigation (`G` then `O/E/A/N/S`, `J/K` and `Enter` in the explorer, `R` to replay, `1/2/3` for tabs, `T` for theme, `?` for the shortcut sheet). |
| **Design** | A custom "instrument console" design system: warm paper light theme and graphite dark theme (or follow the OS), IBM Plex Sans for text with Martian Mono for headlines, ids and numbers (narrowed with its width axis in dense tables), hairline panels, status colours used only for meaning, collapsible sidebar with live system status, breadcrumbs, skeleton loading, illustrated empty states, responsive down to 375 px, and `prefers-reduced-motion` respected. The landing hero is a departures board: the headline and five status rows flip in like split-flap letters, and as you scroll, one sample webhook travels through its journey (202 stored → HMAC verified → 503 → 409 on a second replay → 200 delivered). A signal line traces it under the board, the four fact tags light up, and a delivery receipt beside it fills in a line per step and holds the two calls to action. Steps can be clicked or stepped with the arrow keys or J/K, a "Skip the journey" link jumps past it, and small planes towing payload tags drift through the background. Below it, a "flight recorder" shows an hour of sample traffic as ticks on a tape, with a failed delivery joined to its replay by an arc, followed by an annotated anatomy of one request. |

## 4. Tech stack

| Layer | Technology | Why |
|---|---|---|
| Database | **MongoDB** + **Mongoose 9** | Flexible documents suit arbitrary webhook payloads; schemas, validation and indexes via Mongoose |
| Backend | **Node.js 22+**, **Express 5** | Express 5 forwards async errors to the error handler natively |
| Validation | **Zod 4** | Declarative schemas, parsed output, field-level error messages |
| Auth & security | bcryptjs, jsonwebtoken, cookie-parser, Helmet, cors, express-rate-limit, Node `crypto` (AES-256-GCM, HMAC-SHA256) | |
| Frontend | **React 19**, **Vite 8**, **React Router 8**, Axios | |
| UI | **Tailwind CSS v4**, Lucide icons, **Recharts**, self-hosted IBM Plex Sans and Martian Mono | Custom design system, no UI kit |
| Testing | **Jest + Supertest + mongodb-memory-server** (API), **Vitest + React Testing Library** (UI) | |
| Tooling | VS Code, **Code0**, Git, curl / Postman | |

## 5. Architecture

```
Third-party service ──POST JSON──► /api/webhooks/:endpointId  (public)
                                    rate limit → raw body → verify → SAVE → 202 → process in background
React SPA ──cookie──────────────► /api/*  (authenticated)
                                    helmet → cors → json → rate limit → requireAuth → validate → controller → service → model
                                                                                                       │
                                                                                                    MongoDB
```

* **Layered Express backend:** routes → middleware → controllers → services → models. Business logic lives only in services.
* **One response envelope:** `{ success, data }` or `{ success: false, error: { code, message, details } }` from a single error handler.
* **Same origin in production:** Express serves the built React app; Vite proxies `/api` in development.
* **Event lifecycle:** `pending → processing → success | failed → (replay) processing → …`, with atomic state transitions.

Full details, diagrams and trade-offs are in **[docs/architecture.md](docs/architecture.md)**.

## 6. Folder structure

```
HookTrace/
├── client/                      React app (Vite)
│   └── src/
│       ├── components/
│       │   ├── common/          ui (Button, Panel, Badge, SegmentedControl, Delta, MiniBars…), Modal/Drawer, JsonViewer, CommandPalette, TraceSpecimen
│       │   ├── dashboard/       Charts, Kpi, Widgets (LiveTail, FailureQueue, EndpointHealthTable)
│       │   ├── endpoints/       Create/secret modals, SendTestEvent
│       │   ├── landing/         DepartureBoard + DeliveryReceipt (scroll-journey hero), FlightRecorder (traffic tape), RequestAnatomy (annotated request)
│       │   └── events/          EventsTable, EventFilters, EventPreview (drawer), AttemptWaterfall
│       ├── context/             AuthContext, ToastContext, PreferencesContext (theme, density)
│       ├── hooks/               useApi, useReplay, useDebounce, useCopy, useHotkey
│       ├── layouts/             AppLayout (sidebar, top bar, breadcrumbs, shortcuts)
│       ├── pages/               Landing, Auth, Dashboard, Events, EventDetail, Endpoints, EndpointDetail, Analytics, Settings
│       ├── services/            api.js (Axios), hooktrace.js (all API calls)
│       ├── utils/               format, samples (payloads, curl, HMAC)
│       └── test/                Vitest tests
├── server/                      Express API
│   ├── src/
│   │   ├── config/              env.js (validated config), db.js
│   │   ├── controllers/         auth, endpoint, event, webhook, demo
│   │   ├── middleware/          auth, validate, errorHandler, rateLimiters
│   │   ├── models/              User, Endpoint, WebhookEvent
│   │   ├── routes/              index.js (all routes)
│   │   ├── services/            auth, endpoint, ingestion, processor, processing, event, stats, demo
│   │   ├── utils/               ApiError, crypto, ids, baseUrl
│   │   ├── validators/          Zod schemas
│   │   ├── scripts/seed.js
│   │   ├── app.js               builds the Express app
│   │   └── server.js            connects DB, recovers stuck events, listens
│   └── tests/                   Jest + Supertest
├── docs/                        architecture, API, testing, deployment, Code0 usage log, screenshots
├── render.yaml                  one-click Render deployment
└── package.json                 root scripts (dev, test, build, seed)
```

## 7. Database design

Three collections: **users**, **endpoints**, **webhookevents**. Each event embeds its processing **attempts** (capped at 10), so one atomic update appends an attempt and updates the status. The full reasoning and the trade-off against a separate collection are in [architecture.md §4](docs/architecture.md#4-data-model).

```
User 1 ──── * Endpoint 1 ──── * WebhookEvent { payload, headers, status, …, attempts: [Attempt] }
```

Indexes: unique `email`, `endpointId` and `eventId`; compound `{ userId, receivedAt }`, `{ userId, status, receivedAt }`, `{ userId, endpoint, receivedAt }`, `{ userId, eventType, receivedAt }` for the explorer; `{ status, updatedAt }` for crash recovery.

## 8. API overview

| Method | Route | Auth | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` · `/login` · `/logout` | – | Session management |
| GET | `/api/auth/me` | 🔒 | Current user |
| PATCH / POST | `/api/auth/profile` · `/change-password` | 🔒 | Account |
| POST / GET | `/api/endpoints` | 🔒 | Create / list endpoints |
| GET / PATCH / DELETE | `/api/endpoints/:id` | 🔒 | Read / update / delete |
| POST / DELETE | `/api/endpoints/:id/rotate-secret` · `/secret` | 🔒 | Signing secret |
| **POST** | **`/api/webhooks/:endpointId`** | public | **Receive a webhook** |
| GET | `/api/events` | 🔒 | List with filters + pagination |
| GET | `/api/events/:id` · `/:id/attempts` | 🔒 | Details / history |
| **POST** | **`/api/events/:id/replay`** | 🔒 | **Replay a failed event** |
| GET | `/api/events/stats?range=` · `/api/events/types` | 🔒 | Dashboard data |
| POST / DELETE | `/api/demo/seed` · `/api/demo` | 🔒 | Demo data |
| GET | `/api/health` | – | Health check |

Request/response examples and error codes: **[docs/api-documentation.md](docs/api-documentation.md)**.

## 9. Getting started

### Prerequisites
* **Node.js 22.9 or newer** (uses `node --env-file-if-exists` and `--watch`)
* **MongoDB 7.0 or newer** (analytics use `$percentile`): a free **MongoDB Atlas** cluster (recommended; the project is developed against one) or a local MongoDB server on port 27017

### Install
```powershell
git clone https://github.com/Archit1337/HookTrace.git
cd HookTrace
npm run install:all
```

### Configure environment
```powershell
Copy-Item server/.env.example server/.env
```
Then edit `server/.env`:

| Variable | Required | Description |
|---|---|---|
| `MONGODB_URI` | ✅ | e.g. `mongodb://127.0.0.1:27017/hooktrace` or your Atlas URI |
| `JWT_SECRET` | ✅ | long random string: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `ENCRYPTION_KEY` | ✅ | 64 hex chars: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `PORT` | | default `5000` |
| `CLIENT_ORIGIN` | | browser origin allowed by CORS in dev (default `http://localhost:5173`) |
| `PUBLIC_BASE_URL` | | base used to display endpoint URLs (default: derived from the request) |
| `WEBHOOK_MAX_BYTES` | | default `262144` (256 KB) |
| `SIMULATED_LATENCY_MS` | | max random processing delay, default `250` |
| `MAX_ATTEMPTS_PER_EVENT` | | replay cap, default `10` |
| `PROCESSING_TIMEOUT_MS` | | a processing attempt running longer than this is recorded as a failed `504`; default `30000`, `0` disables it |
| `RECOVERY_INTERVAL_MS` | | how often the background sweep re-runs events stuck in `pending`/`processing`; default `300000` (5 min) |
| `TRUST_PROXY` | | `true` behind Render/Nginx |

The client needs no `.env` for local development (see `client/.env.example`).

**Using MongoDB Atlas (free M0 cluster):**
1. In Atlas, create a free cluster, then under *Security → Database Access* add a database user (an autogenerated, letters-and-numbers password avoids URL-encoding problems).
2. Under *Security → Network Access*, add your current IP address.
3. *Connect → Drivers → Node.js*: copy the `mongodb+srv://…` string, fill in the username and password, and add the database name: `…mongodb.net/hooktrace`. Without `/hooktrace` the data lands in a database called `test`.
4. Put it in `server/.env` as `MONGODB_URI=…`. The database and collections are created automatically on the first write (`npm --prefix server run seed` is a quick way to do that).
5. Tests never use Atlas: they start their own in-memory MongoDB.

If the connection fails with `querySrv ENOTFOUND`, your network is blocking the SRV DNS lookup: switch DNS to 8.8.8.8 / 1.1.1.1. A 10-second timeout usually means your IP isn't on the Network Access list; `bad auth` means a wrong password.

**Windows tip (local MongoDB):** if MongoDB is installed as a service but stopped, start it from an *Administrator* PowerShell with `net start MongoDB`.

## 10. Running the app

```powershell
npm run dev      # API on http://localhost:5000 and UI on http://localhost:5173 (one terminal)
```
Or run them separately: `npm --prefix server run dev` and `npm --prefix client run dev`.

Optional demo account with sample data (clearly marked as demo):
```powershell
npm run seed     # creates demo@hooktrace.dev / Demo@12345 with 3 endpoints and 48 events
```
Production-style run (Express serves the built UI on one port):
```powershell
npm run build
$env:NODE_ENV="production"; npm start     # http://localhost:5000
```

## 11. Demo walkthrough

1. **Register** at http://localhost:5173/register. You land on the empty dashboard.
2. **Create an endpoint:** *New endpoint* → name "Razorpay payments" → *Simulated processing: Fail first attempt* → Create.
3. **Copy its URL** from the endpoint page.
4. **Send a webhook** with the *Send test event* panel, or from a terminal:
   ```bash
   curl -X POST "http://localhost:5000/api/webhooks/<ep_id>" \
     -H "Content-Type: application/json" \
     -d '{"event":"payment.success","amount":2000,"currency":"INR","paymentId":"pay_123"}'
   ```
   PowerShell:
   ```powershell
   Invoke-RestMethod -Method Post -Uri "http://localhost:5000/api/webhooks/<ep_id>" -ContentType "application/json" -Body '{"event":"payment.success","amount":2000,"currency":"INR","paymentId":"pay_123"}'
   ```
   The response is `202 Accepted` with an `eventId`.
5. **Verify persistence in MongoDB** (Compass or mongosh): `db.webhookevents.find({}, { eventId: 1, status: 1, attempts: 1 })`.
6. **Open the event:** see the payload, headers, and the failed attempt (`503`, *Simulated transient failure*).
7. **Replay:** *Replay event* → read the duplicate-processing warning → *Replay now*. Attempt #2 succeeds with `200`, and attempt #1 is still in the history.
8. **Dashboard:** totals, success rate and "recovered by replay" have updated.
9. **Try the error paths:** invalid JSON (`-d '{bad'` → 400), an unknown endpoint id (404), deactivate the endpoint (403), the payload without `amount` (422 on every attempt, so replay fails again).

No step requires editing MongoDB by hand.

## 12. Testing

```powershell
npm test                  # backend (Jest) then frontend (Vitest)
```
* **Backend: 197 tests** covering auth, endpoints, ingestion (including signatures, size limits, redaction and over-deep payloads), processing (including the per-attempt timeout and the stuck-event recovery sweep), replay (including a concurrent-replay race and attempt limits), filtering, stats and user isolation. Integration suites run against an in-memory MongoDB; `ingestion.unit.test.js` (115 tests) unit-tests the header-redaction and event-type helpers directly, and `ids.unit.test.js` checks that public ids are uniformly random (no modulo bias).
* **Frontend: 54 tests** covering components (including an XSS-safety test for payload rendering), utilities (browser HMAC equals server HMAC), route protection, explorer filters and status tabs, period-over-period deltas, theme persistence, the curl/PowerShell/Node.js snippet builders (including bash quoting of "Copy as cURL" commands), the new-row flash logic and the landing page's timecode, signal trace, flight recorder and request anatomy.
* A **manual end-to-end** walkthrough in the browser, plus the bugs found and fixed: **[docs/testing.md](docs/testing.md)**.

## 13. Screenshots

App screenshots are in [`docs/screenshots/app/`](docs/screenshots/app). Code0 evidence screenshots are in [`docs/screenshots/code0/`](docs/screenshots/code0) (see the [Code0 log](docs/code0-usage.md)).

| Landing page | Dashboard |
|---|---|
| ![Landing page with the departures-board hero and delivery receipt](docs/screenshots/app/landing.png) | ![Dashboard with KPIs, traffic chart and failures needing attention](docs/screenshots/app/dashboard.png) |
| **Event explorer** | **Event preview: error, attempts and payload** |
| ![Event explorer with status tabs and filters](docs/screenshots/app/events.png) | ![Event preview drawer with the latest error, attempt history and replay button](docs/screenshots/app/event-preview.png) |
| **Endpoints** | **Analytics** |
| ![Endpoint cards with 24-hour activity and fail rates](docs/screenshots/app/endpoints.png) | ![Analytics with traffic by outcome](docs/screenshots/app/analytics.png) |

## 14. AI development experience (Code0)

The assignment required using the **[Code0 VS Code extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0)**. The activities below are recorded in **[docs/code0-usage.md](docs/code0-usage.md)** with screenshots as evidence. For each one I note what I asked, what Code0 produced, and what I verified myself.

| # | Task | How Code0 helped | What I verified | Outcome |
|---|---|---|---|---|
| 1 | Review of the webhook ingestion flow | Explained the request path, why 202 is sent before processing and why the HMAC uses the raw body; listed six risks; then wrote a plan for two of them (per-attempt timeout, periodic recovery sweep) | Checked every claim against the code and caught 4 wrong ones (file location, 100 KB vs 256 KB limit, "no auto-recovery", provider retries after 202); found 3 flaws in its plan (timer never cleared, 30 s test, `updatedAt` overwritten by Mongoose timestamps) | The two fixes were implemented **outside Code0**, from its plan with my corrections; 6 new tests |
| 2 | "Copy as cURL" on the event page | Implemented the feature and 14 tests; found that the existing `curlCommand()` didn't escape single quotes | Caught a duplicate `Content-Type`, replayed proxy headers and a **command-injection bug** in its revised plan (double-quoted headers); ran its output through real bash with `$(whoami)` payloads and against the server (HTTP 202) | Implemented by Code0, plus a follow-up layout/comment fix |
| 3 | Unit tests for `redactHeaders` / `detectEventType` | Wrote 106 unit tests and documented edge cases, including that `x-gitlab-token` is not redacted | Confirmed each edge case and its real-world impact, disagreed that signatures are secrets, and **mutation-tested** the suite (5 deliberate bugs, all caught) | Tests by Code0; redaction gap added to Known limitations |

**How I used AI tools responsibly:** I treated generated code as a draft. I read and understood every line before accepting it, checked its claims against the actual code, and ran the test suite after every change. Corrections I had to make are listed in the log.

## 15. Known limitations

* **Processing is simulated.** There is no real integration with Razorpay, Stripe or GitHub, and nothing is forwarded to a user's own server.
* **Background processing is in-process** (`setImmediate`). Events left stuck by a crash or a hung handler are re-run by a recovery sweep (at startup and every 5 minutes, for events stuck over 60 s), and an attempt that exceeds `PROCESSING_TIMEOUT_MS` is recorded as a failed `504`, so recovery is not instant. There are no automatic retries with backoff; replay is manual.
* **At-least-once, not exactly-once.** Replay can repeat business side effects in a real system, and handlers must be idempotent. HookTrace does not deduplicate by provider event id.
* **Signatures** use HookTrace's own scheme (`X-HookTrace-Signature: sha256=<hex>`), not each provider's format, and have no timestamp tolerance, so a captured signed request could be re-sent (replay attack).
* **Header redaction is a fixed list** (`authorization`, `proxy-authorization`, `cookie`, `set-cookie`, `x-api-key`, `x-auth-token`). Other credential headers, e.g. GitLab's `x-gitlab-token`, are stored as received (found during Code0 activity 3).
* **Only JSON bodies** are accepted (no form-encoded or XML). Invalid requests are rejected and not stored, so they don't appear in the explorer.
* **Rate limits use in-memory storage**: they reset on restart and aren't shared across instances.
* **No email verification or password reset**, and logout doesn't revoke an already-issued JWT before it expires (7 days).
* **Offset pagination**: very deep pages get slower on large datasets (cursor pagination would fix this).
* **Free hosting** (if deployed on Render's free tier): the service sleeps when idle and the first webhook after sleep is delayed.
* **Tests:** the backend suite once timed out while the machine was busy (in-memory MongoDB startup). The timeout was raised to 60 s.

## 16. Future improvements

* Forward events to a user-configured destination URL, with **SSRF protection** (block private IP ranges, re-validate after DNS resolution, no redirects).
* Automatic retries with exponential backoff using a job queue (BullMQ + Redis), plus dead-letter handling.
* Provider-specific signature verification (Stripe `t=…,v1=…`, Razorpay, GitHub `X-Hub-Signature-256`) with timestamp tolerance.
* Deduplication by provider event id; bulk replay; event retention policies (TTL index).
* Real-time updates with Server-Sent Events instead of polling.
* Teams and roles, API keys, audit log, email alerts on failure spikes.
* TypeScript migration and an OpenAPI spec generated from the Zod schemas.
