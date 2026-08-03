"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import ArrowIcon from "../../../../components/ArrowIcon";
import ConfirmationModal from "../../../../components/ConfirmationModal";
import SignOutButton from "../../../../components/SignOutButton";
import AdminNav from "../../../../components/AdminNav";
import QuarterHourSelect from "../../../../components/QuarterHourSelect";
import Button from "../../../../components/Button";
import ModalCloseButton from "../../../../components/ModalCloseButton";
import type { AdminSession } from "../../../../lib/session";
import type {
  ActivitySummary,
  VoyageDaySummary,
  VoyageSummary,
} from "../../../../lib/voyages";
import {
  activityTimeOptions,
  timeToMinutes,
} from "../../../../lib/activity-times";
import shell from "../voyage-detail.module.css";
import styles from "./programme.module.css";

const titleFor = (type: string) =>
  type === "competitive_singles"
    ? "Competitive Play - Singles"
    : type === "competitive_doubles"
      ? "Competitive Play - Doubles"
      : "Open Play - Doubles";
const dayLabel = (date: string) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "2-digit",
    month: "long",
  });
const localToday = () => {
  const value = new Date();
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
};
const playerCapacity = (activityType: string) =>
  activityType === "competitive_singles" ? 2 : 4;

async function responseResult(response: Response) {
  const text = await response.text();
  if (!text) return {} as { error?: string };
  try {
    return JSON.parse(text) as { error?: string };
  } catch {
    return {
      error: response.ok
        ? undefined
        : `The server returned an invalid response (${response.status}).`,
    };
  }
}

type PendingAction =
  | { kind: "publish" }
  | { kind: "start"; activity: ActivitySummary }
  | { kind: "cancel"; activity: ActivitySummary };

