# Shop Billing — Quotation, Invoice & Billing System

Next.js 16 + Tailwind 4 + Supabase (online database and login).

Without Supabase keys the app runs in **local mode**: data is saved in this browser only, with a staff switcher instead of real logins.

## Connect Supabase (online database + login)
1. Create a project at https://supabase.com (region: Singapore is closest to Bangladesh).
2. **SQL Editor → New query**: paste all of `supabase/schema.sql` and click **Run**.
3. **Authentication → URL Configuration**: set *Site URL* to your app address (e.g. `https://your-app.vercel.app`, or `http://localhost:3000` while testing) so confirmation and password-reset e-mails link back correctly.
4. Copy `supabase/env.example` to `.env.local` in the project root and fill in the Project URL and publishable key (Project Settings → API). On Vercel, add the same two variables under Settings → Environment Variables.
5. Restart `npm run dev`. Create an account, confirm the e-mail, then **Set up your shop**. You become the OWNER. If this browser already has local data, tick "Upload the data already saved in this browser".
6. Invite staff in **Settings → Team**. They create an account with the invited e-mail address and join automatically.

How it works:
- Each record is a row in Postgres. Row Level Security limits every shop to its own members. Sales can't delete records or change prices, and only the Owner can change settings or the team.
- Document numbers (QT / PI / INV / MR / CN) are assigned by the database, so two devices can never issue the same number.
- Changes appear on screen instantly and upload in the background. If the internet drops, they wait and upload on reconnect. The dot next to your name shows sync status. Other devices' changes arrive live (Realtime).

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
- `supabase/schema.sql`: tables, security rules, numbering trigger, invites
- `lib/cloud.ts`: loading a shop, background sync, live updates, offline replay
- `components/AuthGate.tsx`: sign in / sign up / password reset / create shop
- `components/TeamPanel.tsx`: invite staff and set roles
- `lib/store.tsx`: all data and business rules (totals, FIFO payment allocation, approvals)
- `lib/format.ts`: money, dates, fiscal year, amount in words (Lakh/Crore)
- `components/DocSheet.tsx`: the printed A4 document layout
- `app/*/page.tsx`: one page per menu item
