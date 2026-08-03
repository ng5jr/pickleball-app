import ArrowIcon from "../../components/ArrowIcon";
import GuestFrame from "../../components/GuestFrame";
import TournamentRegistration from "../../components/TournamentRegistration";
import { requireGuestSession } from "../../lib/guest-session";
import { listGuestTournaments } from "../../lib/tournaments";

function sessionDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

export default async function TournamentsPage() {
  const session = await requireGuestSession(),
    tournaments = await listGuestTournaments(session);

  return (
    <GuestFrame active="tournaments" name={session.name}>
      <section className="pageIntro compact">
        <p className="eyebrow">Voyage competition</p>
        <h1>Multi-day <i>tournaments.</i></h1>
        <span>Register once, then follow every session and match across your voyage.</span>
      </section>
      <section className="tournamentDirectory">
        {tournaments.map((tournament) => (
          <article className={`tournamentDirectoryCard ${tournament.status === "completed" ? "tournamentCompletedCard" : ""}`} data-status={tournament.status} key={tournament.id}>
            <a className="tournamentCardMain" href={`/tournaments/${tournament.id}`}>
              <header className="tournamentCardHeader">
                <small>{tournament.status === "completed" ? "Tournament complete" : `${tournament.activityType === "competitive_singles" ? "Ranked singles" : "Ranked doubles"} · Knockout`}</small>
                <span aria-hidden="true"><ArrowIcon size={15} /></span>
              </header>
              <h2>{tournament.name}</h2>
              {tournament.description && <p className="tournamentDescription">{tournament.description}</p>}
              {tournament.status === "completed" ? (
                <div className="tournamentWinnerSummary">
                  <span aria-hidden="true">✦</span>
                  <div><small>Champions</small><strong>{tournament.champion || "Results confirmed"}</strong></div>
                </div>
              ) : <>
              <div className="tournamentCardFacts">
                <span><b>{tournament.registered}</b> of {tournament.capacity} players</span>
                <span><b>{tournament.sessions.length}</b> voyage days</span>
              </div>
              <ol className="tournamentStageRail">
                {tournament.sessions.map((item, index) => (
                  <li key={item.id}>
                    <i>{String(index + 1).padStart(2, "0")}</i>
                    <div><b>{item.label}</b><small>{item.location}</small></div>
                    <time dateTime={`${item.calendarDate}T${item.startTime}`}>
                      <b>{sessionDate(item.calendarDate)}</b>
                      <span>{item.startTime}–{item.endTime}</span>
                    </time>
                  </li>
                ))}
              </ol>
              </>}
            </a>
            {tournament.status !== "completed" && <TournamentRegistration tournamentId={tournament.id} status={tournament.registrationStatus} tournamentStatus={tournament.status} />}
          </article>
        ))}
        {!tournaments.length && <div className="guestEmpty"><span>No tournaments published</span><h2>Check back during your voyage</h2><p>New multi-day competitions will appear here when registration opens.</p></div>}
      </section>
    </GuestFrame>
  );
}
