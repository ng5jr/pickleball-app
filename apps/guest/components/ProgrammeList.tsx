"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { GuestEvent } from "../lib/guest-data";
import ArrowIcon from "./ArrowIcon";

export default function ProgrammeList({
  events,
  days,
}: {
  events: GuestEvent[];
  days: {
    id: string;
    calendarDate: string;
    sequenceNumber: number;
    location: string;
  }[];
}) {
  const router = useRouter(),
    [selected, setSelected] = useState(days[0]?.calendarDate ?? "");
  const visible = events.filter((event) => event.calendarDate === selected);
  return (
    <>
      <div className="dayRail" role="tablist">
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
          visible.map((event) => {
            const joined = event.registrationStatus === "registered",
              waitlisted = event.registrationStatus === "waitlisted",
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
                onClick={() => router.push(`/activities/${event.id}`)}
                onKeyDown={(key) => {
                  if (key.key === "Enter" || key.key === " ")
                    router.push(`/activities/${event.id}`);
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
                      {waitlisted
                        ? `Waitlist · position ${event.waitlistPosition}`
                        : joined
                          ? "Place confirmed"
                          : event.registered >= event.capacity
                            ? "Waitlist available"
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
