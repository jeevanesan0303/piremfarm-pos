# Pirem Farm POS v9 — amount-based chicken billing + cloud/offline retail edition
**Business:** Pirem Farm • Chicken & Egg Supply
**Suggested Cloudflare R2 bucket:** piremfarmpos

This ZIP preserves the existing React/TypeScript farm POS, including retail billing, egg supply invoices, registered shops, shop payments, purchases, supplier payments, stock/wastage, staff, salary, expenses, reports and thermal receipts. It replaces local demo persistence with a Node.js API, Supabase Auth and PostgreSQL, and moves new image uploads to a private Cloudflare R2 bucket.


## New in v9: chicken billing by amount
In **New bill → Retail billing → Chicken**, choose either weight or **Sell by amount (LKR)**. Enter the customer's requested product amount and press **Set amount**. At LKR 1,400/kg, LKR 1,000 gives approximately 0.714 kg (714 g); the line amount is exactly LKR 1,000. Use the displayed weight on the scale, then enter the separate cash received amount or press Exact. Existing quantity controls and egg tray/dozen/piece billing remain available. Changing weight switches that line back to ordinary weight pricing. See **AMOUNT-BILLING.md** for details.

**Before replacing a live installation, sync every pending offline bill from the old application, then back up.**

## Update an existing Pirem Farm installation (recommended)
**Back up the current project, database and existing backend/.env first. Stop frontend and backend terminals (Ctrl+C).** Extract this release into a new directory and copy the old **backend/.env** into the new backend folder. Do not share that file. Use the existing Supabase project and existing R2 bucket. **No new SQL migration, new database or new owner binding is required for this release.** Do not rerun schema or migration SQL against the live database.

Open the backend terminal:
```powershell
cd backend
npm start
```
Open a separate frontend terminal from Pirem-Farm-POS:
```powershell
cd frontend
npm ci
npm run dev
```
If port 3000 or 4000 is already occupied, stop the previous POS instance in its terminal before starting the new instance; do not kill unrelated services. For a production installation build with `npm run build` in frontend and serve that build via the backend / HTTPS reverse proxy. The service worker is registered in production builds, not Vite dev mode. See **OFFLINE-AND-ACCEPTANCE.md** for the offline test and supported scope.

## 1. Supabase configuration (new project only)
1. Sign in at https://supabase.com/dashboard and create a **new project** named **piremfarmpos**. Choose your preferred region and set a secure database password. This is separate from your POS login password.
2. Open **SQL Editor → New query**, paste the entire `supabase/01-schema.sql`, then Run.
3. Open **Authentication → Users → Add user → Create user**, enter **ppirem41@gmail.com**, choose a private password (at least 8 characters), and enable auto-confirm if the dashboard offers it. Do not use the Gmail account password.
4. Open SQL Editor again and run `supabase/02-bind-owner.sql`. It binds the immutable Supabase Auth UUID to the only protected owner account.
5. In Authentication settings disable public signups. In URL configuration set Site URL to `http://localhost:3000` for development and allow the same URL as a redirect; add your HTTPS production URL when deploying. Configure SMTP and test recovery messages before using the Forgot password flow in production.
6. In Project settings / Connect / API keys, copy Project URL, anon (or compatible legacy anon) key, and service_role key. Use the server-only service_role key; never place it in frontend code or a VITE_ variable.

### Database design
The original SQL schema uses one JSONB collection per existing module (rather than one relational table per individual record), to preserve the original application's interconnected transaction logic. There are four PostgreSQL tables:
- `piremfarmpos_collections`: products, categories, orders, customers, shops, wholesale orders, stock batches/movements, suppliers, purchases, supplier/shop payments, employees, salaries, expenses, held orders, settings, counters, notifications and corrections.
- `piremfarmpos_revision`: optimistic revision / multi-device conflict prevention.
- `piremfarmpos_owner`: owner UUID binding.
- `piremfarmpos_mutations`: idempotency and operation/audit metadata.

The optional `supabase/03-optional-relational-migration.sql` converts that original schema to separate business tables while retaining the RPC interface. For an existing project that already uses the relational tables, do not run it again.

A save is committed transactionally using the `piremfarmpos_commit` RPC. Browser roles cannot read or write these tables directly; the Node backend is the access boundary. Start with empty operational records and only Eggs and Chicken categories. Create actual products/prices, receive stock, and register shops before issuing live bills. No fictional stock, shops, invoices or login passwords are seeded.

## 2. Cloudflare R2
1. Open https://dash.cloudflare.com/ → R2 Object Storage.
2. Create a bucket named **piremfarmpos** (private; no public access is required).
3. Create an R2 API token with Object Read & Write access limited to this bucket. Copy Account ID, Access Key ID and Secret Access Key.
4. Keep these secrets server-side. Image uploads go through authenticated API validation and AWS Signature V4. Images are served by the authenticated backend from R2; Supabase records hold the resulting relative image URL.
5. The supplied Pirem Farm logo is bundled at `frontend/public/brand/pirem-farm-logo.webp` as a fallback (so it is visible even on the login page). After initial sign-in, visit Settings and upload the same logo to R2 as the business/receipt logo, then save settings. The login image remains available without signing in via the bundled fallback. Product, category, staff and other image uploader fields store new uploads in R2.

## 3. Configure backend
Use **Node.js 22 or newer**. From the extracted `Pirem-Farm-POS` folder, in Windows PowerShell:

```powershell
cd backend
Copy-Item .env.example .env
notepad .env
```

