# SwapMarket — Clothing Exchange & Swap Marketplace

A full-stack marketplace where people list clothes they no longer wear and swap them with others nearby.
Every swap shows a **value check** (category × brand tier × condition) with a fairness verdict, and
accepted swaps are negotiated in a **real-time chat** before both sides confirm the agreement.

| Layer     | Tech |
|-----------|------|
| Frontend  | React 18 + Vite 6 + Tailwind CSS 4 + React Router 6 (`/client`) |
| Backend   | Node.js + Express 5 (`/server`) |
| Database  | MongoDB + Mongoose 8 |
| Auth      | JWT (`Authorization: Bearer`) + bcrypt |
| Real-time | Socket.io 4 (one room per swap request) |
| Images    | Cloudinary (multer memory storage → Cloudinary upload stream) |
| Shared    | `/shared/swapValue.js` — the swap value calculator, used by server **and** client |

```
clothing-swap-marketplace/
├── seed-data-clothing-swap-marketplace.json   ← single source of truth (users, listings, swaps, calculator config)
├── shared/swapValue.js                        ← pure calculator: computeItemValue, compareValues, getVerdict
├── server/
│   ├── src/
│   │   ├── config/      env, db, cloudinary, swapConfig (loads the seed JSON)
│   │   ├── models/      User, Listing, SwapRequest, Message
│   │   ├── controllers/ auth, listing, swap, value, admin
│   │   ├── services/    swapService (shared by REST + Socket.io)
│   │   ├── middleware/  auth (protect / requireAdmin / optionalAuth), upload, errorHandler
│   │   ├── socket/      Socket.io server (join_room, send_message, receive_message, swap_updated)
│   │   └── routes/      all REST routes under /api
│   └── scripts/         seed.js, local-mongo.js, e2e-test.js
└── client/src/
    ├── pages/           Login, Register, Home, ItemDetail, SwapRequestPage, Chat, Dashboard, ListingForm, Admin
    ├── components/      Navbar, RouteGuards, ListingCard, ValueComparison, Charts, ui
    ├── context/         AuthContext, ToastContext
    └── api/, lib/       fetch wrapper, socket factory, validation, constants
```

---

## 1. Setup

**Prerequisites:** Node.js ≥ 20 (tested on 24.14), npm, and either a MongoDB server/Atlas cluster **or** nothing (see `db:local` below).

```bash
# 1. Install
cd server && npm install
cd ../client && npm install

# 2. Configure the server
cd ../server
cp .env.example .env          # Windows PowerShell: Copy-Item .env.example .env
# edit .env → fill in MONGO_URI, JWT_SECRET and the three CLOUDINARY_* values
#   local dev with `npm run db:local`: MONGO_URI=mongodb://127.0.0.1:27017/swap_market
#   JWT_SECRET: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

> `server/.env` and `client/.env` (plus variants like `.env.production`) are git-ignored, so secrets are never committed.
> Only the blank `.env.example` templates are tracked.

### Environment variables (`server/.env`)

| Variable | Required | Description |
|---|---|---|
| `PORT` | no (5000) | API + Socket.io port |
| `NODE_ENV` | no | `development` / `production` (production hides 500 error details) |
| `MONGO_URI` | **yes** | e.g. `mongodb://127.0.0.1:27017/swap_market` or an Atlas URI |
| `JWT_SECRET` | **yes** | long random string |
| `JWT_EXPIRES_IN` | no (`7d`) | token lifetime |
| `CLIENT_ORIGIN` | no (`http://localhost:5173`) | allowed CORS / Socket.io origin(s), comma-separated |
| `CLOUDINARY_CLOUD_NAME` | for uploads | Cloudinary console → API Keys |
| `CLOUDINARY_API_KEY` | for uploads | 〃 |
| `CLOUDINARY_API_SECRET` | for uploads | 〃 |
| `CLOUDINARY_FOLDER` | no (`swap-market`) | folder for uploaded images |

Client (`client/.env`, optional): `VITE_API_URL` — leave empty in dev (Vite proxies `/api` and `/socket.io` to port 5000).

## 2. Run

Use three terminals:

```bash
# Terminal 1 — database (skip if you already have MongoDB/Atlas in MONGO_URI)
cd server && npm run db:local      # downloads + runs a real mongod on 127.0.0.1:27017, data in server/.mongo-data

# Terminal 2 — seed + API
cd server
npm run seed                       # idempotent: clears and reloads everything from the seed JSON
npm run dev                        # http://localhost:5000  (or `npm start` without file watching)

# Terminal 3 — web app
cd client && npm run dev           # http://localhost:5173
```

