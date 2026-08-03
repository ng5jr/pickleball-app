"use client";

import { useState } from "react";
import type { PublicMatch } from "../lib/player-profile";

function matchDate(value: string) {
  if (!value) return "Date unavailable";
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function PlayerMatchHistory({
  playerId,
  initialMatches,
  total,
}: {
  playerId: string;
  initialMatches: PublicMatch[];
  total: number;
}) {
  const [matches, setMatches] = useState(initialMatches),
    [loading, setLoading] = useState(false),
    [error, setError] = useState("");

  async function loadMore() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(
        `/api/leaders/${encodeURIComponent(playerId)}/matches?offset=${matches.length}`,
      );
      const result = (await response.json()) as {
        matches?: PublicMatch[];
        error?: string;
      };
      if (!response.ok)
        throw new Error(result.error ?? "Match history could not be loaded.");
      setMatches((current) => [...current, ...(result.matches ?? [])]);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Match history could not be loaded.",
      );
    } finally {
      setLoading(false);
    }
  }

  if (!matches.length)
    return <div className="leaderMatchEmpty">No completed matches yet.</div>;

  return (
    <>
      <div className="leaderMatchList">
        {matches.map((match) => (
          <article key={match.id}>
            <div className={`leaderMatchResult ${match.result.toLowerCase()}`}>
              <b>{match.result === "Win" ? "W" : "L"}</b>
              <span>{match.ownScore}–{match.opponentScore}</span>
            </div>
            <div className="leaderMatchNames">
              <small>{match.title} · {match.stage}</small>
              <strong>vs {match.opponents || "Opponent unavailable"}</strong>
              <span>{match.partner ? `with ${match.partner} · ` : ""}{matchDate(match.date)}</span>
            </div>
            <em className={match.ratingChange != null && match.ratingChange >= 0 ? "up" : "down"}>
              {match.ratingChange == null
                ? "—"
                : `${match.ratingChange >= 0 ? "+" : ""}${match.ratingChange.toFixed(3)}`}
            </em>
          </article>
        ))}
      </div>
      {matches.length < total && (
        <button className="leaderLoadMore" disabled={loading} onClick={loadMore}>
          {loading ? "Loading…" : `Show more matches · ${total - matches.length} remaining`}
        </button>
      )}
      {error && <p className="leaderHistoryError" role="alert">{error}</p>}
    </>
  );
}
