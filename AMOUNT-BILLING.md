# Pirem Farm POS v9 — amount-based poultry billing

## How to bill chicken for a requested LKR amount
1. Open New bill → Retail billing. Choose the Chicken filter or your chicken product.
2. Weight sale: enter kilograms as before, e.g. 0.5 kg at LKR 1,400/kg gives LKR 700.
3. Amount sale: enter 1000 in Sell by amount (LKR) and press Set amount. The system calculates 0.714 kg (714 g), sets this product line to exactly LKR 1,000, and displays the weight.
4. Weigh the chicken on your scale to the displayed target. If the actual weight differs, change the quantity to bill by the actual weight at the configured rate. Setting an amount again replaces the existing line for that product, not adds another line.
5. Add any other products, apply a permitted discount if necessary, then select payment method and enter cash received (or Exact for the full bill). Complete bill and confirm. Cash received is separate from the requested item's amount. Print the receipt.

### Calculation and rounding
Weight is the requested amount / current unit price, rounded to the nearest gram (0.001 kg). The entered line amount is retained to two currency decimal places. The physical stock and stock batch ledger deduct the calculated weight, not the monetary amount. A rounding difference can therefore exist between the exact requested amount and rounded weight × rate. The receipt identifies an amount-based sale and displays the approximation.

For an active retail non-egg product with a kg base unit, kg selling unit, and 1:1 conversion, the backend verifies positive amount, available stock, current price, the exact gram-rounded weight and bill totals. An amount that rounds to no weight or exceeds available stock is rejected. Ordinary chicken kg pricing and egg tray/dozen/piece pricing are unchanged. Wholesale shop egg supply uses its existing workflow.

## Corrections and reports
Authorized edits that leave the amount-based line's quantity and unit rate unchanged preserve its original amount. Modifying either switches it to ordinary weight pricing and recomputes totals and stock. Cancelled invoices preserve their original receipt and reverse eligible stock via the prior audited workflow. CSV/PDF exports use the stored invoice totals. No new database migration is needed: the existing collection payload or relational order item extra JSON preserves the optional fixedAmount field.

## Offline
An online sign-in and cached catalog are required first. Offline mode continues to support walk-in retail cash sales only, within the existing offline lease/permissions. Amount-based kg billing works offline; the pending receipt contains the amount, unit rate and quantity. Reconnect and allow the app to sync; the backend validates the current catalog and stock and retains the same invoice total. A changed unit price or insufficient cloud stock blocks replay for reconciliation. Never re-enter a pending receipt manually.

For an existing live installation, sync all pending receipts in the old version before updating. Back up database and backend/.env. Reuse your existing private environment credentials, Supabase project and R2 bucket. Do not rerun SQL on a working installation. See README.md and OFFLINE-AND-ACCEPTANCE.md. Start Node.js 22+ backend (npm start) and frontend (npm ci, npm run dev). For offline reload testing, use the bundled production frontend build or rebuild with npm run build and open the backend URL http://localhost:4000 with APP_ORIGIN=http://localhost:4000 and COOKIE_SECURE=false for local HTTP only. For live deployment use HTTPS and the real origin with secure cookies.

## QA
- Production build and TypeScript type check pass.
- Backend automated suite (npm test in backend): five tests pass, including exact-amount online and offline transactions, rejecting invalid price/quantity combinations and insufficient stock, and duplicate offline retry.
- Browser exercised the actual production UI using the local mock Supabase contract fixture: 1000 LKR amount, 0.714 kg, quantity change to 0.5 kg/700 LKR, excessive amount disabled, online receipt, offline receipt, reconnect sync. Two 1000 LKR sales from 10 kg resulted in 8.572 kg. No production database or real R2 credentials, physical printer, or card gateway were used. Confirm those in your real installation before operational use.
- Existing SQL files, R2 upload code, branding, sale correction, receipt, report and offline implementation retained. The New Bill light-mode background is slightly darker warm beige (#e7e0d5) as previously requested. Dark theme is unchanged.
