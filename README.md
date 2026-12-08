# Shop Billing — Quotation, Invoice & Billing System

Next.js 16 + Tailwind 4. All data is stored in the browser (localStorage), so use **Settings → Download Backup** regularly.

```bash
npm install
npm run dev      # http://localhost:3000
npm run build && npm start
```

## First run
1. Open **Settings** and enter your shop name, logo, address, phones, bank / bKash details and signatory. These print on every document.
2. Edit or replace the sample products in **Products**.
3. Add customers, then create quotations from **Quotations & PI**.

## Flow
Quotation (QT) → Proforma (PI, with an advance request) → Invoice (INV) → Money Receipt (MR) → Credit Note (CN) if goods come back.
Numbers are per Bangladesh fiscal year (July–June), e.g. `QT-2627-00001`.

## Where things live
- `lib/store.tsx`: all data and business rules (totals, FIFO payment allocation, approvals)
- `lib/format.ts`: money, dates, fiscal year, amount in words (Lakh/Crore)
- `components/DocSheet.tsx`: the printed A4 document layout
- `app/*/page.tsx`: one page per menu item
