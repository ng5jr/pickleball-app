# Native app integration

The webview emits `WEBVIEW_READY`. Native code requests a short-lived token from its backend and sends `AUTHENTICATE_GUEST`. The server verifies signature, issuer, audience, expiry, yacht/voyage eligibility and `jti`, provisions profile/membership, then creates a secure Firebase-backed session. Web emits `AUTHENTICATION_SUCCESS` or a typed `AUTHENTICATION_FAILED` response.

Messages use `{ version: 1, type, requestId, payload }`. Supported types: `WEBVIEW_READY`, `AUTHENTICATE_GUEST`, `AUTHENTICATION_SUCCESS`, `AUTHENTICATION_FAILED`, `OPEN_NATIVE_SCREEN`, `REQUEST_APP_NOTIFICATION_PERMISSION`, `EVENT_REGISTRATION_CHANGED`, `OPEN_EVENT`, and `SESSION_EXPIRED`.

Passenger context may provide `voyageNumber` alongside `userPassenger`. The guest API resolves that external voyage number to an imported current or future voyage; clients do not need to know the internal Firestore voyage ID.

iOS uses a named `WKScriptMessageHandler`; Android uses a narrowly scoped message channel, never a general JavaScript interface. Both restrict navigation, validate origins and avoid tokens in URLs/logs. Interrupted handshakes may retry with the same request ID. Session expiry emits `SESSION_EXPIRED` and restarts the handshake. Browser development uses an explicit mock banner and server flag that cannot start in production.
