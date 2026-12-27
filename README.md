# Personal Finance

A private, mobile-first personal finance application for NIO and USD. Milestone 1 provides the application foundation and placeholder screens.

## Getting started

Prerequisites: Windows 11 (CMD), Git, Node.js 24 LTS (or Node 26, used for foundation verification) and npm.

```cmd
npm ci
copy .env.example .env.local
npm run dev
```

Environment variables are reserved for the next milestone. Only a Supabase project URL and publishable key belong in client configuration. Never use a privileged service role key. The foundation runs without credentials.

## Commands

| Command              | Purpose                          |
| -------------------- | -------------------------------- |
| npm run dev          | Development server               |
| npm run lint         | ESLint                           |
| npm run format       | Format files with Prettier       |
| npm run format:check | Verify formatting                |
| npm run typecheck    | TypeScript project checks        |
| npm test             | Run Vitest tests                 |
| npm run test:watch   | Watch tests                      |
| npm run build        | Production build in dist         |
| npm run preview      | Preview production build locally |

## Architecture

- src/app contains routing, providers and appearance preferences.
- src/features contains feature-specific pages. Add domain logic and data access within features as needed.
- src/components/layout contains shared navigation and layout; src/components/ui contains shadcn-style UI primitives.
- src/lib contains shared utilities; src/tests contains foundation tests.
- Tailwind CSS v4 uses CSS variables and a class-based theme. Only the appearance preference is persisted locally.
- React Router handles browser navigation, and TanStack Query provides the server-state foundation. Future Cloudflare Pages deployment must preserve SPA route fallback.
- shadcn/ui is manually initialized through components.json, CSS tokens, aliases and the class utility. Add components only as needed.

Supabase authentication, PostgreSQL migrations, transactions, reporting and PWA installation will be introduced in their respective milestones. No real accounts or financial records are used yet.

## Security and financial data

Future tables must enforce owner-specific row-level security and prevent cross-user relationships. Database administrators and privileged service roles can bypass ordinary user-level isolation and must be tightly controlled. Invitations are required and public signup must be disabled before production. Never cache private financial records in a service worker or log sensitive data. Clear private query and client state on logout.

Represent money in integer minor units or exact decimals, keep NIO and USD distinct, and derive reports from transactions using a consistent date/time strategy.

See AGENTS.md for ongoing development requirements.
