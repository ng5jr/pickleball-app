"use client";

import { FormEvent, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import type {
  ActivitySummary,
  VoyageDaySummary,
  VoyageSummary,
} from "../../../lib/voyages";
import {
  activityTimeOptions,
  timeToMinutes,
} from "../../../lib/activity-times";
import ArrowIcon from "../../../components/ArrowIcon";
import ConfirmationModal from "../../../components/ConfirmationModal";
import QuarterHourSelect from "../../../components/QuarterHourSelect";
import Button from "../../../components/Button";
import ModalCloseButton from "../../../components/ModalCloseButton";
import styles from "./voyage-detail.module.css";

const capacityFor = (type: string) =>
  type === "competitive_singles" ? 2 : 4;

function displayDayDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

export default function DayActivities({
  voyage,
  day,
  days,
  activities,
  tournamentSessions,
}: {
  voyage: VoyageSummary;
  day: VoyageDaySummary;
  days: VoyageDaySummary[];
  activities: ActivitySummary[];
  tournamentSessions: Array<{
    id: string;
    tournamentId: string;
    tournamentName: string;
    tournamentStatus: string;
    label: string;
    startTime: string;
    endTime: string;
    location: string;
  }>;
}) {
  const router = useRouter();
  const [selectedDayId, setSelectedDayId] = useState(day.id);
  const selectedDay = days.find((item) => item.id === selectedDayId) ?? day;
  const options = activityTimeOptions(selectedDay);
  const [dialog, setDialog] = useState(false);
  const [editing, setEditing] = useState<ActivitySummary | null>(null);
  const [activityType, setActivityType] = useState<
    "competitive_doubles" | "competitive_singles" | "open_doubles"
  >("competitive_doubles");
  const [startTime, setStartTime] = useState(options[0] ?? "");
  const [endTime, setEndTime] = useState(options[1] ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [pendingDelete, setPendingDelete] =
    useState<ActivitySummary | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const endOptions = options.filter((time) => time > startTime);

  function retimeFor(
    targetOptions: string[],
    preferredStartTime?: string,
    preferredEndTime?: string,
  ) {
    const preferredStart = targetOptions.includes("09:00")
      ? "09:00"
      : targetOptions[0] ?? "";
    const nextStart =
      preferredStartTime && targetOptions.includes(preferredStartTime)
        ? preferredStartTime
        : preferredStart;
    const oneHourLater = targetOptions.find(
      (time) =>
        timeToMinutes(time) === (timeToMinutes(nextStart) ?? 0) + 60,
    );
    setStartTime(nextStart);
    setEndTime(
      preferredEndTime &&
        targetOptions.includes(preferredEndTime) &&
        preferredEndTime > nextStart
        ? preferredEndTime
        : (oneHourLater ?? targetOptions.find((time) => time > nextStart) ?? ""),
    );
  }

  function open(activity?: ActivitySummary) {
    setEditing(activity ?? null);
    setSelectedDayId(activity?.voyageDayId ?? day.id);
    setActivityType(activity?.activityType ?? "competitive_doubles");
    retimeFor(
      activityTimeOptions(
        days.find((item) => item.id === (activity?.voyageDayId ?? day.id)) ??
          day,
      ),
      activity?.startTime,
      activity?.endTime,
    );
    setError("");
    setDialog(true);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const response = await fetch(
      editing
        ? `/api/voyages/${voyage.id}/activities/${editing.id}`
        : `/api/voyages/${voyage.id}/activities`,
      {
        method: editing ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          Object.fromEntries(new FormData(event.currentTarget)),
        ),
      },
    );
    const result = (await response.json().catch(() => ({}))) as {
      error?: string;
    };
    if (!response.ok) {
      setError(result.error ?? "Unable to save this activity.");
      setSaving(false);
      return;
    }
    setDialog(false);
    setEditing(null);
    setSaving(false);
    router.refresh();
  }

  async function remove() {
    if (!pendingDelete) return;
    setDeleting(true);
    setDeleteError("");
    const response = await fetch(
      `/api/voyages/${voyage.id}/activities/${pendingDelete.id}`,
      { method: "DELETE" },
    );
    const result = (await response.json().catch(() => ({}))) as {
      error?: string;
    };
    if (!response.ok) {
      setDeleteError(result.error ?? "Unable to delete this activity.");
      setDeleting(false);
      return;
    }
    setPendingDelete(null);
    setDeleting(false);
    router.refresh();
  }

  return (
    <>
      <div className={styles.activityPanel}>
        <div className={styles.activityPanelHead}>
          <div>
            <small>DAY ACTIVITIES</small>
            <b>
              {activities.length + tournamentSessions.length}{" "}
              {activities.length + tournamentSessions.length === 1 ? "item" : "items"} scheduled
            </b>
          </div>
          {voyage.programmeStatus !== "completed" && (
              <Button variant="add" onClick={() => open()}>
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M10 4v12M4 10h12" />
              </svg>
              <span>Add activity</span>
            </Button>
          )}
        </div>
        {activities.length || tournamentSessions.length ? (
          <div className={styles.activityList}>
            {tournamentSessions.map((session) => (
              <div className={`${styles.activityRow} ${styles.tournamentSessionRow}`} key={`tournament-${session.tournamentId}-${session.id}`}>
                <div className={styles.activityTime}><b>{session.startTime}</b><span>— {session.endTime}</span></div>
                <div className={styles.activityIdentity}><small>TOURNAMENT SESSION</small><strong>{session.label}</strong><span>{session.tournamentName} · {session.location}</span></div>
                <span className={styles.activityState}>{session.tournamentStatus.replace("_", " ")}</span>
                <div className={styles.activityActions}><a href={`/tournaments/${session.tournamentId}`}>Manage <ArrowIcon size={17} /></a></div>
              </div>
            ))}
            {activities.map((activity) => {
              const manageable = [
                "published",
                "in_progress",
                "completed",
              ].includes(activity.status);
              return (
                <div className={styles.activityRow} key={activity.id}>
                  <div className={styles.activityTime}>
                    <b>{activity.startTime}</b>
                    <span>— {activity.endTime}</span>
                  </div>
                  <div className={styles.activityIdentity}>
                    <small>
                      {activity.competitionFormat === "tournament"
                        ? "TOURNAMENT"
                        : activity.activityType === "open_doubles"
                          ? "OPEN PLAY"
                          : "COMPETITIVE GAME"}
                    </small>
                    <strong>{activity.title}</strong>
                    <span>
                      {activity.location} · {activity.minimumPlayers}–
                      {activity.capacity} players
                    </span>
                  </div>
                  <span
                    className={`${styles.activityState} ${styles[activity.status]}`}
                  >
                    {activity.hasPendingChanges
                      ? "Pending publish"
                      : activity.status.replace("_", " ")}
                  </span>
                  <div className={styles.activityActions}>
                    {["draft", "scheduled", "published"].includes(
                      activity.status,
                    ) && (
                      <Button
                        variant="icon"
                        onClick={() => open(activity)}
                        aria-label={`Edit ${activity.title}`}
                        title="Edit activity"
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="m4 16-.8 4 4-.8L18.5 7.9l-3.2-3.2L4 16Zm9.7-9.7 3.2 3.2M4 16l3.2 3.2" />
                        </svg>
                      </Button>
                    )}
                    {["draft", "scheduled"].includes(activity.status) && (
                      <Button
                        variant="dangerIcon"
                        onClick={() => {
                          setDeleteError("");
                          setPendingDelete(activity);
                        }}
                        aria-label={`Delete ${activity.title}`}
                        title="Delete activity"
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5" />
                        </svg>
                      </Button>
                    )}
                    {manageable && (
                      <a
                        href={`/voyages/${voyage.id}/activities/${activity.id}`}
                        aria-label={`Manage ${activity.title}`}
                        title="Manage check-in, brackets and scoring"
                      >
                        Manage <ArrowIcon size={17} />
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className={styles.noActivities}>
            <span>No activities scheduled for this day.</span>
          </div>
        )}
      </div>

      {dialog &&
        createPortal(
        <div
          className={styles.backdrop}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDialog(false);
          }}
        >
          <section
            className={`${styles.dialog} ${styles.activityDialog}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="activity-dialog-title"
          >
            <div className={styles.dialogHead}>
              <div>
                <p>
                  DAY {String(selectedDay.sequenceNumber).padStart(2, "0")} ·{" "}
                  {selectedDay.location}
                </p>
                <h2 id="activity-dialog-title">
                  {editing ? "Edit activity" : "Add activity"}
                </h2>
              </div>
              <ModalCloseButton onClick={() => setDialog(false)} />
            </div>
            <form onSubmit={save}>
              <input type="hidden" name="skillLevel" value="All ranks" />
              <label className={styles.wide}>
                Voyage day
                <select
                  name="voyageDayId"
                  value={selectedDayId}
                  onChange={(event) => {
                    const nextDayId = event.target.value,
                      nextDay = days.find((item) => item.id === nextDayId);
                    setSelectedDayId(nextDayId);
                    if (nextDay)
                      retimeFor(activityTimeOptions(nextDay), startTime, endTime);
                  }}
                >
                  {days.map((item) => (
                    <option key={item.id} value={item.id}>
                      Day {String(item.sequenceNumber).padStart(2, "0")} ·{" "}
                      {displayDayDate(item.calendarDate)} · {item.location}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.wide}>
                Activity
                <select
                  name="activityType"
                  value={activityType}
                  onChange={(event) => {
                    const next = event.target.value as typeof activityType;
                    setActivityType(next);
                  }}
                >
                  <option value="competitive_doubles">
                    Competitive Play — Doubles
                  </option>
                  <option value="competitive_singles">
                    Competitive Play — Singles
                  </option>
                  <option value="open_doubles">Open Play — Doubles</option>
                </select>
              </label>
              <input type="hidden" name="competitionFormat" value="game" />
              <label>
                Start
                <QuarterHourSelect
                  name="startTime"
                  value={startTime}
                  options={options.slice(0, -1)}
                  onChange={(next) => {
                    setStartTime(next);
                    if (endTime <= next)
                      setEndTime(
                        options.find((time) => time > next) ?? "",
                      );
                  }}
                />
                <small>15-minute intervals</small>
              </label>
              <label>
                End
                <QuarterHourSelect
                  name="endTime"
                  value={endTime}
                  options={endOptions}
                  onChange={setEndTime}
                  disabled={!endOptions.length}
                />
                <small>Must be after the start time</small>
              </label>
              <label>
                Minimum players
                <input
                  key={`${editing?.id ?? "new"}-${activityType}-minimum`}
                  name="minimumPlayers"
                  type="number"
                  min={capacityFor(activityType)}
                  max={capacityFor(activityType)}
                  defaultValue={Math.min(
                    Math.max(
                      editing?.minimumPlayers ?? capacityFor(activityType),
                      capacityFor(activityType),
                    ),
                    capacityFor(activityType),
                  )}
                  required
                />
                <small>
                  Fixed to the players required for one match
                </small>
              </label>
              <label>
                Maximum players
                <input
                  key={`${editing?.id ?? "new"}-${activityType}-capacity`}
                  name="capacity"
                  type="number"
                  min={capacityFor(activityType)}
                  max="100"
                  defaultValue={capacityFor(activityType)}
                  readOnly
                  required
                />
                <small>
                  Fixed by the selected play format
                </small>
              </label>
              <label className={styles.wide}>
                Location
                <input
                  name="location"
                  defaultValue={editing?.location ?? "The Bow Club"}
                  required
                />
              </label>
              <label className={styles.wide}>
                Description
                <textarea
                  name="description"
                  rows={3}
                  defaultValue={editing?.description ?? ""}
                  placeholder="Guest-facing or operational details"
                />
              </label>
              {error && (
                <div className={styles.formError} role="alert">
                  {error}
                </div>
              )}
              <div className={styles.actions}>
                <Button variant="secondary" onClick={() => setDialog(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit" disabled={saving}>
                  {saving
                    ? "Saving…"
                    : editing
                      ? "Save changes"
                      : "Schedule activity"}
                </Button>
              </div>
            </form>
          </section>
        </div>,
          document.body,
        )}

      <ConfirmationModal
        open={Boolean(pendingDelete)}
        eyebrow="DELETE ACTIVITY"
        title="Delete this activity?"
        description={`${pendingDelete?.title ?? "This activity"} will be removed from day ${day.sequenceNumber}.`}
        confirmLabel="Delete activity"
        destructive
        loading={deleting}
        error={deleteError}
        onCancel={() => !deleting && setPendingDelete(null)}
        onConfirm={remove}
      />
    </>
  );
}
