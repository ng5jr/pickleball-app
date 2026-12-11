"use client";

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import NavigationLoadingOverlay, {
  startNavigation,
} from "@rcyc/design-system/navigation-loading";

const icons: Record<string, ReactNode> = {
  home: <path className="iconDraw" d="m3 11 9-8 9 8v10h-6v-6H9v6H3Z" />,
  programme: (
    <>
      <g className="racket">
        <rect
          className="racketHead"
          x="2.6"
          y="1.6"
          width="9.6"
          height="11.6"
          rx="2.7"
          transform="rotate(-38 7.4 7.4)"
        />
        <circle className="racketHole" cx="7.4" cy="7.4" r="0.9" transform="rotate(-38 7.4 7.4)" />
        <path className="racketThroat" d="m11.6 12.4 0.8 0.8" />
        <path className="racketHandle" d="m12.6 13.4 2.6 2.6" />
        <path className="racketGrip" d="m14.6 15.4 3.6 3.6" />
      </g>
      <path className="ballTrail" d="M17.5 7.1c1.1-.8 2.1-1.1 3-1.1" />
      <circle className="ball" cx="21" cy="5.7" r="1.45" />
    </>
  ),
  matches: (
    <>
      <path className="matchSheet" d="M5 3h14v18H5z" />
      <path className="matchLines" d="M9 8h6m-6 4h6m-6 4h3" />
    </>
  ),
  tournaments: (
    <>
      <path
        className="trophy"
        d="M8 4h8v3c0 4-2 6-4 6s-4-2-4-6V4Zm0 2H4v2c0 3 2 5 5 5m7-7h4v2c0 3-2 5-5 5m-3 0v4m-4 3h8"
      />
      <path className="trophyShine" d="m 19 2 l 0 -3 m 4 8 h 3 m -4 -4 l 2 -2" />
    </>
  ),
  leaderboard: (
    <>
      <path className="bar barOne" d="M8 20H4v-7h4z" />
      <path className="bar barTwo" d="M14 20h-4V4h4z" />
      <path className="bar barThree" d="M20 20h-4v-11h4z" />
    </>
  ),
  stats: (
    <>
      <circle className="profileHead" cx="12" cy="8" r="4" />
      <path className="profileBody" d="M4 21c1-5 4-7 8-7s7 2 8 7" />
    </>
  ),
};
const items = [
  ["home", "/", "Home"],
  ["programme", "/scheduler", "Play"],
  ["tournaments", "/tournaments", "Tournaments"],
  ["matches", "/matches", "Matches"],
  ["leaderboard", "/leaderboard", "Leaderboard"],
  ["stats", "/stats", "My stats"],
] as const;
function activeFor(pathname: string) {
  if (pathname === "/") return "home";
  if (
    pathname === "/scheduler" ||
    pathname === "/programme" ||
    pathname.startsWith("/activities/")
  )
    return "programme";
  if (pathname.startsWith("/tournaments")) return "tournaments";
  if (pathname.startsWith("/matches")) return "matches";
  if (pathname.startsWith("/leaderboard") || pathname.startsWith("/leaders"))
    return "leaderboard";
  if (pathname.startsWith("/stats")) return "stats";
  return "";
}

const SWIPE_DISTANCE_THRESHOLD = 70;
const SWIPE_FLICK_DISTANCE = 30;
const SWIPE_FLICK_VELOCITY = 0.5;
const SWIPE_LOCK_DISTANCE = 12;
const SWIPE_AXIS_RATIO = 1.6;

