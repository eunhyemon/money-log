# MONEY LOG

Static Vite + React dashboard for GitHub Pages with Supabase Auth + Postgres.
No actual transactions or owner credentials are included in source.

## Deploy

1. Create a dedicated Supabase project (free plan if available).
2. Run `supabase/001_create_ledger.sql` in SQL Editor or apply it as a migration.
   Run `supabase/003_installments_and_savings.sql` and `supabase/004_assets_wishlist.sql` after the initial schema.
3. In Authentication > Users, create a user for yourself. Keep the password private. Disable new user signups in Auth settings.
4. Register the newly created user's UUID in the private owner table using the example SQL. Until registered, every login is denied.
5. `public/config.js` and the CSP in index.html identify the configured Supabase project. Only a browser-safe publishable key is included. Never use service_role or secret keys.
6. GitHub Pages serves the `docs/` directory in main. After a change: run `npm ci && npm run build`, then copy the contents of `dist/` into `docs/` (replace old assets, keep an empty `.nojekyll`). Commit changes. If you change the project key/URL, also update config.js and the CSP.
7. Test an unauthenticated visitor and an authenticated non-owner. Verify neither can query any ledger data. Then sign in as the registered owner and test saving/deleting a sample transaction and budget, followed by a reload.

GitHub Pages hosts public static files; real transactions never appear in the repository. Authorization is enforced using Postgres RLS and an owner allowlist; the login UI is not the security boundary. The UI has no signup option. SMS automation is intentionally not connected until a real bank alert format is available.

## Local development

`npm ci`, then `npm run dev`.

Data is stored in Supabase, not in the browser. The browser stores its authenticated session token to keep you signed in. Log out on shared devices.

## Accounting

Purchase dates are preserved. Installment expense totals and budgets recognize principal plus fees in each scheduled billing month; ordinary transactions use their original date. Savings contributions and withdrawals are separate from consumer expenses, and monthly savings goals are independent of spending budgets. Card fees are manually entered; they are not bank-generated estimates.

Opening assets are the savings held before the first recorded savings transaction. Wishlist items are manually entered, including HTTPS image/product URLs; only a confirmed purchase creates a transaction, atomically. Foreign-currency purchases require the actual KRW amount. Calendar totals use original transaction dates rather than billing months.
