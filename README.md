# Personal Finance

A private, mobile-first personal finance application for NIO and USD. Milestone 3 adds transaction and category management to the existing database and invitation-only authentication.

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

### Hosted Supabase configuration

Before applying migrations or creating accounts, configure Authentication:

1. Disable public signup and anonymous sign-in. Enable email confirmations. Enable secure password changes and require passwords of at least 12 characters.
2. Set Site URL to the exact app origin (for development, http://localhost:5173). Add only approved redirect URLs.
3. In Authentication email templates, copy supabase/templates/invite.html and recovery.html into their corresponding templates. The links use a URL fragment and the app verifies tokens only after the user confirms.
4. Apply versioned migrations using the Supabase CLI after explicitly choosing the intended database. Do not reset a hosted database.
5. Invite each user from the Authentication dashboard. No public registration UI is available. Users choose their password via the invitation link. The built-in email service has delivery limits; verify delivery for all invited users before production.

The templates use Site URL for the link origin, so configure it for the environment where users will open the links. Local Supabase settings and hosted dashboard settings are independent. See [Supabase email templates](https://supabase.com/docs/guides/auth/auth-email-templates) and [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security).

## Commands

| Command                   | Purpose                                                          |
| ------------------------- | ---------------------------------------------------------------- |
| npm run dev               | Development server                                               |
| npm run lint              | ESLint                                                           |
| npm run format            | Format files with Prettier                                       |
| npm run format:check      | Verify formatting                                                |
| npm run typecheck         | TypeScript project checks                                        |
| npm test                  | Run Vitest tests                                                 |
| npm run test:watch        | Watch tests                                                      |
| npm run test:rls          | Test Data API isolation against local Supabase                   |
| npm run test:transactions | Test transaction and category data access against local Supabase |
| npm run build             | Production build in dist                                         |
| npm run preview           | Preview production build locally                                 |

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
- React Router handles browser navigation, and TanStack Query provides server state. Auth identity changes clear its cache, including on logout. Future Cloudflare Pages deployment must preserve SPA route fallback.
- shadcn/ui is manually initialized through components.json, CSS tokens, aliases and the class utility. Add components only as needed.

Dashboard totals, reporting and PWA installation are reserved for later milestones.

## Transactions and categories

Open Transactions and select Categories to create income and expense categories. Category names are unique per account and type, ignoring case and surrounding spaces. Categories can be renamed, and categories without related transactions can be deleted. The database rejects deletion or type changes that would break existing transaction relationships.

Create or edit a transaction by selecting its type, matching category, positive amount, currency and calendar date. A description is optional. Amount entry accepts a decimal point with up to two decimal places. The application converts the text to integer minor units using BigInt and sends a safe integer to Supabase. Display formatting also preserves exact cents. NIO and USD remain separate.

Transaction history uses server-side filtering, case-insensitive literal description search, stable ordering and pages of 20 rows. Apply filters for dates, category, currency and type. Amount sorting groups currencies before sorting amounts within each currency. Query keys include the authenticated owner; writes and reads are owner-scoped as an additional application safeguard alongside RLS. Mutations invalidate relevant cached queries.

The existing migration supports these features; no new database schema is needed. Run `npm run test:transactions` with the same disposable local accounts configured for RLS tests. This exercises the application's data functions against the public API, including CRUD, exact amount round trips, literal search, filtering, pagination, category constraints and cross-account isolation. Synthetic records are removed after the test.

Milestone 3 local verification passed both live API suites, 31 unit and component tests, ESLint, formatting, TypeScript and the production build. Vite reports a non-blocking bundle size warning. Browser checks remain for the signed-in category and transaction workflow, mobile and desktop layouts, keyboard navigation and light and dark appearance. Dashboard and reports remain placeholders until their respective milestones.

## Security and financial data

All private tables have owner-specific RLS and explicit grants. A composite foreign key matches a transaction's owner and kind to its category. Database administrators and privileged service roles can bypass ordinary user-level isolation and must be tightly controlled. Invitations are required and public signup must remain disabled. Never cache private financial records in a service worker or log sensitive data.

Amounts are positive integer minor units with an upper bound of Number.MAX_SAFE_INTEGER for exact representation in the JSON API. Future financial calculations must use integer arithmetic (BigInt for sums) or exact SQL numerics. NIO and USD remain distinct. Transaction dates are calendar dates; record creation timestamps use timestamptz. Derive reports from transactions.

See AGENTS.md for ongoing development requirements.
