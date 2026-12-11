# Trey Wardrobe

This is a full-stack store for menswear, womenswear, unisex pieces, ladies’ wigs and wig installations. It has:

- a live avatar try-on,
- an MTN Mobile Money checkout,
- a real-time admin dashboard.

| Layer | Stack |
|---|---|
| Frontend | Next.js 15 (App Router) · TypeScript · Tailwind CSS · Framer Motion · Zustand |
| Backend | FastAPI · Motor (async MongoDB) · Pydantic v2 · Argon2id · JWT |
| Database | MongoDB Atlas, with GridFS for product photos |
| Real time | WebSockets, fanned out across workers with Atlas change streams |

---

## 1. Quick start

### Backend
```bash
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env        # then fill in MONGODB_URI, JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD, MOMO_NUMBER
uvicorn app.main:app --reload --port 8000
```
On first boot the backend:

- creates the indexes,
- seeds the demo catalogue (clothing, shoes, wigs and installations),
- creates the one admin login from `ADMIN_EMAIL` and `ADMIN_PASSWORD`. The password needs at least 10 characters, with an uppercase letter, a lowercase letter and a number.
- keeps only that login: with `ADMIN_SINGLE=true` (the default) every other admin account is removed on each boot. There is no register page; the admin sign-in is at `/admin/login` and is not linked anywhere in the shop.

To create or reset an admin later, run `python -m scripts.create_admin trey@example.com`.

**No Atlas cluster yet?** Run `pip install mongomock-motor`, then `python -m scripts.dev_mock`. This starts the full API on an in-memory database. Sign in with `trey@demo.com` / `DemoPass123`. The data is wiped on every restart and photo uploads are turned off.

### Frontend
```bash
cd frontend
npm install
cp .env.example .env.local     # NEXT_PUBLIC_API_URL=http://localhost:8000
npm run dev                    # http://localhost:3000   ·   admin: http://localhost:3000/admin
```

### Atlas setup
1. Create a cluster, then a database user.
2. Under Network Access, allow your server's IP address.
3. Copy the `mongodb+srv://…` connection string into `MONGODB_URI`.

Atlas is a replica set, so change streams work automatically. That means new-order alerts reach Trey even when several API workers are running.

### Troubleshooting: "The DNS operation timed out"
A `mongodb+srv://` address needs two DNS lookups: SRV (the server list) and TXT (the replica set name). Some networks and ISPs drop TXT lookups, so startup fails. Use the plain `mongodb://` form instead:

1. Find the three shard hosts: `nslookup -type=SRV _mongodb._tcp.<your-cluster-host>`
2. Find the replica set name over HTTPS, which avoids the blocked lookup (PowerShell):
   `(Invoke-RestMethod "https://dns.google/resolve?name=<your-cluster-host>&type=TXT").Answer.data`
3. Set `MONGODB_URI=mongodb://USER:PASSWORD@host0:27017,host1:27017,host2:27017/?tls=true&authSource=admin&replicaSet=<name>&retryWrites=true&w=majority`

If the API then reports that no server answered, add your IP under Atlas → Network Access.

---

## 2. Design system

The interface uses Trey's ember-and-ink colours, with light, dark and system themes.

- **Theme:** semantic colour tokens with a Light / Dark / System switch. The saved theme loads before the page paints, so it never flashes.
- **Type:** Onest for body text and Space Grotesk for headlines, on a tighter type scale.
- **Navbar:** one slim liquid-glass row.
  - New in · Women ▾ · Men ▾ · Unisex · Categories ▾ · Sale · Fit finder. The ▾ items are small dropdowns that open on click right under their button, and work with the arrow keys and Esc.
  - Search is a **Ctrl K / ⌘K / "/" command palette** with live product results and recent searches.
  - On the shop page, gender is a segmented control and categories are a chip strip.
  - The bar hides while you scroll down and comes back when you scroll up. On phones it gives way to a bottom tab bar.
