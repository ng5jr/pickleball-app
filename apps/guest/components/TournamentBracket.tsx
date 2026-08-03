"use client";

import { useMemo, useState } from "react";
import BracketOverlay from "./BracketOverlay";

export type BracketMatch = {
  id: string;
  round: number;
  slot: number;
  teamA: string;
  teamB: string;
  scoreA: number | null;
  scoreB: number | null;
  winner: "A" | "B" | null;
  status: string;
  calendarDate: string;
  startTime: string;
  location: string;
};

function stageLabel(round: number, totalRounds: number) {
  const roundsFromFinal = totalRounds - round;
  if (roundsFromFinal === 0) return "Final";
  if (roundsFromFinal === 1) return "Semi-finals";
  if (roundsFromFinal === 2) return "Quarter-finals";
  return `Round ${round}`;
}

export default function TournamentBracket({
  matches,
  roundCount,
  champion,
}: {
  matches: BracketMatch[];
  roundCount: number;
  champion: string;
}) {
  const [open, setOpen] = useState(false);
  const completed = Boolean(champion);

  const currentRound = useMemo(() => {
    for (let round = 1; round <= roundCount; round++) {
      const inRound = matches.filter((match) => match.round === round);
      if (inRound.some((match) => match.status !== "completed")) return round;
    }
    return Math.max(1, roundCount);
  }, [matches, roundCount]);

  return (
    <section className="bracketExperience" aria-label="Tournament bracket">
      <button
        type="button"
        className={`bracketOpenCard${completed ? " isComplete" : ""}`}
        onClick={() => setOpen(true)}
      >
        <span className="bracketOpenMark" aria-hidden="true">
          {completed ? "✦" : "⊞"}
        </span>
        <div>
          <small>{completed ? "Tournament champions" : "Knockout bracket"}</small>
          <h2>
            {completed
              ? champion || "Champions confirmed"
              : `${stageLabel(currentRound, roundCount)} underway`}
          </h2>
          <span>{completed ? "Tap to view the full bracket" : "Tap to view the live bracket"}</span>
        </div>
        <span className="bracketOpenToggle" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6" /></svg>
        </span>
      </button>
      {open && (
        <BracketOverlay
          matches={matches}
          roundCount={roundCount}
          champion={champion}
          completed={completed}
          focusRound={currentRound}
          onClose={() => setOpen(false)}
        />
      )}
    </section>
  );
}
