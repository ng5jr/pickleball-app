import { requireGuestSession } from "../lib/guest-session";
import { getGuestAppData, type GuestEvent } from "../lib/guest-data";
import GuestFrame from "../components/GuestFrame";
import ArrowIcon from "../components/ArrowIcon";
import { redirect } from "next/navigation";

function shortDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

function ActivityRow({
  event,
  live = false,
}: {
  event: GuestEvent;
  live?: boolean;
}) {
  const joined = event.registrationStatus === "registered",
    waitlisted = event.registrationStatus === "waitlisted";
  return (
    <a
      className={`homeActivity${live ? " homeActivityLive" : ""}`}
      href={`/activities/${event.id}`}
    >
      <div className="homeActivityTime">
        <strong>{event.startTime}</strong>
        <span>{event.endTime}</span>
      </div>
      <div>
        <span className="homeActivityMeta">
          {live ? "Live now" : shortDate(event.calendarDate)} · {event.location}
        </span>
        <h3>{event.title}</h3>
        <small>
          {joined
            ? "Your place is confirmed"
            : waitlisted
              ? `Waitlist · position ${event.waitlistPosition}`
              : `${Math.max(0, event.capacity - event.registered)} places available`}
        </small>
      </div>
      <ArrowIcon className="homeRowArrow" size={18} />
    </a>
  );
}

export default async function GuestHome() {
  const session = await requireGuestSession(),
    data = await getGuestAppData(session, { includeMatches: true });
  if (!data) redirect("/test-login");
  const firstName = session.name.split(" ")[0],
    today = new Date().toISOString().slice(0, 10),
    todayEvents = data.events.filter(
      (event) =>
        event.calendarDate === today &&
        ["published", "in_progress"].includes(event.status),
    ),
    liveEvents = data.events.filter((event) => event.status === "in_progress"),
    myActivities = data.events
      .filter(
        (event) =>
          ["registered", "waitlisted"].includes(
            String(event.registrationStatus),
          ) && ["published", "in_progress"].includes(event.status),
      )
      .slice(0, 3),
    nextMatches = data.matches
      .filter((match) => ["ready", "pending"].includes(match.status))
      .slice(0, 3),
    openPlay = data.events
      .filter(
        (event) =>
          event.activityType === "open_doubles" &&
          event.status === "published" &&
          !event.registrationStatus,
      )
      .slice(0, 3),
    eventById = new Map(data.events.map((event) => [event.id, event]));

  return (
    <GuestFrame active="home" name={session.name}>
      <section className="homeWelcome">
        <div>
          <p className="eyebrow">
            {data.yacht.name} · Voyage {data.voyage.number}
          </p>
          <h1>
            Hello, <i>{firstName}.</i>
          </h1>
          <span>Here is your pickleball day at a glance.</span>
        </div>
        <a
          className="homeRank"
          href="/stats"
          aria-label="View my competitive profile"
        >
          <strong>{data.stats.elo}</strong>
          <span>{data.stats.rank} Rating</span>
        </a>
      </section>

      <section className="homeDashboardSection">
        <div className="homeSectionHead">
          <div>
            <span>Today</span>
            {/* <p>Today&apos;s programme</p> */}
          </div>
          {/* <a href="/programme">
            Programme <ArrowIcon size={14} />
          </a> */}
        </div>
        {todayEvents.length ? (
          <div className="homeActivityList">
            {todayEvents.map((event) => (
              <ActivityRow
                event={event}
                live={event.status === "in_progress"}
                key={event.id}
              />
            ))}
          </div>
        ) : (
          <div className="homeDayEmpty">No activities scheduled today.</div>
        )}
      </section>

      {liveEvents.length > 0 && (
        <section className="homeDashboardSection homeLiveSection">
          <div className="homeSectionHead">
            <div>
              <span className="liveDot" aria-hidden="true" />
              <p>Playing now</p>
            </div>
          </div>
          <div className="homeActivityList">
            {liveEvents.map((event) => (
              <ActivityRow event={event} live key={event.id} />
            ))}
          </div>
        </section>
      )}

      <section className="homeDashboardSection">
        <div className="homeSectionHead">
          <div>
            <span>01</span>
            <p>Coming up for you</p>
          </div>
        </div>
        {myActivities.length ? (
          <div className="homeActivityList">
            {myActivities.map((event) => (
              <ActivityRow event={event} key={event.id} />
            ))}
          </div>
        ) : (
          <a className="homeEmptyAction" href="/scheduler">
            <span>No activities reserved yet</span>
            <strong>Find something to play</strong>
            <ArrowIcon size={18} />
          </a>
        )}
      </section>

      {nextMatches.length > 0 && (
        <section className="homeDashboardSection">
          <div className="homeSectionHead">
            <div>
              <span>02</span>
              <p>My next matches</p>
            </div>
            <a href="/matches">
              All matches <ArrowIcon size={14} />
            </a>
          </div>
          <div className="homeMatchList">
            {nextMatches.map((match) => {
              const event = eventById.get(match.eventId),
                myTeam = match.teamA.includes(session.shorePaxId)
                  ? match.teamANames
                  : match.teamBNames,
                opponents = match.teamA.includes(session.shorePaxId)
                  ? match.teamBNames
                  : match.teamANames;
              return (
                <a href={`/tournaments/${match.eventId}`} key={match.id}>
                  <div>
                    <span>
                      Round {match.round} · Match {match.slot}
                    </span>
                    <strong>{myTeam.join(" & ") || "Your team"}</strong>
                    <small>vs {opponents.join(" & ") || "To be decided"}</small>
                  </div>
                  <div>
                    <b>{event ? shortDate(event.calendarDate) : "Upcoming"}</b>
                    <span>{event?.startTime ?? "TBC"}</span>
                  </div>
                </a>
              );
            })}
          </div>
        </section>
      )}

      {openPlay.length > 0 && (
        <section className="homeDashboardSection homeOpenPlay">
          <div className="homeSectionHead">
            <div>
              <span>03</span>
              <p>Open play available</p>
            </div>
          </div>
          <div className="homeActivityList">
            {openPlay.map((event) => (
              <ActivityRow event={event} key={event.id} />
            ))}
          </div>
        </section>
      )}
    </GuestFrame>
  );
}
