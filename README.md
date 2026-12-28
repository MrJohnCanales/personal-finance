# Personal Finance

A private, mobile-first personal finance application for NIO and USD. The application includes a live dashboard, transaction and category management, detailed financial reports, accounts and transfers, budgets, recurring transactions, savings goals, invitation-only authentication and an English or Spanish interface.

## Getting started

Prerequisites: Windows 11 (CMD), Git, Node.js 24 LTS (or Node 26) and npm. Use a free Supabase project or a local Supabase instance.

```cmd
npm ci
copy .env.example .env.local
npm run dev
```

Set the project URL and publishable API key from Supabase in .env.local. Never use a privileged service role key. Without valid configuration, sign-in is disabled and private routes remain protected.

### Local Supabase

Install Docker Desktop and the Supabase CLI using the official Windows instructions. From the project directory:

```cmd
supabase start
supabase status
```

Set the local API URL and publishable (or legacy anon) key in .env.local. The versioned configuration enables authentication and the email provider with `auth.enabled = true` and `auth.email.enabled = true`. It disables public registration and anonymous sign-in with `auth.enable_signup = false` and `auth.enable_anonymous_sign_ins = false`. The initial migration creates profiles, categories and transactions. Use Studio's Authentication page to invite two dedicated local test accounts. View the invitation and recovery emails in the local mail capture UI listed by supabase status. Check migration history with `npx supabase migration list` while the local stack is running.

Apply pending migrations to the running local database using `npx supabase migration up` (local by default). Migrations `202612270002` and `202612270003` add the dashboard and reports aggregation functions. Migrations `202612270004` and `202612270005` add the financial features and targeted recurring generation. Existing transactions are preserved with nullable account and recurring-template relationships. Migration `202612280001` adds persistent exchange rates and consolidated reporting.

### Hosted Supabase configuration

Before applying migrations or creating accounts, configure Authentication:

