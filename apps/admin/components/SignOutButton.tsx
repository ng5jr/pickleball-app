"use client";
import { startNavigation } from "@rcyc/design-system/navigation-loading";

import { useEffect, useRef, useState } from "react";
import { signOut } from "firebase/auth";
import { firebaseAuth } from "../lib/firebase-client";
import styles from "./SignOutButton.module.css";

export default function SignOutButton() {
  const [loading, setLoading] = useState(false),
    [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent && event.key === "Escape")
        setOpen(false);
      if (
        event instanceof MouseEvent &&
        menuRef.current &&
        !menuRef.current.contains(event.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  async function leave() {
    if (loading) return;
    setLoading(true);
    try {
      await Promise.allSettled([
        signOut(firebaseAuth),
        fetch("/api/session", { method: "DELETE" }),
      ]);
    } finally {
      startNavigation("Signing out securely…");
      window.location.replace("/login");
    }
  }
  return (
    <div className={styles.menuRoot} ref={menuRef}>
      <button
        className={`${styles.trigger} ${open ? styles.triggerOpen : ""}`}
        onClick={() => setOpen((value) => !value)}
        aria-label="Open administrator menu"
        aria-expanded={open}
        aria-haspopup="menu"
      />
      {open && (
        <div className={styles.menu} role="menu">
          <button role="menuitem" onClick={leave} disabled={loading}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M14 8V5H5v14h9v-3M10 12h10m-3-3 3 3-3 3" />
            </svg>
            <span>
              <strong>{loading ? "Signing out…" : "Sign out"}</strong>
              <small>End this administrator session</small>
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
