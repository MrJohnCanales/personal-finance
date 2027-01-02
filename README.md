# Personal Finance

A mobile-first personal finance application for managing income, expenses, accounts and savings in Nicaraguan cordobas (NIO) and US dollars (USD). It is designed for invitation-only use, with an English or Spanish interface, light and dark themes, and installable progressive web app support.

## Features

- Record and categorize income and expenses with a full-screen mobile transaction editor, desktop side sheet, and fixed save controls. Search, remove active filters, review date-grouped history, duplicate ordinary transactions, and use Save and add another for consecutive entries.
- View available and reserved account balances first in each original currency, along with monthly income, expenses, recent transactions, budgets closest to their limits, and savings goals. Expand total account balances, savings contributions, recorded transaction balances and financial activity charts when needed. Reports show the main trend and expense breakdown first, with expandable detailed tables and savings activity. Budget cards prioritize remaining or over-budget amounts and sort by the proportion spent.
- Configure a default NIO-per-USD exchange rate and override it for individual transactions. Historical reports use the rates recorded with those transactions.
- Manage financial accounts, same-currency transfers, monthly budgets and recurring transactions. Use Finances > Savings to reserve money, withdraw it, pay from savings and manage goals and savings history.
- Use the application on desktop or mobile, with one global Add menu for money movements, compact contextual record actions, accessible form controls and unsaved-change protection on financial forms.
- Personalize the dashboard by showing, hiding and reordering sections. Dashboard layout, optional setup checklist progress and balance privacy preference are stored locally in the browser per account. Privacy mode conceals displayed monetary amounts, financial percentages and charts while leaving active editing fields available. Report category and trend-period links open transaction history in the original source currencies with inclusive date filters. Loading skeletons and reduced-motion-aware feedback keep transitions consistent.
- Confirmed individual record deletions have a 15-second undo window before the normal owner-scoped delete is executed. Keep the app open until deletion completes, or choose Delete now. Pending deletions are cancelled when the session ends or the app reloads. Ordinary single-record edits can be undone within the same window while the saved record version remains current. A database trigger refreshes each opaque undo version on every write, allowing conditional updates and deletes without exposing financial values in URL filters. Undo remains subject to database validation, and historical backfills and bulk operations have no automatic rollback.

Users must create a financial account before accessing the main application. New and edited ordinary transactions can use either currency with any owned account. Cross-currency transactions require a recorded exchange rate and post the converted amount to the account, while retaining the original amount and currency in history. Savings-funded expenses and recurring templates require an account of the same currency. Existing unassigned transactions are preserved and can be reviewed from Finances > Accounts > Review unassigned transactions. Assign historical transactions explicitly, using an opening balance from before the assigned activity to avoid double counting. Existing recurring templates without an account must be assigned before generation can resume. Historical exchange-rate-only backfills remain supported before account assignment.

Financial accounts retain their original currencies. Reports convert transactions into the selected reporting currency using exact arithmetic. Transfers move funds between accounts and are excluded from income and expense reports.

Account balances distinguish total funds, reserved savings and available funds (total minus reserved). Savings contributions allocate available money to reserves in the same account or another account of the same currency. Withdrawals release reserves to available funds, optionally moving them to another account. A savings-funded purchase is one expense transaction with a savings funding marker, so it reduces both the account total and its reserve while appearing once in budgets and income/expense reports. Contributions and withdrawals are stored separately in `savings_movements` and do not count as income or expenses.

Savings allocations can optionally reference a goal. General savings and each goal are separate nonnegative reserves within each account. Goal progress is calculated from the `savings_snapshot` function through the current date, combining reserved balances for the goal across accounts of its currency. Contributions, withdrawals and savings-funded expenses appear in savings history and update the goal automatically. Previously entered manual goal amounts are retained as read-only historical references. Use the Save towards goal action to allocate existing money from a financial account. New goals start with zero allocated savings. Database validation uses exact minor units and evaluates account activity at the end of each recorded calendar date. It rejects unfunded contributions, overdrawn reserves and edits to transactions, transfers or opening balances that would invalidate reserved savings. Ordinary negative account balances remain supported when no reserve is held. Financial writes through the authenticated API use owner-scoped transaction locks at PostgreSQL's default READ COMMITTED isolation level, including recurring generation and exchange-rate preference updates.

