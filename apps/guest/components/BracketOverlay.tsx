"use client";

import { PointerEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { BracketMatch } from "./TournamentBracket";

function matchDate(value: string) {
  if (!value) return "Date to be confirmed";
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

const CARD_WIDTH = 270;
const CARD_HEIGHT = 174;
const COLUMN_GAP = 120;
const BASE_STEP = 206;
const MIN_SCALE = 0.5;
const MAX_SCALE = 2.2;

function matchPosition(match: { round: number; slot: number }) {
  const step = BASE_STEP * 2 ** (match.round - 1);
  return {
    x: (match.round - 1) * (CARD_WIDTH + COLUMN_GAP),
    y: 66 + (match.slot - 1) * step + (step - CARD_HEIGHT) / 2,
  };
}

function distance(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function midpoint(a: { x: number; y: number }, b: { x: number; y: number }) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

export default function BracketOverlay({
  matches,
  roundCount,
  champion,
  completed,
  focusRound,
  onClose,
}: {
  matches: BracketMatch[];
  roundCount: number;
  champion: string;
  completed: boolean;
  focusRound: number;
  onClose: () => void;
}) {
  const overlay = useRef<HTMLDivElement>(null),
    viewport = useRef<HTMLDivElement>(null),
    drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null),
    pointers = useRef(new Map<number, { x: number; y: number }>()),
    pinchDistance = useRef<number | null>(null),
    [scale, setScale] = useState(0.85),
    [position, setPosition] = useState({ x: 0, y: 0 }),
    [dragging, setDragging] = useState(false),
    [ready, setReady] = useState(false);

  const firstRoundCount = Math.max(
      1,
      matches.filter((match) => match.round === 1).length,
    ),
    worldHeight = Math.max(430, firstRoundCount * BASE_STEP + 90),
    championX = roundCount * (CARD_WIDTH + COLUMN_GAP),
    worldWidth = championX + CARD_WIDTH + 50,
    finalPosition = matchPosition({ round: Math.max(1, roundCount), slot: 1 }),
    championY = finalPosition.y + (CARD_HEIGHT - 116) / 2,
    championConnectorY = finalPosition.y + CARD_HEIGHT / 2;

  useEffect(() => {
    const scrollHost = document.querySelector(".guestRouteContent") as HTMLElement | null;
    const previousOverflow = scrollHost?.style.overflow;
    if (scrollHost) scrollHost.style.overflow = "hidden";
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      if (scrollHost) scrollHost.style.overflow = previousOverflow ?? "";
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  function fitChrome() {
    const header = document.querySelector(".guestHeader"),
      nav = document.querySelector(".bottomNav");
    if (!overlay.current) return;
    const top = header ? header.getBoundingClientRect().bottom : 0,
      bottom = nav ? Math.max(0, window.innerHeight - nav.getBoundingClientRect().top) : 0;
    overlay.current.style.top = `${top}px`;
    overlay.current.style.bottom = `${bottom}px`;
  }

  useEffect(() => {
    fitChrome();
    window.addEventListener("resize", fitChrome);
    return () => window.removeEventListener("resize", fitChrome);
  }, []);

  useLayoutEffect(() => {
    fitChrome();
    const bounds = viewport.current?.getBoundingClientRect();
    if (!bounds) return;
    const targetScale = Math.min(
      1,
      Math.max(MIN_SCALE, (bounds.width - 48) / CARD_WIDTH),
    );
    const roundMatches = matches.filter((match) => match.round === focusRound);
    const target = completed
      ? { x: championX + CARD_WIDTH / 2, y: championY + 58 }
      : roundMatches.length
        ? {
            x: matchPosition(roundMatches[0]!).x + CARD_WIDTH / 2,
            y:
              roundMatches
                .map((match) => matchPosition(match).y + CARD_HEIGHT / 2)
                .reduce((sum, value) => sum + value, 0) / roundMatches.length,
          }
        : { x: CARD_WIDTH / 2, y: CARD_HEIGHT / 2 };
    setScale(targetScale);
    setPosition({
      x: bounds.width / 2 - target.x * targetScale,
      y: bounds.height / 2 - target.y * targetScale,
    });
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function zoomAtPoint(nextScale: number, clientX: number, clientY: number) {
    const value = Math.min(MAX_SCALE, Math.max(MIN_SCALE, nextScale));
    const bounds = viewport.current?.getBoundingClientRect();
    if (!bounds) {
      setScale(value);
      return;
    }
    const x = clientX - bounds.left,
      y = clientY - bounds.top;
    setScale((previousScale) => {
      const ratio = value / previousScale;
      setPosition((previousPosition) => ({
        x: x - (x - previousPosition.x) * ratio,
        y: y - (y - previousPosition.y) * ratio,
      }));
      return value;
    });
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest("button")) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 1) {
      drag.current = {
        x: event.clientX,
        y: event.clientY,
        left: position.x,
        top: position.y,
      };
      setDragging(true);
    } else if (pointers.current.size === 2) {
      drag.current = null;
      setDragging(false);
      const points = [...pointers.current.values()];
      pinchDistance.current = distance(points[0]!, points[1]!);
    }
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointers.current.size >= 2) {
      const points = [...pointers.current.values()].slice(0, 2),
        currentDistance = distance(points[0]!, points[1]!),
        mid = midpoint(points[0]!, points[1]!);
      if (pinchDistance.current) {
        const scaleDelta = currentDistance / pinchDistance.current;
        zoomAtPoint(scale * scaleDelta, mid.x, mid.y);
      }
      pinchDistance.current = currentDistance;
      return;
    }

    if (!drag.current) return;
    setPosition({
      x: drag.current.left + event.clientX - drag.current.x,
      y: drag.current.top + event.clientY - drag.current.y,
    });
  }

  function endPointer(event: PointerEvent<HTMLDivElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinchDistance.current = null;
    if (pointers.current.size === 1) {
      const [, point] = [...pointers.current.entries()][0]!;
      drag.current = { x: point.x, y: point.y, left: position.x, top: position.y };
      setDragging(true);
    } else if (pointers.current.size === 0) {
      drag.current = null;
      setDragging(false);
    }
  }

  return createPortal(
    <div
      ref={overlay}
      className="bracketOverlay"
      role="dialog"
      aria-modal="true"
      aria-label="Tournament bracket"
      data-no-swipe-nav="true"
    >
      <button type="button" className="bracketOverlayClose" onClick={onClose} aria-label="Close bracket">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19" /></svg>
      </button>
      <div
        ref={viewport}
        className={`bracketCanvas bracketOverlayCanvas${dragging ? " isDragging" : ""}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        style={{ visibility: ready ? "visible" : "hidden" }}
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
                <p className="canvasMatchSchedule">
                  <b>{matchDate(match.calendarDate)}</b>
                  <span>{match.startTime || "Time TBC"} · {match.location}</span>
                </p>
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
          <div className="canvasChampion" style={{ left: championX, top: championY }}>
            <i aria-hidden="true">◆</i>
            <small>Tournament champion</small>
            <strong>{champion || "To be decided"}</strong>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
