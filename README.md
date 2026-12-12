# BIGUER · sitio web, BigIA, seguimiento y backoffice

Website for **BIGUER** (Santa Cruz de la Sierra, Bolivia — "No vendemos hamburguesas, hacemos BIGUERS"), with:

- **The site** (`/`): menu with real photos and prices from the official menu PDF, combos, reels, two branches with live open/closed status, story, Instagram feed, cart and a 4-step order funnel.
- **BigIA** — the ordering assistant (Biguer + IA). It chats in cruceño voseo, searches the menu, builds the cart, suggests the combo, reads back the order and places it only after a clear "sí". It has a voice mode.
- **Seguí tu Biguer** (`/seguimiento/?t=<token>`): live order tracking.
- **Backoffice** (`/admin`): live order board, manual orders, customers, branches, sold-out switches, prices, reports, staff and audit log.
- **Supabase backend**: Postgres + Auth + Realtime, row-level security, all money done in the database.

Every fact on the site comes from BIGUER's own Instagram (@biguer.scz), its Linktree, or its menu PDF. The source of each fact is noted in `js/data.js`. Every photo and video is BIGUER's own. Nothing is AI-generated.

## Stack

- Static HTML/CSS/JS, no build step. `index.html`, `css/styles.css`, `js/app.js`.
- `js/data.js` holds all content (UMD). The browser, the assistant and the DB seed all read it. `catalog()` gives the same item ids everywhere.
- `js/config.js` holds the public backend config (Supabase URL + **publishable** key). It is empty by default, so the site runs in **WhatsApp-only mode**.
- Vercel serverless function `api/bigia.js` (Node ≥ 20). Files that start with `_` in `api/` are helpers, not endpoints.
- Supabase: `supabase/migrations/001–003`, `supabase/seed.sql` (generated).

## Features

| Feature | Where |
|---|---|
| Menu: Biguers Simple/Doble, Clásica Kids, papas, drinks, extras | `js/data.js` → `#menu` |
| Combo rule: any Biguer + Bs 20 = papas + bebida | `comboRule`, `combos` |
| Cart (combos ≤ Biguers), drawer, WhatsApp hand-off | `js/app.js` |
| Order funnel: datos → entrega → pago → confirmar, with tracking code `BG-XXXXX` | `#pedido` |
| **Mi Biguer de siempre** — your last 3 orders, one tap to repeat | localStorage `biguer_mipedido` |
| **Pin ubicación** — share GPS pin for delivery | funnel + BigIA `location` card |
| Branch status by Bolivia time (Tue–Sun; Monday closed) | `branches` |
| BigIA chat + voice | `#bigia`, `/api/bigia` |
| Tracking page | `/seguimiento/` |
| Backoffice | `/admin` |

## BigIA (the assistant)

Endpoint: `POST /api/bigia` with `{ messages, state, voice }`. The reply is **NDJSON** (one JSON event per line):

| Event | Meaning |
|---|---|
| `text` | a chunk of the reply |
| `cart` | the new cart (the page replaces its cart with this) |
| `options` | quick-reply buttons |
| `readback` | the order summary to confirm (`token` included) |
| `location` | ask the customer to share a GPS pin |
| `order` | the order was placed: code, total, tracking link |
| `track` | status of an order |
| `handoff` | WhatsApp link to a person |
| `state` | conversation state to send back next turn |
| `error` | something failed; the page shows a WhatsApp fallback |

Rules the code enforces (not just the prompt):
- The model never does money. Tools price everything from `catalog()`; the database prices it again.
- An order is placed only on a clear yes ("sí", "dale", "confirmo"…) **after** a read-back, by the server (`isYes` + token guard in `api/bigia.js`). "Sí pero…" does not place it.
- 15 requests per minute per IP. Without an AI key the endpoint answers `503 not_configured` and the chat shows the WhatsApp buttons.

### Environment variables (Vercel → Project → Settings → Environment Variables)

| Name | Needed | What |
|---|---|---|
| `ANTHROPIC_API_KEY` | one of the two | Claude key. Turns BigIA on. |
| `NVIDIA_API_KEY` | one of the two | NVIDIA NIM key, the alternative provider. |
| `BIGIA_PROVIDER` | no | `anthropic` or `nvidia` when both keys are set. |
| `BIGIA_MODEL` / `BIGIA_VOICE_MODEL` | no | Claude model for text / voice (defaults `claude-sonnet-5-5` / `claude-haiku-5-5`). |
| `BIGIA_NVIDIA_MODEL` | no | NIM model id. |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | no | Override `js/config.js` for the function. |
| `SITE_URL` | no | Canonical URL for tracking links. |

