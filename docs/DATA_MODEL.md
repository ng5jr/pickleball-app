# Firestore data model

Tenant-scoped operational collections are top-level to support indexed fleet queries: `yachts`, `voyages`, `voyageDays`, `programmeTemplates`, `events`, `guestProfiles`, `voyageMemberships`, `registrations`, `rounds`, `matches`, `ratingTransactions`, `notifications`, `notificationOutbox`, `auditRecords`, `publicationVersions`, and `analyticsSummaries`.

Voyage names are derived as `[originPort] to [destinationPort]`. A voyage stores its local departure and arrival date/time boundaries but does not own a timezone. Embarkation and disembarkation dates are non-playable and do not receive voyage-day records. Every interior playable `voyageDay` stores its own numeric UTC offset from `-12` to `+13` in half-hour increments. Port days additionally require location, arrival time, and departure time; sea days require a location label and UTC offset without port-operation times. Programme creation remains locked until every playable interior date has a day record.

Voyage numbers are server-generated as `[yacht prefix][YY][MM][DD]`, using the departure date. Prefixes are `11` for Evrima, `12` for Ilma, and `13` for Luminara. Example: an Evrima voyage departing 4 February 2024 is `11240204`.

Every operational document repeats `yachtId` and `voyageId` where applicable. This deliberate denormalization makes authorization and composite queries explicit. Guest history uses a stable `guestId`; a membership joins it to one voyage. Registrations use deterministic IDs (`eventId_guestId`) to make retries safe. Audit, rating and publication history are append-only in normal flows.

## Initial composite indexes

- events: `(yachtId, voyageId, status, startAt)`
- events: `(voyageId, voyageDayId, startAt)`
- registrations: `(eventId, status, createdAt)` and `(guestId, voyageId, status, eventStartAt)`
- matches: `(eventId, roundNumber, matchNumber)`
- notifications: `(guestId, voyageId, read, createdAt desc)`
- auditRecords: `(yachtId, voyageId, timestamp desc)` with actor/entity variants

Counters are transactionally maintained summaries, never the sole source of history.
