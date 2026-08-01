# Testing strategy

Unit tests cover status transitions, permissions, voyage dates, timezone behavior, registration eligibility/capacity, scoring and rating. Emulator integration tests cover Rules, provisioning, publication versions, transactions, waitlist promotion, approval and audit/outbox creation. Playwright covers the full staff-to-guest vertical slice and cross-yacht denial. CI runs format, lint, strict typecheck, tests and production builds.