Fill `.env`:
```dotenv
PORT=4000
SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_ANON_KEY=YOUR_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
R2_ACCOUNT_ID=YOUR_CLOUDFLARE_ACCOUNT_ID
R2_ACCESS_KEY_ID=YOUR_R2_ACCESS_KEY
R2_SECRET_ACCESS_KEY=YOUR_R2_SECRET
R2_BUCKET=piremfarmpos
APP_ORIGIN=http://localhost:3000
COOKIE_SECURE=false
```
No npm dependencies are required in the backend; its runtime uses Node's standard library. Start:
```powershell
npm start
```
Health status: http://localhost:4000/api/health (shows configuration presence, not a live storage connectivity check).

## 4. Start frontend
Open a **second terminal** from the extracted root:
```powershell
cd frontend
npm ci
npm run dev
```
Open **http://localhost:3000** exactly (don't use 127.0.0.1 when APP_ORIGIN is localhost).
Login with **ppirem41@gmail.com** and the password you created in Supabase. The email is prefilled, but no password is bundled.
Vite's same-origin /api proxy passes requests to the Node backend on port 4000.

## 5. Production deployment
Build frontend:
```powershell
cd frontend
npm ci
npm run lint
npm run build
```
The backend serves `frontend/dist` and same-origin APIs in production. Deploy both folders together.
- Set `APP_ORIGIN=https://your-pos-domain.example` to the real deployment origin.
- Set `COOKIE_SECURE=true` for HTTPS. Keep HTTPS enabled at the reverse proxy (e.g. Nginx).
- Set HOST=0.0.0.0 only if a container or hosting platform requires it. Otherwise the default listener is 127.0.0.1.
- Route HTTPS traffic to Node on port 4000 and run it under a service manager. Do not serve just the static frontend without its API proxy.
- Keep the server .env out of public folders and git. Set Supabase Site URL + redirect URL to the final HTTPS domain.
- Configure Supabase backups, R2 retention and access controls; test backup restoration before handover.

## 6. Login and staff management
The protected owner is Pirem Pirem, role Admin. Create other POS-access staff from Staff → Add staff. Their Auth account is created server-side in Supabase, linked by its UUID in the staff record. Passwords are never saved in the database collections. Staff-only records have no Auth account. Staff status and permissions are checked on requests; deactivation removes authorized POS access. For staff password changes use the Staff edit form, and for administrator password changes use Settings → Security. For owner email changes use Supabase Auth and preserve the same user UUID; changing business-contact email in Settings does not change the login.
If Auth account creation succeeds but the following staff record save fails (e.g. revision conflict), an unlinked Auth user cannot access the POS. Review Authentication → Users and delete the unlinked account before retrying, or reconcile it manually. Credential updates and account metadata are external Auth operations, so they are not in the same transaction as the POS database save.

## 7. Important operating notes
- Supabase remains the authoritative database. The browser retains only a minimal POS catalog and pending walk-in retail cash receipts for offline operation; no passwords or Supabase keys/tokens are stored in the offline cache. Pending sales are synchronized using authenticated, idempotent server-side stock validation. Other modules require connectivity.
- Sale/stock/ledger changes are committed together with revision checking. If another device has changed the database, reload before retrying. If confirmation is lost, check sales history after reload before issuing another invoice.
- Operational data is loaded as a shared store snapshot for authorized POS staff. The backend restricts writes by module and hides employee/payroll records from non-admins. For a strict row-level cashier-only privacy requirement or high-volume, multi-branch rollout, migrate the collections to normalized tables and server-owned workflows before production.
- Existing legacy browser-only demo data is NOT automatically imported (the supplied source had sample data). Enter actual opening balances and inventory or plan a separately validated migration.
- R2 upload cancellation may leave unused objects. Private images can be removed from an individual form, but underlying R2 objects are retained to prevent broken historical receipts. Establish a periodic orphan review.
- The earlier unrelated static verification QR is removed rather than reused. A real invoice-verification service and matching QR should be implemented separately if requested.
- Payment methods record payments; no bank or payment-gateway charging is implemented.
- Before delivery to the client, verify actual R2 uploads, actual Supabase Auth, stock reconciliation, permissions, password recovery and 58/80 mm physical printer output against the client’s equipment.

## 8. Tests
```powershell
cd backend
npm test
cd ../frontend
npm run lint
npm run build
```
Backend tests use a simulated Supabase contract (no real customer data or credentials). SQL was separately exercised against a local PostgreSQL-compatible test engine for schema, owner binding, revision conflicts, atomic rollback and access restrictions. A real Supabase/R2 deployment was not available in this session.

## File layout
```text
Pirem-Farm-POS/
  README.md
  frontend/
    src/
    public/brand/pirem-farm-logo.webp
    package.json
    package-lock.json
    vite.config.ts
  backend/
    server.mjs
    r2.mjs
    .env.example
    package.json
    tests/
  supabase/
    01-schema.sql
    02-bind-owner.sql
```

### Verified in the local development environment
- Frontend TypeScript check and Vite production build passed (the existing reporting bundle produces a non-blocking large-chunk warning).
- Backend mock integration and image-signature/type tests passed.
- Local PostgreSQL-compatible SQL tests passed, including access restriction and atomic rollback.
- Headless Chromium smoke test using the mock backend passed: owner login, create product, receive stock, payment gating, retail sale, stock deduction, reload and verify persisted sales history.
- Real Supabase project, real R2 credentials, actual email delivery, and physical printer testing remain deployment tasks.

Optional repeatable local SQL check (test-only dependency):
```powershell
cd backend
npm install --no-save @electric-sql/pglite
node scripts/sql-check.mjs
```
