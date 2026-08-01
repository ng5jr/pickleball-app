import { requireGuestSession } from "../../lib/guest-session";
import { getGuestAppData } from "../../lib/guest-data";
import GuestFrame from "../../components/GuestFrame";
import { redirect } from "next/navigation";
export default async function LeaderboardPage() {
  const session = await requireGuestSession(),
    data = await getGuestAppData(session, { includeLeaderboard: true });
  if (!data) redirect("/test-login");
  return (
    <GuestFrame active="leaderboard" name={session.name}>
      <section className="pageIntro compact">
        <p className="eyebrow">Fleet ratings</p>
        <h1>Leaderboard.</h1>
        <span>Ranked competitive doubles results across the fleet.</span>
      </section>
      <section className="leaderboard">
        <div className="leaderHead">
          <span>RANK</span>
          <span>PLAYER</span>
          <span>RATING</span>
        </div>
        {data.leaderboard.map((player, index) => (
          <article
            className={player.shorePaxId === session.shorePaxId ? "me" : ""}
            key={player.shorePaxId}
          >
            <strong>{String(index + 1).padStart(2, "0")}</strong>
            <div>
              <b>{player.name}</b>
              <span>
                {player.rank} · {player.wins}W {player.losses}L
              </span>
            </div>
            <em>{player.elo}</em>
          </article>
        ))}
      </section>
    </GuestFrame>
  );
}