export function GuestLayoutShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const active = activeFor(pathname);
  const [animating, setAnimating] = useState<string | null>(null);
  const [navigating, setNavigating] = useState<string | null>(null);
  const animationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const navigationSettleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const navigationStartedAt = useRef(0);
  const navigationFromPath = useRef(pathname);
  const mainRef = useRef<HTMLElement>(null);
  const activeRef = useRef(active);
  const navigatingRef = useRef(navigating);
  const pathnameRef = useRef(pathname);
  activeRef.current = active;
  navigatingRef.current = navigating;
  pathnameRef.current = pathname;
  useEffect(() => {
    if (!navigating || pathname === navigationFromPath.current) return;
    const elapsed = performance.now() - navigationStartedAt.current,
      cycle = 650,
      remaining = cycle - (elapsed % cycle);
    if (navigationSettleTimer.current)
      clearTimeout(navigationSettleTimer.current);
    navigationSettleTimer.current = setTimeout(() => {
      setNavigating(null);
      navigationSettleTimer.current = null;
    }, remaining < 24 ? 0 : remaining);
  }, [pathname, navigating]);
  useEffect(
    () => () => {
      if (animationTimer.current) clearTimeout(animationTimer.current);
      if (navigationSettleTimer.current)
        clearTimeout(navigationSettleTimer.current);
    },
    [],
  );
  useEffect(() => {
    const observeInternalNavigation = (event: globalThis.MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const anchor = (event.target as Element | null)?.closest(
        "a[href]",
      ) as HTMLAnchorElement | null;
      if (
        !anchor ||
        anchor.dataset.loadingManual === "true" ||
        anchor.target === "_blank" ||
        anchor.hasAttribute("download")
      )
        return;
      const destination = new URL(anchor.href, window.location.href);
      if (
        destination.origin !== window.location.origin ||
        (destination.pathname === window.location.pathname &&
          destination.search === window.location.search)
      )
        return;
      const destinationSection = activeFor(destination.pathname);
      if (!destinationSection) return;
      if (animationTimer.current) clearTimeout(animationTimer.current);
      setAnimating(destinationSection);
      setNavigating(destinationSection);
      navigationFromPath.current = window.location.pathname;
      navigationStartedAt.current = performance.now();
      animationTimer.current = setTimeout(() => {
        setAnimating(null);
        animationTimer.current = null;
      }, 650);
    };
    document.addEventListener("click", observeInternalNavigation, true);
    return () =>
      document.removeEventListener("click", observeInternalNavigation, true);
  }, []);

  function goTo(key: string, href: string, label: string) {
    if (navigatingRef.current) return;
    if (animationTimer.current) clearTimeout(animationTimer.current);
    setAnimating(key);
    animationTimer.current = setTimeout(() => {
      setAnimating(null);
      animationTimer.current = null;
    }, 650);
    if (activeRef.current !== key) {
      setNavigating(key);
      navigationFromPath.current = pathnameRef.current;
      navigationStartedAt.current = performance.now();
      startNavigation(`Opening ${label.toLowerCase()}…`);
      router.push(href);
    }
  }

  function navigate(
    event: MouseEvent<HTMLAnchorElement>,
    key: string,
    href: string,
    label: string,
  ) {
    if (
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    )
      return;
    event.preventDefault();
    goTo(key, href, label);
  }

  useEffect(() => {
    const main = mainRef.current;
    if (!main) return;
    let start: { x: number; y: number; time: number } | null = null;
    let locked = false;
    let abandoned = false;

    function onTouchStart(event: TouchEvent) {
      if (navigatingRef.current || event.touches.length !== 1) return;
      if ((event.target as HTMLElement | null)?.closest("[data-no-swipe-nav]")) return;
      const touch = event.touches[0]!;
      start = { x: touch.clientX, y: touch.clientY, time: Date.now() };
      locked = false;
      abandoned = false;
    }

    function onTouchMove(event: TouchEvent) {
      if (!start || abandoned || event.touches.length !== 1) return;
      const touch = event.touches[0]!,
        dx = touch.clientX - start.x,
        dy = touch.clientY - start.y;
      if (!locked) {
        if (Math.abs(dx) > SWIPE_LOCK_DISTANCE && Math.abs(dx) > Math.abs(dy) * SWIPE_AXIS_RATIO) {
          locked = true;
        } else if (Math.abs(dy) > SWIPE_LOCK_DISTANCE) {
          abandoned = true;
          return;
        }
      }
      if (locked && event.cancelable) event.preventDefault();
    }

    function onTouchEnd(event: TouchEvent) {
      if (!start) return;
      const touch = event.changedTouches[0]!,
        dx = touch.clientX - start.x,
        elapsed = Math.max(1, Date.now() - start.time),
        wasLocked = locked;
      start = null;
      locked = false;
      if (abandoned || !wasLocked) return;
      const velocity = Math.abs(dx) / elapsed,
        qualifies =
          Math.abs(dx) >= SWIPE_DISTANCE_THRESHOLD ||
          (Math.abs(dx) >= SWIPE_FLICK_DISTANCE && velocity >= SWIPE_FLICK_VELOCITY);
      if (!qualifies) return;
      const currentIndex = items.findIndex(([key]) => key === activeRef.current);
      if (currentIndex === -1) return;
      const targetIndex = currentIndex + (dx < 0 ? 1 : -1);
      if (targetIndex < 0 || targetIndex >= items.length) return;
      const [key, href, label] = items[targetIndex]!;
      goTo(key, href, label);
    }

    main.addEventListener("touchstart", onTouchStart, { passive: true });
    main.addEventListener("touchmove", onTouchMove, { passive: false });
    main.addEventListener("touchend", onTouchEnd, { passive: true });
    main.addEventListener("touchcancel", onTouchEnd, { passive: true });
    return () => {
      main.removeEventListener("touchstart", onTouchStart);
      main.removeEventListener("touchmove", onTouchMove);
      main.removeEventListener("touchend", onTouchEnd);
      main.removeEventListener("touchcancel", onTouchEnd);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (pathname === "/entry") {
    return (
      <>
        {children}
        <NavigationLoadingOverlay />
      </>
    );
  }

  return (
    <div className="guestShell">
      <a className="skip" href="#content">
        Skip to content
      </a>
      <header className="guestHeader">
        <a href="/">
          <img
            src="/brand/rcyc-primary.png"
            alt="The Ritz-Carlton Yacht Collection"
          />
        </a>
      </header>
      <main id="content" ref={mainRef}>
        <div className="guestRouteContent">{children}</div>
        <NavigationLoadingOverlay contained />
      </main>
      <nav className="bottomNav" aria-label="Guest navigation">
        {items.map(([key, href, label]) => {
          const displayActive = navigating ?? active;
          return (
          <a
            key={key}
            href={href}
            data-nav={key}
            data-loading-manual="true"
            className={`${displayActive === key ? "active" : ""} ${animating === key ? "animating" : ""} ${navigating === key ? "navigating" : ""}`.trim()}
            aria-current={displayActive === key ? "page" : undefined}
            aria-busy={navigating === key || undefined}
            onClick={(event) => navigate(event, key, href, label)}
          >
            <span className="navGlyph" aria-hidden="true">
              <svg viewBox="0 0 24 24">{icons[key]}</svg>
            </span>
            <span className="navLabel">{label}</span>
          </a>
          );
        })}
      </nav>
    </div>
  );
}

export default function GuestFrame({
  children,
}: {
  active: string;
  name: string;
  children: ReactNode;
}) {
  return <>{children}</>;
}
