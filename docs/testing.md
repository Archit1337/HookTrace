# HookTrace — Testing

## How to run

```bash
npm test                    # from the repo root: backend then frontend
npm --prefix server test    # backend only (Jest + Supertest + in-memory MongoDB)
npm --prefix client test    # frontend only (Vitest + React Testing Library)
```

The backend tests start a throwaway **in-memory MongoDB** (`mongodb-memory-server`), so they never touch your real database. The first run downloads a MongoDB binary (~100 MB). To use an existing server instead, set `MONGODB_TEST_URI=mongodb://127.0.0.1:27017`.

## Results (recorded 12 Dec 2026, Windows 11, Node 23.10)

| Suite | Tests | Result |
|---|---|---|
| `server/tests/auth.test.js` | 9 | ✅ pass |
| `server/tests/endpoints.test.js` | 9 | ✅ pass |
| `server/tests/webhooks.test.js` | 14 | ✅ pass |
| `server/tests/processing.test.js` | 23 | ✅ pass |
| `server/tests/replay.test.js` | 9 | ✅ pass |
| `server/tests/events.test.js` | 14 | ✅ pass |
| `server/tests/ingestion.unit.test.js` | 115 | ✅ pass |
| `server/tests/ids.unit.test.js` | 4 | ✅ pass |
| **Backend total** | **197** | **197 passed** |
| `client/src/test/components.test.jsx` | 10 | ✅ pass |
| `client/src/test/utils.test.js` | 20 | ✅ pass |
| `client/src/test/routing.test.jsx` | 2 | ✅ pass |
| `client/src/test/ui.test.jsx` | 9 | ✅ pass |
| `client/src/test/landing.test.jsx` | 7 | ✅ pass |
| `client/src/test/heroFacts.test.jsx` | 4 | ✅ pass |
| `client/src/test/siteHeader.test.js` | 2 | ✅ pass |
| **Frontend total** | **54** | **54 passed** |

> In one of four full backend runs, every test in `events.test.js` failed after ~47 s while other heavy processes were running. The file passed on its own and in the next full run. The most likely cause was the in-memory MongoDB taking longer than the 30 s hook timeout to start, so the timeout was raised to 60 s. Re-run if you see a timeout on a busy machine.

## What the automated tests cover

**Authentication:** register (password hashed with bcrypt cost 12, httpOnly cookie set); duplicate email (409, case-insensitive); field-level validation errors; login success; wrong password and unknown email return the same 401 message; protected routes return 401 without a session; tampered token; logout; change password.

**Endpoints:** create (public id and URL); signing secret returned once, stored encrypted, never returned by reads; invalid input (400); list with real counts; update name, active flag and simulation; rotate and remove secret; delete cascades to events; **user isolation** (another user gets 404 for get/update/delete); malformed ids (400).

**Webhook ingestion:** valid JSON → 202 and persisted before processing; headers captured; `Authorization`/`Cookie` redacted; GitHub event-type detection; invalid JSON (400, nothing stored); empty and non-object bodies; unknown endpoint (404); inactive endpoint (403, nothing stored); oversized payload (413); non-POST (405); valid HMAC accepted and marked verified; missing or wrong signature (401); body tampered after signing (401).

**Processing:** unit tests of the simulated processor (valid payload, 422 with every validation problem, unknown types, each failure mode × attempt number, random rate, `X-HookTrace-Simulate` header); integration: success stores the response and the attempt; failure stores the error message, 500 status and the attempt.

**Replay:** fail → replay → success with both attempts kept and the original error preserved; failed replay; validation failure fails again on replay; payload, headers and `receivedAt` unchanged; `GET /attempts`; replaying a successful event is refused (409); **two simultaneous replays, only one runs** (atomic claim); attempt limit (409); another user's event (404).

**Events and stats:** pagination metadata and newest-first order; list items exclude payloads; server-side filters for status, endpoint and type; partial id search; regex characters treated literally; date range and its validation; empty filters ignored; full details; 404/400; user isolation; distinct event types; **dashboard numbers are computed from data and change after a replay**; empty-user stats; invalid range; demo seed and clear.

**Frontend:** status badges; JSON viewer renders nested data, **renders `<img onerror>` payloads as text (XSS-safe)**, collapse/expand; redacted header styling; error and empty states; formatting helpers; `cleanParams`; **browser Web Crypto HMAC equals Node's HMAC**; curl generation; route protection (anonymous → login, logged-in → dashboard rendered from mocked API stats); `Delta` colours and "points" mode, and no division by zero; explorer status tabs and removable filter chips; theme switch writes `<html data-theme>` and `localStorage`; PowerShell snippet quote-escaping and signing; Node.js snippet only imports `crypto` when signing; `useNewIds` treats the first load and a filter change as a baseline, so only genuinely new rows flash.

## Manual end-to-end verification (performed in the browser)