Dashboard and Reports share the `savings_period_snapshot` function. For each currency, it calculates contributions, withdrawals, spending from savings, and net savings contribution (contributions minus withdrawals and savings-funded expenses) over the selected inclusive dates. Opening reserves reflect activity before the period, while reserved, available and total account balances reflect activity through the period's end date, including opening account balances. Reports also show the previous period and monthly or yearly savings activity. These metrics retain their original account currencies, independently of the consolidated reporting currency and its recorded transaction exchange rates. The cash flow savings rate continues to measure net income divided by income.

## Technology

- React, strict TypeScript, Vite, Tailwind CSS and shadcn/ui
- React Router, TanStack Query, React Hook Form and Zod
- Supabase Auth and PostgreSQL with row-level security and versioned migrations
- Recharts, Vitest and Testing Library
- Vite PWA with static-asset precaching

## Local development

Install Git, Node.js 24 LTS or Node.js 26, npm and Docker Desktop. Run these commands from the repository root in Windows CMD.

```cmd
npm ci
npx supabase start
npx supabase status
copy .env.example .env.local
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env.local` using the local Supabase API URL and publishable key. Only public client configuration belongs in `VITE_` environment variables.

```cmd
npx supabase migration up
npm run dev
```

Open Supabase Studio and invite a local test user. Use the local email capture interface to complete the invitation and choose a password. Public registration and anonymous sign-in are disabled. The application remains protected without valid Supabase configuration.

To use consolidated reporting, sign in and configure the applicable exchange rate in Settings. The first saved rate also applies to existing transactions that do not have a recorded rate. Review historical rates when necessary.

## Project structure

| Path                  | Purpose                                                                    |
| --------------------- | -------------------------------------------------------------------------- |
| `src/app`             | Application composition, routes and preferences                            |
| `src/features`        | Auth, transactions, dashboard, reports and financial features              |
| `src/components`      | Shared layout and accessible UI components                                 |
| `src/lib`             | Database types, exact money utilities, localization and data configuration |
| `src/tests`           | Unit and component tests                                                   |
| `supabase/migrations` | Versioned PostgreSQL schema and functions                                  |
| `supabase/templates`  | Bilingual invitation and recovery email templates                          |
| `scripts`             | Integration, security, demo-data and artifact checks                       |

## Validation

Run the following checks before opening a pull request.

```cmd
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build
npm run test:pwa
npm run test:security
```

Use `npm run test:watch` for interactive tests and `npm run preview` to preview the production build.

The package configuration overrides Workbox's transitive `glob` dependency to version 14.0.9, bringing in a patched `minimatch` version and addressing the reported glob advisory. Revisit the override when Workbox updates its supported dependency range. Verify dependency changes with `npm audit`, the production build and PWA validation.

### Database and integration tests

With a migrated local Supabase stack, create two disposable invited test accounts. Copy `.env.test.example` to `.env.test.local` and fill in the local API configuration and test credentials.

```cmd
npm run test:rls
npm run test:transactions
npm run test:dashboard
npm run test:reports
npm run test:finances
```

These public API suites verify authenticated ownership and isolation, transaction and category management, exact mixed-currency aggregates, account balances, recurring transactions, budgets, savings movements, savings expense history, automatically calculated goal progress and dated savings reporting with comparisons and trends. `npm run seed:demo` adds synthetic demonstration records to local test accounts.

A database administrator can separately run the read-only catalog audit and transactional currency test against local Supabase.

```cmd
type scripts\test-database-security.sql | docker exec -i supabase_db_personal-finance psql -U postgres -d postgres -v ON_ERROR_STOP=1
type scripts\test-currency-conversion.sql | docker exec -i supabase_db_personal-finance psql -U postgres -d postgres -v ON_ERROR_STOP=1
type scripts\test-savings-migration.sql | docker exec -i supabase_db_personal-finance psql -U postgres -d postgres -v ON_ERROR_STOP=1
type scripts\test-auth-deletion.sql | docker exec -i supabase_db_personal-finance psql -U supabase_admin -d postgres -v ON_ERROR_STOP=1
npx supabase db lint --schema public --fail-on warning
```

