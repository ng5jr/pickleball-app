import { notFound, redirect } from "next/navigation";
import ArrowIcon from "../../../components/ArrowIcon";
import GuestFrame from "../../../components/GuestFrame";
import MeritGrid from "../../../components/MeritGrid";
import PlayerMatchHistory from "../../../components/PlayerMatchHistory";
import { requireGuestSession } from "../../../lib/guest-session";
import { getPublicPlayerProfile } from "../../../lib/player-profile";

export default async function LeaderProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ player?: string }>;
}) {
  const session = await requireGuestSession(),
    { slug } = await params,
    { player } = await searchParams;
  if (!player) notFound();
  const profile = await getPublicPlayerProfile(player);
  if (!profile) notFound();
  if (slug !== profile.slug)
    redirect(`/leaders/${profile.slug}?player=${encodeURIComponent(profile.id)}`);
  const total = profile.wins + profile.losses,
    winRate = total ? Math.round((profile.wins / total) * 100) : 0;

  return (
    <GuestFrame active="leaderboard" name={session.name}>
      <section className="leaderProfileHero">
        <a href="/leaderboard"><ArrowIcon direction="back" size={14} /> Leaderboard</a>
        <div className="leaderProfileIdentity">
          <div>
            <p className="eyebrow">RCYC player profile</p>
            <h1>{profile.name}</h1>
            <div className="leaderProfileStanding">
              <strong>{profile.ratedMatches ? profile.rank : "Unrated player"}</strong>
              <span>{profile.ratedMatches ? `${profile.reliability}% rating reliability` : "No rated results yet"}</span>
            </div>
          </div>
          <div className={`leaderProfileRatingBadge ${profile.ratedMatches ? "rated" : "unrated"}`} aria-label={profile.ratedMatches ? `RCYC DUPR ${profile.rating.toFixed(3)}` : "RCYC DUPR not rated"}>
            <strong>{profile.ratedMatches ? profile.rating.toFixed(3) : "NR"}</strong>
            <span>RCYC DUPR</span>
          </div>
        </div>
      </section>

      <section className="leaderProfileStats" aria-label="Player record">
        <div><strong>{profile.wins}</strong><span>Wins</span></div>
        <div><strong>{profile.losses}</strong><span>Losses</span></div>
        <div><strong>{winRate}%</strong><span>Win rate</span></div>
        <div><strong>{profile.titles}</strong><span>Titles</span></div>
      </section>

      <section className="leaderMerits">
        <header><p className="eyebrow">Recognition earned on court.</p><h2>Merits</h2></header>
        <MeritGrid merits={profile.merits} />
      </section>

      <section className="leaderHistory">
        <header><p className="eyebrow">Latest competitive results</p><h2>Match history</h2><span>Showing the newest results first. RCYC DUPR movement is shown per match.</span></header>
        <PlayerMatchHistory playerId={profile.id} initialMatches={profile.matches.slice(0, 10)} total={profile.matches.length} />
      </section>
    </GuestFrame>
  );
}