- **Small animations:** items fly into the bag, badges bump when their count goes up, a progress bar shows during page loads, figures count up, loaders shimmer and buttons have a sheen on hover. All of them turn off if the device asks for reduced motion.
- **Admin:**
  - A framed layout with a rounded working panel; the active tab blends into the panel and the sidebar collapses.
  - A "Jump to…" palette (Ctrl K) finds pages, actions and orders.
  - A live notification bell and an account menu, with the theme switch, sit in the header.

### Photos
The 14 women's dresses use Trey's supplied product photos, stored in `frontend/public/products/`. They are part of the site itself, so they load even when the store can't reach the server.

The demo catalogue and the homepage use free photos from Unsplash, which the Unsplash License allows you to hotlink and use commercially. They load straight from `images.unsplash.com` at the right size for each screen. When Trey uploads his own product photos in the admin, those are used instead. If a photo can't load (for example, when offline), a neutral garment illustration is shown in its place.

### Brand-check drafts
Some supplied photos show another brand's logo (for example Prada, Dolce & Gabbana, Saint Laurent, Christian Louboutin or Roger Vivier). Those items are added **hidden**, with **zero stock** and a **Check brand** badge in Admin → Products → Hidden.
- Publish one only if it is genuine stock.
- Before publishing, set its real price and stock.

### Shareable product links with previews
Every item has its own address, `https://<your-domain>/product/<item-name>`. Pasting it into WhatsApp, Facebook, Instagram DMs, X, Telegram, Slack or iMessage shows a preview card with the photo, name, price, sale badge and sizes.
- **Preview image:** built automatically for every item, including ones Trey adds later.
- **Preview text:** the title, description and price are filled in on the server.
- **Google listings:** product data is included so search results can show price and stock.
- **Search engines:** `/sitemap.xml` lists every product, and `/robots.txt` is in place.
- **Share menu:** on the product page, with WhatsApp, Facebook, X, Telegram, copy link and the phone's own share options.
- **Admin:** every product card has a copy-link button.

**Set `NEXT_PUBLIC_SITE_URL` to the live domain** (for example `https://treywardrobe.com`) so the links and previews use it. Social apps can only read previews from a public `https://` address, not from `localhost`.

### Shopping interactions
- **Saving and viewing:**
  - **Wishlist:** tap the heart to save a piece. Saved items have their own page, which flags price drops.
  - **Quick view:** choose a size and colour without leaving the grid.
  - **Recently viewed:** a strip of pieces the shopper looked at recently.
- **Adding to the bag:**
  - An add button shows "✓ Added", and asking to add without a size makes the size picker shake.
  - On phones, an add-to-bag bar stays pinned on the product page.
- **In the bag:**
  - A free-delivery progress bar.
  - Undo after removing an item.
  - Live price and stock checks each time the bag opens, through `/api/products/batch/by-slug`.
- **Browsing:**
  - **Shop page:** a Sale filter, removable filter chips and Load more with a progress bar.
  - **Product page:** hover-to-zoom photos, sharing and delivery-date estimates.
  - A back-to-top button with a progress ring.

## 3. How the flows work

**Customer**

1. Browse the store, then pick a size, a colour and any quantity from 1 to 50.
2. Open the Fit finder, pick your usual size or set your measurements, and see the recommended size and fit on every piece.
3. Check out and press **Proceed to make payment**. The server then:
   - re-prices every item from the database, so the browser's prices are never trusted,
   - reserves the stock atomically,
   - creates the order as **pending payment**,
   - pushes the order straight to Trey's dashboard.
4. The MTN MoMo pop-up shows Trey's number, the amount, the order reference and the *170# steps.
5. After paying, the customer taps **I've paid** and enters the payer number and transaction ID. Trey gets a second live alert.

**Calling to confirm**

