"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { startNavigation } from "@rcyc/design-system/navigation-loading";
import type { GuestEvent, GuestTournamentSession } from "../lib/guest-data";
import ArrowIcon from "./ArrowIcon";

export default function ProgrammeList({
  events,
  tournamentSessions,
  days,
}: {
  events: GuestEvent[];
  tournamentSessions: GuestTournamentSession[];
  days: {
    id: string;
    calendarDate: string;
    sequenceNumber: number;
    location: string;
  }[];
}) {
  const router = useRouter(),
    [selected, setSelected] = useState(days[0]?.calendarDate ?? "");
  const visible = [
    ...events.filter((event) => event.calendarDate === selected).map((event) => ({ kind: "activity" as const, item: event })),
    ...tournamentSessions.filter((session) => session.calendarDate === selected).map((session) => ({ kind: "tournament" as const, item: session })),
  ].sort((left, right) => left.item.startTime.localeCompare(right.item.startTime));
  return (
    <>
      <div className="dayRail" role="tablist" data-no-swipe-nav="true">
        {days.map((day) => {
          const date = new Date(`${day.calendarDate}T00:00:00`);
          return (
            <button
              role="tab"
              aria-selected={selected === day.calendarDate}
              onClick={() => setSelected(day.calendarDate)}
              key={day.id}
            >
              <span>
                {date.toLocaleDateString("en-GB", { weekday: "short" })}
              </span>
              <strong>{date.getDate()}</strong>
            </button>
          );
        })}
      </div>
      <div className="eventList">
        {visible.length ? (
          visible.map((entry) => {
            if (entry.kind === "tournament") {
              const session = entry.item;
              const stateLabel = session.status === "published"
                ? "Registration open"
                : session.status === "registration_closed"
                  ? "Registration closed"
                  : session.status === "bracket_ready"
                    ? "Bracket ready"
                    : session.status === "in_progress"
                      ? "Live now"
                      : "Completed";
              return (
                <article
                  className={`eventCard tournamentSessionCard eventCard--${session.status}`}
                  key={session.id}
                  role="link"
                  tabIndex={0}
                  onClick={() => { startNavigation("Opening tournament…"); router.push(`/tournaments/${session.tournamentId}`); }}
                  onKeyDown={(key) => {
                    if (key.key === "Enter" || key.key === " ") {
                      startNavigation("Opening tournament…");
                      router.push(`/tournaments/${session.tournamentId}`);
                    }
                  }}
                >
                  <div className="eventTime"><strong>{session.startTime}</strong><span>{session.endTime}</span></div>
                  <div className="eventCopy">
                    <div className="chips">
                      <span>{session.activityType === "competitive_singles" ? "Singles tournament" : "Doubles tournament"}</span>
                      <span>{session.stageLabel}</span>
                      <span className={`eventStateBadge eventStateBadge--${session.status}`}>{session.status === "in_progress" && <i aria-hidden="true" />}{stateLabel}</span>
                    </div>
                    <h2>{session.tournamentName}</h2>
                    <p>{session.location} · Tournament court reserved</p>
                    <small>{session.status === "published" ? `${Math.max(0, session.capacity - session.registered)} places remaining` : stateLabel}</small>
                  </div>
                  <ArrowIcon className="eventOpenArrow" size={21} />
                </article>
              );
            }
            const event = entry.item;
            const joined = event.registrationStatus === "registered",
              registrationOpen = event.status === "published",
              stateLabel = registrationOpen
                ? "Open"
                : event.status === "in_progress"
                  ? "Live now"
                  : event.status === "completed"
                    ? "Completed"
                    : "Cancelled";
            return (
              <article
                className={`eventCard eventCard--${event.status}`}
                key={event.id}
                role="link"
                tabIndex={0}
                onClick={() => { startNavigation("Opening activity…"); router.push(`/activities/${event.id}`); }}
                onKeyDown={(key) => {
                  if (key.key === "Enter" || key.key === " ") {
                    startNavigation("Opening activity…");
                    router.push(`/activities/${event.id}`);
                  }
                }}
              >
                <div className="eventTime">
                  <strong>{event.startTime}</strong>
                  <span>{event.endTime}</span>
                </div>
                <div className="eventCopy">
                  <div className="chips">
                    <span>
                      {event.activityType.startsWith("competitive_")
                        ? event.competitionFormat === "game"
                          ? `Competitive ${event.activityType === "competitive_singles" ? "singles" : "doubles"}`
                          : `${event.activityType === "competitive_singles" ? "Singles" : "Doubles"} tournament`
                        : "Open play"}
                    </span>
                    <span>{event.skillLevel}</span>
                    <span
                      className={`eventStateBadge eventStateBadge--${event.status}`}
                    >
                      {event.status === "in_progress" && (
                        <i aria-hidden="true" />
                      )}
                      {stateLabel}
                    </span>
                  </div>
                  <h2>{event.title}</h2>
                  <p>{event.location}</p>
                  {registrationOpen && (
                    <small>
                      {joined
                        ? "Place confirmed"
                        : event.registered >= event.capacity
                          ? "Activity full"
                          : `${event.capacity - event.registered} places remaining`}
                    </small>
                  )}
                  {event.status === "in_progress" && (
                    <small className="eventGuestState">
                      {joined
                        ? "You’re playing · Now on court"
                        : "Now playing on court"}
                    </small>
                  )}
                  {event.status === "completed" && (
                    <small className="eventGuestState">
                      {joined
                        ? "You played · Final results available"
                        : "Final results available"}
                    </small>
                  )}
                  {event.status === "cancelled" && (
                    <small className="eventGuestState">
                      This activity was cancelled
                    </small>
                  )}
                </div>
                <ArrowIcon className="eventOpenArrow" size={21} />
              </article>
            );
          })
        ) : (
          <div className="guestEmpty">
            <span>Open court</span>
            <h2>No organised play</h2>
            <p>There are no activities planned for this voyage day.</p>
          </div>
        )}
      </div>
    </>
  );
}
