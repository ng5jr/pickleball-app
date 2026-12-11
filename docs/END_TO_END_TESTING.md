# End-to-end testing

## Local applications

- Guest app: `http://localhost:3000`
- Admin app: `http://localhost:3001`
- Guest entry: `http://localhost:3000/entry`

Run both applications with `pnpm dev:all` from the repository root. The root `pnpm dev` command starts only the admin app.

## Complete test flow

1. In Admin, create a voyage and all playable voyage days.
2. Add at least one Open Play activity and one Competitive Play activity.
3. Publish the programme.
4. Open `/entry` in separate private browser sessions. Create each passenger using Shore Pax ID, first name, surname and voyage number.
5. Register passengers. Once capacity is reached, additional guests join the waitlist.
6. Withdraw one confirmed guest and verify the first waitlisted guest is promoted.
7. In Admin, open Programme, then open the activity using its arrow.
8. Check guests in. Marking a confirmed guest as a no-show also promotes the first waitlisted guest.
9. For Competitive Play, check in an even number of guests, with at least four, and generate the bracket.
10. Start the activity from its voyage programme.
11. Enter each match score from the activity operations page. Winners advance automatically and each individual Rating updates after every match.
12. Verify Matches and My Stats in the guest app, plus the guest leaderboard.
13. Open Play can be started and completed but never changes Rating points.
14. Complete every activity, then complete the programme. The voyage becomes read-only.

## Vercel variables

Both applications need `NEXT_PUBLIC_FIREBASE_PROJECT_ID` and Firebase Admin credentials. Provide the complete service account JSON as the `FIREBASE_SERVICE_ACCOUNT_JSON` Vercel secret, or configure Application Default Credentials for the deployment environment.

The admin app also needs `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, and `NEXT_PUBLIC_FIREBASE_APP_ID` for Firebase client sign-in.

Guest additionally needs a long random `GUEST_SESSION_SECRET`. Never use the local development fallback in production.

The `/entry` route is now the only passenger creation and guest-session entry point.
