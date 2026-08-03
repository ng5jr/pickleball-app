"use client";

import { useEffect, useState, type CSSProperties } from "react";

export default function RankRail({
  ranks,
  rankIndex,
  rankProgress,
  rankStart,
  rankNodeStep,
}: {
  ranks: readonly (readonly [string, number])[];
  rankIndex: number;
  rankProgress: number;
  rankStart: number;
  rankNodeStep: number;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    setArmed(true);
  }, []);

  return (
    <div
      className={`rankRail${armed ? " armed" : ""}`}
      style={{ "--rank-progress": `${rankProgress}%` } as CSSProperties}
    >
      <div className="rankTrack">
        <i
          className="rankFill"
          style={{ "--rank-delay": `${rankStart}ms` } as CSSProperties}
        />
        {ranks.map(([rank], index) => {
          const reached = rankIndex >= index,
            delay = rankStart + index * rankNodeStep;
          return (
            <span
              className={`rankNode ${reached ? "reached" : ""}`}
              key={rank}
              style={
                reached ? ({ "--node-delay": `${delay}ms` } as CSSProperties) : undefined
              }
            />
          );
        })}
        {rankIndex >= 0 && (
          <i
            className="rankThumb"
            style={{ "--rank-delay": `${rankStart}ms` } as CSSProperties}
            aria-hidden="true"
          />
        )}
      </div>
      <div className="rankLabels">
        {ranks.map(([rank, threshold], index) => (
          <div
            className={`rankLabel ${rankIndex >= index ? "reached" : ""} ${rankIndex === index ? "current" : ""}`}
            key={rank}
          >
            <strong>{rank}</strong>
            <small>{threshold.toFixed(3)}+</small>
          </div>
        ))}
      </div>
    </div>
  );
}
