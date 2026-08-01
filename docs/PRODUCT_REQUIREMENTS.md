# Product requirements

RCYC Pickleball is a multi-yacht, multi-voyage operations platform with two experiences: a desktop-first administration application for shipboard teams and a mobile-first guest experience embedded in the Yacht App. The first release proves a complete voyage-day → event → publish → guest registration → administration visibility flow.

## Assumptions

- One monorepo, two independently deployed Next.js applications.
- English first; content and time formatting remain localization-ready.
- Named staff accounts only. Fleet, yacht and voyage scope is explicit on every protected record.
- Guests are persistently identified by an immutable external guest ID; voyage membership is separate.
- UTC timestamps plus IANA timezones are canonical. Browser timezone is never authoritative.
- Initial rating algorithm is versioned Elo. Tournament configuration is data, not UI constants.
- All sample people, voyages and results are fictional.

## Initial decisions requiring confirmation

- SSO provider for administration accounts and exact native token issuer/audience.
- Whether guests may register companions, age/waiver constraints, and notification provider contract.
- Final brand font licensing, supported languages, rating K-factor, and late-withdrawal policy.
