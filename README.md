# RCYC Pickleball

Monorepo for the guest-facing pickleball experience and the staff admin app.

## Requirements

- Node.js
- pnpm 11.9.0 (the version pinned by `package.json`)
- Access to the Firebase project used by this app

## Local setup

From the repository root:

```sh
pnpm install --frozen-lockfile
```

Create local environment files from the checked-in templates:

```sh
cp apps/admin/.env.example apps/admin/.env.local
cp apps/guest/.env.example apps/guest/.env.local
```

On Windows PowerShell, use `Copy-Item` for those two copy commands.

Fill in the Firebase values in both files. The admin app needs the Firebase web app values (`NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, and `NEXT_PUBLIC_FIREBASE_APP_ID`). Both apps need the same `NEXT_PUBLIC_FIREBASE_PROJECT_ID` and Firebase Admin credentials. Provide Admin credentials either as the complete service account JSON in `FIREBASE_SERVICE_ACCOUNT_JSON`, or point `GOOGLE_APPLICATION_CREDENTIALS` to a local service account JSON file. Use one method; keep the service account file and `.env.local` files out of Git.

Set `GUEST_SESSION_SECRET` in the guest environment to a long, random value. Do not use the development fallback in production.

## Run the apps

```sh
pnpm dev:all
```

- Guest app: <http://localhost:3000>
- Admin app: <http://localhost:3001>

To run one app, use `pnpm dev:guest` or `pnpm dev:admin`. The root `pnpm dev` command starts only the admin app.

## Build and checks

```sh
pnpm build
pnpm typecheck
pnpm test
```

The apps deploy independently. No GitHub Actions or hosting deployment workflow is configured in this repository; set the required environment variables and Firebase credentials in the chosen hosting provider before deploying. See `docs/END_TO_END_TESTING.md` for the operational test flow.
