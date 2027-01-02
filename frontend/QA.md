# Pirem Farm POS QA checklist

- Administrator login, invalid credentials, reload session, sign out, password recovery with configured SMTP.
- Add a real product, select selling unit, upload image to R2, receive opening stock.
- Retail checkout blocks completion until valid payment; after saving, reload and verify sales history and stock.
- Wholesale credit/partial/full payment for a registered shop, shop ledger and payment allocations.
- Supplier purchases, stock receipt, supplier payments, wastage and stock reconciliation.
- Add staff account; verify allowed modules; deactivate and ensure API access is blocked.
- Verify receipt logo, paper width, sizes, and print to actual printer.
- Verify concurrent save rejection and recovery on two devices.
- Check backups, API credentials, permitted origins, R2 access, and production HTTPS.
- Test two offline walk-in cash receipts, reload/reprint pending bills on production service worker, reconnect, and verify each receipt exactly once in cloud.
- Try stale price/insufficient cloud stock; pending queue must remain, without stock overwrite or duplicate sale.
- Verify authorized Edit/Delete and SweetAlert confirmations for each active module, with financial records cancelled/reversed rather than erased.

- Amount billing: 1400/kg, enter 1000 → 0.714 kg and exact LKR 1000; edit quantity to 0.5 kg → LKR 700; reject an amount exceeding available stock; verify online/offline loop, stock, receipt, and metadata-only sale correction.