1. Disable public signup and anonymous sign-in. Enable email confirmations. Enable secure password changes and require passwords of at least 12 characters.
2. Set Site URL to the exact app origin (for development, http://localhost:5173). Add only approved redirect URLs.
3. In Authentication email templates, copy supabase/templates/invite.html and recovery.html into their corresponding templates and use the bilingual subjects in supabase/config.toml. The English and Spanish links share the same one-time token and include a language preference in a URL fragment. The app verifies tokens only after the user confirms.
4. Apply versioned migrations using the Supabase CLI after explicitly choosing the intended database. Do not reset a hosted database.
5. Invite each user from the Authentication dashboard. No public registration UI is available. Users choose their password via the invitation link. The built-in email service has delivery limits; verify delivery for all invited users before production.

The templates use Site URL for the link origin, so configure it for the environment where users will open the links. Local Supabase settings and hosted dashboard settings are independent. See [Supabase email templates](https://supabase.com/docs/guides/auth/auth-email-templates) and [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security).

## Commands

| Command                   | Purpose                                                                 |
| ------------------------- | ----------------------------------------------------------------------- |
| npm run dev               | Development server                                                      |
| npm run lint              | ESLint                                                                  |
| npm run format            | Format files with Prettier                                              |
| npm run format:check      | Verify formatting                                                       |
| npm run typecheck         | TypeScript project checks                                               |
| npm test                  | Run Vitest tests                                                        |
| npm run test:watch        | Watch tests                                                             |
| npm run test:rls          | Test Data API isolation against local Supabase                          |
| npm run test:transactions | Test transaction and category data access against local Supabase        |
| npm run test:dashboard    | Test exact dashboard aggregates and RPC access against local Supabase   |
| npm run test:reports      | Test exact report aggregates and RPC access against local Supabase      |
| npm run test:finances     | Test financial features, constraints and API isolation locally          |
| npm run test:pwa          | Verify the production manifest, icons and static-only service worker    |
| npm run test:security     | Verify generated security headers and scan the client build             |
| npm run test:hosted       | Run all five API suites against explicitly configured hosted test users |
| npm run seed:demo         | Add labeled, repeatable demo records to both local test accounts        |
| npm run build             | Production build in dist                                                |
| npm run build:production  | Hosted build requiring valid HTTPS Supabase configuration               |
| npm run preview           | Preview production build locally                                        |

### Cross-account verification

With local Supabase running and migrations applied, copy .env.test.example to .env.test.local, fill in the two dedicated test accounts' credentials and local public API key, then run npm run test:rls. The script checks that public email signup and anonymous signup are rejected, signs in as both users, inserts synthetic records, verifies database constraints and permitted and prohibited operations on the public Data API, and attempts cleanup. It also checks unauthenticated reads and writes on all private tables. Use disposable local accounts only. The test cannot run without a configured local database.

### Milestone 2 verification

Local verification on December 27, 2026 confirmed that migration `202612270001` is applied, both disposable accounts can sign in, public signup is disabled, and cross-account and unauthenticated API access is restricted. Constraint checks passed for category uniqueness, allowed transaction kinds and currencies, amount bounds, required category relationships and description length.

A temporary local account was invited through the admin API. The invitation and recovery emails were received through local Mailpit, their one-time tokens were verified through the public Auth API, and passwords were set and replaced successfully. The previous password was rejected after recovery. Session restoration and logout were verified using persisted client storage. The temporary account was removed after verification. Administrator access was used only to create and remove that account.

The application unit tests cover protected routing, sign-in, session restoration, logout, private query-cache clearing, invite and recovery confirmation, expired links and public-key validation. Full browser interaction with the live local service remains a manual check. Open invitation and recovery links from Mailpit, complete the password forms, refresh a protected page, sign out and confirm that refreshing or revisiting a private route requires sign-in. Also verify hosted invitation delivery and configuration during the deployment milestone.

## Architecture

- src/app contains routing, providers and appearance preferences.
- src/features contains feature-specific pages and authentication.
- src/components/layout contains shared navigation and layout; src/components/ui contains shadcn-style UI primitives.
- src/lib contains shared utilities, typed Supabase client and database types; src/tests contains application tests.
- supabase contains versioned migrations, local auth configuration and email templates.
- Tailwind CSS v4 uses CSS variables and a class-based theme. Appearance preferences and Supabase authentication sessions persist locally; financial query data is held in memory.
- React Router handles browser navigation, and TanStack Query provides server state. Auth identity changes clear its cache, including on logout. Cloudflare Pages preserves SPA route fallback for the published application.
- shadcn/ui is manually initialized through components.json, CSS tokens, aliases and the class utility. Add components only as needed.

The production build supports PWA installation. The dashboard and reports share date-period controls and exact monetary formatting utilities.

## Transactions and categories

Open Transactions and select Categories to manage income and expense categories. When recording a transaction, use Add category to create and select a category of the current transaction type without leaving the draft. Category names are unique per account and type, ignoring case and surrounding spaces. Categories can be renamed, and categories without related transactions can be deleted. The database rejects deletion or type changes that would break existing transaction relationships.

Create or edit a transaction by selecting its income or expense type, positive amount, currency, matching category and calendar date. The financial account and description are optional. Dashboard shortcuts preselect income or expense. The New transaction link on an account card preselects the account and its currency. Amount entry accepts a decimal point with up to two decimal places. The application converts the text to integer minor units using BigInt and sends a safe integer to Supabase. Display formatting also preserves exact cents. Transactions retain their original currency, amount and applied exchange rate.

Transaction history uses server-side filtering, case-insensitive literal description search, stable ordering and pages of 20 rows. Description search is available immediately; expand More filters for account, type, currency, category, date range and sorting. The applied-filter count indicates when the history is restricted. Amount sorting groups currencies before sorting amounts within each currency. Query keys include the authenticated owner; writes and reads are owner-scoped as an additional application safeguard alongside RLS. Mutations invalidate relevant cached queries.

The original schema supports transaction and category management; the consolidated currency migration adds a nullable applied exchange rate. Run `npm run test:transactions` with the same disposable local accounts configured for RLS tests. This exercises the application's data functions against the public API, including CRUD, exact amount round trips, literal search, filtering, pagination, category constraints and cross-account isolation. Synthetic records are removed after the test.

Milestone 3 local verification passed both live API suites, 31 unit and component tests, ESLint, formatting, TypeScript and the production build. Vite reported a non-blocking bundle size warning. Browser checks remain for the signed-in category and transaction workflow, mobile and desktop layouts, keyboard navigation and light and dark appearance.

## Consolidated currency reporting

USD is the default reporting currency. In Settings, choose USD or NIO and enter the number of Nicaraguan córdobas per US dollar, with up to four decimal places. The saved rate applies to new transactions, including generated recurring transactions. Each transaction can override it. Saving preferences also assigns the entered rate to previously unrated transactions. Review historic exchange rates and edit individual transactions when needed before relying on combined totals. A report requiring an unrated conversion prompts the user to configure settings.

Transactions preserve original amounts and currency. Rates are exact integer ten-thousandths of NIO per USD, and PostgreSQL converts and rounds each transaction to the nearest reporting-currency minor unit before aggregation. Changes to the default rate never revalue transactions that already have a stored rate. Reports, category totals, comparisons and dashboard charts use these conversions. The report currency selector changes the denomination of combined totals. Accounts, same-currency transfers, budgets and savings goals retain their own currencies. Opening account balances and transfers remain excluded from transaction-based reports.

The migration retains the original currency-scoped RPCs for previously deployed clients. The new consolidated RPCs and preference-saving function enforce authenticated ownership and use invoker privileges. Integration tests verify converted totals, exact aggregates, and cross-account access restrictions. The local transactional database test checks missing-rate handling, backfill, transaction overrides, default-rate changes and recurring transaction generation without persisting synthetic data.

```cmd
type scripts\test-currency-conversion.sql | docker exec -i supabase_db_personal-finance psql -U postgres -d postgres -v ON_ERROR_STOP=1
```

Local verification passed all 77 application tests, all five public API suites, the local transactional currency test, the database catalog security audit and schema lint, ESLint, formatting, TypeScript, the production build, PWA and artifact security checks. An isolated headless Chrome session verified a USD 2,000 income and NIO 16,425 expense at an explicitly set rate of 36.5000, resulting in USD 1,550 on the dashboard and report. Both languages and 375px and 1440px layouts were checked. The disposable browser user and synthetic records were removed. The hosted release is verified in the production deployment record.

## Dashboard

The home page displays combined recorded balance, period net balance, income and expenses in the preferred currency, with this-month, last-month, this-year, all-time and inclusive custom date filters. The current month, current year and all-time presets end on the local calendar date. Recorded balance is the net of all recorded transactions through the end date, including activity before a selected period. The Account balances shortcut opens individual financial account balances, including opening balances and transfers. Income, expenses, category totals and the five most recent transactions reflect the selected period. Quick actions open income or expense recording and the Transfers section.

The dashboard's read-only `consolidated_dashboard_snapshot` PostgreSQL function aggregates records using exact numeric arithmetic and returns monetary values as strings. It runs with the caller's privileges, verifies that the requested owner matches the authenticated user, and is executable only by authenticated users. The existing RLS policies continue to protect underlying tables. Query keys share the transaction prefix so transaction mutations and category renames invalidate the dashboard.

The charts show income versus expenses, cumulative balance and expenses by category for the selected currency. The time series groups activity by day, month or year according to the period. Chart coordinates are visual approximations; monetary labels, tooltips and the accessible chart data table use the exact totals. The New transaction shortcut opens the existing entry form.

### Local demo data

With both disposable test accounts configured in `.env.test.local`, run `npm run seed:demo`. It authenticates through the local public API and inserts labeled `Demo - ` categories and transactions spanning the current month and five preceding months. The sample data includes NIO salary, USD freelance earnings, housing, groceries, transport, utilities, shopping and other expenses. IDs are deterministic for each account and monthly transaction template, so rerunning the command adds missing records without overwriting existing edits. The command does not change passwords or profiles, reset the database, or target hosted projects.

### Dashboard verification

Run `npm run test:dashboard` against the migrated local stack. It checks exact totals beyond the JavaScript safe-integer range, opening and closing balances, date boundaries, converted currencies, category totals, timeline and recent rows, and unauthenticated and cross-account RPC rejection. The temporary verification records are removed, leaving seeded demo records intact.

Milestone 4 verification passed all three live API suites, 40 unit and component tests, ESLint, formatting, TypeScript and the production build. Both versioned migrations are applied locally. The demo seed created 13 categories and 108 transactions in each disposable account; a repeat run added zero duplicates. An isolated headless Chrome check verified sign-in, seeded chart rendering, currency selection, 375px and 1440px layouts without horizontal overflow, dark appearance, quick transaction entry and logout. The production build retains a non-blocking main-chunk size warning. Interactive keyboard and physical-device checks remain manual.

## Reports

Reports show income, expenses, net balance for the selected period, savings rate, income and expense category shares, and detailed monthly or yearly trends. Select NIO or USD and use the same date presets as the dashboard. Net balance in a report is income minus expenses for the selected period. Savings rate is this net balance divided by income, and is unavailable when income is zero. Percentages are calculated using BigInt and rounded to two decimal places only for display.

The period comparison uses the corresponding previous month-to-date or year-to-date period, the full previous calendar month for Last month, and the immediately preceding equal-length date range for a custom selection. All time has no prior-period comparison. Income and expense changes are expressed as monetary differences and percentage changes when their prior totals are positive. Savings rate change is shown in percentage points. Trend tables and charts group recorded activity by month or year; periods with no activity are omitted.

The read-only `consolidated_report_snapshot` database function returns exact decimal strings for both currencies converted to the selected reporting currency, requested dates and grouping, including a validated non-overlapping previous range when applicable. It requires the authenticated caller to match the requested owner, uses invoker privileges, and retains the existing RLS controls. The transaction query-key prefix invalidates reports following transaction mutations and category renames. Report and dashboard totals are derived from transactions and checked for consistency by `npm run test:reports`.

Milestone 5 verification passed all four live API suites, 49 unit and component tests, ESLint, formatting, TypeScript and the production build. All three versioned migrations are applied locally. An isolated headless Chrome check verified sign-in, seeded reports and chart rendering, 375px and 1440px layouts without horizontal page overflow, comparison, currency, yearly grouping and all-time filters, dark appearance and logout. The main-chunk size warning remains non-blocking. Interactive keyboard and physical-device checks remain manual.

## Localization

English and Spanish are available from the language selector on authentication pages and in Settings. English is the default. The locale provider persists the non-sensitive language preference in local storage on the current device, updates the document language and title, and retains the preference across reloads and logout. Financial query data and account ownership remain independently protected by authentication and RLS.

The typed catalog in `src/lib/i18n/es.json` uses the English message as its key and the Spanish translation as its value. New user-facing messages should use the catalog through `useLocale`, including form labels, validation and errors, accessible names, loading states, chart labels and plurals. Keep user-defined category names and transaction descriptions in their original language. Database identifiers, enum values and currency codes remain stable.

English uses `en-US` formatting and Spanish uses `es-NI` (Nicaragua). Shared calendar date formatters display date-only values in UTC to preserve the original calendar date. Native date-picker controls follow the browser and operating system. Both locales retain exact monetary values using integer minor units and BigInt formatting. Spanish amount entry additionally accepts an unambiguous decimal comma, which is normalized to a decimal point before validation and storage. Thousands separators are excluded from amount entry.

Invitation and recovery emails contain English and Spanish sections with localized subjects and language-specific links. Both links in each email share the existing one-time token. The confirmation page applies the selected language and still requires an explicit confirmation before verifying the token. For subsequent local template or subject changes, stop the local project with volumes retained (`npx supabase stop --project-id personal-finance`) and start it again with `npx supabase start`.

Localization verification passed all four live API suites, 58 unit and component tests, lint, formatting, TypeScript and the production build. A temporary local account verified bilingual invitation and recovery delivery, both language links, password setup and replacement, and was removed afterward. The local Supabase restart preserved all three migrations, both test accounts and their 13 demo categories and 108 demo transactions each. Headless Chrome verified localized sign-in, dashboard, transactions, categories, reports and settings, keyboard focus, 375px and 1440px layouts, dark appearance, and language persistence after reload and logout. A Spanish comma-decimal transaction was stored as exactly 1,234 minor units and then removed. The build retains a non-blocking main-chunk size warning. Comprehensive screen-reader testing and physical-device checks remain manual.

## Financial features

Open **Finances** to manage accounts, transfers, budgets, recurring templates and savings goals in either language. Each feature is scoped to the authenticated owner and has explicit RLS and public API grants. Foreign keys enforce ownership, compatible currencies and valid category relationships.

The mobile bottom navigation and desktop sidebar use the same destinations, with shortened localized mobile labels and a quick-entry action on other pages. Finance sections provide descriptive empty states and links to prerequisites. Successful transaction, category and finance record changes show confirmation feedback. The dashboard prioritizes quick actions, a combined balance and recent activity on phones, and presents financial activity alongside recent transactions on wider displays.

The pre-deployment UX review verified 320px, 375px and 1440px layouts, English and Spanish navigation, light and dark appearance, compact filters, income and expense shortcuts, transfer navigation, account and currency preselection, and category creation without losing a transaction draft. An isolated Chrome walkthrough saved and verified an exact 2,550-minor-unit test transaction and removed its synthetic transaction, category and account. All 74 application tests, five local API suites, lint, formatting, TypeScript, the production build, PWA and artifact security checks passed. Physical-device installation and comprehensive assistive-technology testing remain manual checks.

### Accounts and transfers

Create cash, bank, credit card or other accounts in NIO or USD. The opening balance is the amount before the activity assigned to that account. It may be positive, zero or negative. An account balance adds its assigned income and incoming transfers and subtracts its assigned expenses and outgoing transfers through the local calendar date. The read-only `account_balances` function returns exact aggregate strings. Existing transactions remain unassigned until the user edits them to select an account. Transaction history supports account and unassigned filters, and each account links to its own history.

Transfers move a positive amount between two distinct accounts in the same currency. Transfer creation, editing and deletion affect both account balances through a single database record. Transfers and opening balances are excluded from the transaction-based dashboard and reports, which continue to measure recorded income and expenses. Account and category deletion or changes that would break existing relationships are rejected by the database. Cross-currency conversion and overdraft enforcement are outside this milestone.

### Budgets

Set one monthly limit per expense category and currency. The `budget_snapshot` function calculates spending directly from recorded expenses for the selected calendar month. Each budget displays spent amount, limit and remaining or exceeded amount. Budget limits are informational and do not block transaction entry. A budget can be edited or deleted without modifying transactions.

### Recurring transactions

Create weekly or monthly templates with transaction type, matching category, optional account, currency, amount, description and next due date. Pause or resume templates as needed. Monthly recurrence preserves the original day where possible, using the last day in shorter months. Generation is explicit through the local calendar date, either for all active due templates or an individual template. The `generate_due_transactions` function locks the relevant templates, inserts each occurrence with a unique owner/template/due-date key and advances the next due date atomically. Retrying or concurrently generating does not duplicate occurrences. Each call processes at most 200 occurrences, and reports whether more remain. Generated transactions behave like ordinary income or expenses. Templates with generated history can be paused; deletion is restricted to templates without references. Background scheduled generation is reserved for a separately approved feature.

### Savings goals

Create a named goal in NIO or USD with a positive target, a manually tracked nonnegative saved amount and an optional target date. Edit saved amounts as intended and view exact progress and remaining amount. Goals are planning records; they do not move money or change account balances. Record an actual movement between accounts through Transfers.

### Milestone 6 verification

Run `npm run test:finances` with the configured local disposable accounts. It verifies account balances, transfer constraints and consistency with dashboard totals, account history filters, monthly budget spending, savings progress, weekly and monthly recurrence, concurrent generation, pause/resume, and anonymous and cross-account denial across all five new private tables and three functions. Synthetic records are removed after the suite.

All five versioned migrations are applied locally. All five live API suites, 67 unit and component tests, ESLint, formatting, TypeScript and the production build passed. A headless production browser verified account creation, transfer, account-specific history, transaction assignment, budget spending, recurring generation, savings goal creation, Spanish navigation, mobile and desktop layouts and dark appearance. Synthetic browser records were removed. The existing bundle size warning remains non-blocking; comprehensive keyboard, screen-reader and physical-device testing remain manual.

## Progressive web app

The production build includes a web app manifest, 192px and 512px wallet icons, a maskable icon and a registered service worker using the existing Vite PWA plugin. The installed app opens in a standalone window at the dashboard entry route, where the usual authentication guard applies. The app identity remains Personal Finance across languages.

To test installation locally, run `npm run build`, `npm run test:pwa` and `npm run preview`. Visit the preview URL in Chrome or Edge and use the browser installation control, or open Settings and select **Install app** when a native installation prompt is available. Settings provides English and Spanish instructions for browsers without that prompt, including Safari's Share and Add to Home Screen workflow on iPhone and iPad. Installation requires HTTPS or a localhost origin. Development mode leaves the service worker disabled.

The service worker precaches only compiled JavaScript and CSS, public icons and the manifest. It has no runtime caching or navigation fallback. Authentication, Supabase API requests, invitation and recovery navigation, and private data continue to use the network. An internet connection is required; offline data and offline transaction entry are outside the approved scope. Financial query data remains in memory and is cleared on logout or identity change. The worker removes outdated precaches when it activates. Updated workers wait for existing app windows and tabs to close before activation, allowing users to finish active forms without an automatic reload.

### Milestone 7 verification

All five live API suites, 70 unit and component tests, lint, formatting, TypeScript, the production build and `npm run test:pwa` passed. The build verification checks manifest identity and icon dimensions, service-worker registration, the static precache allowlist and the absence of runtime routes. Application tests cover localized installation instructions, native prompt acceptance and dismissal, and installation status. An isolated headless Chrome session found no installability errors and verified an active controlling service worker, ten public cache entries, authenticated API responses served through the network, protected routes after logout, English and Spanish Settings, dark appearance and 375px and 1440px layouts without horizontal overflow. Actual OS installation and launch on physical devices, Safari installation, screen-reader testing and comprehensive keyboard testing remain manual checks. The existing main-chunk size warning remains non-blocking.

## Security and financial data

All private tables have owner-specific RLS and explicit grants. A composite foreign key matches a transaction's owner and kind to its category. Database administrators and privileged service roles can bypass ordinary user-level isolation and must be tightly controlled. Invitations are required and public signup must remain disabled. Never cache private financial records in a service worker or log sensitive data.

Amounts are positive integer minor units with an upper bound of Number.MAX_SAFE_INTEGER for exact representation in the JSON API. Future financial calculations must use integer arithmetic (BigInt for sums) or exact SQL numerics. NIO and USD remain distinct in original records and account balances; consolidated reports convert each transaction with its stored rate. Transaction dates are calendar dates; record creation timestamps use timestamptz. Derive reports from transactions.

### Deployment preparation

The production architecture uses a free hosted Supabase project and Cloudflare Pages static hosting. The Direct Upload Pages project `personal-finance` uses production branch `main` and origin `https://personal-finance-9re.pages.dev`. Its Supabase project is `personal-finance` (`ccerkrwntifvlzuuqvtl`) in US East (`us-east-1`). The production Auth origin is versioned separately from the local development settings in `supabase/config.toml`. The production database credential is stored on the provisioning Windows account as a DPAPI-encrypted, Git-ignored `.supabase-production-db-password.local` file and can be reset by the administrator in the Supabase Dashboard. No local demo or test data was copied to the hosted database.

The hosted authentication settings use the exact Pages origin as Site URL, enable email confirmation, disable public and anonymous signup, require passwords of at least 12 characters, enable secure password changes and use an invitation and recovery link expiry of 3600 seconds. The bilingual email templates are applied through the versioned configuration, with Gmail custom SMTP enabled on the Free plan. The sending account and its Google app password are managed directly in the hosted Supabase Authentication settings using `smtp.gmail.com` and port 587. Keep the app password outside source, the Git repository and Vite configuration. Review and reapply versioned Auth changes with `npx supabase config diff --remote=ccerkrwntifvlzuuqvtl` and `npx supabase config push --remote=ccerkrwntifvlzuuqvtl` after approval. See [Supabase custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) and [Google app passwords](https://support.google.com/accounts/answer/185833).

Review pending versioned migrations for the explicitly selected hosted database with `npx supabase db push --remote=PROJECT_REF --dry-run`. Apply them only after deployment approval. Run the read-only catalog audit against that same database, and run the public API suites using two disposable invited accounts before adding real financial data. Copy `.env.test.example` to `.env.test.production.local`, replace the URL and publishable key with the hosted public configuration, set the dedicated test credentials, and add `TEST_HOSTED_ORIGIN` with the exact HTTPS Supabase origin. Run `npm run test:hosted`. The command selects the hosted target explicitly; normal integration commands keep using the local stack. Remove the disposable accounts through the hosted authentication dashboard after verification. The local demo seed command remains local only.

Create `.env.production-hosted.local` with the two public variables from `.env.example` and the hosted Supabase origin and publishable or legacy anon key. The production build rejects missing, loopback or insecure HTTP configuration and any additional `VITE_` variables. It also rejects privileged Supabase keys. Run the following before uploading `dist`.

```cmd
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build:production
npm run test:pwa
npm run test:security
```

The build generates a Cloudflare Pages `_headers` file and applies the same security headers during Vite preview. The Content Security Policy permits scripts and service workers from the application origin, limits API connections to that origin and the configured Supabase origin, and blocks dynamic code evaluation, embedding, object execution and external form submissions. Inline CSS is permitted for chart rendering and responsive presentation; Zod JIT compilation is disabled so forms remain compatible with the script policy. The headers also prevent MIME sniffing and framing, suppress referrers and indexing, and restrict unused browser permissions. HTML and service-worker responses revalidate, while fingerprinted build assets can be cached for one year. The service worker retains its public static-only precache. See [Cloudflare Pages custom headers](https://developers.cloudflare.com/pages/configuration/headers/) and [SPA serving behavior](https://developers.cloudflare.com/pages/configuration/serving-pages/).

The Pages project uses Direct Upload to support manually approved releases and keep application builds free of deployment credentials. Once the hosted database and build are verified and deployment is approved, upload the validated local `dist` folder with `npx --yes wrangler@4.177.0 pages deploy dist --project-name personal-finance --branch main`. Keep Node 24 LTS or Node 26 for production builds. Direct Upload project configuration cannot be converted to Git integration in place. See the [Cloudflare Pages deployment options](https://developers.cloudflare.com/pages/get-started/direct-upload/).

After an approved production deployment, verify HTTPS, the response headers on deep SPA routes and `/sw.js`, manifest and icon delivery, protected navigation, bilingual installation settings, invited sign-in and password recovery, logout and multi-account isolation. Do not enter personal financial records until hosted verification passes. Record the deployed commit, deployment URL, migration state and actual verification results here. Keep an approved rollback target for the frontend and a secure database backup procedure for the free project.

### Local security verification

With local Supabase running, the database administrator can execute the read-only catalog audit separately from the normal public API suites.

```cmd
type scripts\test-database-security.sql | docker exec -i supabase_db_personal-finance psql -U postgres -d postgres -v ON_ERROR_STOP=1
npx supabase db lint --schema public --fail-on warning
npm run test:rls
npm run test:transactions
npm run test:dashboard
npm run test:reports
npm run test:finances
npm run build
npm run test:pwa
npm run test:security
```

The catalog audit verifies RLS and grants for all eight private tables, authenticated-only invoker functions and the restricted definer profile trigger. The separate public API suites exercise the actual access restrictions with two ordinary authenticated accounts and an anonymous client. The production artifact test validates the CSP, other security and cache headers, and checks the build for common privileged credential patterns.

The dependency audit found zero production vulnerabilities. Four moderate development-only advisories affect the Workbox build dependency chain (`vite-plugin-pwa`, `workbox-build`, `glob`, `minimatch`). The proposed automated fix requires a major downgrade of the tested PWA plugin, so the current version is retained. Its glob patterns are static build configuration. Revisit these dependencies when a compatible patched release is available.

Local browser security verification passed with the production preview headers. Chrome blocked an inline script, rendered a synthetic HTML-like category name as literal text, allowed the intended authenticated API and charts, retained only public static assets in Cache Storage, and enforced logout and protected-route navigation. The synthetic category was removed. The final pre-deployment UX and security verification passed all 74 application tests, the five local public API suites, ESLint, formatting, TypeScript, database lint, the catalog audit, PWA and production artifact security checks.

### Initial production deployment record

- Public app origin: `https://personal-finance-9re.pages.dev/`.
- Cloudflare production deployment: `7fe8107d-4b06-4247-9986-f35f9a54f7dd`, branch `main`, source commit `12ca27eee2e46639b35416b62f870ec36669296d`. The local Supabase production configuration was updated separately as part of provisioning. The build used the hosted publishable key and only static assets were uploaded.
- Supabase migration history matches versions `202612270001` through `202612270005`; no seeds were applied.
- The hosted database catalog privilege audit, public-schema lint, Supabase advisors and security issue checks passed. All five hosted public API suites passed with two disposable test users, including anonymous signup rejection and cross-account isolation. The users and synthetic records were removed.
- The hosted build, npm production audit (zero vulnerabilities), PWA and artifact credential/header checks passed. The existing main-chunk size warning and four moderate development-only advisories remain documented.
- HTTPS verification passed for all seven checked SPA routes, configured security headers, manifest, icons, service-worker delivery and immutable fingerprinted asset caching. A separate isolated Chrome session used a temporary hosted user to verify the published application, protected routes, login, exact transaction creation with inline category creation, PWA installability, network-only private API responses, the ten public cache entries, both languages, dark appearance, mobile and desktop layouts, and logout. The disposable browser user and synthetic records were removed.
- Gmail SMTP is enabled, both bilingual email subjects and template bodies are applied, and a subsequent configuration check confirmed that the hosted project matches the declared properties. The approved first account invitation was delivered, and a read-only administrative check confirmed the user's email, password setup and sign-in. A separate disposable hosted account verified the published English invitation and Spanish recovery workflows with generated one-time links, explicit confirmation, token-fragment removal, password replacement, old-password rejection and logout. The test account was removed and no additional test emails were sent. Public and anonymous signup are disabled.
- Direct recovery-email receipt, physical-device installation and full assistive-technology testing remain manual checks. Milestone 8 is complete.

### Consolidated currency production release (December 28, 2026)

- Public app origin: `https://personal-finance-9re.pages.dev/`.
- Current Cloudflare deployment `706489b1-4d72-47d8-aa6a-aa1e51f860dc` serves the Spanish helper-text correction from merged main commit `9fa158bbc0d33624bad2c3bc6162ee51463b5f0c` ([PR #2](https://github.com/MrJohnCanales/personal-finance/pull/2)). All 77 application tests, lint, formatting, TypeScript, hosted build, PWA and artifact checks passed again. The public origin, corrected JavaScript text, CSP and updated service worker were verified. No additional database migration was required.
- Cloudflare deployment `2090cf07-dc9b-4885-ac49-bb3477858032` published the consolidated currency release from merged main commit `ee6cf23aa126e160d4db2f28f305af2899e80223` ([PR #1](https://github.com/MrJohnCanales/personal-finance/pull/1)). The initial deployment is available as the rollback target `7fe8107d-4b06-4247-9986-f35f9a54f7dd`.
- Hosted Supabase migration `202612280001_consolidated_currencies.sql` applied successfully. The subsequent dry run found no pending migrations or seeds. The read-only catalog security audit and public-schema lint passed.
- All five hosted public API suites passed with two disposable accounts, including anonymous signup rejection, RLS, original account balances, combined reports and exact amounts. A separate hosted currency assertion verified missing-rate handling, setting the initial rate, USD 1,550 net balance and historical totals after changing the default rate. Both disposable users and their records were removed.
- The hosted build, PWA and artifact security checks passed. The existing main-chunk size warning remains non-blocking. The public origin served the expected new build on all seven checked SPA routes, with the required security headers, manifest, service worker, icons and immutable fingerprinted assets.
- Isolated Chrome verification on the published origin confirmed protected-route login, saving the exchange rate, USD and NIO combined reports, English and Spanish, 375px and 1440px layouts, static-only PWA caching and logout. The disposable browser user and generated records were removed. No default exchange rate was invented for real users. Configure the applicable rate in Settings.

See AGENTS.md for ongoing development requirements.
