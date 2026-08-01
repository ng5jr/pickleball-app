# Rating and scoring

Scoring configuration defines games, points to win, win-by-two, cap, singles/doubles, competition format and seeding. Domain validation accepts a score only when a configured terminal condition is met. Approved results alone drive progression.

Rating strategy `elo-v1` stores input ratings, expected/actual score, K-factor, delta and output rating in immutable transactions. Initial provisional K is 32 and is configuration, pending product confirmation. Doubles initially average team ratings behind a `TeamRatingStrategy`; this can change without rewriting match UI. Corrections reverse affected transactions, recalculate downstream state and retain full audit history.
