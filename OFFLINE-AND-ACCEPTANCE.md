# Pirem Farm POS — offline retail & correction release

## Existing customer installation
1. Stop old frontend/backend; back up database, source and existing backend/.env (privately).
2. Extract the ZIP, copy the existing backend/.env into this release, use the same Supabase project and R2 bucket. **Do not run schema or migration SQL again on a working database.**
3. Use Node.js 22+, current Chrome / Edge at localhost or HTTPS. Run backend: npm start. Frontend: npm ci, npm run dev. For full offline page reload in a deployed installation, use npm run build and serve the production build from the backend over HTTPS (or localhost). When serving frontend and API from the same backend in local production, use APP_ORIGIN=http://localhost:4000, open that exact URL and leave COOKIE_SECURE=false; for actual HTTPS set COOKIE_SECURE=true and APP_ORIGIN to the actual HTTPS origin.
4. Sign in online once, load the catalog, confirm receipt printer, and test the offline steps below before live use.

## Offline workflow (Agreement §7.1)
- Basic New Bill: walk-in retail, full cash payment, existing eggs/poultry quantities, exact amount-based kg poultry sales, and permitted discount. A saved receipt has a unique ID and is written to durable device storage before it is acknowledged.
- Offline shows local stock after recorded sales, a pending count, a pending-receipt preview/reprint list, retry sync, and a recovery JSON export. Receipts awaiting upload say CLOUD SYNC PENDING.
- Internet restored: authenticated retry uses the saved mutation ID and the latest cloud stock. The backend reconstructs the sale and stock/batch ledger from current database data, not from stale device snapshots. Already-committed mutations are acknowledged without deducting stock again. Automatic retry checks every 15 seconds and when the browser comes online.
- If stock, price, authorization or another validation conflicts, the queue is retained. New offline bills are blocked until the issue is investigated. Reconnect, reauthenticate as the original staff member where needed, and use Retry sync. An administrator can investigate stock/current catalog and receipt ID from a second authorized browser/device, then retry. Do not re-enter a pending bill manually or edit localStorage; that could create duplicates. JSON recovery is evidence for reconciliation, **not an automatic import** and not a substitute for verifying cloud receipt IDs.
- Wholesale (credit, partial or delivery), registered-customer bills, noncash receipts and master-data/reporting/correction changes require the live backend. Card/bank/cheque methods online are payment records, not a payment gateway. Offline retail only is intentional; offline wholesale balance updates would require a separate conflict-resolution/accounting workflow.
- No offline password login. Previously authenticated tab has a 12-hour local lease from its last successful online verification. Reload the same tab if needed. After expiry/closing the tab, reconnect/sign in; pending bills remain across browser restart. User logout is blocked while pending bills exist. This is not a replacement for server-side authentication; server authorizes every sync. Use a trusted, access-controlled POS computer.
- This release uses browser localStorage for the narrow catalog/queue with a maximum of 500 pending receipts and browser quota limits. A full/unavailable store blocks the locally durable checkout instead of falsely confirming a bill. Web Locks serializes device changes across tabs; stale tabs must be reloaded. Production app shell is precached (service worker) so the same origin can reload without the backend; private R2 images may not load offline. Keep the application installed, the browser profile, storage and device intact. Power failures or storage deletion/damage before synchronization can lose unsent sales.
- Offline is not a guaranteed multi-device stock reservation. The server rejects unsafe sync and retains the receipt locally for review.

## Add/Edit/Delete, SweetAlert & audit
SweetAlert2 confirmations replace native browser confirm/alert dialogs across the POS. CRUD operations display success/error messages; invalid form inputs can still show inline errors. Existing module-specific SweetAlert dialogs remain. New Bill also confirms the amount in SweetAlert.
- Products/prices, registered shops, retail customers, categories, suppliers, purchases, payments, expenses, employees, salaries, delivery orders and sales history provide edit/delete or appropriate cancellation/deactivation according to role and transaction state.
- Stock management: In, Out, Edit physical count, Delete stock item (admin only; zero physical/reserved stock required). Historical product references are deactivated rather than erased. Stock movement ledger is deliberately read-only.
- Supplier deletion deactivates referenced suppliers or those with balances. Customer deletion with linked sales deactivates the customer. Categories assigned to products cannot be deleted until dependencies are removed. Employee, stock, sales, purchases, payments and other linked records preserve consistency through existing restrictions.
- Sales history and egg supply invoices: admin edit/delete (cancellation) with reason and explicit confirmation; permanent destruction of completed bills is not exposed. Paid shop invoices may require correction through original bill/payment, not standalone deletion. Sales Reports stay read-only (Receipt, CSV, PDF, date range; no edit/delete or Clear dates button).
- Wastage: admin Edit/Delete with correction reason and physical-stock confirmation, audited delta/reversal movement, and updated loss value. Do not reverse a wastage entry unless the returned quantity is physically present. Do not edit/delete the stock movement journal directly.
- Existing role boundaries remain: authorized staff online add/edit only where permitted; financial and destructive corrections generally administrator only. Do not give every cashier unrestricted delete access.

## Acceptance checklist (Agreement sections 3, 4, 5, 6, 7)
| Scope | Verification in this release |
|---|---|
| POS quantities, paid/credit/discount validation, stock and receipts | Original workflow retained; walk-in cash sync tested; printer hardware requires client UAT. |
| Product/category/customer/shop/supplier and staff records | Existing modules retained with SweetAlert and protected edit/delete actions. |
| Purchases, shop/supplier payments, expenses, salaries | Existing workflows retained; online only and role restricted. |
| Stock/wastage | Existing stock count edit + admin delete with guards; wastage edit/delete creates correction movement. |
| Sales/reporting | CSV/PDF export kept; read-only reports and date filters. |
| Offline basic sale | Verified using a local mock Supabase server and Chromium, including two offline bills, offline reload/reprint, reconnect, exact once stock updates. |
| Cloud storage/hosting/backup | Supabase/R2 architecture retained. Real project deployment, daily backups, live Auth/R2 and physical printer require client environment verification. |
| Agreement §6/7.1 wording | Supplied agreement describes an earlier prototype and says production sync is not verified/included unless implemented and accepted. This code adds a tested limited workflow; update the agreement/acceptance status only after the client has tested it in production. |

## Test on the real installation (use test products / test project)
1. Sign in online with a permitted cashier, verify products, stock, tax/discount and printer.
2. Create one normal walk-in retail cash bill. Confirm one record and corresponding stock movement in Supabase.
3. Disconnect internet while POS is open. Select a test product, enter quantity and exact cash, confirm. Check pending status and receipt. Create another bill. Verify device stock goes down, without duplicate cloud entries.
4. In production build reload the same tab offline, reprint a pending receipt, check both remain.
5. Reconnect. Wait for automatic sync or click Retry sync. Confirm pending count reaches zero and each unique invoice is stored once, correct stock/batches and payment totals.
6. Test insufficient-stock and changed-price conflict on a separate test device. Verify pending receipts remain and no stale overwrite occurs.
7. Test approved correction scenarios and role permissions; receipt paper widths 58/80 mm, actual R2 image uploads, backup/restore, and live Auth recovery.
8. Build/test code: backend npm test; frontend npm run lint and npm run build.

No live Supabase database or R2 bucket was changed in preparing this release. Credentials are intentionally excluded; .env.example contains placeholders. Existing SQL scripts are supplied for a clean setup / planned migration only.