At checkout the customer gives a **call number** (their MoMo number by default, or a separate personal number), the best time to call and whether WhatsApp is OK.
- Every new order is flagged **To call** in the admin, and the new-order alert shows the number.
- Trey taps **Call now** or **WhatsApp**, then **Mark as confirmed by phone**. This is recorded in the order's timeline.
- The order list has a **To call** filter, and the overview shows how many customers are still waiting for a call.

**Trey (/admin)**

- **Live alerts:** a chime, a toast and a desktop notification arrive for every new order, even before it's paid.
- **Orders:** every order starts as pending. Trey confirms the MoMo payment himself, then moves the order through `processing → shipped → delivered`. Cancelling an order puts its stock back automatically.
- **Order tools:** search, filter by status, export to CSV, and one-tap call or WhatsApp to the customer.
- **Products:** create, edit, hide or delete products, delete in bulk, upload up to 8 photos per product, and set colours, sizes and stock per size.
- **Demo items:** **Delete all demo items** removes the seeded catalogue once real stock is live.
- **Settings:** ways to pay (MoMo and bank), and the store details (name, announcement bar, delivery fee, free-delivery threshold, pick-up address, WhatsApp, Instagram), each card saved on its own. Only the store name is required, so the announcement can be changed on its own.
- **Account security:** change the password, sign out every device, and view the security audit log.

**Offline fallback**

The demo catalogue is also bundled into the frontend (`src/lib/fallback-catalogue.json`). If the API can't be reached, shoppers still see a full collection and keep their bag.

At checkout, any item that was added while offline is matched to the live product by its slug. Deleting the demo items in the admin removes them from the live store.

---

## 4. Security and production architecture

| Concern | Implementation |
|---|---|
| Brute force | Accounts **and** IP addresses lock after 5 failed sign-ins, with exponential back-off. Lockouts are stored in MongoDB with a TTL, so every worker shares them. |
| Rate limiting | A global limit per IP, plus stricter limits for auth, orders, payment claims, tracking and uploads. Responses include `Retry-After`. |
| Passwords | Argon2id, equal timing whether or not the email exists, and a password strength policy. |
| Sessions | Short-lived JWTs held in `sessionStorage`. `token_version` revokes every session after a password change or "sign out all". The admin WebSocket authenticates in its first message, so the token never appears in URLs. |
| Input validation | Strict Pydantic models with `extra="forbid"` and a length limit on every field. All text is stripped of HTML and control characters. Ghana phone numbers are normalised. |
| NoSQL injection | Typed schemas reject `{"$ne": …}` payloads. Search input is regex-escaped. Size keys are whitelisted. |
| Concurrency | Conditional `$inc` reservations prevent overselling, with compensation if a later step fails. Status changes use optimistic concurrency. An `Idempotency-Key` stops duplicate orders from double clicks or retries. |
| Enumeration | Tracking needs the order reference **and** the matching phone number, and both failures return the same error. References are random. |
| Uploads | Magic-byte checks, a 5 MB cap and a decompression-bomb guard. Every image is re-encoded to WebP, which strips EXIF and GPS data. |
| Headers | CSP, HSTS (in production), X-Frame-Options: DENY, nosniff, Referrer-Policy, Permissions-Policy and `no-store` on admin routes. |
| CSV export | Cells are escaped so spreadsheet formulas can't be injected. |
| Bots | A honeypot field on checkout. |
| Database pooling | One pooled Motor client per process, configured with max/min pool size, idle timeout and retryable reads and writes. |
| Observability | Request IDs, timing logs, `/api/health` and an audit log of admin actions. |

**Scaling:** the Dockerfile runs Gunicorn with 4 Uvicorn workers. If you run more than one container, also rate-limit at the edge (Cloudflare or Nginx `limit_req`), or move `SlidingWindowLimiter` to Redis.

---

## 5. Deploying