**After adding or changing a variable, redeploy** (Deployments → ⋯ → Redeploy). Keys never go in the code.

### Teaching BigIA new words

Customers' slang is mapped in `SYNONYMS` at the top of `api/_tools.js` (e.g. `"papitas" → "papas"`, `"bacon" → "tocino"`). Add a line, run `npm test`, deploy. Searches the assistant could not answer are logged with `log_miss` (visible in Vercel → Logs, search `bigia_miss`).

## Backend (Supabase)

1. Create a project at supabase.com (region: São Paulo is closest).
2. SQL editor → run `supabase/migrations/001_core_schema.sql`, `002_ops_security_rpcs.sql`, `003_rpcs.sql`, then `supabase/seed.sql`.
3. Authentication → Users → **Add user** (the owner's email + a strong password). Then in the SQL editor:
   ```sql
   insert into public.staff (user_id, full_name, email, role)
   select id, 'Dueño BIGUER', email, 'owner' from auth.users where email = '<owner email>';
   ```
4. Project Settings → API: copy the **Project URL** and the **publishable** key into `js/config.js`. Never use the service-role key anywhere.
5. Dashboard settings:
   - Authentication → Sign In / Providers → **turn off "Allow new users to sign up"** (staff accounts are created in `/admin` → Equipo).
   - Authentication → Passwords → **turn on leaked-password protection**.
6. Check it: `SUPABASE_URL=… SUPABASE_PUBLISHABLE_KEY=… node tests/backend.e2e.js` (places one test order named "Prueba E2E"; cancel it in /admin).

What the database guarantees: prices come from `menu_items`, not from the browser; retries are idempotent (`client_ref`); closed/paused branches and sold-out items are refused; a combo needs a Biguer; visitors can only place and track orders; tracking shows first name and status only; staff see only their branch; kitchen cannot cancel; cancelling after cooking needs a manager; every change is in `audit_log`.

Roles: **owner, admin** (everything) · **manager** (their branch, reports, cancels) · **cashier** (orders, customers, new orders) · **kitchen** (board, sold-out) · **rider** (deliveries).

## The order funnel

Without Supabase: the order goes to the branch's WhatsApp with the full summary. With Supabase: `place_order` returns a code `BG-XXXXX` and a tracking link, the order appears on the `/admin` board with a beep, and WhatsApp is still offered as a backup. If the backend fails or takes more than 6 s, the funnel falls back to WhatsApp automatically.

## Routing

- `/` site · `/seguimiento/?t=<uuid>` tracking · `/admin` backoffice · `/api/bigia` assistant.
- `/admin` and `/seguimiento` send `noindex`.

## Run locally

```bash
npm install
```

```bash
npx vercel dev
```

Or, for the static site only: `python3 -m http.server 8080`. Tests: `npm test`.

## Updating content

Everything is in `js/data.js` (menu, prices, branches, hours, story, reels, feed). Each block has a source comment: keep them. Media go in `assets/` (WebP for images, MP4 ≤ 12 s with a WebP poster for video).

## Price sync

The **database** price is the one charged. When a price changes:
1. Change it in `/admin` → Menú (takes effect at once for orders).
2. Change the same price in `js/data.js` and run `npm run seed` (so the site shows it and a fresh database gets it).
3. `/admin` → Menú shows a warning while the two differ.

## Needs owner input

Not published anywhere we could check, so the site does not state it:

- Delivery: zones, fee and minimum (the site tells customers to confirm zone and cost with their branch on WhatsApp).
- Payment methods accepted (cash / QR / card).
- Allergens and how food is fried (BigIA says it cannot confirm allergens and sends to WhatsApp).
- A single general number / call centre (each branch's WhatsApp is used).
- Santos Dumont Plus Code or exact pin.
- TikTok and Facebook links, if any.
- Invoice (factura) requirements: NIT on every order?
- Real kitchen prep times per branch (default 20 min, editable in /admin → Sucursales).
