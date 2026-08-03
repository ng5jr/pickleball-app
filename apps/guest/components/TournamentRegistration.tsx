"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
export default function TournamentRegistration({ tournamentId, status, tournamentStatus }: { tournamentId: string; status: string | null; tournamentStatus: string }) {
  const router = useRouter(), [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function change(method: "POST" | "DELETE") { setBusy(true); setError(""); const response = await fetch(`/api/tournaments/${tournamentId}/registration`, { method }); const result = await response.json().catch(() => ({})); setBusy(false); if (!response.ok) return setError(result.error ?? "Registration could not be updated."); router.refresh(); }
  if (tournamentStatus !== "published") return <div className="tournamentRegistrationState">Registration closed</div>;
  return <div className="tournamentRegistration">{status === "registered" ? <><strong>You are registered</strong><button disabled={busy} onClick={() => change("DELETE")}>Withdraw</button></> : <button disabled={busy} onClick={() => change("POST")}>{busy ? "Joining…" : "Join tournament"}</button>}{error && <p role="alert">{error}</p>}</div>;
}
