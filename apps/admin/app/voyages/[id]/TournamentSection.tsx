"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import Button from "../../../components/Button";
import ConfirmationModal from "../../../components/ConfirmationModal";
import ModalCloseButton from "../../../components/ModalCloseButton";
import QuarterHourSelect from "../../../components/QuarterHourSelect";
import {
  activityTimeOptions,
  timeToMinutes,
} from "../../../lib/activity-times";
import {
  eliminationStages,
  endTimeForMatches,
  MATCH_MINUTES,
  tournamentMatchCount,
} from "../../../lib/tournament-schedule";
import type { TournamentSummary } from "../../../lib/tournaments";
import type { VoyageDaySummary, VoyageSummary } from "../../../lib/voyages";
import styles from "./tournaments.module.css";

type SessionDraft = {
  id?: string;
  voyageDayId: string;
  startTime: string;
  endTime: string;
  stageId: string;
  matchCount: number;
  label: string;
  location: string;
};

function playersNeededToClose(tournament: TournamentSummary) {
  const nextCompleteRoster = Math.max(
    tournament.teamSize * 2,
    Math.ceil((tournament.registered + 1) / tournament.teamSize) *
      tournament.teamSize,
  );
  return nextCompleteRoster - tournament.registered;
}

function hasCompleteRoster(tournament: TournamentSummary) {
  return (
    tournament.registered >= tournament.teamSize * 2 &&
    tournament.registered % tournament.teamSize === 0
  );
}
const emptySession = (
  day: VoyageDaySummary | undefined,
  stageId: string,
  matchCount: number,
  preferredStart?: string,
): SessionDraft => {
  const options = day ? activityTimeOptions(day) : [];
  const startTime =
    preferredStart && options.includes(preferredStart)
      ? preferredStart
      : options.includes("09:00")
        ? "09:00"
        : (options[0] ?? "");
  return {
    voyageDayId: day?.id ?? "",
    startTime,
    endTime: endTimeForMatches(startTime, matchCount),
    stageId,
    matchCount,
    label: "",
    location: "The Bowl Club",
  };
};

