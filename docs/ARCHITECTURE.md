# Architecture

The pnpm/Turborepo workspace contains `apps/admin` and `apps/guest`, plus shared domain, validation, Firebase, bridge and design-system packages. Each app deploys independently. React Server Components render read-heavy views; server actions/route handlers call trusted services for mutations.

Firestore repositories are the only persistence boundary. Services enforce permission, tenant scope, invariants, transactions, audit and outbox creation. Cloud Functions process notification delivery and asynchronous aggregates. Firebase Admin is server-only; the browser receives no privileged credentials.

## Lifecycle summaries

- Event: draft → scheduled → published → in progress → completed → archived; cancellation is retained from any active pre-archive state.
- Registration: eligible request → registered or stable waitlist → checked in/completed, withdrawn, removed, or no-show. Withdrawal promotes the next eligible guest atomically.
- Result: scheduled → score submitted → approved → final. Only approval records winner/loser, posts rating transactions and unlocks downstream bracket participants.

All critical commands carry an idempotency key and correlation ID.
