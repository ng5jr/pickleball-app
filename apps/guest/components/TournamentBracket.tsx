"use client";

import { PointerEvent, WheelEvent, useRef, useState } from "react";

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
};

const CARD_WIDTH = 270;
const CARD_HEIGHT = 132;
const COLUMN_GAP = 120;
const BASE_STEP = 164;

export default function TournamentBracket({
  matches,
  roundCount,
  champion,
}: {
  matches: BracketMatch[];
  roundCount: number;
  champion: string;
}) {
  const viewport = useRef<HTMLDivElement>(null),
    drag = useRef<{ x: number; y: number; left: number; top: number } | null>(
      null,
    ),
    [scale, setScale] = useState(0.9),
    [position, setPosition] = useState({ x: 18, y: 25 }),
    [dragging, setDragging] = useState(false);

  const firstRoundCount = Math.max(
      1,
      matches.filter((match) => match.round === 1).length,
    ),
    worldHeight = Math.max(430, firstRoundCount * BASE_STEP + 90),
    championX = roundCount * (CARD_WIDTH + COLUMN_GAP),
    worldWidth = championX + CARD_WIDTH + 50;

  function matchPosition(match: BracketMatch) {
    const step = BASE_STEP * 2 ** (match.round - 1);
    return {
      x: (match.round - 1) * (CARD_WIDTH + COLUMN_GAP),
      y: 66 + (match.slot - 1) * step + (step - CARD_HEIGHT) / 2,
    };
  }

  function zoom(next: number, centerX?: number, centerY?: number) {
    const value = Math.min(1.5, Math.max(0.55, next));
    if (!viewport.current || centerX == null || centerY == null) {
      setScale(value);
      return;
    }
    const bounds = viewport.current.getBoundingClientRect(),
      x = centerX - bounds.left,
      y = centerY - bounds.top,
      ratio = value / scale;
    setPosition((current) => ({
      x: x - (x - current.x) * ratio,
      y: y - (y - current.y) * ratio,
    }));
    setScale(value);
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest("button")) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      x: event.clientX,
      y: event.clientY,
      left: position.x,
      top: position.y,
    };
    setDragging(true);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    setPosition({
      x: drag.current.left + event.clientX - drag.current.x,
      y: drag.current.top + event.clientY - drag.current.y,
    });
  }

  function stopDragging(event: PointerEvent<HTMLDivElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    drag.current = null;
    setDragging(false);
  }

  function onWheel(event: WheelEvent<HTMLDivElement>) {
    event.preventDefault();
    zoom(scale - event.deltaY * 0.001, event.clientX, event.clientY);
  }

  const finalPosition = matchPosition({
      id: "final-position",
      round: Math.max(1, roundCount),
      slot: 1,
      teamA: "",
      teamB: "",
      scoreA: null,
      scoreB: null,
      winner: null,
      status: "pending",
    }),
    championY = finalPosition.y + (CARD_HEIGHT - 116) / 2,
    championConnectorY = finalPosition.y + CARD_HEIGHT / 2;
  return (
    <section
      className="bracketExperience"
      aria-label="Interactive tournament bracket"
    >
      <div className="bracketToolbar">
        <div>
          <strong>Knockout bracket</strong>
          <span>Drag to explore · use controls to zoom</span>
        </div>
        <div className="bracketControls" aria-label="Bracket zoom controls">
          <button aria-label="Zoom out" onClick={() => zoom(scale - 0.15)}>
            −
          </button>
          <output aria-live="polite">{Math.round(scale * 100)}%</output>
          <button aria-label="Zoom in" onClick={() => zoom(scale + 0.15)}>
            +
          </button>
          <button
            className="bracketReset"
            onClick={() => {
              setScale(0.9);
              setPosition({ x: 18, y: 25 });
            }}
          >
            Reset
          </button>
        </div>
      </div>
      <div
        ref={viewport}
        className={`bracketCanvas${dragging ? " isDragging" : ""}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={stopDragging}
        onPointerCancel={stopDragging}
        onWheel={onWheel}
      >
        <div
          className="bracketWorld"
          style={{
            width: worldWidth,
            height: worldHeight,
            transform: `translate(${position.x}px, ${position.y}px) scale(${scale})`,
          }}
        >
          <svg
            className="bracketConnectors"
            width={worldWidth}
            height={worldHeight}
            aria-hidden="true"
          >
            {matches
              .filter((match) => match.round < roundCount)
              .map((match) => {
                const from = matchPosition(match),
                  next = matchPosition({
                    ...match,
                    round: match.round + 1,
                    slot: Math.ceil(match.slot / 2),
                  }),
                  startX = from.x + CARD_WIDTH,
                  startY = from.y + CARD_HEIGHT / 2,
                  endX = next.x,
                  endY = next.y + CARD_HEIGHT / 2,
                  middleX = startX + COLUMN_GAP / 2;
                return (
                  <path
                    key={match.id}
                    d={`M ${startX} ${startY} H ${middleX} V ${endY} H ${endX}`}
                  />
                );
              })}
            {roundCount > 0 && (
              <path
                d={`M ${championX - COLUMN_GAP} ${championConnectorY} H ${championX}`}
              />
            )}
          </svg>
          {Array.from({ length: roundCount }, (_, index) => (
            <div
              className="canvasRoundLabel"
              key={index}
              style={{ left: index * (CARD_WIDTH + COLUMN_GAP) }}
            >
              <span>Round {index + 1}</span>
              <strong>
                {index + 1 === roundCount
                  ? "Final"
                  : index + 2 === roundCount
                    ? "Semi-finals"
                    : `Round of ${firstRoundCount * 4}`}
              </strong>
            </div>
          ))}
          {matches.map((match) => {
            const point = matchPosition(match);
            return (
              <article
                className={`canvasMatch canvasMatch--${match.status}`}
                key={match.id}
                style={{ left: point.x, top: point.y }}
              >
                <small>
                  Match {match.slot} · {match.status.replace("_", " ")}
                </small>
                <div className={match.winner === "A" ? "winner" : ""}>
                  <span>{match.teamA || "TBD"}</span>
                  <strong>{match.scoreA ?? "—"}</strong>
                </div>
                <div className={match.winner === "B" ? "winner" : ""}>
                  <span>{match.teamB || "TBD"}</span>
                  <strong>{match.scoreB ?? "—"}</strong>
                </div>
              </article>
            );
          })}
          <div
            className="canvasChampion"
            style={{ left: championX, top: championY }}
          >
            <i aria-hidden="true">◆</i>
            <small>Tournament champion</small>
            <strong>{champion || "To be decided"}</strong>
          </div>
        </div>
        <div className="bracketGestureHint" aria-hidden="true">
          Drag to move
        </div>
      </div>
    </section>
  );
}
