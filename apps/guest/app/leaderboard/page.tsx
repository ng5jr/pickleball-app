import { redirect } from "next/navigation";
import GuestFrame from "../../components/GuestFrame";
import { getGuestAppData } from "../../lib/guest-data";
import { requireGuestSession } from "../../lib/guest-session";
import { playerSlug } from "../../lib/player-profile";

export default async function LeaderboardPage() {
  const session = await requireGuestSession(),
    data = await getGuestAppData(session, { includeLeaderboard: true });
  if (!data) redirect("/entry");
  return (
    <GuestFrame active="leaderboard" name={session.name}>
      <section className="pageIntro compact">
        <p className="eyebrow">RCYC DUPR</p>
        <h1>Leaderboard.</h1>
        <span>Ranked competitive results across the fleet.</span>
      </section>
      <section className="leaderboard">
        <div className="leaderHead"><span>RANK</span><span>PLAYER</span><span>RCYC DUPR</span></div>
        {data.leaderboard.map((player, index) => (
          <a
            className="leaderRowLink"
            data-loading-description="Opening player profile…"
            href={`/leaders/${playerSlug(player.name)}?player=${encodeURIComponent(player.shorePaxId)}`}
            key={player.shorePaxId}
          >
            <article className={player.shorePaxId === session.shorePaxId ? "me" : ""}>
              <strong>{String(index + 1).padStart(2, "0")}</strong>
              <div><b>{player.name}</b><span>{player.durpRatedMatches ? `${player.rank} · ` : "Unrated · "}{player.wins}W {player.losses}L</span></div>
              <em>{player.durpRatedMatches ? player.durpRating.toFixed(3) : "NR"}</em>
            </article>
          </a>
        ))}
      </section>
    </GuestFrame>
  );
}
