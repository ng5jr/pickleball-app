"use client";
import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { AdminSession } from "../../../lib/session";
import SignOutButton from "../../../components/SignOutButton";
import AdminNav from "../../../components/AdminNav";
import ArrowIcon from "../../../components/ArrowIcon";
import ConfirmationModal from "../../../components/ConfirmationModal";
import ModalCloseButton from "../../../components/ModalCloseButton";
import BracketConnectors from "../../../components/BracketConnectors";
import MatchRecognition from "../../../components/MatchRecognition";
import shell from "../../voyages/[id]/voyage-detail.module.css";
import styles from "./activity-operations.module.css";
type Registration = {
  id: string;
  guestName: string;
  cabinNo: string;
  shorePaxId: string;
  status: string;
  waitlistPosition: number | null;
};
type Match = {
  id: string;
  round: number;
  slot: number;
  teamA: string[];
  teamB: string[];
  scoreA: number | null;
  scoreB: number | null;
  winner: string | null;
  status: string;
  completionType?: string;
};
function groupPlayers(ids: string[], teamSize: number) {
  return Array.from({ length: Math.ceil(ids.length / teamSize) }, (_, index) =>
    Array.from(
      { length: teamSize },
      (__, slot) => ids[index * teamSize + slot] ?? null,
    ),
  );
}
function localToday() {
  const value = new Date();
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}
export default function ActivityOperations({
  session,
  voyage,
  event,
  registrations,
  matches,
  names,
  manualAwards,
}: {
  session: AdminSession;
  voyage: { id: string; name: string; number: string };
  event: {
    id: string;
    title: string;
    activityType: string;
    competitionFormat: "game" | "tournament";
    status: string;
    calendarDate: string;
    startTime: string;
    endTime: string;
    location: string;
    capacity: number;
    tournamentStatus: string | null;
  };
  registrations: Registration[];
  matches: Match[];
  names: Record<string, string>;
  manualAwards: Array<{ meritId: string; playerId: string; matchId: string }>;
}) {
  const router = useRouter(),
    bracketRef = useRef<HTMLDivElement>(null),
    [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [confirmStart, setConfirmStart] = useState(false),
    [confirmComplete, setConfirmComplete] = useState(false),
    [walkover, setWalkover] = useState<{
      match: Match;
      winner: "A" | "B";
    } | null>(null),
    [selectedSlot, setSelectedSlot] = useState<{
      team: number;
      slot: number;
    } | null>(null),
    isCompetitive = event.activityType.startsWith("competitive_"),
    isToday = event.calendarDate === localToday(),
    isSingles = event.activityType === "competitive_singles",
    teamSize = isSingles ? 1 : 2,
    checkedIds = registrations
      .filter((registration) => registration.status === "checked_in")
      .map((registration) => registration.shorePaxId),
    checkedKey = checkedIds.join("|"),
    [teams, setTeams] = useState<(string | null)[][]>(() =>
      groupPlayers(checkedIds, teamSize),
    );
  useEffect(() => {
    if (!event.tournamentStatus) setTeams(groupPlayers(checkedIds, teamSize));
  }, [checkedKey, event.tournamentStatus, teamSize]);
  async function startActivity() {
    setBusy("start");
    setError("");
    const response = await fetch(
      `/api/voyages/${voyage.id}/activities/${event.id}/status`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "in_progress" }),
      },
    );
    const result = (await response.json()) as { error?: string };
    setBusy("");
    if (!response.ok) {
      setError(result.error ?? "Unable to start activity.");
      return;
    }
    setConfirmStart(false);
    router.refresh();
  }
  async function completeActivity() {
    setBusy("complete");
    setError("");
    const response = await fetch(
      `/api/voyages/${voyage.id}/activities/${event.id}/status`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "completed" }),
      },
    );
    const result = (await response.json()) as { error?: string };
    setBusy("");
    if (!response.ok) {
      setError(result.error ?? "Unable to complete activity.");
      return;
    }
    setConfirmComplete(false);
    router.refresh();
  }
  async function attendance(id: string, status: string) {
    setBusy(id);
    setError("");
    const response = await fetch(
      `/api/activities/${event.id}/registrations/${id}`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status }),
      },
    );
    const result = (await response.json()) as { error?: string };
    setBusy("");
    if (!response.ok) {
      setError(result.error ?? "Unable to update attendance.");
      return;
    }
    router.refresh();
  }
  async function generate() {
    setBusy("tournament");
    setError("");
    const response = await fetch(`/api/activities/${event.id}/tournament`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        teams: teams.map((team) =>
          team.filter((id): id is string => Boolean(id)),
        ),
      }),
    });
    const result = (await response.json()) as { error?: string };
    setBusy("");
    if (!response.ok) {
      setError(
        result.error ??
          (event.competitionFormat === "game"
            ? "Unable to create the competitive game."
            : "Unable to generate tournament."),
      );
      return;
    }
    router.refresh();
  }
  function assignPlayer(
    playerId: string | null,
    destinationTeam: number,
    destinationSlot: number,
  ) {
    setTeams((current) => {
      const next = current.map((team) => [...team]);
      let sourceTeam = -1,
        sourceSlot = -1;
      if (playerId)
        next.forEach((team, teamIndex) => {
          const slotIndex = team.indexOf(playerId);
          if (slotIndex >= 0) {
            sourceTeam = teamIndex;
            sourceSlot = slotIndex;
          }
        });
      const displaced = next[destinationTeam]![destinationSlot] ?? null;
      next[destinationTeam]![destinationSlot] = playerId;
      if (sourceTeam >= 0 && sourceSlot >= 0)
        next[sourceTeam]![sourceSlot] = displaced;
      else if (displaced && playerId) {
        const emptyTeam = next.findIndex((team) => team.includes(null));
        if (emptyTeam >= 0)
          next[emptyTeam]![next[emptyTeam]!.indexOf(null)] = displaced;
      }
      return next;
    });
    setSelectedSlot(null);
  }
  async function confirmWalkover() {
    if (!walkover) return;
    setBusy(walkover.match.id);
    setError("");
    const response = await fetch(`/api/matches/${walkover.match.id}/walkover`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ winner: walkover.winner }),
    });
    const result = (await response.json()) as { error?: string };
    setBusy("");
    if (!response.ok) {
      setError(result.error ?? "Unable to advance the team.");
      return;
    }
    setWalkover(null);
    router.refresh();
  }
  async function score(e: FormEvent<HTMLFormElement>, id: string) {
    e.preventDefault();
    setBusy(id);
    setError("");
    const values = Object.fromEntries(new FormData(e.currentTarget));
    const response = await fetch(`/api/matches/${id}/score`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        scoreA: Number(values.scoreA),
        scoreB: Number(values.scoreB),
      }),
    });
    const result = (await response.json()) as { error?: string };
    setBusy("");
    if (!response.ok) {
      setError(result.error ?? "Unable to save score.");
      return;
    }
    router.refresh();
  }
  const checked = registrations.filter((r) => r.status === "checked_in").length;
  const bracketRounds = matches.reduce<Map<number, Match[]>>(
    (rounds, match) => {
      const roundMatches = rounds.get(match.round) ?? [];
      roundMatches.push(match);
      rounds.set(match.round, roundMatches);
      return rounds;
    },
    new Map(),
  );
  const roundEntries = [...bracketRounds.entries()],
    finalMatch = roundEntries.at(-1)?.[1][0],
    championIds =
      finalMatch?.winner === "A"
        ? finalMatch.teamA
        : finalMatch?.winner === "B"
          ? finalMatch.teamB
          : [],
    champion = championIds.map((id) => names[id] ?? "Guest").join(" & ");
  const renderMatchCard = (match: Match) => (
    <article className={styles.bracketMatch} key={match.id}>
      <div className={styles.matchTitle}>
        <span>MATCH</span>
        <b>{match.status === "in_progress" ? "Live now" : match.status.replace("_", " ")}</b>
      </div>
      <div className={match.winner === "A" ? styles.winner : ""}>
        <span>
          {match.teamA.map((id) => names[id] ?? "Guest").join(" & ") || "TBD"}
        </span>
        <strong>{match.scoreA ?? "—"}</strong>
      </div>
      <div className={match.winner === "B" ? styles.winner : ""}>
        <span>
          {match.teamB.map((id) => names[id] ?? "Guest").join(" & ") || "TBD"}
        </span>
        <strong>{match.scoreB ?? "—"}</strong>
      </div>
      {["ready", "in_progress"].includes(match.status) &&
        event.status === "in_progress" && (
          <>
            <form onSubmit={(e) => score(e, match.id)}>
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
              <button disabled={busy === match.id}>Save score</button>
            </form>
            <div className={styles.walkoverActions}>
              <span>No game played?</span>
              <button onClick={() => setWalkover({ match, winner: "A" })}>
                Advance team A
              </button>
              <button onClick={() => setWalkover({ match, winner: "B" })}>
                Advance team B
              </button>
            </div>
          </>
        )}
    </article>
  );
  const renderSingleGame = () => (
    <div className={styles.bracketViewport}>
      <div className={styles.bracket}>
        <div className={styles.singleMatch}>{renderMatchCard(matches[0]!)}</div>
      </div>
    </div>
  );
  const renderBracket = () => (
    <div className={styles.bracketViewport}>
      <div className={styles.bracket} ref={bracketRef}>
        <BracketConnectors containerRef={bracketRef} />
        {roundEntries.map(([round, roundMatches]) => (
          <section className={styles.bracketRound} key={round}>
            <div className={styles.roundHeading}>
              <span>ROUND {round}</span>
              <strong>
                {round === bracketRounds.size
                  ? "Final"
                  : round === bracketRounds.size - 1
                    ? "Semi-finals"
                    : `Round of ${roundMatches.length * 4}`}
              </strong>
            </div>
            <div className={styles.roundMatches}>
              {roundMatches.map((match) => (
                <article
                  className={styles.bracketMatch}
                  key={match.id}
                  data-bracket-round={match.round}
                  data-bracket-slot={match.slot}
                >
                  <div className={styles.matchTitle}>
                    <span>MATCH {match.slot}</span>
                    <b>{match.status.replace("_", " ")}</b>
                  </div>
                  <div className={match.winner === "A" ? styles.winner : ""}>
                    <span>
                      {match.teamA
                        .map((id) => names[id] ?? "Guest")
                        .join(" & ") || "TBD"}
                    </span>
                    <strong>{match.scoreA ?? "—"}</strong>
                  </div>
                  <div className={match.winner === "B" ? styles.winner : ""}>
                    <span>
                      {match.teamB
                        .map((id) => names[id] ?? "Guest")
                        .join(" & ") || "TBD"}
                    </span>
                    <strong>{match.scoreB ?? "—"}</strong>
                  </div>
                  {["ready", "in_progress"].includes(match.status) &&
                    event.status === "in_progress" && (
                      <>
                        <form onSubmit={(e) => score(e, match.id)}>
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
                          <button disabled={busy === match.id}>
                            Save score
                          </button>
                        </form>
                        <div className={styles.walkoverActions}>
                          <span>No game played?</span>
                          <button
                            onClick={() => setWalkover({ match, winner: "A" })}
                          >
                            Advance team A
                          </button>
                          <button
                            onClick={() => setWalkover({ match, winner: "B" })}
                          >
                            Advance team B
                          </button>
                        </div>
                      </>
                    )}
                </article>
              ))}
            </div>
          </section>
        ))}
        <section className={styles.championColumn}>
          <div className={styles.roundHeading}>
            <span>WINNER</span>
            <strong>Champion</strong>
          </div>
          <div
            className={styles.championCard}
            data-bracket-round={bracketRounds.size + 1}
            data-bracket-slot="1"
          >
            <i aria-hidden="true">◆</i>
            <small>TOURNAMENT CHAMPION</small>
            <strong>{champion || "To be decided"}</strong>
          </div>
        </section>
      </div>
    </div>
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
        <AdminNav active="voyages" activeClassName={shell.active} />
        <div className={shell.user}>
          <span>
            {session.displayName
              .split(" ")
              .map((p) => p[0])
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
          <a href={`/voyages/${voyage.id}/programme`}>
            <ArrowIcon direction="back" /> Voyage activities
          </a>
          <div>
            <small>{voyage.name}</small>
            <b>{voyage.number}</b>
          </div>
        </header>
        <main className={styles.main}>
          <section className={styles.hero}>
            <div>
              <p>
                {isCompetitive
                  ? event.competitionFormat === "game"
                    ? "Ranked competitive game"
                    : "Ranked tournament"
                  : "Non-ranked social play"}
              </p>
              <h1>{event.title}</h1>
              <span>
                {event.calendarDate} · {event.startTime}–{event.endTime} ·{" "}
                {event.location}
              </span>
            </div>
            <div className={styles.statusPanel}>
              <div className={styles.status}>
                <small>STATUS</small>
                <strong>{event.status.replace("_", " ")}</strong>
              </div>
              {event.status === "published" && (
                <button
                  disabled={
                    !isToday || (isCompetitive && !event.tournamentStatus)
                  }
                  title={
                    !isToday
                      ? "Update the activity date to today before starting it."
                      : isCompetitive && !event.tournamentStatus
                        ? event.competitionFormat === "game"
                          ? "Confirm both teams and create the match first"
                          : "Confirm teams and generate the bracket first"
                        : undefined
                  }
                  onClick={() => setConfirmStart(true)}
                >
                  Start activity
                </button>
              )}
              {event.status === "published" && !isToday && (
                <small className={styles.startRestriction}>
                  Update the activity date to today before starting.
                </small>
              )}
              {event.activityType === "open_doubles" &&
                event.status === "in_progress" && (
                  <button onClick={() => setConfirmComplete(true)}>
                    Complete activity
                  </button>
                )}
            </div>
          </section>
          {error && <div className={styles.error}>{error}</div>}
          <section className={styles.section}>
            <div className={styles.sectionHead}>
              <div>
                <p>Guest operations</p>
                <h2>Roster & attendance</h2>
              </div>
              <span>
                {
                  registrations.filter((r) =>
                    ["registered", "checked_in"].includes(r.status),
                  ).length
                }{" "}
                / {event.capacity} places · {checked} checked in
              </span>
            </div>
            <div className={styles.rosterHead}>
              <span>GUEST</span>
              <span>SUITE</span>
              <span>STATUS</span>
              <span>ACTIONS</span>
            </div>
            {registrations.length ? (
              registrations.map((r) => (
                <article className={styles.roster} key={r.id}>
                  <div>
                    <strong>{r.guestName}</strong>
                    <small>{r.shorePaxId}</small>
                  </div>
                  <span>{r.cabinNo}</span>
                  <b>
                    {r.status.replace("_", " ")}
                    {r.waitlistPosition ? ` #${r.waitlistPosition}` : ""}
                  </b>
                  <div>
                    {!event.tournamentStatus && r.status === "registered" && (
                      <>
                        <button
                          disabled={busy === r.id}
                          onClick={() => attendance(r.id, "checked_in")}
                        >
                          Check in
                        </button>
                        <button
                          disabled={busy === r.id}
                          onClick={() => attendance(r.id, "no_show")}
                        >
                          No show
                        </button>
                      </>
                    )}
                    {!event.tournamentStatus && r.status === "checked_in" && (
                      <button
                        disabled={busy === r.id}
                        onClick={() => attendance(r.id, "registered")}
                      >
                        Undo check-in
                      </button>
                    )}
                  </div>
                </article>
              ))
            ) : (
              <div className={styles.empty}>No guest registrations yet.</div>
            )}
          </section>
          {isCompetitive ? (
            <section className={styles.section}>
              <div className={styles.sectionHead}>
                <div>
                  <p>Competitive {isSingles ? "singles" : "doubles"}</p>
                  <h2>
                    {event.competitionFormat === "game"
                      ? "Competitive game"
                      : "Tournament bracket"}
                  </h2>
                </div>
              </div>
              {matches.length ? (
                event.competitionFormat === "game" ? (
                  renderSingleGame()
                ) : (
                  renderBracket()
                )
              ) : (
                <div className={styles.teamSetup}>
                  <div className={styles.teamSetupIntro}>
                    <strong>
                      {isSingles
                        ? "Arrange singles matchups"
                        : "Arrange doubles teams"}
                    </strong>
                    <span>
                      {isSingles
                        ? "Select each checked-in guest for their match before"
                        : "Move each checked-in guest to their preferred side before"}
                      {event.competitionFormat === "game"
                        ? " creating the match."
                        : " generating the bracket."}
                    </span>
                  </div>
                  <div className={styles.seedBracket}>
                    {Array.from(
                      { length: Math.ceil(teams.length / 2) },
                      (_, matchIndex) => (
                        <article className={styles.seedMatch} key={matchIndex}>
                          <header>
                            <span>OPENING ROUND</span>
                            <strong>MATCH {matchIndex + 1}</strong>
                          </header>
                          {[matchIndex * 2, matchIndex * 2 + 1].map(
                            (teamIndex, sideIndex) =>
                              teams[teamIndex] ? (
                                <section
                                  className={styles.seedTeam}
                                  key={teamIndex}
                                >
                                  <b>TEAM {sideIndex === 0 ? "A" : "B"}</b>
                                  {teams[teamIndex]!.map(
                                    (playerId, slotIndex) => {
                                      const player = registrations.find(
                                        (item) => item.shorePaxId === playerId,
                                      );
                                      return (
                                        <button
                                          className={
                                            playerId
                                              ? styles.filledSlot
                                              : styles.openSlot
                                          }
                                          draggable={
                                            !isSingles && Boolean(playerId)
                                          }
                                          key={slotIndex}
                                          onDragStart={
                                            isSingles
                                              ? undefined
                                              : (drag) => {
                                                  if (playerId)
                                                    drag.dataTransfer.setData(
                                                      "text/player-id",
                                                      playerId,
                                                    );
                                                }
                                          }
                                          onDragOver={
                                            isSingles
                                              ? undefined
                                              : (drag) => drag.preventDefault()
                                          }
                                          onDrop={
                                            isSingles
                                              ? undefined
                                              : (drop) => {
                                                  drop.preventDefault();
                                                  const id =
                                                    drop.dataTransfer.getData(
                                                      "text/player-id",
                                                    );
                                                  if (id)
                                                    assignPlayer(
                                                      id,
                                                      teamIndex,
                                                      slotIndex,
                                                    );
                                                }
                                          }
                                          onClick={() =>
                                            setSelectedSlot({
                                              team: teamIndex,
                                              slot: slotIndex,
                                            })
                                          }
                                        >
                                          {player ? (
                                            <>
                                              <span>{player.guestName}</span>
                                              <small>
                                                Suite {player.cabinNo || "—"}
                                                {!isSingles && " · Drag to move"}
                                              </small>
                                            </>
                                          ) : (
                                            <>
                                              <span>+ Select guest</span>
                                              <small>Open team slot</small>
                                            </>
                                          )}
                                        </button>
                                      );
                                    },
                                  )}
                                </section>
                              ) : (
                                <section
                                  className={styles.byeTeam}
                                  key={teamIndex}
                                >
                                  <b>TEAM B</b>
                                  <span>Automatic bye</span>
                                </section>
                              ),
                          )}
                          <i className={styles.versus}>VS</i>
                        </article>
                      ),
                    )}
                  </div>
                  {checked % teamSize !== 0 && (
                    <p className={styles.teamWarning}>
                      The checked-in guests cannot form complete sides for this
                      format.
                    </p>
                  )}
                  <div className={styles.teamSetupFooter}>
                    <span>
                      {event.competitionFormat === "game"
                        ? `A competitive ${isSingles ? "singles" : "doubles"} game requires exactly ${teamSize * 2} checked-in guests.`
                        : "Uneven numbers of complete teams are supported. The bracket assigns automatic byes."}
                    </span>
                    <button
                      disabled={
                        busy === "tournament" ||
                        checked < teamSize * 2 ||
                        (event.competitionFormat === "game" &&
                          checked !== teamSize * 2) ||
                        teams.some((team) => team.some((player) => !player))
                      }
                      onClick={generate}
                    >
                      {event.competitionFormat === "game"
                        ? "Confirm teams & create match"
                        : "Confirm teams & generate bracket"}
                    </button>
                  </div>
                </div>
              )}
            </section>
          ) : (
            <section className={styles.section}>
              <div className={styles.sectionHead}>
                <div>
                  <p>Open play</p>
                  <h2>Social session</h2>
                </div>
              </div>
              <div className={styles.info}>
                Open Play is intentionally non-ranked. Attendance is recorded,
                but this activity never changes RCYC DUPR, standings, or
                tournament statistics.
              </div>
            </section>
          )}
          {isCompetitive && <MatchRecognition matches={matches} names={names} awards={manualAwards} />}
        </main>
      </div>
      {selectedSlot && (
        <div className={styles.playerPickerBackdrop} role="presentation">
          <section
            className={styles.playerPicker}
            role="dialog"
            aria-modal="true"
            aria-labelledby="player-picker-title"
          >
            <header>
              <div>
                <span>TEAM {selectedSlot.team + 1}</span>
                <h2 id="player-picker-title">Select a guest</h2>
              </div>
              <ModalCloseButton
                label="Close player selection"
                onClick={() => setSelectedSlot(null)}
              />
            </header>
            <div>
              {registrations
                .filter((registration) => registration.status === "checked_in")
                .map((registration) => {
                  const currentTeam = teams.findIndex((team) =>
                    team.includes(registration.shorePaxId),
                  );
                  return (
                    <button
                      key={registration.id}
                      onClick={() =>
                        assignPlayer(
                          registration.shorePaxId,
                          selectedSlot.team,
                          selectedSlot.slot,
                        )
                      }
                    >
                      <span>
                        <strong>{registration.guestName}</strong>
                        <small>Suite {registration.cabinNo || "—"}</small>
                      </span>
                      <b>
                        {currentTeam >= 0
                          ? `Team ${currentTeam + 1}`
                          : "Unassigned"}
                      </b>
                    </button>
                  );
                })}
            </div>
            {teams[selectedSlot.team]?.[selectedSlot.slot] && (
              <button
                className={styles.clearSlot}
                onClick={() =>
                  assignPlayer(null, selectedSlot.team, selectedSlot.slot)
                }
              >
                Clear this slot
              </button>
            )}
          </section>
        </div>
      )}
      <ConfirmationModal
        open={confirmStart}
        eyebrow="START ACTIVITY"
        title="Start this activity?"
        description="The activity will be marked as in progress and the match score fields will become available. Once started, it cannot be cancelled."
        confirmLabel="Start activity"
        loading={busy === "start"}
        error={error}
        onCancel={() => {
          if (busy !== "start") {
            setConfirmStart(false);
            setError("");
          }
        }}
        onConfirm={startActivity}
      />
      <ConfirmationModal
        open={confirmComplete}
        eyebrow="COMPLETE OPEN PLAY"
        title="Complete this activity?"
        description="Open Play will be marked as completed and attendance will be finalized. This activity is non-rated, so RCYC DUPR and match statistics will not change."
        confirmLabel="Complete activity"
        loading={busy === "complete"}
        error={error}
        onCancel={() => {
          if (busy !== "complete") {
            setConfirmComplete(false);
            setError("");
          }
        }}
        onConfirm={completeActivity}
      />
      <ConfirmationModal
        open={Boolean(walkover)}
        eyebrow="WALKOVER"
        title="Advance this team without a score?"
        description={`${walkover ? (walkover.winner === "A" ? walkover.match.teamA : walkover.match.teamB).map((id) => names[id] ?? "Guest").join(" & ") : "This team"} will advance. RCYC DUPR will not change because no match was played.`}
        confirmLabel="Confirm walkover"
        loading={Boolean(walkover && busy === walkover.match.id)}
        error={error}
        onCancel={() => setWalkover(null)}
        onConfirm={confirmWalkover}
      />
    </div>
  );
}
