"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import styles from "./navigation-loading.module.css";

const eventName = "rcyc:navigation-start";

export function startNavigation(description = "Loading the next view…") {
  if (typeof window !== "undefined")
    window.dispatchEvent(new CustomEvent(eventName, { detail: description }));
}

function descriptionFor(pathname: string, text = "") {
  if (/\/leaders\//.test(pathname)) return "Opening player profile…";
  if (/\/tournaments\//.test(pathname)) return "Opening tournament management…";
  if (pathname === "/tournaments") return "Opening tournaments…";
  if (/\/voyages\//.test(pathname)) return "Opening voyage details…";
  if (pathname === "/voyages") return "Opening voyages…";
  if (/\/activities\//.test(pathname) || /\/programme\//.test(pathname))
    return "Opening activity…";
  if (pathname === "/matches") return "Loading matches…";
  if (pathname === "/leaderboard") return "Loading leaderboard…";
  if (pathname === "/scheduler" || pathname === "/programme")
    return "Loading the programme…";
  if (pathname === "/stats") return "Loading your player profile…";
  return text ? `Opening ${text.toLowerCase()}…` : "Loading the next view…";
}

export default function NavigationLoadingOverlay({
  contained = false,
}: {
  contained?: boolean;
}) {
  const pathname = usePathname();
  const [description, setDescription] = useState("");

  useEffect(() => {
    setDescription("");
    document.body.removeAttribute("aria-busy");
  }, [pathname]);

  useEffect(() => {
    const begin = (value: string) => {
      setDescription(value);
      document.body.setAttribute("aria-busy", "true");
    };
    const onCustom = (event: Event) =>
      begin((event as CustomEvent<string>).detail || "Loading the next view…");
    const onClick = (event: MouseEvent) => {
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
        anchor.target === "_blank" ||
        anchor.hasAttribute("download")
      )
        return;
      if (anchor.dataset.loadingManual === "true") return;
      const destination = new URL(anchor.href, window.location.href);
      if (destination.origin !== window.location.origin) return;
      if (
        destination.pathname === window.location.pathname &&
        destination.search === window.location.search
      )
        return;
      begin(
        anchor.dataset.loadingDescription ||
          descriptionFor(
            destination.pathname,
            anchor.textContent?.trim() ?? "",
          ),
      );
    };
    const clear = () => {
      setDescription("");
      document.body.removeAttribute("aria-busy");
    };
    window.addEventListener(eventName, onCustom);
    window.addEventListener("pageshow", clear);
    window.addEventListener("popstate", clear);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener(eventName, onCustom);
      window.removeEventListener("pageshow", clear);
      window.removeEventListener("popstate", clear);
      document.removeEventListener("click", onClick, true);
      document.body.removeAttribute("aria-busy");
    };
  }, []);

  if (!description) return null;
  return (
    <div
      className={`${styles.overlay} ${contained ? styles.contained : ""}`}
      role="status"
      aria-live="polite"
      aria-label={description}
    >
      <div className={styles.indicator} aria-hidden="true">
        <span />
        <i />
      </div>
      <div className={styles.copy}>
        <small>PLEASE WAIT</small>
        <strong>{description}</strong>
        <span>The latest information is being prepared.</span>
      </div>
    </div>
  );
}