- **Backend:** `docker build -t trey-api backend && docker run --env-file backend/.env -p 8000:8000 trey-api`. This works on Render, Railway, Fly.io or a VPS. Set `ENV=production` to turn off `/docs` and turn on HSTS. Set `CORS_ORIGINS` to your storefront domain. If you run behind one proxy, set `TRUSTED_PROXY_COUNT=1`.
- **Frontend:** deploy `frontend/` to Vercel, or run `npm run build && npm start`. Set `NEXT_PUBLIC_API_URL` to your API's https URL.

### New-order email and SMS alerts

Every new order also sends Trey an email (Gmail SMTP) and an SMS (Arkesel), on top of the live alert in the admin dashboard. They are sent in the background, so a slow or failing provider never holds up or breaks checkout. Each alert is retried up to 3 times, and the result is saved on the order as `alerts.email` / `alerts.sms` (`sent` or `failed`). Orders that the honeypot flags (often just browser autofill) still alert, marked "Check", and a repeated (idempotent) submission does not alert twice. If an alert fails, the reason is shown on the order in the dashboard.

Set these in `backend/.env` (see `.env.example`):

| Variable | What to put |
|---|---|
| `SMTP_USERNAME` | The Gmail address that sends the alerts |
| `SMTP_PASSWORD` | A Google **App Password** (needs 2-Step Verification on the Google account). The normal Gmail password will not work |
| `ORDER_ALERT_EMAILS` | Where the email goes, comma-separated. Empty = `ADMIN_EMAIL` |
| `ARKESEL_API_KEY` | From the Arkesel dashboard |
| `ARKESEL_SENDER_ID` | An approved sender ID from your Arkesel account, max 11 characters |
| `ORDER_ALERT_PHONES` | Ghana numbers that get the SMS, comma-separated, e.g. `0241234567,0551234567` |
| `SITE_URL` | Your shop's address, for the "Open orders dashboard" button |

Leave a channel's credentials blank to switch it off. On startup the API logs whether email and SMS alerts are on or off, and who the email goes to.

**Customer confirmation:** the customer also gets their order number straight away: an email (if they entered one) with the items, total, how to pay and a "Track your order" button, and a short single-unit SMS with the order number, total and tracking address. These use the same email and Arkesel settings. Turn either off with `CUSTOMER_CONFIRMATION_EMAIL=false` or `CUSTOMER_CONFIRMATION_SMS=false`. Each order records whether they were sent (`alerts.customer_email`, `alerts.customer_sms`).

**Checking it works:** Admin → Settings → New-order alerts shows what the server has loaded and has a **Send test** button for each channel. A failed test shows the reason in plain words.

| Problem | Fix |
|---|---|
| "Email is off" | The API is not reading `SMTP_USERNAME` / `SMTP_PASSWORD`. On a hosting dashboard add them as environment variables and redeploy; locally they go in `backend/.env`. |
| "Gmail refused the login" | Use a 16-character Google App Password, made on the same Google account as `SMTP_USERNAME`. |
| "Could not reach smtp.gmail.com" | The host blocks outgoing mail ports. Ask the host to open them, or create a free Brevo account, verify the sender address, and set `BREVO_API_KEY` (and `ALERT_FROM_EMAIL` if it differs from `SMTP_USERNAME`). Email then goes over HTTPS. |
| Test says "Sent" but nothing arrives | Check Spam and Promotions, check the "To" address shown, and avoid sending from and to the same Gmail address. |

## 6. Tests
```bash
cd backend && pip install -r requirements-dev.txt && pytest -q
cd frontend && npm run typecheck && npm run build
```

## 7. Good next steps

- **Automatic payment confirmation:** the MoMo flow is manual by design, so Trey confirms each payment. To confirm payments automatically, add the MTN MoMo Collections API or a gateway such as Paystack or Hubtel, and have its webhook call the existing `payment_confirmed` transition.
- **Photo-realistic try-on:** the avatar is a parametric illustration built from body measurements. It runs offline and keeps body data on the device. For photo-based try-on, plug a provider into `TryOnStudio`.
- **SMS updates:** send customers an SMS when their order status changes, using Hubtel or Arkesel.