export default function TournamentSection({
  voyage,
  days,
  tournaments,
}: {
  voyage: VoyageSummary;
  days: VoyageDaySummary[];
  tournaments: TournamentSummary[];
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState(false);
  const [editing, setEditing] = useState<TournamentSummary | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [activityType, setActivityType] = useState<
    "competitive_singles" | "competitive_doubles"
  >("competitive_doubles");
  const [capacity, setCapacity] = useState(16);
  const [seedingMethod, setSeedingMethod] = useState<"rating" | "random">(
    "rating",
  );
  const [sessions, setSessions] = useState<SessionDraft[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [pendingDelete, setPendingDelete] = useState<TournamentSummary | null>(
    null,
  );

  function openCreate() {
    setEditing(null);
    setName("");
    setDescription("");
    setActivityType("competitive_doubles");
    setCapacity(16);
    setSeedingMethod("rating");
    setSessions([]);
    setError("");
    setDialog(true);
  }
  function openEdit(tournament: TournamentSummary) {
    const stages = eliminationStages(
      tournament.activityType === "competitive_singles"
        ? tournament.capacity
        : Math.floor(tournament.capacity / 2),
    );
    setEditing(tournament);
    setName(tournament.name);
    setDescription(tournament.description);
    setActivityType(tournament.activityType);
    setCapacity(tournament.capacity);
    setSeedingMethod(tournament.seedingMethod);
    setSessions(
      tournament.sessions.map((session) => {
        const stage =
          stages.find(
            (item) =>
              item.id === session.stageId ||
              session.label.toLowerCase().includes(item.label.toLowerCase()),
          ) ?? stages[0];
        const matchCount =
          session.matchCount ??
          Math.max(
            1,
            Math.floor(
              ((timeToMinutes(session.endTime) ?? 0) -
                (timeToMinutes(session.startTime) ?? 0)) /
                MATCH_MINUTES,
            ),
          );
        return { ...session, stageId: stage?.id ?? "stage_1", matchCount };
      }),
    );
    setError("");
    setDialog(true);
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy("save");
    setError("");
    const url = editing
      ? `/api/voyages/${voyage.id}/tournaments/${editing.id}`
      : `/api/voyages/${voyage.id}/tournaments`;
    const response = await fetch(url, {
      method: editing ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        description,
        activityType,
        capacity,
        seedingMethod,
        sessions,
      }),
    });
    const result = await response.json().catch(() => ({}));
    setBusy("");
    if (!response.ok)
      return setError(result.error ?? "Tournament could not be saved.");
    setDialog(false);
    router.refresh();
  }
  async function action(
    tournament: TournamentSummary,
    actionName:
      | "publish"
      | "close_registration"
      | "reopen_registration"
      | "bracket"
      | "delete",
  ) {
    setBusy(`${tournament.id}:${actionName}`);
    setError("");
    const base = `/api/voyages/${voyage.id}/tournaments/${tournament.id}`;
    const response = await fetch(
      actionName === "bracket" ? `${base}/bracket` : base,
      actionName === "delete"
        ? { method: "DELETE" }
        : {
            method: actionName === "bracket" ? "POST" : "PATCH",
            headers: { "Content-Type": "application/json" },
            body:
              actionName === "bracket"
                ? undefined
                : JSON.stringify({ action: actionName }),
          },
    );
    const result = await response.json().catch(() => ({}));
    setBusy("");
    if (!response.ok) {
      setError(result.error ?? "Tournament could not be updated.");
      return false;
    }
    router.refresh();
    return true;
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    const deleted = await action(pendingDelete, "delete");
    if (deleted) setPendingDelete(null);
  }
  function updateSession(index: number, changes: Partial<SessionDraft>) {
    setSessions((current) =>
      current.map((session, position) =>
        position === index ? { ...session, ...changes } : session,
      ),
    );
  }
  function changeSessionDay(index: number, voyageDayId: string) {
    setSessions((current) => {
      const updated = [...current];
      const existing = updated[index]!;
      updated[index] = {
        ...existing,
        ...emptySession(
          days.find((day) => day.id === voyageDayId),
          existing.stageId,
          existing.matchCount,
        ),
      };
      for (let position = index + 1; position < updated.length; position++) {
        const previous = updated[position - 1]!,
          session = updated[position]!;
        const previousDay = days.find((day) => day.id === previous.voyageDayId);
        const sessionDay = days.find((day) => day.id === session.voyageDayId);
        if (!previousDay || !sessionDay) continue;
        if (sessionDay.calendarDate < previousDay.calendarDate) {
          updated[position] = {
            ...session,
            ...emptySession(
              previousDay,
              session.stageId,
              session.matchCount,
              previous.endTime,
            ),
          };
        } else if (
          sessionDay.id === previousDay.id &&
          session.startTime < previous.endTime
        ) {
          updated[position] = {
            ...session,
            startTime: previous.endTime,
            endTime: endTimeForMatches(previous.endTime, session.matchCount),
          };
        }
      }
      return updated;
    });
  }
  const teamCount =
    activityType === "competitive_singles"
      ? capacity
      : Math.floor(capacity / 2);
  const requiredMatches = tournamentMatchCount(activityType, capacity);
  const stages = eliminationStages(teamCount);
  const scheduledFor = (stageId: string, excludingIndex = -1) =>
    sessions.reduce(
      (total, session, index) =>
        total +
        (index !== excludingIndex && session.stageId === stageId
          ? session.matchCount
          : 0),
      0,
    );
  const scheduledMatches = sessions.reduce(
    (total, session) => total + session.matchCount,
    0,
  );
  const scheduleComplete =
    stages.length > 0 &&
    stages.every((stage) => scheduledFor(stage.id) === stage.matches);
  const sessionsValid = sessions.every((session) => {
    const day = days.find((item) => item.id === session.voyageDayId);
    return day && activityTimeOptions(day).includes(session.endTime);
  });
  function addSession() {
    const stage = stages.find((item) => scheduledFor(item.id) < item.matches);
    if (!stage) return;
    const remaining = stage.matches - scheduledFor(stage.id);
    const previous = sessions.at(-1);
    const day =
      days.find((item) => item.id === previous?.voyageDayId) ?? days[0];
    const preferredStart =
      previous && previous.voyageDayId === day?.id
        ? previous.endTime
        : undefined;
    setSessions((current) => [
      ...current,
      emptySession(day, stage.id, remaining, preferredStart),
    ]);
  }
  function changeMatchCount(index: number, matchCount: number) {
    const session = sessions[index]!;
    updateSession(index, {
      matchCount,
      endTime: endTimeForMatches(session.startTime, matchCount),
    });
  }
  function changeStart(index: number, startTime: string) {
    setSessions((current) => {
      const updated = [...current];
      const session = updated[index]!;
      updated[index] = {
        ...session,
        startTime,
        endTime: endTimeForMatches(startTime, session.matchCount),
      };
      for (let position = index + 1; position < updated.length; position++) {
        const previous = updated[position - 1]!,
          next = updated[position]!;
        if (
          next.voyageDayId !== previous.voyageDayId ||
          next.startTime >= previous.endTime
        )
          break;
        updated[position] = {
          ...next,
          startTime: previous.endTime,
          endTime: endTimeForMatches(previous.endTime, next.matchCount),
        };
      }
      return updated;
    });
  }

  return (
    <section className={styles.section} aria-labelledby="tournaments-title">
      <header className={styles.head}>
        <div>
          <p>Multi-day competition</p>
          <h2 id="tournaments-title">Tournaments</h2>
          <span>
            Plan, publish and operate competitions across this voyage.
          </span>
        </div>
        <Button variant="add" onClick={openCreate}>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M10 4v12M4 10h12" />
          </svg>
          Create tournament
        </Button>
      </header>
      {error && (
        <div className={styles.error} role="alert">
          {error}
        </div>
      )}
      <div className={styles.list}>
        {tournaments.map((tournament) => (
          <article className={styles.card} key={tournament.id}>
            <header className={styles.cardHead}>
              <div>
                <small>
                  {tournament.activityType === "competitive_singles"
                    ? "SINGLES"
                    : "DOUBLES"}{" "}
                  · SINGLE ELIMINATION
                </small>
                <h3>{tournament.name}</h3>
              </div>
              <span className={styles.status}>
                {tournament.status.replace("_", " ")}
              </span>
            </header>
            <div className={styles.metrics}>
              <div>
                <strong>
                  {tournament.registered}/{tournament.capacity}
                </strong>
                <span>Players</span>
              </div>
              <div>
                <strong>{tournament.sessions.length}</strong>
                <span>Sessions</span>
              </div>
              <div>
                <strong>
                  {tournament.seedingMethod === "rating"
                    ? "Balanced"
                    : "Random"}
                </strong>
                <span>Opening draw</span>
              </div>
            </div>
            <ol className={styles.timeline}>
              {tournament.sessions.map((session, index) => (
                <li key={session.id}>
                  <span className={styles.sequence}>
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <b>{session.label}</b>
                    <span>{session.location}</span>
                  </div>
                  <time>
                    {session.calendarDate}
                    <b>
                      {session.startTime}–{session.endTime}
                    </b>
                  </time>
                </li>
              ))}
            </ol>
            <footer className={styles.cardActions}>
              <div>
                {["draft", "published"].includes(tournament.status) && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => openEdit(tournament)}
                  >
                    Edit setup
                  </Button>
                )}
                {["bracket_ready", "in_progress", "completed"].includes(
                  tournament.status,
                ) && (
                  <a
                    className={styles.manage}
                    href={`/tournaments/${tournament.id}`}
                  >
                    Manage tournament
                  </a>
                )}
                {tournament.status === "published" && (
                  <span className={styles.actionHint}>
                    Setup changes publish immediately
                  </span>
                )}
              </div>
              <div>
                {tournament.status === "draft" && (
                  <>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={busy.startsWith(tournament.id)}
                      onClick={() => action(tournament, "publish")}
                    >
                      Publish tournament
                    </Button>
                    <Button
                      variant="dangerIcon"
                      disabled={busy.startsWith(tournament.id)}
                      onClick={() => {
                        setError("");
                        setPendingDelete(tournament);
                      }}
                      aria-label={`Delete ${tournament.name}`}
                      title="Delete tournament"
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5" />
                      </svg>
                    </Button>
                  </>
                )}
                {tournament.status === "published" &&
                  (hasCompleteRoster(tournament) ? (
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={busy.startsWith(tournament.id)}
                      onClick={() => action(tournament, "close_registration")}
                    >
                      Close registration
                    </Button>
                  ) : (
                    <span className={styles.registrationRequirement}>
                      <b>Registration stays open</b>
                      <small>
                        {playersNeededToClose(tournament)} more player
                        {playersNeededToClose(tournament) === 1 ? "" : "s"}{" "}
                        needed
                      </small>
                    </span>
                  ))}
                {tournament.status === "registration_closed" && (
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busy.startsWith(tournament.id)}
                      onClick={() => action(tournament, "reopen_registration")}
                    >
                      Reopen registration
                    </Button>
                    {hasCompleteRoster(tournament) && (
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={busy.startsWith(tournament.id)}
                        onClick={() => action(tournament, "bracket")}
                      >
                        Generate bracket
                      </Button>
                    )}
                  </>
                )}
              </div>
            </footer>
          </article>
        ))}
      </div>
      {!tournaments.length && (
        <div className={styles.empty}>
          <b>No tournaments yet</b>
          <span>Create the first multi-day competition for this voyage.</span>
        </div>
      )}
      {dialog && (
        <div
          className={styles.backdrop}
          onMouseDown={(event) =>
            event.target === event.currentTarget && setDialog(false)
          }
        >
          <section
            className={styles.dialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="tournament-dialog-title"
          >
            <header>
              <div>
                <p>VOYAGE TOURNAMENT</p>
                <h2 id="tournament-dialog-title">
                  {editing ? "Edit tournament" : "Create tournament"}
                </h2>
              </div>
              <ModalCloseButton onClick={() => setDialog(false)} />
            </header>
            <form onSubmit={save}>
              {editing?.status === "published" && (
                <div className={styles.liveEditNotice} role="note">
                  <span>LIVE TO GUESTS</span>
                  <p>
                    Saving updates this published tournament immediately. No
                    second publish step is required.
                  </p>
                </div>
              )}
              <section className={styles.setupGroup}>
                <div className={styles.groupIntro}>
                  <span>01</span>
                  <div>
                    <h3>Tournament setup</h3>
                    <p>Define the competition and registration capacity.</p>
                  </div>
                </div>
                <div className={styles.setupFields}>
                  <label className={styles.wide}>
                    Tournament name
                    <input
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      required
                      placeholder="Luminara Voyage Championship"
                    />
                  </label>
                  <label className={styles.wide}>
                    Guest description
                    <textarea
                      value={description}
                      onChange={(event) => setDescription(event.target.value)}
                      required
                      maxLength={280}
                      rows={3}
                      placeholder="A fast-paced knockout competition for ranked doubles teams."
                    />
                    <small className={styles.fieldHelp}>
                      Displayed beneath the tournament name in the guest app.
                    </small>
                  </label>
                  <label>
                    Competition
                    <select
                      value={activityType}
                      onChange={(event) =>
                        setActivityType(
                          event.target.value as typeof activityType,
                        )
                      }
                    >
                      <option value="competitive_doubles">Doubles</option>
                      <option value="competitive_singles">Singles</option>
                    </select>
                  </label>
                  <label>
                    Player capacity
                    <input
                      value={capacity}
                      onChange={(event) =>
                        setCapacity(Number(event.target.value))
                      }
                      type="number"
                      min="4"
                      max="64"
                      step={activityType === "competitive_doubles" ? 2 : 1}
                      required
                    />
                  </label>
                  <label>
                    Opening draw
                    <select
                      value={seedingMethod}
                      onChange={(event) =>
                        setSeedingMethod(
                          event.target.value as typeof seedingMethod,
                        )
                      }
                    >
                      <option value="rating">Balance by rating</option>
                      <option value="random">Shuffle randomly</option>
                    </select>
                    <small className={styles.fieldHelp}>
                      {seedingMethod === "rating"
                        ? "Balances doubles partners and separates stronger entries across the draw."
                        : "Shuffles registered players before teams and opening matches are assigned."}
                    </small>
                  </label>
                </div>
              </section>
              <section className={styles.setupGroup}>
                <div className={styles.groupIntro}>
                  <span>02</span>
                  <div>
                    <h3>Bracket allocation</h3>
                    <p>
                      Allocate every elimination match to a manually scheduled
                      court session.
                    </p>
                  </div>
                </div>
                <div className={styles.planner}>
                  <div className={styles.planMetrics} aria-live="polite">
                    <div>
                      <strong>{teamCount}</strong>
                      <span>Teams</span>
                    </div>
                    <div>
                      <strong>{requiredMatches}</strong>
                      <span>Matches</span>
                    </div>
                    <div>
                      <strong>{requiredMatches * MATCH_MINUTES} min</strong>
                      <span>Play time</span>
                    </div>
                    <div
                      className={
                        scheduleComplete ? styles.planReady : styles.planShort
                      }
                    >
                      <strong>
                        {scheduledMatches}/{requiredMatches}
                      </strong>
                      <span>Allocated</span>
                    </div>
                  </div>
                  <div className={styles.assumption}>
                    <span>ONE COURT</span>
                    <b>20 minutes per match</b>
                    <small>Single elimination · one match at a time</small>
                  </div>
                  <div className={styles.stageProgress}>
                    {stages.map((stage) => {
                      const allocated = scheduledFor(stage.id);
                      return (
                        <div
                          key={stage.id}
                          className={
                            allocated === stage.matches
                              ? styles.stageComplete
                              : ""
                          }
                        >
                          <span>
                            <b>{stage.label}</b>
                            <small>
                              {allocated}/{stage.matches} matches allocated
                            </small>
                          </span>
                          <i
                            style={{
                              width: `${Math.min(100, (allocated / stage.matches) * 100)}%`,
                            }}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>
              <section className={styles.setupGroup}>
                <div className={styles.groupIntro}>
                  <span>03</span>
                  <div>
                    <h3>Voyage sessions</h3>
                    <p>
                      Add sessions in bracket order. End time is calculated from
                      the number of matches.
                    </p>
                  </div>
                  <Button
                    variant="add"
                    size="sm"
                    onClick={addSession}
                    disabled={scheduleComplete}
                  >
                    {scheduleComplete ? "Schedule complete" : "Add session"}
                  </Button>
                </div>
                <div className={styles.sessions}>
                  {sessions.map((session, index) => {
                    const selectedDay = days.find(
                      (day) => day.id === session.voyageDayId,
                    );
                    const previousSession = sessions[index - 1];
                    const previousDay = days.find(
                      (day) => day.id === previousSession?.voyageDayId,
                    );
                    const availableDays = previousDay
                      ? days.filter(
                          (day) => day.calendarDate >= previousDay.calendarDate,
                        )
                      : days;
                    const options = selectedDay
                      ? activityTimeOptions(selectedDay)
                      : [];
                    const startOptions = options
                      .slice(0, -1)
                      .filter(
                        (time) =>
                          !previousSession ||
                          selectedDay?.id !== previousDay?.id ||
                          time >= previousSession.endTime,
                      );
                    const stage = stages.find(
                      (item) => item.id === session.stageId,
                    );
                    const maximum = Math.max(
                      1,
                      (stage?.matches ?? 1) -
                        scheduledFor(session.stageId, index),
                    );
                    const validEnd =
                      options.includes(session.endTime) &&
                      session.endTime > session.startTime;
                    return (
                      <div
                        className={`${styles.session} ${validEnd ? "" : styles.sessionInvalid}`}
                        key={session.id ?? index}
                      >
                        <span className={styles.sessionNumber}>
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <label>
                          Voyage day
                          <select
                            value={session.voyageDayId}
                            onChange={(event) =>
                              changeSessionDay(index, event.target.value)
                            }
                          >
                            {availableDays.map((day) => (
                              <option value={day.id} key={day.id}>
                                Day {day.sequenceNumber} · {day.calendarDate} ·{" "}
                                {day.location}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Stage
                          <span className={styles.lockedStage}>
                            {stage?.label ?? "Bracket stage"}
                            <small>Set by bracket order</small>
                          </span>
                        </label>
                        <label>
                          Matches
                          <select
                            value={session.matchCount}
                            onChange={(event) =>
                              changeMatchCount(
                                index,
                                Number(event.target.value),
                              )
                            }
                          >
                            {Array.from(
                              { length: maximum },
                              (_, value) => value + 1,
                            ).map((value) => (
                              <option value={value} key={value}>
                                {value}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Start
                          <QuarterHourSelect
                            name={`start-${index}`}
                            value={session.startTime}
                            options={startOptions}
                            onChange={(value) => changeStart(index, value)}
                          />
                        </label>
                        <label>
                          End
                          <span className={styles.calculatedTime}>
                            {session.endTime || "No room"}
                          </span>
                        </label>
                        <Button
                          variant="dangerIcon"
                          onClick={() =>
                            setSessions((current) =>
                              current.filter(
                                (_, position) => position !== index,
                              ),
                            )
                          }
                          aria-label={`Remove session ${index + 1}`}
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5" />
                          </svg>
                        </Button>
                        {!validEnd && (
                          <small className={styles.sessionWarning}>
                            This day does not have enough time for{" "}
                            {session.matchCount} matches from this start time.
                          </small>
                        )}
                      </div>
                    );
                  })}
                  {!sessions.length && (
                    <div className={styles.noPlan}>
                      <b>No sessions allocated</b>
                      <span>
                        Add the first session. It will default to all matches in{" "}
                        {stages[0]?.label.toLowerCase() ?? "the opening stage"}.
                      </span>
                    </div>
                  )}
                </div>
              </section>
              {error && (
                <div className={styles.error} role="alert">
                  {error}
                </div>
              )}
              <footer>
                <Button variant="secondary" onClick={() => setDialog(false)}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  type="submit"
                  disabled={
                    busy === "save" || !scheduleComplete || !sessionsValid
                  }
                >
                  {busy === "save"
                    ? "Saving..."
                    : editing?.status === "published"
                      ? "Save & publish changes"
                      : editing
                        ? "Save changes"
                        : "Create tournament"}
                </Button>
              </footer>
            </form>
          </section>
        </div>
      )}
      <ConfirmationModal
        open={Boolean(pendingDelete)}
        eyebrow="DELETE TOURNAMENT"
        title="Delete this tournament?"
        description={`${pendingDelete?.name ?? "This tournament"} and its voyage sessions will be permanently removed. This cannot be undone.`}
        confirmLabel="Delete tournament"
        destructive
        loading={Boolean(
          pendingDelete && busy === `${pendingDelete.id}:delete`,
        )}
        error={pendingDelete ? error : ""}
        onCancel={() => {
          if (!busy.endsWith(":delete")) {
            setPendingDelete(null);
            setError("");
          }
        }}
        onConfirm={confirmDelete}
      />
    </section>
  );
}
