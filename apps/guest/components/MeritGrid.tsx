"use client";

import { useEffect, useRef, useState } from "react";
import type { MeritIconKey } from "@rcyc/domain";

type MeritIconSpec = { viewBox: string; content: React.ReactNode };

const meritIcons: Record<MeritIconKey, MeritIconSpec> = {
  paddle: { viewBox: "0 0 24 24", content: <><path d="M14.8 3.8c2.4 2.4 1.7 6.9-1.5 9.2-2.7 2-6.2 1.7-8-.2-1.9-1.9-1.4-5.2.8-7.8 2.4-2.9 6.4-3.6 8.7-1.2Z" /><path d="m7.4 14.1-3.8 5.2 1.8 1.3 4-5.1" /><circle cx="9" cy="7" r=".65" /><circle cx="12" cy="6" r=".65" /><circle cx="11" cy="9.5" r=".65" /><circle cx="19.5" cy="5" r="1.35" /></> },
  victory: { viewBox: "0 0 24 24", content: <path d="M7 4h10v4c0 4-2 6-5 6S7 12 7 8V4Zm0 2H4v2c0 3 2 5 5 5m8-7h3v2c0 3-2 5-5 5m-3 1v4m-4 2h8" /> },
  bracket: { viewBox: "0 0 24 24", content: <path d="M4 4h5v4H4zm0 12h5v4H4zm11-6h5v4h-5zM9 6h3v6h3M9 18h3v-6" /> },
  finalist: { viewBox: "0 0 24 24", content: <path d="M12 3 9 9l-6 1 4 4-1 7 6-3 6 3-1-7 4-4-6-1z" /> },
  trophy: { viewBox: "0 0 24 24", content: <path d="M8 4h8v4c0 4-2 6-4 6s-4-2-4-6V4ZM8 6H4v2c0 3 2 5 5 5m7-7h4v2c0 3-2 5-5 5m-3 1v4m-4 2h8" /> },
  streak: { viewBox: "0 0 24 24", content: <path d="M13 2c1 5-3 5-1 9 1-2 3-3 4-5 3 4 4 7 2 11-2 4-8 5-11 1-4-5 1-9 6-16Z" /> },
  partners: { viewBox: "0 0 24 24", content: <><circle cx="8" cy="7" r="3" /><circle cx="17" cy="8" r="2.5" /><path d="M2.5 20c.7-4.3 2.5-6.5 5.5-6.5s4.8 2.2 5.5 6.5m.2-5.4c3.9-.6 6.4 1.3 7.3 5.4" /><path d="m11.2 12 1.1 1.1 1.4-1.5" /></> },
  regular: { viewBox: "0 0 24 24", content: <path d="M12 3a9 9 0 1 0 9 9M12 7v5l3 2m3-11v5h5" /> },
  fleet: { viewBox: "0 0 24 24", content: <path d="M3 14h18l-3 5H7l-4-5Zm4 0V7h9l3 7M9 7V3l6 4" /> },
  seasoned: { viewBox: "0 0 24 24", content: <><path d="M12 2.8 15 5l3.7-.2.7 3.6 2.3 2.9-2.3 2.9-.7 3.6-3.7-.2-3 2.2-3-2.2-3.7.2-.7-3.6-2.3-2.9 2.3-2.9.7-3.6L9 5l3-2.2Z" /><path d="m8.5 11.8 2.2 2.1 4.7-5" /></> },
  sportsmanship: { viewBox: "0 0 24 24", content: <><path d="m3 12 4.2-4.2 3 2.2 3.5-2.7L21 13" /><path d="m6 15 3.4 3.3c.8.8 2 .8 2.8 0l5.9-5.9M8.4 13l2.5 2.3m.1-5.5 2.1 2c.8.7 2 .7 2.7-.1l1.1-1.2" /><path d="m3 12 3 3m15-2-2.9 3" /></> },
  welcome: { viewBox: "0 0 24 24", content: <path d="M12 21s-8-5-8-11a4 4 0 0 1 7-3l1 2 1-2a4 4 0 0 1 7 3c0 6-8 11-8 11Z" /> },
  teamwork: { viewBox: "0 0 24 24", content: <><circle cx="7" cy="7" r="2.5" /><circle cx="17" cy="7" r="2.5" /><path d="M2.5 18c.5-3.4 2-5.2 4.5-5.2 1.7 0 2.9.8 3.7 2.3m10.8 2.9c-.5-3.4-2-5.2-4.5-5.2-1.7 0-2.9.8-3.7 2.3" /><path d="M12 20s-3.4-2.1-3.4-4.5a1.9 1.9 0 0 1 3.4-1.2 1.9 1.9 0 0 1 3.4 1.2C15.4 17.9 12 20 12 20Z" /></> },
  ambassador: { viewBox: "0 0 24 24", content: <><path d="M5 21V3" /><path d="M6 4h12l-3.2 4L18 12H6Z" /><path d="M3 21h7" /><circle cx="5" cy="3" r="1" /></> },
};

