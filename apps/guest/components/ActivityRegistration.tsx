"use client";

import { useState } from "react";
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
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    joined = ["registered", "waitlisted"].includes(String(registrationStatus));
  if (status !== "published") return null;
  async function update() {
    setBusy(true);
    setNotice("");
    const response = await fetch(`/api/events/${eventId}/registration`, {
      method: joined ? "DELETE" : "POST",
    });
    const contentType = response.headers.get("content-type") ?? "";
    const result = contentType.includes("application/json")
      ? ((await response.json()) as { error?: string; status?: string })
      : { error: "The registration service is temporarily unavailable." };
    setBusy(false);
    if (!response.ok) {
      setNotice(result.error ?? "Unable to update your place.");
      return;
    }
    setNotice(
      joined
        ? "Your registration has been withdrawn."
        : result.status === "waitlisted"
          ? "You joined the waitlist."
          : "Your place is confirmed.",
    );
    router.refresh();
  }
  return (
    <div className="activityRegistration">
      <button
        className={joined ? "activityWithdraw" : ""}
        disabled={busy}
        onClick={update}
      >
        {busy
          ? "Updating…"
          : registrationStatus === "registered"
            ? "Withdraw registration"
            : registrationStatus === "waitlisted"
              ? "Leave waitlist"
              : full
                ? "Join waitlist"
                : "Reserve my place"}
      </button>
      {notice && <span role="status">{notice}</span>}
    </div>
  );
}
