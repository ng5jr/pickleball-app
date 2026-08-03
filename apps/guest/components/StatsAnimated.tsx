"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { STATS_ANIM } from "../lib/stats-animation";

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(query.matches);
    const onChange = () => setReduced(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

function useCountUp(target: number, decimals: number, reduced: boolean, delay = 0, duration = 900) {
  const [value, setValue] = useState(reduced ? target : 0);
  useEffect(() => {
    if (reduced) {
      setValue(target);
      return;
    }
    let raf = 0;
    const startedAt = performance.now() + delay;
    function tick(now: number) {
      const elapsed = now - startedAt;
      if (elapsed < 0) {
        raf = requestAnimationFrame(tick);
        return;
      }
      const progress = Math.min(1, elapsed / duration),
        eased = 1 - (1 - progress) ** 3;
      setValue(target * eased);
      if (progress < 1) raf = requestAnimationFrame(tick);
      else setValue(target);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, reduced, delay, duration]);
  return decimals ? value.toFixed(decimals) : Math.round(value).toString();
}

export default function StatsAnimated({
  guestName,
  cabinNo,
  hasRating,
  durpRating,
  durpReliability,
  matchesPlayed,
  wins,
  losses,
  winRate,
  tournamentsWon,
  durpRatedMatches,
}: {
  guestName: string;
  cabinNo: string;
  hasRating: boolean;
  durpRating: number;
  durpReliability: number;
  matchesPlayed: number;
  wins: number;
  losses: number;
  winRate: number;
  tournamentsWon: number;
  durpRatedMatches: number;
}) {
  const reduced = usePrefersReducedMotion(),
    ratingText = useCountUp(
      hasRating ? durpRating : 0,
      3,
      reduced || !hasRating,
      STATS_ANIM.ratingDelay,
      STATS_ANIM.ratingDuration,
    ),
    reliabilityText = useCountUp(
      durpReliability,
      0,
      reduced,
      STATS_ANIM.reliabilityDelay,
      STATS_ANIM.reliabilityDuration,
    ),
    matchesText = useCountUp(matchesPlayed, 0, reduced, STATS_ANIM.gridStart, STATS_ANIM.gridItemDuration),
    winsText = useCountUp(wins, 0, reduced, STATS_ANIM.gridStart, STATS_ANIM.gridItemDuration),
    lossesText = useCountUp(losses, 0, reduced, STATS_ANIM.gridStart, STATS_ANIM.gridItemDuration),
    rateText = useCountUp(winRate, 0, reduced, STATS_ANIM.gridStart, STATS_ANIM.gridItemDuration),
    titlesText = useCountUp(tournamentsWon, 0, reduced, STATS_ANIM.gridStart, STATS_ANIM.gridItemDuration),
    ratedText = useCountUp(durpRatedMatches, 0, reduced, STATS_ANIM.gridStart, STATS_ANIM.gridItemDuration);

  return (
    <>
      <section className="statsHero">
        <p className="eyebrow">My competitive profile</p>
          <div className="statsDurpLabel">
          <strong>RCYC DURP</strong>
          <a href="/stats/rcyc-durp" className="statsInfoLink" aria-label="How RCYC DURP scoring works">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 11v6M12 7.4v.01" />
            </svg>
          </a>
        </div>
        <h1>{hasRating ? ratingText : "NR"}</h1>
          <div
          className="durpConfidence"
          aria-label={`${durpReliability}% rating reliability`}
        >
          <span><i style={{ "--reliability": `${durpReliability}%`, "--bar-delay": `${STATS_ANIM.reliabilityDelay}ms` } as CSSProperties} /></span>
          <small>{reliabilityText}% reliability</small>
        </div>
      
        {/* <span>{guestName} · Suite {cabinNo}</span> */}
      
      </section>

      <section className="statsGrid" aria-label="Competitive record">
        <div><strong>{matchesText}</strong><span>Matches</span></div>
        <div><strong>{winsText}</strong><span>Wins</span></div>
        <div><strong>{lossesText}</strong><span>Losses</span></div>
        <div><strong>{rateText}%</strong><span>Win rate</span></div>
        <div><strong>{titlesText}</strong><span>Titles</span></div>
        <div><strong>{ratedText}</strong><span>Rated</span></div>
      </section>
    </>
  );
}