function MeritMark({ icon }: { icon: MeritIconKey }) {
  const spec = meritIcons[icon];
  return (
    <svg viewBox={spec.viewBox} aria-hidden="true">
      {spec.content}
    </svg>
  );
}

export type MeritItem = {
  id: string;
  name: string;
  description: string;
  iconKey: MeritIconKey;
  awardType: "automatic" | "manual";
  earned: boolean;
  count: number;
  awardedAt: string | null;
};

const POPOVER_WIDTH = 272;
const EDGE_GAP = 16;
const ROW_GAP = 14;
const ARROW_MARGIN = 22;
const NAV_CLEARANCE = 96;

type PopoverPosition = { top: number; left: number; arrow: number; placement: "above" | "below" };

export default function MeritGrid({ merits }: { merits: MeritItem[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [position, setPosition] = useState<PopoverPosition | null>(null);
  const badgeRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openId) return;

    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (popoverRef.current?.contains(target)) return;
      if (openId && badgeRefs.current[openId]?.contains(target)) return;
      setOpenId(null);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        const trigger = openId ? badgeRefs.current[openId] : null;
        setOpenId(null);
        trigger?.focus();
      }
    }
    function onReflow() {
      setOpenId(null);
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onReflow);
    window.addEventListener("scroll", onReflow, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onReflow);
      window.removeEventListener("scroll", onReflow, true);
    };
  }, [openId]);

  function toggle(id: string) {
    if (openId === id) {
      setOpenId(null);
      return;
    }
    const trigger = badgeRefs.current[id];
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect(),
      spaceBelow = window.innerHeight - NAV_CLEARANCE - rect.bottom,
      placement: "above" | "below" = spaceBelow < 140 && rect.top > 140 ? "above" : "below",
      centerX = rect.left + rect.width / 2,
      left = Math.min(
        Math.max(centerX - POPOVER_WIDTH / 2, EDGE_GAP),
        window.innerWidth - EDGE_GAP - POPOVER_WIDTH,
      ),
      arrow = Math.min(
        Math.max(centerX - left, ARROW_MARGIN),
        POPOVER_WIDTH - ARROW_MARGIN,
      ),
      top = placement === "below" ? rect.bottom + ROW_GAP : rect.top - ROW_GAP;
    setPosition({ top, left, arrow, placement });
    setOpenId(id);
  }

  const active = openId ? merits.find((merit) => merit.id === openId) : null;

  return (
    <div className="leaderMeritGrid">
      {merits.map((merit) => (
        <button
          type="button"
          key={merit.id}
          ref={(el) => { badgeRefs.current[merit.id] = el; }}
          className={`leaderMeritBadge ${merit.earned ? "earned" : "locked"}`}
          aria-expanded={openId === merit.id}
          aria-haspopup="dialog"
          onClick={() => toggle(merit.id)}
        >
          <span className="leaderMeritMedallion">
            <i><MeritMark icon={merit.iconKey} /></i>
            {merit.awardType === "manual" && merit.count > 0 && <b className="leaderMeritCount">{merit.count}</b>}
          </span>
          <strong>{merit.name}</strong>
          <small>{merit.earned ? "Earned" : "Locked"}</small>
        </button>
      ))}

      {active && position && (
        <div
          ref={popoverRef}
          className="leaderMeritPopover"
          role="dialog"
          aria-label={active.name}
          data-placement={position.placement}
          style={{
            top: position.placement === "below" ? position.top : undefined,
            bottom: position.placement === "above" ? window.innerHeight - position.top : undefined,
            left: position.left,
            width: POPOVER_WIDTH,
            ["--merit-arrow" as string]: `${position.arrow}px`,
          }}
        >
          <header>
            <strong>{active.name}</strong>
            <button type="button" aria-label="Close" onClick={() => setOpenId(null)}>
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3 3 13" /></svg>
            </button>
          </header>
          <p>{active.description}</p>
          <small>
            {active.earned
              ? active.awardedAt
                ? `Last earned ${new Date(active.awardedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`
                : "Earned"
              : "Not earned yet"}
          </small>
        </div>
      )}
    </div>
  );
}
