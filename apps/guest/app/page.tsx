import { redirect } from "next/navigation";
import ArrowIcon from "../components/ArrowIcon";
import GuestFrame from "../components/GuestFrame";
import { getGuestAppData } from "../lib/guest-data";
import { requireGuestSession } from "../lib/guest-session";

function playDate(value: string, style: "short" | "long" = "long") {
  if (!value) return "Date to be confirmed";
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-GB", {
    weekday: style === "long" ? "long" : "short",
    day: "numeric",
    month: style === "long" ? "long" : "short",
  });
}

type AgendaItem = {
  id: string;
  href: string;
  kind: "match" | "activity";
  isTournament: boolean;
  date: string;
  time: string;
  location: string;
  title: string;
  detail: string;
  status: string;
};

type LiveItem = {
  id: string;
  href: string;
  title: string;
  format: string;
  teamA: string[];
  teamB: string[];
  location: string;
};

export default async function GuestHome() {
  const session = await requireGuestSession();
  const data = await getGuestAppData(session, { includeMatches: true });
  if (!data) redirect("/entry");

  const firstName = session.name.split(" ")[0];
  const activities: AgendaItem[] = data.events
    .filter(
      (event) =>
        event.registrationStatus === "registered" &&
        ["published", "in_progress"].includes(event.status),
    )
    .map((event) => ({
      id: `activity-${event.id}`,
      href: `/activities/${event.id}`,
      kind: "activity" as const,
      isTournament: false,
      date: event.calendarDate,
      time: event.startTime,
      location: event.location,
      title: event.title,
      detail: "Your place is confirmed",
      status: event.status,
    }));
  const matches: AgendaItem[] = data.matches
    .filter((match) => ["ready", "pending", "in_progress"].includes(match.status))
    .map((match) => {
      const opponents = match.teamA.includes(session.shorePaxId)
        ? match.teamBNames
        : match.teamANames;
      const isTournament = match.competitionFormat === "tournament";
      const opponentText = `vs ${opponents.join(" & ") || "opponent to be decided"}`;
      return {
        id: `match-${match.id}`,
        href: isTournament
          ? `/tournaments/${match.eventId}`
          : `/activities/${match.eventId}`,
        kind: "match" as const,
        isTournament,
        date: match.calendarDate,
        time: match.startTime,
        location: match.location,
        title: match.eventTitle,
        detail: isTournament
          ? `${match.stageLabel} · ${opponentText}`
          : opponentText,
        status: match.status,
      };
    });
  const agenda = [...activities, ...matches].sort((left, right) => {
    if (!left.date) return 1;
    if (!right.date) return -1;
    return `${left.date}${left.time}`.localeCompare(
      `${right.date}${right.time}`,
    );
  });
  const next = agenda[0];
  const liveActivities: LiveItem[] = data.events
    .filter(
      (event) =>
        event.status === "in_progress" &&
        event.activityType === "open_doubles" &&
        event.registrationStatus !== "registered",
    )
    .map((event) => ({
      id: `live-activity-${event.id}`,
      href: `/activities/${event.id}`,
      title: event.title,
      format: "Voyage activity",
      teamA: [],
      teamB: [],
      location: event.location,
    }));
  const liveMatches: LiveItem[] = data.liveMatches
    .filter((match) => ![...match.teamA, ...match.teamB].includes(session.shorePaxId))
    .map((match) => ({
      id: `live-match-${match.id}`,
      href:
        match.competitionFormat === "tournament"
          ? `/tournaments/${match.eventId}`
          : `/activities/${match.eventId}`,
      title: match.eventTitle,
      format: `${match.teamA.length > 1 ? "Doubles" : "Singles"} · ${match.stageLabel}`,
      teamA: match.teamANames,
      teamB: match.teamBNames,
      location: match.location,
    }));
  const liveNow = [...liveActivities, ...liveMatches];

  return (
    <GuestFrame active="home" name={session.name}>
      <section className="homeWelcome homeWelcomeSimple">
        <div>
          <p className="eyebrow">
            {data.yacht.name} · Voyage {data.voyage.number}
          </p>
          <h1>
            Hello, <i>{firstName}.</i>
          </h1>
          <span>Your personal pickleball schedule, all in one place.</span>
        </div>
        <a
          className="homeRank"
          href="/stats"
          aria-label="View my competitive profile"
        >
          <strong>{data.stats.durpRatedMatches ? data.stats.durpRating.toFixed(3) : "NR"}</strong>
          <span>RCYC DUPR</span>
        </a>
      </section>

      <section className="homePlan">
        {next ? (
          <>
            <header className="homePlanHeader">
              <div>
                <span>Your next play</span>
                {/* <h2>{playDate(next.date)}</h2> */}
              </div>
              {next.status === "in_progress" && (
                <b className="homeLiveBadge">Live now</b>
              )}
            </header>
            <a
              className={`homeNextPlay homeNextPlay--${next.kind}`}
              href={next.href}
            >
              <div className="homeNextDate">
                <span>{playDate(next.date, "short").split(" ")[0]}</span>
                <strong>
                  {next.date
                    ? new Date(`${next.date}T00:00:00`).getDate()
                    : "—"}
                </strong>
                <small>
                  {next.date
                    ? new Date(`${next.date}T00:00:00`).toLocaleDateString(
                        "en-GB",
                        { month: "short" },
                      )
                    : "TBC"}
                </small>
              </div>
              <div className="homeNextDetails">
                <span>
                  {next.kind === "match"
                    ? next.isTournament
                      ? "YOUR TOURNAMENT MATCH"
                      : "YOUR COMPETITIVE GAME"
                    : "RESERVED ACTIVITY"}
                </span>
                <h3>{next.title}</h3>
                <p>{next.detail}</p>
                <strong>
                  {next.time || "Time to be confirmed"} · {next.location}
                </strong>
              </div>
              <ArrowIcon size={20} />
            </a>
          </>
        ) : (
          <header className="homeEmptyState">
            <span>Your next play</span>
            <h2>Nothing booked</h2>
            <p>Your next reservation or tournament match will appear here.</p>
          </header>
        )}

        {agenda.length > 1 && (
          <div className="homeAgenda">
            <div className="homeAgendaTitle">
              <h2>Later on your voyage</h2>
            </div>
            {agenda.slice(1, 5).map((item) => (
              <a href={item.href} className="homeAgendaRow" key={item.id}>
                <time dateTime={`${item.date}T${item.time}`}>
                  <strong>{playDate(item.date, "short")}</strong>
                  <span>{item.time || "TBC"}</span>
                </time>
                <div>
                  <small>
                    {item.kind === "match"
                      ? item.isTournament
                        ? "Tournament match"
                        : "Competitive game"
                      : "Reserved activity"}
                  </small>
                  <h3>{item.title}</h3>
                  <p>
                    {item.detail} · {item.location}
                  </p>
                </div>
                <ArrowIcon size={16} />
              </a>
            ))}
          </div>
        )}

        {!(next?.status === "in_progress" && liveNow.length === 0) && (
        <section className="homeLiveNow" aria-labelledby="live-now-title">
          <header
            className={`homeLiveNowHeader ${liveNow.length ? "" : "isIdle"}`}
          >
            <span className="liveDot" aria-hidden="true" />
            <div>
              <span>{liveNow.length ? "Live on court" : "Court status"}</span>
              <h2 id="live-now-title">What’s playing now</h2>
            </div>
          </header>

          {liveNow.length ? (
            <div className="homeLiveNowList">
              {liveNow.map((item) => (
                <a className="homeLiveNowCard" href={item.href} key={item.id}>
                  <div className="homeLiveNowTop">
                    <b className="homeLiveNowPill">
                      <span className="liveDot" aria-hidden="true" />
                      Live
                    </b>
                    <span>{item.format}</span>
                  </div>
                  <h3>{item.title}</h3>
                  {item.teamA.length && item.teamB.length ? (
                    <div className="homeLiveNowMatchup">
                      <span>{item.teamA.join(" & ")}</span>
                      <b>vs</b>
                      <span>{item.teamB.join(" & ")}</span>
                    </div>
                  ) : null}
                  <div className="homeLiveNowFoot">
                    <small>{item.location}</small>
                    <ArrowIcon size={14} />
                  </div>
                </a>
              ))}
            </div>
          ) : (
            <p className="homeLiveEmpty">No matches are in progress.</p>
          )}
        </section>
        )}
      </section>
    </GuestFrame>
  );
}
