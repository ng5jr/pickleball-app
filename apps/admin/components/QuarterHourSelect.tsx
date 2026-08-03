"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import styles from "./QuarterHourSelect.module.css";

export default function QuarterHourSelect({
  name,
  value,
  options,
  onChange,
  disabled = false,
}: {
  name: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({});
  const root = useRef<HTMLDivElement>(null);

  function toggle() {
    if (open) return setOpen(false);
    const rect = root.current?.getBoundingClientRect();
    if (rect) {
      const width = Math.min(320, window.innerWidth - 24);
      const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
      const estimatedHeight = 270;
      const opensDown = window.innerHeight - rect.bottom >= estimatedHeight;
      setMenuStyle({
        width,
        left,
        top: opensDown ? rect.bottom + 6 : Math.max(12, rect.top - estimatedHeight - 6),
      });
    }
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent && event.key === "Escape")
        setOpen(false);
      if (
        event instanceof MouseEvent &&
        root.current &&
        !root.current.contains(event.target as Node)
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

  return (
    <div className={styles.root} ref={root}>
      <input type="hidden" name={name} value={value} />
      <button
        className={styles.trigger}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={toggle}
      >
        <span>{value || "Select time"}</span>
        <svg viewBox="0 0 12 8" aria-hidden="true">
          <path d="m1 1 5 5 5-5" />
        </svg>
      </button>
      {open && (
        <div className={styles.menu} style={menuStyle} role="listbox" aria-label="Time">
          <div className={styles.menuHead}>15-minute intervals</div>
          <div className={styles.options}>
            {options.map((time) => (
              <button
                type="button"
                role="option"
                aria-selected={time === value}
                className={time === value ? styles.selected : ""}
                key={time}
                onClick={() => {
                  onChange(time);
                  setOpen(false);
                }}
              >
                {time}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
