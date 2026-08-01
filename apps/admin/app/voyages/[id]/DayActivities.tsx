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
import styles from "./voyage-detail.module.css";

const capacityFor = (type: string) =>
  type === "competitive_singles" ? 2 : 4;

export default function DayActivities({
  voyage,
  day,
  activities,
}: {
  voyage: VoyageSummary;
  day: VoyageDaySummary;
  activities: ActivitySummary[];
}) {
  const router = useRouter();
  const options = activityTimeOptions(day);
  const [dialog, setDialog] = useState(false);
  const [editing, setEditing] = useState<ActivitySummary | null>(null);
  const [activityType, setActivityType] = useState<
    "competitive_doubles" | "competitive_singles" | "open_doubles"
  >("competitive_doubles");
  const [competitionFormat, setCompetitionFormat] = useState<
    "game" | "tournament"
  >("game");
  const [startTime, setStartTime] = useState(options[0] ?? "");
  const [endTime, setEndTime] = useState(options[1] ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [pendingDelete, setPendingDelete] =
    useState<ActivitySummary | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const endOptions = options.filter((time) => time > startTime);

  function open(activity?: ActivitySummary) {
    const preferredStart = options.includes("09:00")
      ? "09:00"
      : options[0] ?? "";
    const nextStart =
      activity?.startTime && options.includes(activity.startTime)
        ? activity.startTime
        : preferredStart;
    const oneHourLater = options.find(
      (time) =>
        timeToMinutes(time) === (timeToMinutes(nextStart) ?? 0) + 60,
    );
    setEditing(activity ?? null);
    setActivityType(activity?.activityType ?? "competitive_doubles");
    setCompetitionFormat(activity?.competitionFormat ?? "game");
    setStartTime(nextStart);
    setEndTime(
      activity?.endTime &&
        options.includes(activity.endTime) &&
        activity.endTime > nextStart
        ? activity.endTime
        : (oneHourLater ?? options.find((time) => time > nextStart) ?? ""),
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
              {activities.length}{" "}
              {activities.length === 1 ? "activity" : "activities"} scheduled
            </b>
          </div>
          {voyage.programmeStatus !== "completed" && (
            <button onClick={() => open()}>+ Add activity</button>
          )}
        </div>
        {activities.length ? (
          <div className={styles.activityList}>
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
                      <button onClick={() => open(activity)}>Edit</button>
                    )}
                    {["draft", "scheduled"].includes(activity.status) && (
                      <button
                        className={styles.activityDelete}
                        onClick={() => {
                          setDeleteError("");
                          setPendingDelete(activity);
                        }}
                      >
                        Delete
                      </button>
                    )}
                    {manageable && (
                      <a
                        href={`/activities/${activity.id}`}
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
                  DAY {String(day.sequenceNumber).padStart(2, "0")} ·{" "}
                  {day.location}
                </p>
                <h2 id="activity-dialog-title">
                  {editing ? "Edit activity" : "Add activity"}
                </h2>
              </div>
              <button onClick={() => setDialog(false)} aria-label="Close">
                ×
              </button>
            </div>
            <form onSubmit={save}>
              <input type="hidden" name="voyageDayId" value={day.id} />
              <input type="hidden" name="skillLevel" value="All ranks" />
              <label className={styles.wide}>
                Activity
                <select
                  name="activityType"
                  value={activityType}
                  onChange={(event) => {
                    const next = event.target.value as typeof activityType;
                    setActivityType(next);
                    if (next === "open_doubles") setCompetitionFormat("game");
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
              {activityType.startsWith("competitive_") && (
                <label className={styles.wide}>
                  Format
                  <select
                    name="competitionFormat"
                    value={competitionFormat}
                    onChange={(event) =>
                      setCompetitionFormat(
                        event.target.value as "game" | "tournament",
                      )
                    }
                  >
                    <option value="game">Single game</option>
                    <option value="tournament">Tournament bracket</option>
                  </select>
                </label>
              )}
              <label>
                Start
                <input
                  name="startTime"
                  type="time"
                  step="900"
                  min={options[0]}
                  max={options.at(-2)}
                  value={startTime}
                  onChange={(event) => {
                    const next = event.target.value;
                    setStartTime(next);
                    if (endTime <= next)
                      setEndTime(
                        options.find((time) => time > next) ?? "",
                      );
                  }}
                  required
                />
              </label>
              <label>
                End
                <input
                  name="endTime"
                  type="time"
                  step="900"
                  min={endOptions[0]}
                  max={options.at(-1)}
                  value={endTime}
                  onChange={(event) => setEndTime(event.target.value)}
                  required
                />
              </label>
              <label>
                Minimum players
                <input
                  key={`${editing?.id ?? "new"}-${activityType}-${competitionFormat}-minimum`}
                  name="minimumPlayers"
                  type="number"
                  min="1"
                  max={
                    competitionFormat === "tournament"
                      ? 100
                      : capacityFor(activityType)
                  }
                  defaultValue={Math.min(
                    editing?.minimumPlayers ?? 1,
                    competitionFormat === "tournament"
                      ? 100
                      : capacityFor(activityType),
                  )}
                  required
                />
              </label>
              <label>
                Maximum players
                <input
                  key={`${editing?.id ?? "new"}-${activityType}-${competitionFormat}-capacity`}
                  name="capacity"
                  type="number"
                  min={capacityFor(activityType)}
                  max="100"
                  defaultValue={
                    competitionFormat === "tournament"
                      ? editing?.competitionFormat === "tournament"
                        ? editing.capacity
                        : 16
                      : capacityFor(activityType)
                  }
                  readOnly={competitionFormat !== "tournament"}
                  required
                />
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
                <button type="button" onClick={() => setDialog(false)}>
                  Cancel
                </button>
                <button disabled={saving}>
                  {saving
                    ? "Saving…"
                    : editing
                      ? "Save changes"
                      : "Schedule activity"}
                </button>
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
