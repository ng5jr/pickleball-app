# End-to-end testing

## Local applications

- Guest app: `http://localhost:3000`
- Admin app: `http://localhost:3001`
- Passenger simulator: `http://localhost:3000/test-login`

Run both applications with `pnpm dev` from the repository root.

## Complete test flow

1. In Admin, create a voyage and all playable voyage days.
2. Add at least one Open Play activity and one Competitive Play activity.
3. Publish the programme.
4. Open the passenger simulator in separate private browser sessions. Select the same voyage and different test passengers.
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

## Test passenger identities

The simulator provides eight fake passengers (`TEST-PAX-001` through `TEST-PAX-008`). It is controlled by `GUEST_SIMULATOR_ENABLED` and must be disabled for real passenger use.

## Vercel variables

Both applications need `NEXT_PUBLIC_FIREBASE_PROJECT_ID` and `FIREBASE_SERVICE_ACCOUNT_JSON`. The JSON value is the complete Firebase service account JSON, stored as a Vercel secret.

Guest additionally needs a long random `GUEST_SESSION_SECRET`. Set `GUEST_SIMULATOR_ENABLED=true` only in the test deployment. Set it to `false` in production.

## Production passenger bridge

The simulator and production WebView use the same `shorePaxId` identity model. Before production launch, the mobile application must provide a signed passenger assertion, and booking number must resolve to the active voyage. Do not trust an unsigned JavaScript passenger object in production.