### Production / deployment

The client and API deploy separately (static host + Node host):

1. **API** (`/server`, start command `npm start`): set `MONGO_URI`, `JWT_SECRET`, the `CLOUDINARY_*` keys,
   `NODE_ENV=production` and `CLIENT_ORIGIN=https://<your-client-domain>` in the host's environment settings.
   The host must support WebSockets (Socket.io). The API reads the seed JSON from the repo root, so deploy the whole repo, not just `/server`.
2. **Client** (`/client`, build command `npm run build`, output `dist/`): set `VITE_API_URL=https://<your-api-domain>`
   **at build time**. It is compiled into the bundle and is public, so never put secrets in `VITE_*` variables.
   The build imports `../shared`, so build from the full repo too.
3. **SPA routing:** configure the static host to serve `index.html` for unknown paths (e.g. Netlify `_redirects`: `/* /index.html 200`;
   Vercel: a rewrite to `/index.html`); otherwise deep links like `/dashboard` return 404 on refresh.
4. Seed the production DB once with `npm run seed` (it **wipes** users/listings/swaps/messages first, so never re-run it on live data).

Verified locally: production build served by `vite preview` + API with `NODE_ENV=production`, cross-origin (`VITE_API_URL` → API),
including Socket.io chat and Cloudinary upload.

### Demo accounts (from the seed JSON)

| Role | Email | Password |
|---|---|---|
| Admin | `admin@swapmarket.example.com` | `Admin@2026` |
| Users | `aarav.sharma@example.com`, `sneha.kulkarni@example.com`, `rohan.mehta@example.com`, `kabir.malhotra@example.com`, `priya.deshmukh@example.com`, `ananya.iyer@example.com`, `vikram.nair@example.com` | `Swap@2026` |

### Automated end-to-end test

With a freshly seeded DB and the API running:

```bash
cd server
npm run test:e2e                                  # 73 API + Socket.io checks
E2E_IMAGE=/path/to/photo.jpg npm run test:e2e     # also uploads a real image to Cloudinary
npm run seed                                      # reset demo data afterwards (the test mutates it)
```

---

## 3. Features → where they live

| Page (route) | What it does |
|---|---|
| **Login** `/login`, **Register** `/register` | Client + server validation (email format, password ≥ 8, required fields), field-level errors |
| **Home / All listings** `/` | Filters: city, type, condition, free-text search (title/brand/description/area); filters live in the URL; pagination |
| **Item detail** `/listings/:id` | Image gallery, details, value breakdown, owner card (name, area, swap count, bio). **Request Swap** disabled on your own / unavailable items |
| **Swap request** `/swap/new/:listingId` | Pick one of your Available items → side-by-side value comparison + verdict from `GET /api/swap-value` → confirm |
| **Negotiation chat** `/swaps/:id/chat` | Socket.io room per swap, persisted history, live status updates, **Confirm Swap Agreement** (both parties), call off, report a dispute |
| **Dashboard** `/dashboard` | My listings CRUD (create/edit at `/dashboard/listings/new`, `/dashboard/listings/:id/edit`), Incoming (accept/reject), Outgoing (withdraw), Swap history, Profile edit + password change |
| **Admin** `/admin` | Analytics tiles + charts, all users, listing moderation (remove), swap monitoring incl. read-only chat view, dispute resolution |

### REST API (all responses: `{ success, message, data }`)

```
POST /api/auth/register            POST /api/auth/login
GET  /api/users/me      (JWT)      PUT  /api/users/me       (JWT)

GET  /api/listings?city=&type=&condition=&search=&page=&limit=
POST /api/listings      (JWT, multipart: fields + 1–4 `images`)
GET  /api/listings/mine (JWT)
GET  /api/listings/:id
PUT  /api/listings/:id  (JWT owner, multipart; `keepImages` = JSON array of URLs to keep)
DELETE /api/listings/:id (JWT owner; soft delete → status Removed)

POST /api/swaps                    { offeredItemId, requestedItemId }      (JWT)
GET  /api/swaps/incoming | /outgoing | /:id                                 (JWT)
PUT  /api/swaps/:id/accept | /reject | /confirm | /dispute                  (JWT)
GET  /api/swaps/:id/messages       POST /api/swaps/:id/messages { text }    (JWT)

GET  /api/swap-value?offeredId=X&requestedId=Y   → offered/requested values + breakdown, difference, differencePercent, verdict
GET  /api/swap-value/config                      → calculator config (from the seed JSON)

GET    /api/admin/users | /admin/listings | /admin/swaps | /admin/analytics   (JWT + admin)
DELETE /api/admin/listings/:id                                                 (JWT + admin)
PUT    /api/admin/swaps/:id/resolve  { action: "dismiss"|"cancel", resolution } (JWT + admin)
```

