# Personal Finance development instructions

- Work one approved milestone at a time. Inspect relevant files and Git status first, present a concise plan before significant changes, and stop for approval after each milestone.
- Use English for source, identifiers, documentation and console messages. Use Windows CMD-compatible commands, Node.js, npm and Git.
- Verify dependency compatibility before installing only milestone-required dependencies. Never commit, push or deploy without explicit approval. Use free-tier infrastructure only unless approved.
- Use React, strict TypeScript (avoid any), Vite, Tailwind CSS, shadcn/ui, React Router and TanStack Query. Use React Hook Form and Zod for forms. Keep features under src/features, shared UI under src/components, and application composition under src/app. Separate presentation, domain logic and data access. Avoid unnecessary global state, empty directories and abstractions.
- Use Supabase/PostgreSQL and versioned migrations. Do not add a separate backend without approval. Model money with integer minor units or exact decimals, never floating-point financial calculations. Keep NIO and USD separate unless an explicit conversion strategy exists. Handle dates and time zones consistently. Derive reports from transactions.
- Enforce authenticated ownership and RLS on every private table and prevent cross-owner relationships. Frontend authorization is supplementary. Test cross-account isolation through the public API. Document database administrator access separately from user-level isolation.
- Keep privileged keys and secrets out of source, client bundles and Git. Only public Supabase configuration belongs in Vite environment variables. Disable public registration before deployment; use invitation-only accounts. Validate inputs, clear private client-side state on logout, avoid sensitive logs, and never cache private financial data in service workers.
- Keep layouts responsive, mobile-first and accessible, with mobile bottom navigation, desktop sidebar, meaningful loading/empty/error states, and light/dark/system themes.
- Run lint, formatting checks, type checking, relevant tests and production build before reporting completion. Report actual results and limitations. Keep README synchronized with architectural decisions.

## Milestones

1. Foundation (completed).
2. Database and authentication (completed).
3. Transactions and categories (completed).
4. Dashboard (completed).
5. Reports (current).
6. Additional financial features (only upon explicit request).
7. PWA integration.
8. Security testing and production deployment.

Prioritize English and Spanish localization after Reports and before further feature expansion, subject to explicit approval. Provide a persistent language setting, translate user-facing navigation, pages, forms, validation and errors, and support locale-aware dates, amounts and percentages while preserving currency codes, exact values and user-entered text. Keep source identifiers and technical documentation in English. Plan authentication email localization and verify both languages, accessibility and responsive layouts.

Do not implement budgets, recurring transactions, savings goals, attachments, exports or offline functionality until explicitly requested.