| # | Step | Result |
|---|---|---|
| 1 | Register a new account | ✅ redirected to the empty dashboard, welcome toast |
| 2 | Create endpoint "Razorpay payments" with failure mode *Fail first attempt* | ✅ redirected to the endpoint page, URL shown and copyable |
| 3 | Send `payment.success` with the built-in panel | ✅ `202` + event id; appears in "Recent events" as failed `503` |
| 4 | Open event details | ✅ payload, headers, lifecycle strip, error banner, attempt #1 |
| 5 | Replay → confirm dialog (duplicate-processing warning) → Replay now | ✅ toast "Replay succeeded", attempt #2 `200`, attempt #1 kept |
| 6 | Load demo data; open dashboard | ✅ KPI tiles, activity chart, donut, recent failures, endpoint health |
| 7 | Events: filter `Failed`, search by id fragment, clear status | ✅ server-side filtering; empty state; URL reflects filters |
| 8 | Analytics page | ✅ range switcher, charts, endpoint reliability |
| 9 | Create a signed endpoint; send without secret | ✅ `401 INVALID_SIGNATURE` shown in the panel |
| 10 | Send again with the secret (signed in-browser with Web Crypto) | ✅ `202`, processed `200` |
| 11 | Mobile viewport (375 px) | ✅ drawer navigation, stacked filters, horizontally scrollable table |
| 12 | Ctrl+K → paste event id → Enter | ✅ opens the event |
| 13 | Production build served by Express (`NODE_ENV=production`) | ✅ SPA deep links return `index.html`, unknown `/api` returns 404 JSON, Helmet CSP/HSTS headers present, no console/CSP errors |
| 14 | curl from a terminal: invalid JSON, unknown endpoint, replay twice | ✅ `400 INVALID_JSON`, `404 ENDPOINT_NOT_FOUND`, second replay `409 NOT_REPLAYABLE` |

### Re-check after the UI redesign (12 Dec 2026, browser pane, dev servers)

| # | Step | Result |
|---|---|---|
| R1 | Landing, login and register pages, dark and light | ✅ render; empty register submit shows three field errors without calling the API |
| R2 | Dashboard: KPI strip with previous-period deltas, traffic, needs-attention queue, live tail | ✅ |
| R3 | Events: `J` then `Enter` opens the preview drawer and adds `?event=` to the URL; Failed tab | ✅ |
| R4 | Event page: `R` opens the replay dialog, `Enter` confirms | ✅ attempt #2 appended (201), toast shown, attempt #1 kept |
| R5 | Endpoint page: Test tab sends a real webhook; PowerShell snippet view; Settings tab | ✅ `202` with event id |
| R6 | Settings → Appearance → Paper theme; analytics charts | ✅ |
| R7 | 375 px mobile: dashboard, explorer, endpoint page, navigation drawer | ✅ |
| R8 | Browser console | ✅ no errors or warnings from the app |

| R9 | New landing hero (flight recorder) and request-anatomy section: 1440 px light and dark, 375 px | ✅ hover readout updates; tape labels shortened on phones after they clipped at the edges |
| R10 | Font switch to Martian Mono + signal-trace headline: landing at 1440 px and 375 px (no horizontal overflow), login, dashboard, events table, endpoints | ✅ timecode counts, signal line draws once, tables keep their widths |

UI bugs found and fixed during this re-check: the confirm dialog focused **Cancel** instead of the confirm button (a combined CSS selector returns the first match in document order); every row flashed as "new" on first load and on filter changes; chart y-axis labels were clipped by a negative margin ("100%" showed as "0%"); the explorer search box collapsed to zero width at ~1000 px; KPI cells were too narrow at laptop widths (now a wrapping strip with a minimum cell width); endpoint-card relative times wrapped onto two lines (now `timeAgoShort`).

## Bugs found and fixed during development

| Bug | How it was found | Fix |
|---|---|---|
| `express-rate-limit` v8 has no `rateLimit.ipKeyGenerator` property | import check before first run | use the named export `ipKeyGenerator` |
| `?status=&q=` from the UI would be rejected as invalid enum values | API review | Zod `preprocess` drops empty strings |
| Concurrency test could pass accidentally (processing finished before the second request arrived) | test review | give processing real latency during that test so the race actually happens |
| Modal stole focus on every keystroke when the parent passed an inline `onClose` | code review | keep `onClose` in a ref; effect depends only on `open` |
| Navigation shortcuts called a hook inside a loop (Rules of Hooks violation) | code review | single `keydown` listener |
| Activity chart: an all-zero "pending" layer drew an amber line over the red "failed" edge | visual check in the browser | render the pending series only when it has data |
| Event filters wrapped badly at laptop widths; "Demo" badge wrapped under the type | visual check | responsive grid; `whitespace-nowrap` |
| Vitest 3 didn't apply the React JSX transform with Vite 8 | first frontend test run (`React is not defined`) | upgrade to Vitest 5, which supports Vite 8 |
| Lazy-loaded dashboard took >1 s to import in tests | routing test timeout | longer `findBy` timeout for that test |
