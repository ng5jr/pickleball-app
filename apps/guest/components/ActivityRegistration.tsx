"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

export default function ActivityRegistration({
  eventId,
  status,
  registrationStatus,
  full,
}: {
  eventId: string;
  status: string;
  registrationStatus: string | null;
  full: boolean;
}) {
  const router = useRouter(),
    [pending, startTransition] = useTransition(),
    [submitting, setSubmitting] = useState(false),
    [notice, setNotice] = useState(""),
    pendingNotice = useRef(""),
    joined = registrationStatus === "registered",
    busy = submitting || pending;
  if (status !== "published") return null;

  useEffect(() => {
    if (!pending && pendingNotice.current) {
      setNotice(pendingNotice.current);
      pendingNotice.current = "";
    }
  }, [pending]);

  async function update() {
    setSubmitting(true);
    setNotice("");
    const response = await fetch(`/api/events/${eventId}/registration`, {
      method: joined ? "DELETE" : "POST",
    });
    const contentType = response.headers.get("content-type") ?? "";
    const result = contentType.includes("application/json")
      ? ((await response.json()) as { error?: string; status?: string })
      : { error: "The registration service is temporarily unavailable." };
    setSubmitting(false);
    if (!response.ok) {
      setNotice(result.error ?? "Unable to update your place.");
      return;
    }
    pendingNotice.current = joined
      ? "Your registration has been withdrawn."
      : "Your place is confirmed.";
    startTransition(() => {
      router.refresh();
    });
  }

  if (!joined && full)
    return (
      <div className="activityRegistration">
        <button disabled>Activity full</button>
      </div>
    );

  return (
    <div className="activityRegistration">
      <button
        className={joined ? "activityWithdraw" : ""}
        disabled={busy}
        aria-busy={busy}
        onClick={update}
      >
        {busy && <i className="activitySpinner" aria-hidden="true" />}
        {busy ? "Updating…" : joined ? "Withdraw registration" : "Reserve my place"}
      </button>
      {notice && !busy && <span role="status">{notice}</span>}
    </div>
  );
}