export default function ProgrammeView({
  session,
  voyage,
  days,
  initialActivities,
}: {
  session: AdminSession;
  voyage: VoyageSummary;
  days: VoyageDaySummary[];
  initialActivities: ActivitySummary[];
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState(false),
    [editing, setEditing] = useState<ActivitySummary | null>(null),
    [selectedDayId, setSelectedDayId] = useState(days[0]?.id ?? ""),
    [selectedStartTime, setSelectedStartTime] = useState("09:00"),
    [selectedEndTime, setSelectedEndTime] = useState("10:00"),
    [selectedActivityType, setSelectedActivityType] = useState<
      "competitive_doubles" | "open_doubles"
      | "competitive_singles"
    >("competitive_doubles"),
    [selectedCompetitionFormat, setSelectedCompetitionFormat] = useState<
      "game" | "tournament"
    >("game");
  const [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  const [programmeBusy, setProgrammeBusy] = useState(false),
    [programmeError, setProgrammeError] = useState("");
  const [movingDayId, setMovingDayId] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(
    null,
  );
  const [pendingDelete, setPendingDelete] = useState<ActivitySummary | null>(
      null,
    ),
    [deleting, setDeleting] = useState(false),
    [deleteError, setDeleteError] = useState("");
  function open(activity?: ActivitySummary, dayId?: string) {
    const nextDayId = activity?.voyageDayId ?? dayId ?? days[0]?.id ?? "",
      nextDay = days.find((day) => day.id === nextDayId) ?? days[0],
      options = nextDay ? activityTimeOptions(nextDay) : [],
      preferredStart = options.includes("09:00") ? "09:00" : options[0] ?? "",
      nextStart =
        activity?.startTime && options.includes(activity.startTime)
          ? activity.startTime
          : preferredStart,
      oneHourLater = options.find(
        (time) => timeToMinutes(time) === (timeToMinutes(nextStart) ?? 0) + 60,
      ),
      nextEnd =
        activity?.endTime &&
        options.includes(activity.endTime) &&
        activity.endTime > nextStart
          ? activity.endTime
          : (oneHourLater ?? options.find((time) => time > nextStart) ?? "");
    setEditing(activity ?? null);
    setSelectedDayId(nextDayId);
    setSelectedStartTime(nextStart);
    setSelectedEndTime(nextEnd);
    setSelectedActivityType(activity?.activityType ?? "competitive_doubles");
    setSelectedCompetitionFormat("game");
    setError("");
    setDialog(true);
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const data = Object.fromEntries(new FormData(event.currentTarget));
    const response = await fetch(
      editing
        ? `/api/voyages/${voyage.id}/activities/${editing.id}`
        : `/api/voyages/${voyage.id}/activities`,
      {
        method: editing ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(data),
      },
    );
    const result = await responseResult(response);
    if (!response.ok) {
      setError(result.error ?? "Unable to save activity.");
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
    const result = await responseResult(response);
    if (!response.ok) {
      setDeleteError(result.error ?? "Unable to delete activity.");
      setDeleting(false);
      return;
    }
    setPendingDelete(null);
    setDeleting(false);
    router.refresh();
  }
  async function changeProgramme(action: "publish" | "complete") {
    setProgrammeBusy(true);
    setProgrammeError("");
    const response = await fetch(`/api/voyages/${voyage.id}/programme`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const result = await responseResult(response);
    if (!response.ok) {
      setProgrammeError(result.error ?? "Unable to update the scheduler.");
      setProgrammeBusy(false);
      return false;
    }
    setProgrammeBusy(false);
    router.refresh();
    return true;
  }
  async function changeActivity(
    activity: ActivitySummary,
    status: "in_progress" | "completed" | "cancelled",
  ) {
    setProgrammeError("");
    const response = await fetch(
      `/api/voyages/${voyage.id}/activities/${activity.id}/status`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status }),
      },
    );
    const result = await responseResult(response);
    if (!response.ok) {
      setProgrammeError(result.error ?? "Unable to update the activity.");
      return false;
    }
    router.refresh();
    return true;
  }
  async function moveDayToToday(day: VoyageDaySummary) {
    setMovingDayId(day.id);
    setProgrammeError("");
    const response = await fetch(`/api/voyages/${voyage.id}/days/${day.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        calendarDate: localToday(),
        dayType: day.dayType,
        location: day.location,
        arrivalTime: day.arrivalTime ?? "",
        departureTime: day.departureTime ?? "",
        timezoneOffset: String(day.timezoneOffset),
      }),
    });
    const result = await responseResult(response);
    if (!response.ok) {
      setProgrammeError(result.error ?? "Unable to move this day to today.");
      setMovingDayId(null);
      return;
    }
    setMovingDayId(null);
    router.refresh();
  }
  async function confirmAction() {
    if (!pendingAction) return;
    let succeeded: boolean;
    if (pendingAction.kind === "publish") {
      succeeded = await changeProgramme("publish");
    } else {
      succeeded = await changeActivity(
        pendingAction.activity,
        pendingAction.kind === "start" ? "in_progress" : "cancelled",
      );
    }
    if (succeeded) setPendingAction(null);
  }
  const selectedDay =
      days.find((day) => day.id === selectedDayId) ?? days[0],
    timeOptions = selectedDay ? activityTimeOptions(selectedDay) : [];
  const endTimeOptions = timeOptions.filter(
    (time) => time > selectedStartTime,
  );
  const hasPendingChanges = initialActivities.some(
    (activity) =>
      activity.status === "draft" ||
      activity.status === "scheduled" ||
      activity.hasPendingChanges,
  );
  return (
    <div className={shell.app}>
      <aside>
        <div className={shell.logo}>
          <img
            src="/brand/rcyc-primary-reverse.png"
            alt="The Ritz-Carlton Yacht Collection"
          />
        </div>
        <div className={shell.product}>
          <span>ONBOARD OPERATIONS</span>
          <strong>Pickleball</strong>
        </div>
        <AdminNav active="programme" activeClassName={shell.active} />
        <div className={shell.user}>
          <span>
            {session.displayName
              .split(" ")
              .map((part) => part[0])
              .join("")
              .slice(0, 2)}
          </span>
          <div>
            <b>{session.displayName}</b>
            <small>
              {session.role === "fleet_admin"
                ? "Fleet administrator"
                : "Yacht administrator"}
            </small>
          </div>
          <SignOutButton />
        </div>
      </aside>
      <div className={shell.workspace}>
        <header>
          <a href={`/voyages/${voyage.id}`}>
            <ArrowIcon direction="back" /> Voyage itinerary
          </a>
          <div>
            <small>{voyage.yachtName}</small>
            <b>{voyage.voyageNumber}</b>
          </div>
        </header>
        <main className={styles.main}>
          <section className={styles.hero}>
            <div>
              <p>
                {voyage.originPort} to {voyage.destinationPort}
              </p>
              <h1>
                Voyage <i>scheduler</i>
              </h1>
              <span>
                Schedule pickleball activities across each playable day.
              </span>
            </div>
            <div className={styles.heroActions}>
              <span
                className={`${styles.programmeStatus} ${styles[voyage.programmeStatus]}`}
              >
                {voyage.programmeStatus}
              </span>
              {voyage.programmeStatus === "draft" && (
                <button
                  disabled={programmeBusy}
                  onClick={() => setPendingAction({ kind: "publish" })}
                >
                  Publish scheduler
                </button>
              )}
              {voyage.programmeStatus === "published" && (
                <>
                  {hasPendingChanges && (
                    <button
                      disabled={programmeBusy}
                      onClick={() => setPendingAction({ kind: "publish" })}
                    >
                      Publish changes
                    </button>
                  )}
                  <button
                    disabled={programmeBusy}
                    onClick={() => changeProgramme("complete")}
                  >
                    Complete scheduler
                  </button>
                </>
              )}
            </div>
          </section>
          {programmeError && (
            <div className={styles.programmeError} role="alert">
              {programmeError}
            </div>
          )}
          <section className={styles.schedule}>
            {days.map((day) => {
              const activities = initialActivities.filter(
                (activity) => activity.voyageDayId === day.id,
              );
              return (
                <article className={styles.day} key={day.id}>
                  <div className={styles.dayHead}>
                    <div>
                      <small>
                        DAY {String(day.sequenceNumber).padStart(2, "0")} ·{" "}
                        {day.dayType === "sea" ? "SEA DAY" : "PORT DAY"}
                      </small>
                      <h2>{dayLabel(day.calendarDate)}</h2>
                      <p>{day.location}</p>
                    </div>
                    {voyage.programmeStatus !== "completed" && (
                      <Button variant="add"
                        onClick={() => open(undefined, day.id)}
                      >
                        <svg viewBox="0 0 20 20" aria-hidden="true">
                          <path d="M10 4v12M4 10h12" />
                        </svg>
                        Add activity
                      </Button>
                    )}
                  </div>
                  {activities.length ? (
                    <div className={styles.activities}>
                      {activities.map((activity) => (
                        <div
                          className={`${styles.activity} ${
                            activity.competitionFormat === "tournament"
                              ? styles.tournamentActivity
                              : ""
                          }`}
                          key={activity.id}
                        >
                          <div className={styles.time}>
                            <strong>{activity.startTime}</strong>
                            <span>to {activity.endTime}</span>
                          </div>
                          <div className={styles.activityName}>
                            <small>
                              {activity.activityType.startsWith("competitive_")
                                ? activity.activityType === "competitive_singles"
                                  ? "COMPETITIVE SINGLES"
                                  : "COMPETITIVE DOUBLES"
                                : "OPEN PLAY"}
                              {activity.competitionFormat === "tournament"
                                ? " · TOURNAMENT"
                                : ""}
                            </small>
                            <h3>{activity.title}</h3>
                            <p>
                              {activity.location} · {activity.skillLevel}
                            </p>
                            <span className={styles.activityStatus}>
                              {activity.status === "scheduled" &&
                              voyage.programmeStatus === "published"
                                ? "pending publish"
                                : activity.status.replace("_", " ")}
                            </span>
                          </div>
                          <div className={styles.capacity}>
                            <small>CAPACITY</small>
                            <strong>
                              {activity.minimumPlayers}–{activity.capacity}
                            </strong>
                            <span>players</span>
                          </div>
                          <div className={styles.rowActions}>
                            {activity.status === "published" &&
                              activity.calendarDate === localToday() &&
                              !activity.hasPendingChanges && (
                              <button
                                onClick={() =>
                                  setPendingAction({ kind: "start", activity })
                                }
                              >
                                Start
                              </button>
                            )}
                            {activity.status === "published" &&
                              activity.calendarDate !== localToday() && (
                                <button
                                  disabled={movingDayId === day.id}
                                  onClick={() => moveDayToToday(day)}
                                >
                                  {movingDayId === day.id
                                    ? "Moving…"
                                    : "Move to today"}
                                </button>
                              )}
                            {activity.status === "in_progress" && (
                              <button
                                onClick={() =>
                                  changeActivity(activity, "completed")
                                }
                              >
                                Complete
                              </button>
                            )}
                            {["draft", "scheduled", "published"].includes(
                              activity.status,
                            ) && (
                              <button onClick={() => open(activity)}>
                                Edit
                              </button>
                            )}
                            {["draft", "scheduled"].includes(
                              activity.status,
                            ) && (
                              <button
                                onClick={() => {
                                  setDeleteError("");
                                  setPendingDelete(activity);
                                }}
                              >
                                Delete
                              </button>
                            )}
                            {activity.status === "published" && (
                              <button
                                onClick={() =>
                                  setPendingAction({ kind: "cancel", activity })
                                }
                              >
                                Cancel
                              </button>
                            )}
                            {activity.hasPendingChanges && (
                              <span className={styles.pendingChange}>
                                PENDING CHANGES
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className={styles.empty}>
                      <span>No activities scheduled</span>
                      {voyage.programmeStatus !== "completed" && (
                        <Button
                          variant="add"
                          onClick={() => open(undefined, day.id)}
                        >
                          <svg viewBox="0 0 20 20" aria-hidden="true">
                            <path d="M10 4v12M4 10h12" />
                          </svg>
                          Add activity
                        </Button>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </section>
        </main>
      </div>
      {dialog && (
        <div
          className={styles.backdrop}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDialog(false);
          }}
        >
          <section
            key={editing?.id ?? "new"}
            className={styles.dialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="activity-title"
          >
            <div className={styles.dialogHead}>
              <div>
                <p>SCHEDULER ACTIVITY</p>
                <h2 id="activity-title">
                  {editing ? "Edit activity" : "New activity"}
                </h2>
              </div>
              <ModalCloseButton onClick={() => setDialog(false)} />
            </div>
            <form onSubmit={save}>
              <label className={styles.wide}>
                Activity
                <select
                  name="activityType"
                  value={selectedActivityType}
                  onChange={(event) => {
                    const next = event.target.value as
                        | "competitive_doubles"
                        | "competitive_singles"
                        | "open_doubles";
                    setSelectedActivityType(next);
                    if (next === "open_doubles")
                      setSelectedCompetitionFormat("game");
                  }}
                  required
                >
                  <option value="competitive_doubles">
                    Competitive Play - Doubles
                  </option>
                  <option value="competitive_singles">
                    Competitive Play - Singles
                  </option>
                  <option value="open_doubles">Open Play - Doubles</option>
                </select>
              </label>
              <input type="hidden" name="competitionFormat" value="game" />
              <label className={styles.wide}>
                Voyage day
                <select
                  name="voyageDayId"
                  value={selectedDayId}
                  onChange={(event) => {
                    const nextDayId = event.target.value,
                      nextDay = days.find((day) => day.id === nextDayId),
                      options = nextDay ? activityTimeOptions(nextDay) : [];
                    setSelectedDayId(nextDayId);
                    setSelectedStartTime(options[0] ?? "");
                    setSelectedEndTime(options[1] ?? "");
                  }}
                  required
                >
                  {days.map((day) => (
                    <option value={day.id} key={day.id}>
                      Day {day.sequenceNumber} · {dayLabel(day.calendarDate)} ·{" "}
                      {day.location}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Start time
                <QuarterHourSelect
                  name="startTime"
                  value={selectedStartTime}
                  options={timeOptions.slice(0, -1)}
                  onChange={(nextStart) => {
                    setSelectedStartTime(nextStart);
                    if (selectedEndTime <= nextStart)
                      setSelectedEndTime(
                        timeOptions.find((time) => time > nextStart) ?? "",
                      );
                  }}
                />
              </label>
              <label>
                End time
                <QuarterHourSelect
                  name="endTime"
                  value={selectedEndTime}
                  options={endTimeOptions}
                  onChange={setSelectedEndTime}
                  disabled={!endTimeOptions.length}
                />
              </label>
              <label>
                Minimum players
                <input
                  key={`${editing?.id ?? "new"}-${selectedActivityType}-${selectedCompetitionFormat}-minimum`}
                  name="minimumPlayers"
                  type="number"
                  max={
                    selectedCompetitionFormat === "tournament"
                      ? 100
                      : playerCapacity(selectedActivityType)
                  }
                  min={playerCapacity(selectedActivityType)}
                  defaultValue={
                    selectedCompetitionFormat === "tournament" &&
                    editing?.competitionFormat === "tournament"
                      ? Math.max(
                          editing.minimumPlayers,
                          playerCapacity(selectedActivityType),
                        )
                      : playerCapacity(selectedActivityType)
                  }
                  readOnly={selectedCompetitionFormat !== "tournament"}
                  required
                />
                <small>Required to form a complete match</small>
              </label>
              <label>
                Maximum players
                <input
                  key={`${editing?.id ?? "new"}-${selectedActivityType}-${selectedCompetitionFormat}-capacity`}
                  name="capacity"
                  type="number"
                  min={playerCapacity(selectedActivityType)}
                  max="100"
                  defaultValue={
                    selectedCompetitionFormat === "tournament"
                      ? editing?.competitionFormat === "tournament"
                        ? editing.capacity
                        : 16
                      : playerCapacity(selectedActivityType)
                  }
                  readOnly={selectedCompetitionFormat !== "tournament"}
                  aria-describedby="capacity-help"
                  required
                />
                <small id="capacity-help">
                  {selectedCompetitionFormat === "tournament"
                    ? "Tournament registration limit"
                    : `Fixed for ${selectedActivityType === "competitive_singles" ? "singles" : "doubles"}`}
                </small>
              </label>
              <label className={styles.wide}>
                Location
                <input
                  name="location"
                  defaultValue={editing?.location ?? "The Bow Club"}
                  placeholder="The Bow Club"
                  required
                />
              </label>
              <input name="skillLevel" type="hidden" value="All ranks" />
              <label className={styles.wide}>
                Description
                <textarea
                  name="description"
                  defaultValue={editing?.description ?? ""}
                  rows={3}
                  placeholder="Add operational or guest-facing details"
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
        </div>
      )}
      <ConfirmationModal
        open={Boolean(pendingDelete)}
        eyebrow="DELETE ACTIVITY"
        title="Delete this activity?"
        description={`${pendingDelete?.title ?? "This activity"} will be permanently removed from the scheduler.`}
        confirmLabel="Delete activity"
        destructive
        loading={deleting}
        error={deleteError}
        onCancel={() => !deleting && setPendingDelete(null)}
        onConfirm={remove}
      />
      <ConfirmationModal
        open={Boolean(pendingAction)}
        eyebrow={
          pendingAction?.kind === "publish"
            ? voyage.programmeStatus === "published"
              ? "PUBLISH CHANGES"
              : "PUBLISH SCHEDULER"
              : pendingAction?.kind === "start"
                ? "START ACTIVITY"
                : "CANCEL ACTIVITY"
        }
        title={
          pendingAction?.kind === "publish"
            ? voyage.programmeStatus === "published"
              ? "Publish these changes?"
              : "Publish this scheduler?"
              : pendingAction?.kind === "start"
                ? "Start this activity?"
                : "Cancel this activity?"
        }
        description={
          pendingAction?.kind === "publish"
            ? voyage.programmeStatus === "published"
              ? "New activities and edited details will become visible to guests. The current scheduler stays live until you confirm."
              : "The scheduler and all scheduled activities will become visible to guests."
              : pendingAction?.kind === "start"
                ? `${pendingAction.activity.title} will be marked as in progress. Once started, it can no longer be cancelled.`
                : pendingAction?.kind === "cancel"
                  ? `${pendingAction.activity.title} will be cancelled and cannot be restarted.`
                  : ""
        }
        confirmLabel={
          pendingAction?.kind === "publish"
            ? voyage.programmeStatus === "published"
              ? "Publish changes"
              : "Publish scheduler"
              : pendingAction?.kind === "start"
                ? "Start activity"
                : "Cancel activity"
        }
        destructive={pendingAction?.kind === "cancel"}
        loading={programmeBusy}
        error={programmeError}
        onCancel={() => {
          if (!programmeBusy) {
            setPendingAction(null);
            setProgrammeError("");
          }
        }}
        onConfirm={confirmAction}
      />
    </div>
  );
}
