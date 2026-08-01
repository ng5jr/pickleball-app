# Security model

Trust boundaries are the native issuer, Next.js servers, Firebase Admin, and minimally privileged clients. Native tokens are short-lived, signed, audience/issuer checked and replay-protected by `jti`. The server maps immutable external identity to Firebase custom auth/session cookies. Secure, HTTP-only, same-site cookies and CSRF validation protect browser sessions.

Staff permissions combine named role grants with yacht/voyage scope. Every service rechecks both; UI visibility is convenience only. Firestore Rules deny broad client writes and isolate tenants. Sensitive changes use Admin SDK transactions, schema validation, rate limits, idempotency keys, audit append and outbox records. Secrets remain in managed environment configuration. Logs redact identity claims and personal data. Production disables mock identities and uses separate Firebase projects, App Check where webview compatibility permits, dependency scanning and automated Rules tests.

Primary risks: forged bridge messages, cross-voyage reads, replay/double taps, overprivileged staff, XSS in guest copy, notification data leakage, and stale concurrent writes. Mitigations are signed tokens, scope predicates, deterministic operations, least privilege, output encoding/CSP, minimal payloads, transactions and version preconditions.
