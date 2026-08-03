"use client";

import { FormEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MERIT_DEFINITIONS } from "@rcyc/domain";
import ArrowIcon from "../../../components/ArrowIcon";
import Button from "../../../components/Button";
import BracketConnectors from "../../../components/BracketConnectors";
import MatchRecognition from "../../../components/MatchRecognition";
import styles from "./tournament-operations.module.css";

type Match = {
  id: string;
  round: number;
  slot: number;
  teamA: string[];
  teamB: string[];
  scoreA: number | null;
  scoreB: number | null;
  status: string;
  calendarDate: string;
  startTime: string;
  attendance: Record<string, string>;
  completionType: string;
};

type Tournament = {
  id: string;
  name: string;
  status: string;
  sessions: Array<{
    id: string;
    label: string;
    calendarDate: string;
    startTime: string;
    endTime: string;
  }>;
  voyageId: string;
  teamSize: number;
};

type Feedback = {
  matchId: string;
  type: "error" | "success";
  message: string;
};

type ManualAward = {
  meritId: string;
  playerId: string;
  matchId: string;
};

const manualMerits = MERIT_DEFINITIONS.filter(
  (merit) => merit.awardType === "manual",
);

function stageLabel(round: number, totalRounds: number) {
  const roundsFromFinal = totalRounds - round;
  if (roundsFromFinal === 0) return "Final";
  if (roundsFromFinal === 1) return "Semi-finals";
  if (roundsFromFinal === 2) return "Quarter-finals";
  return `Round ${round}`;
}

