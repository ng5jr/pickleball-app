import { requireGuestSession } from "../../lib/guest-session";
import { getGuestAppData } from "../../lib/guest-data";
import GuestFrame from "../../components/GuestFrame";
import { redirect } from "next/navigation";
export default async function StatsPage() {
  const session = await requireGuestSession(),
    data = await getGuestAppData(session);
  if (!data) redirect("/test-login");
  const s = data.stats,
    rate = s.matchesPlayed ? Math.round((s.wins / s.matchesPlayed) * 100) : 0;
  return (
    <GuestFrame active="stats" name={session.name}>
      <section className="statsHero">
        <div className={`rankMedallion large ${s.rank.toLowerCase()}`}>
          {s.rank.slice(0, 1)}
        </div>
        <p className="eyebrow">My competitive profile</p>
        <h1>{s.rank}</h1>
        <strong>{s.elo} Rating</strong>
        <span>
          {session.name} · Suite {session.cabinNo}
        </span>
      </section>
      <section className="statsGrid">
        <div>
          <strong>{s.matchesPlayed}</strong>
          <span>Matches</span>
        </div>
        <div>
          <strong>{s.wins}</strong>
          <span>Wins</span>
        </div>
        <div>
          <strong>{s.losses}</strong>
          <span>Losses</span>
        </div>
        <div>
          <strong>{rate}%</strong>
          <span>Win rate</span>
        </div>
        <div>
          <strong>{s.tournamentsWon}</strong>
          <span>Titles</span>
        </div>
        <div>
          <strong>
            {
              data.events.filter((e) => e.registrationStatus === "registered")
                .length
            }
          </strong>
          <span>Upcoming</span>
        </div>
      </section>
      <section className="rankJourney">
        <p className="eyebrow">Rating journey</p>
        <h2>From Bronze to Diamond</h2>
        <div>
          {[
            ["Bronze", 0],
            ["Silver", 1200],
            ["Gold", 1400],
            ["Platinum", 1600],
            ["Diamond", 1800],
          ].map(([rank, threshold]) => (
            <span
              className={s.elo >= Number(threshold) ? "reached" : ""}
              key={rank}
            >
              {rank}
              <small>{threshold || "Start"}</small>
            </span>
          ))}
        </div>
      </section>
      <form action="/api/session" method="post"></form>
      <a className="guestSignOut" href="/test-login">
        Switch test passenger
      </a>
    </GuestFrame>
  );
}