## Deploying your own instance

The application can be hosted on Cloudflare Pages with a separate Supabase project. The repository includes local Auth settings and migrations. Hosted project configuration, deployment identifiers and credentials belong in private local files or the respective service dashboards.

### Supabase

1. Create a Supabase project, disable public registration and anonymous sign-in, enable email confirmation and secure password changes, and require passwords of at least 12 characters.
2. Configure the exact HTTPS application origin as the Auth Site URL and allow the corresponding confirmation route. Use the bilingual invitation and recovery templates in `supabase/templates`.
3. Inspect pending schema migrations against the explicitly selected hosted project before applying them.

```cmd
npx supabase db push --remote=YOUR_PROJECT_REF --dry-run
npx supabase db push --remote=YOUR_PROJECT_REF
```

For Supabase CLI v3, hosted Auth overrides can be stored in an ignored `.env.production.local` file. Replace the example origin with your own hosted application origin.

```dotenv
SUPABASE_AUTH_SITE_URL=https://app.example.com
SUPABASE_AUTH_ADDITIONAL_REDIRECT_URLS=https://app.example.com/auth/confirm
SUPABASE_AUTH_EMAIL_OTP_EXPIRY=3600
```

Check the exact target and every proposed Auth change before applying remote configuration.

```cmd
set SUPABASE_ENV=production
npx supabase config diff --remote=YOUR_PROJECT_REF
npx supabase config push --remote=YOUR_PROJECT_REF
set SUPABASE_ENV=
```

Configure an email delivery provider in the Supabase dashboard when needed. Invite authorized users and verify invitation and recovery flows. Never reset a hosted database or seed live financial records with demo data.

To run the hosted public API suites, configure `.env.test.production.local` using the public API configuration and two disposable invited accounts. Set `TEST_HOSTED_ORIGIN` to the exact HTTPS Supabase origin. Run `npm run test:hosted`, then remove the disposable accounts. The standard integration commands target local Supabase.

### Frontend

Create `.env.production-hosted.local` with the hosted Supabase URL and publishable key. Build and verify the static assets.

```cmd
npm run build:production
npm run test:pwa
npm run test:security
```

Upload the validated `dist` directory to a Cloudflare Pages Direct Upload project after approval.

```cmd
npx --yes wrangler@4.177.0 pages deploy dist --project-name YOUR_PAGES_PROJECT --branch main
```

The build generates security and cache headers. Verify HTTPS, deep SPA routes, installation assets, sign-in, combined financial reports, logout and cross-account isolation after deployment. Maintain private deployment and rollback records.

## Security and data handling

- Supabase authentication and PostgreSQL row-level security enforce authenticated ownership on every private table. Composite relationships prevent cross-owner links.
- Database administrators and privileged service roles can bypass ordinary user-level RLS. Keep administrator credentials, SMTP passwords, database passwords and service keys outside Git and client bundles.
- Financial amounts use integer minor units and exact PostgreSQL numeric arithmetic. Exchange rates use integer ten-thousandths of NIO per USD. Reports round converted amounts to the reporting currency's minor units before aggregation.
- Transaction dates are calendar dates. Record timestamps use time zone-aware storage.
- Private financial query data stays in memory and is cleared on account changes and logout. The service worker precaches public static assets only. Authentication and financial API calls require a network connection.
- Configuration examples are placeholders. Store your real environment files and test credentials locally in ignored files.

Report potential security vulnerabilities through the repository's private vulnerability reporting feature and avoid including real user data or credentials in public issues.

## Contributing

Open a pull request against `main` for proposed changes. Keep each change focused, follow `AGENTS.md`, and include the relevant validation results. User-facing changes must support both English and Spanish, responsive layouts, keyboard accessibility and exact financial calculations.

The repository owner reviews and approves contributions. Deployment is a separate, explicitly approved action.