export default function TournamentOperations({
  tournament,
  matches,
  names,
  manualAwards,
}: {
  tournament: Tournament;
  matches: Match[];
  names: Record<string, string>;
  manualAwards: ManualAward[];
}) {
  const router = useRouter();
  const bracketRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState("");
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [arranging, setArranging] = useState(false);
  const [lineup, setLineup] = useState(() =>
    Object.fromEntries(
      matches
        .filter((match) => match.round === 1)
        .map((match) => [
          match.id,
          { teamA: [...match.teamA], teamB: [...match.teamB] },
        ]),
    ),
  );

  async function attendance(
    matchId: string,
    playerId: string,
    status: "checked_in" | "no_show" | "pending",
  ) {
    if (
      status === "no_show" &&
      !window.confirm(
        `Mark ${names[playerId] ?? "this guest"} as a no-show? Their opponent will advance automatically.`,
      )
    )
      return;
    setBusy(`${matchId}-${playerId}`);
    setFeedback(null);
    try {
      const response = await fetch(`/api/matches/${matchId}/attendance`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerId, status }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(result.error ?? "Attendance could not be saved.");
      setFeedback({
        matchId,
        type: "success",
        message:
          status === "no_show"
            ? "No-show recorded. The opponent has advanced."
            : "Attendance updated.",
      });
      router.refresh();
    } catch (error) {
      setFeedback({
        matchId,
        type: "error",
        message:
          error instanceof Error
            ? error.message
            : "Attendance could not be saved.",
      });
    } finally {
      setBusy("");
    }
  }

  function changeLineup(
    matchId: string,
    side: "teamA" | "teamB",
    index: number,
    playerId: string,
  ) {
    setLineup((current) => {
      const next = structuredClone(current);
      const previousId = next[matchId]![side][index]!;
      for (const entry of Object.values(next)) {
        for (const candidateSide of ["teamA", "teamB"] as const) {
          const candidateIndex = entry[candidateSide].indexOf(playerId);
          if (candidateIndex >= 0)
            entry[candidateSide][candidateIndex] = previousId;
        }
      }
      next[matchId]![side][index] = playerId;
      return next;
    });
  }

  async function saveLineup() {
    setBusy("lineup");
    setFeedback(null);
    try {
      const response = await fetch(`/api/tournaments/${tournament.id}/lineup`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          matches: Object.entries(lineup).map(([id, teams]) => ({
            id,
            ...teams,
          })),
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(result.error ?? "The draw could not be saved.");
      setArranging(false);
      router.refresh();
    } catch (error) {
      setFeedback({
        matchId: "lineup",
        type: "error",
        message:
          error instanceof Error
            ? error.message
            : "The draw could not be saved.",
      });
    } finally {
      setBusy("");
    }
  }

  async function score(event: FormEvent<HTMLFormElement>, matchId: string) {
    event.preventDefault();
    setBusy(matchId);
    setFeedback(null);
    const form = new FormData(event.currentTarget);

    try {
      const response = await fetch(`/api/matches/${matchId}/score`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scoreA: Number(form.get("scoreA")),
          scoreB: Number(form.get("scoreB")),
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        setFeedback({
          matchId,
          type: "error",
          message: result.error ?? "Score could not be saved.",
        });
        return;
      }
      setFeedback({ matchId, type: "success", message: "Score saved." });
      router.refresh();
    } catch {
      setFeedback({
        matchId,
        type: "error",
        message: "The server could not be reached. Try again.",
      });
    } finally {
      setBusy("");
    }
  }

  async function startGame(matchId: string) {
    setBusy(`start-${matchId}`);
    setFeedback(null);
    try {
      const response = await fetch(`/api/matches/${matchId}/start`, {
        method: "PATCH",
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(result.error ?? "The game could not be started.");
      setFeedback({ matchId, type: "success", message: "Game is live on court." });
      router.refresh();
    } catch (error) {
      setFeedback({
        matchId,
        type: "error",
        message: error instanceof Error ? error.message : "The game could not be started.",
      });
    } finally {
      setBusy("");
    }
  }

  async function awardMerit(
    event: FormEvent<HTMLFormElement>,
    matchId: string,
  ) {
    event.preventDefault();
    const formElement = event.currentTarget,
      form = new FormData(formElement);
    setBusy(`merit-${matchId}`);
    setFeedback(null);
    try {
      const response = await fetch(`/api/matches/${matchId}/merits`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playerId: form.get("playerId"),
          meritId: form.get("meritId"),
          reason: form.get("reason"),
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(result.error ?? "The merit could not be awarded.");
      formElement.reset();
      setFeedback({
        matchId,
        type: "success",
        message: "Player recognition awarded.",
      });
      router.refresh();
    } catch (error) {
      setFeedback({
        matchId,
        type: "error",
        message:
          error instanceof Error
            ? error.message
            : "The merit could not be awarded.",
      });
    } finally {
      setBusy("");
    }
  }

  const finalRound = Math.max(...matches.map((match) => match.round));
  const openingMatches = matches.filter((match) => match.round === 1);
  const playerPool = openingMatches.flatMap((match) => [
    ...match.teamA,
    ...match.teamB,
  ]);
  const canArrange =
    openingMatches.length > 0 &&
    openingMatches.every(
      (match) =>
        match.status === "ready" &&
        !Object.values(match.attendance).some(
          (status) => status === "checked_in" || status === "no_show",
        ),
    );

  return (
    <div className={styles.page}>
      <a className={styles.back} href={`/voyages/${tournament.voyageId}`}>
        <ArrowIcon direction="back" /> Back to voyage
      </a>
      <header className={styles.hero}>
        <div>
          <p>TOURNAMENT OPERATIONS</p>
          <h1>{tournament.name}</h1>
          <span>
            {tournament.status.replace("_", " ")} · {matches.length} matches
          </span>
        </div>
      </header>
      <section className={styles.sessions}>
        <h2>Schedule</h2>
        {tournament.sessions.map((session) => (
          <article key={session.id}>
            <b>{session.label}</b>
            <span>{session.calendarDate}</span>
            <span>
              {session.startTime}–{session.endTime}
            </span>
          </article>
        ))}
      </section>
      {canArrange && (
        <section className={styles.lineupSection}>
          <div className={styles.lineupIntro}>
            <div>
              <span>BEFORE CHECK-IN</span>
              <h2>Confirm teams and partners</h2>
              <p>
                Swap guests across the opening draw. The draw locks when the
                first player checks in.
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setArranging((current) => !current)}
            >
              {arranging ? "Close" : "Arrange players"}
            </Button>
          </div>
          {arranging && (
            <div className={styles.lineupEditor}>
              {openingMatches.map((match) => (
                <article key={match.id}>
                  <b>Match {match.slot}</b>
                  {(["teamA", "teamB"] as const).map((side, sideIndex) => (
                    <fieldset key={side}>
                      <legend>Team {sideIndex + 1}</legend>
                      {lineup[match.id]?.[side].map((playerId, index) => (
                        <select
                          aria-label={`Match ${match.slot}, team ${sideIndex + 1}, player ${index + 1}`}
                          key={`${side}-${index}`}
                          value={playerId}
                          onChange={(event) =>
                            changeLineup(
                              match.id,
                              side,
                              index,
                              event.target.value,
                            )
                          }
                        >
                          {playerPool.map((id) => (
                            <option value={id} key={id}>
                              {names[id] ?? "Guest"}
                            </option>
                          ))}
                        </select>
                      ))}
                    </fieldset>
                  ))}
                </article>
              ))}
              <div className={styles.lineupActions}>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={busy === "lineup"}
                  onClick={saveLineup}
                >
                  {busy === "lineup" ? "Saving…" : "Save opening draw"}
                </Button>
              </div>
              {feedback?.matchId === "lineup" && (
                <p className={styles.error} role="alert">
                  {feedback.message}
                </p>
              )}
            </div>
          )}
        </section>
      )}
      <section className={styles.bracketSection}>
        <header className={styles.bracketHeader}>
          <div>
            <span>ELIMINATION DRAW</span>
            <h2>Knockout bracket</h2>
          </div>
          <p>Scroll horizontally to follow each winner through the stages.</p>
        </header>
        <div className={styles.bracketViewport}>
          <div className={styles.bracketBoard} ref={bracketRef}>
            <BracketConnectors containerRef={bracketRef} />
            {Array.from(new Set(matches.map((match) => match.round))).map(
              (round) => (
                <section className={styles.roundColumn} key={round}>
                  <header className={styles.roundHeader}>
                    <span>ROUND {round}</span>
                    <h3>{stageLabel(round, finalRound)}</h3>
                  </header>
                  <div className={styles.roundMatches}>
                    {matches
                      .filter((match) => match.round === round)
                      .map((match) => (
                        <article
                          key={match.id}
                          data-bracket-round={match.round}
                          data-bracket-slot={match.slot}
                        >
                          <header>
                            <span>
                              MATCH {match.slot}
                              {match.calendarDate && (
                                <small className={styles.matchSchedule}>
                                  {match.calendarDate} · {match.startTime}
                                </small>
                              )}
                            </span>
                            <b>{match.status}</b>
                          </header>
                          <div className={styles.team}>
                            <span>
                              {match.teamA
                                .map((id) => names[id] ?? "Guest")
                                .join(" & ") || "TBD"}
                            </span>
                            <strong>{match.scoreA ?? "—"}</strong>
                          </div>
                          <div className={styles.team}>
                            <span>
                              {match.teamB
                                .map((id) => names[id] ?? "Guest")
                                .join(" & ") || "TBD"}
                            </span>
                            <strong>{match.scoreB ?? "—"}</strong>
                          </div>
                          {match.status === "ready" && (
                            <div className={styles.attendancePanel}>
                              <div className={styles.attendanceHeading}>
                                <b>Player check-in</b>
                                <span>
                                  {
                                    [...match.teamA, ...match.teamB].filter(
                                      (id) =>
                                        match.attendance[id] === "checked_in",
                                    ).length
                                  }
                                  /{[...match.teamA, ...match.teamB].length}{" "}
                                  present
                                </span>
                              </div>
                              {([match.teamA, match.teamB] as string[][]).map(
                                (team, teamIndex) =>
                                  team.map((playerId) => {
                                    const status =
                                      match.attendance[playerId] ?? "pending";
                                    return (
                                      <div
                                        className={styles.attendanceRow}
                                        key={playerId}
                                      >
                                        <span>
                                          <small>Team {teamIndex + 1}</small>
                                          <strong>
                                            {names[playerId] ?? "Guest"}
                                          </strong>
                                        </span>
                                        {status === "checked_in" ? (
                                          <button
                                            className={styles.presentButton}
                                            disabled={
                                              busy === `${match.id}-${playerId}`
                                            }
                                            onClick={() =>
                                              attendance(
                                                match.id,
                                                playerId,
                                                "pending",
                                              )
                                            }
                                          >
                                            ✓ Checked in
                                          </button>
                                        ) : (
                                          <span
                                            className={styles.attendanceActions}
                                          >
                                            <button
                                              disabled={
                                                busy ===
                                                `${match.id}-${playerId}`
                                              }
                                              onClick={() =>
                                                attendance(
                                                  match.id,
                                                  playerId,
                                                  "checked_in",
                                                )
                                              }
                                            >
                                              Check in
                                            </button>
                                            <button
                                              className={styles.noShowButton}
                                              disabled={
                                                busy ===
                                                `${match.id}-${playerId}`
                                              }
                                              onClick={() =>
                                                attendance(
                                                  match.id,
                                                  playerId,
                                                  "no_show",
                                                )
                                              }
                                            >
                                              No-show
                                            </button>
                                          </span>
                                        )}
                                      </div>
                                    );
                                  }),
                              )}
                            </div>
                          )}
                          {match.status === "ready" && (
                            <div className={styles.startGamePanel}>
                              <div>
                                <b>Ready for the court?</b>
                                <span>Starting publishes this exact matchup as live to other guests.</span>
                              </div>
                              <Button
                                variant="primary"
                                size="sm"
                                disabled={
                                  busy === `start-${match.id}` ||
                                  ![...match.teamA, ...match.teamB].every(
                                    (id) => match.attendance[id] === "checked_in",
                                  )
                                }
                                onClick={() => startGame(match.id)}
                              >
                                {busy === `start-${match.id}` ? "Starting…" : "Start game"}
                              </Button>
                            </div>
                          )}
                          {match.status === "in_progress" && (
                            <form
                              className={styles.scoreForm}
                              onSubmit={(event) => score(event, match.id)}
                            >
                              <input
                                name="scoreA"
                                type="number"
                                min="0"
                                required
                                aria-label="Team A score"
                              />
                              <span>–</span>
                              <input
                                name="scoreB"
                                type="number"
                                min="0"
                                required
                                aria-label="Team B score"
                              />
                              <Button
                                type="submit"
                                variant="primary"
                                size="sm"
                                disabled={
                                  busy === match.id ||
                                  ![...match.teamA, ...match.teamB].every(
                                    (id) =>
                                      match.attendance[id] === "checked_in",
                                  )
                                }
                              >
                                {busy === match.id ? "Saving…" : "Save score"}
                              </Button>
                            </form>
                          )}
                          {match.status === "completed" &&
                            match.completionType === "walkover" && (
                              <p className={styles.walkover}>
                                Decided by walkover
                              </p>
                            )}
                          {feedback?.matchId === match.id && (
                            <p
                              className={
                                feedback.type === "error"
                                  ? styles.error
                                  : styles.success
                              }
                              role={
                                feedback.type === "error" ? "alert" : "status"
                              }
                            >
                              {feedback.message}
                            </p>
                          )}
                        </article>
                      ))}
                  </div>
                </section>
              ),
            )}
          </div>
        </div>
      </section>
      <MatchRecognition matches={matches} names={names} awards={manualAwards} />
    </div>
  );
}
