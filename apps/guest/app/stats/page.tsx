import { redirect } from "next/navigation";
import GuestFrame from "../../components/GuestFrame";
import MeritGrid from "../../components/MeritGrid";
import RankRail from "../../components/RankRail";
import StatsAnimated from "../../components/StatsAnimated";
import { getGuestAppData } from "../../lib/guest-data";
import { requireGuestSession } from "../../lib/guest-session";
import { getPublicPlayerProfile } from "../../lib/player-profile";
import { STATS_ANIM } from "../../lib/stats-animation";

const RANKS = [
  ["Bronze", 2],
  ["Silver", 3],
  ["Gold", 3.5],
  ["Platinum", 4],
  ["Diamond", 4.5],
] as const;

function rankTrackPosition(rating: number) {
  const thresholds = RANKS.map(([, threshold]) => Number(threshold)),
    step = 100 / (RANKS.length - 1);
  if (rating <= thresholds[0]!) return 0;
  if (rating >= thresholds[thresholds.length - 1]!) return 100;
  for (let i = 0; i < thresholds.length - 1; i++) {
    const from = thresholds[i]!,
      to = thresholds[i + 1]!;
    if (rating >= from && rating < to) {
      const within = (rating - from) / (to - from);
      return i * step + within * step;
    }
  }
  return 100;
}

export default async function StatsPage() {
  const session = await requireGuestSession(),
    [data, profile] = await Promise.all([
      getGuestAppData(session),
      getPublicPlayerProfile(session.shorePaxId),
    ]);
  if (!data) redirect("/entry");
  const s = data.stats,
    rate = s.matchesPlayed ? Math.round((s.wins / s.matchesPlayed) * 100) : 0,
    hasRating = s.durpRatedMatches > 0,
    rankIndex = RANKS.reduce(
      (acc, [, threshold], index) =>
        hasRating && s.durpRating >= Number(threshold) ? index : acc,
      -1,
    ),
    rankProgress = hasRating ? rankTrackPosition(s.durpRating) : 0,
    rankNodeStep = STATS_ANIM.rankFillDuration / (RANKS.length - 1),
    nextRank = rankIndex >= 0 && rankIndex < RANKS.length - 1 ? RANKS[rankIndex + 1] : null,
    toNext = nextRank ? Number(nextRank[1]) - s.durpRating : null;

  return (
    <GuestFrame active="stats" name={session.name}>
      <StatsAnimated
        guestName={session.name}
        cabinNo={session.cabinNo}
        hasRating={hasRating}
        durpRating={s.durpRating}
        durpReliability={s.durpReliability}
        matchesPlayed={s.matchesPlayed}
        wins={s.wins}
        losses={s.losses}
        winRate={rate}
        tournamentsWon={s.tournamentsWon}
        durpRatedMatches={s.durpRatedMatches}
      />

      <section className="rankJourney">
        <p className="eyebrow">Rating range</p>
        <h2>Your level at a glance</h2>
        <p className="rankStatus">
          {!hasRating
            ? "Play a rated match to enter the rankings."
            : rankIndex === RANKS.length - 1
              ? "You’ve reached Diamond, the highest tier."
              : `Currently ${RANKS[rankIndex]![0]} · ${toNext!.toFixed(3)} to ${nextRank![0]}`}
        </p>
        <RankRail
          ranks={RANKS.map(([rank, threshold]) => [rank, Number(threshold)] as const)}
          rankIndex={rankIndex}
          rankProgress={rankProgress}
          rankStart={STATS_ANIM.rankStart}
          rankNodeStep={rankNodeStep}
        />
      </section>

      {profile && (
        <section className="leaderMerits">
          <header><p className="eyebrow">Merits</p><h2>Recognition earned on court.</h2></header>
          <MeritGrid merits={profile.merits} />
        </section>
      )}

      <a className="guestSignOut" href="/entry">Enter another passenger</a>
    </GuestFrame>
  );
}
