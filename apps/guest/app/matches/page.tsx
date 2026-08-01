import { requireGuestSession } from "../../lib/guest-session";
import { getGuestAppData } from "../../lib/guest-data";
import GuestFrame from "../../components/GuestFrame";
import { redirect } from "next/navigation";
export default async function MatchesPage() {
  const session = await requireGuestSession(),
    data = await getGuestAppData(session, { includeMatches: true });
  if (!data) redirect("/test-login");
  return (
    <GuestFrame active="matches" name={session.name}>
      <section className="pageIntro compact">
        <p className="eyebrow">Competitive play</p>
        <h1>
          My <i>matches.</i>
        </h1>
        <span>Brackets update automatically as scores are confirmed.</span>
      </section>
      <section className="matchList">
        {data.matches.length ? (
          data.matches.map((match) => (
            <article key={match.id}>
              <div className="matchMeta">
                <span>
                  ROUND {match.round} · MATCH {match.slot}
                </span>
                <b className={match.status}>{match.status}</b>
              </div>
              <div className={`team ${match.winner === "A" ? "winner" : ""}`}>
                <span>{match.teamANames.join(" & ") || "To be decided"}</span>
                <strong>{match.scoreA ?? "—"}</strong>
              </div>
              <div className={`team ${match.winner === "B" ? "winner" : ""}`}>
                <span>{match.teamBNames.join(" & ") || "To be decided"}</span>
                <strong>{match.scoreB ?? "—"}</strong>
              </div>
              <small>{match.eventTitle}</small>
            </article>
          ))
        ) : (
          <div className="guestEmpty">
            <span>Draw pending</span>
            <h2>No matches yet</h2>
            <p>
              Your competitive matches will appear after onboard check-in and
              bracket creation.
            </p>
          </div>
        )}
      </section>
    </GuestFrame>
  );
}