Socket.io (JWT in `handshake.auth.token`): `join_room {swapId}`, `send_message {swapId, text}` → server emits
`receive_message` to the room; also `swap_updated {swapId, status, confirmedBy}`.

Status codes: 400 validation (with an `errors` field map), 401 missing/invalid/expired token, 403 wrong owner / non-admin,
404 not found, 409 duplicates/conflicts, 503 uploads without Cloudinary config.

---

## 4. Design decisions

1. **Swap value calculator** — `value = categoryBaseValue × brandTierMultiplier × conditionFactor` using the exact config from
   the seed JSON. Difference % is measured against the **higher** value and rounded to 1 decimal
   (so 360 vs 400 = 10.0% → *Fair Swap*, exactly matching the seed's verdicts; the seed script verifies all 18 values and 3 verdicts).
   **Brands not in any tier** use multiplier **1.0** (treated as mid-tier). The value is always computed on the server;
   clients cannot submit `estimatedSwapValue`.
2. **Seed consistency** — the seed JSON lists every listing as `Available`, but SR01 and SR02 are `Completed`. Since a completed
   swap marks both items `Swapped` everywhere else in the app, the seed marks those **4 listings (L05, L15, L09, L14) as Swapped**,
   and sets each user's `swapHistoryCount` to their number of completed sample swaps. All 18 listings are in the DB; 14 show as Available.
   The swap requests' `history` text is stored in `SwapRequest.notes` and shown in the dashboard/chat.
3. **Seed images** — one Unsplash photo per listing, each picked and visually checked to match the item (type, colour, style).
   They are served from `images.unsplash.com`; the e2e test checks that all 18 return HTTP 200.
4. **Swap lifecycle** — `Pending → Accepted → Negotiating (first chat message) → Completed`, or `Rejected` at any open stage.
   *Confirm Swap Agreement* requires **both** parties (tracked in `confirmedBy`); the second confirmation atomically completes the swap,
   marks both listings `Swapped`, increments both users' `swapHistoryCount` and **auto-rejects any other open request**
   involving either item. Before completing, it re-checks both items are still Available.
5. **Reject semantics** — the receiver rejects a Pending request; the sender can withdraw it; once accepted, either party can call it off.
   Rejected requests leave the open Incoming/Outgoing lists and appear under a collapsed "Rejected / withdrawn" section.
6. **Deletes are soft** — owners and admins set `status: Removed` (keeps swap history intact); open requests for the item are auto-rejected.
   Swapped listings cannot be edited or deleted.
7. **Disputes** — the spec's "resolve disputes" is implemented as: a participant reports a problem with a reason → admin sees it
   highlighted under *Swap requests* → resolves with a note, either keeping the swap or cancelling it (not allowed for Completed swaps).
8. **Auth** — JWT is sent only in the `Authorization: Bearer` header (never cookies/URLs, so no CSRF); it's kept in `localStorage`
   on the client. Registration always creates role `user`; admins come only from the seed. Login errors don't reveal whether an email exists.
9. **Chat transport** — messages go over Socket.io with an ack; if the socket is down the client falls back to `POST /messages`,
   which also broadcasts to the room, so both paths behave identically.
10. **Charts** — dependency-free single-series bar/column charts (one hue, value labels, hover tooltips) to keep the bundle small.

## 5. Known limitations / risks

- **Token in localStorage** — readable by any XSS on the origin. React escapes all rendered text and no HTML is injected, but an
  httpOnly-cookie session would be stronger (and would then need CSRF protection).
- **No rate limiting** on login/register/chat — add `express-rate-limit` (or a gateway) before going public.
- **No MongoDB transactions** — swap completion uses conditional atomic updates (safe for concurrent confirms), but the listing/user
  updates after it are separate writes. Use a replica set + transactions for strict all-or-nothing guarantees.
- **Single Socket.io node** — scaling to multiple server instances needs the Socket.io Redis adapter.
- **Seed photos are hot-linked from Unsplash** — if a photo is ever taken down, re-run the seed with a new ID (see `LISTING_IMAGES` in `server/scripts/seed.js`).
- **OneDrive folders** — this repo lives in a OneDrive-synced folder; sync activity can trigger Node's file watcher. `npm run dev`
  therefore watches only `src/` and `../shared`; use `npm start` if restarts still happen.
- `db:local` is a development convenience (official `mongod` binary via `mongodb-memory-server`), not a production database.
