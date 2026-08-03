import { FieldValue } from "firebase-admin/firestore";
import { rcycDurpRating } from "@rcyc/domain";
import { NextResponse } from "next/server";
import { guestDb } from "../../../../../lib/firebase-admin";
import { getGuestSession } from "../../../../../lib/guest-session";

export async function POST(_request: Request, context: { params: Promise<{ tournamentId: string }> }) {
  const session = await getGuestSession();
  if (!session) return NextResponse.json({ error: "Passenger session required." }, { status: 401 });
  const { tournamentId } = await context.params, tournamentRef = guestDb.collection("tournaments").doc(tournamentId), registrationRef = guestDb.collection("tournamentRegistrations").doc(`${tournamentId}_${session.shorePaxId}`), statsRef = guestDb.collection("guestStats").doc(session.shorePaxId);
  try {
    await guestDb.runTransaction(async (transaction) => {
      const [tournament, existing, registrations, stats] = await Promise.all([transaction.get(tournamentRef), transaction.get(registrationRef), transaction.get(guestDb.collection("tournamentRegistrations").where("tournamentId", "==", tournamentId)), transaction.get(statsRef)]);
      if (!tournament.exists || tournament.data()?.voyageId !== session.voyageId || tournament.data()?.status !== "published") throw new Error("UNAVAILABLE");
      if (existing.exists && existing.data()?.status === "registered") throw new Error("EXISTS");
      const active = registrations.docs.filter((doc) => doc.data().status === "registered").length;
      if (active >= Number(tournament.data()?.capacity ?? 0)) throw new Error("FULL");
      transaction.set(registrationRef, { tournamentId, voyageId: session.voyageId, yachtId: tournament.data()?.yachtId, shorePaxId: session.shorePaxId, guestName: session.name, cabinNo: session.cabinNo, rating: rcycDurpRating(stats.data()), ratingSystem: "rcyc_durp_v1", status: "registered", createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      transaction.update(tournamentRef, { registered: active + 1, updatedAt: FieldValue.serverTimestamp() });
    });
    return NextResponse.json({ status: "registered" });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    return NextResponse.json({ error: code === "EXISTS" ? "You already joined this tournament." : code === "FULL" ? "This tournament is full." : "Tournament registration is not available." }, { status: 409 });
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ tournamentId: string }> }) {
  const session = await getGuestSession();
  if (!session) return NextResponse.json({ error: "Passenger session required." }, { status: 401 });
  const { tournamentId } = await context.params, tournamentRef = guestDb.collection("tournaments").doc(tournamentId), registrationRef = guestDb.collection("tournamentRegistrations").doc(`${tournamentId}_${session.shorePaxId}`);
  try { await guestDb.runTransaction(async (transaction) => { const [tournament, registration] = await Promise.all([transaction.get(tournamentRef), transaction.get(registrationRef)]); if (!tournament.exists || tournament.data()?.status !== "published" || !registration.exists || registration.data()?.status !== "registered") throw new Error("LOCKED"); transaction.update(registrationRef, { status: "withdrawn", updatedAt: FieldValue.serverTimestamp() }); transaction.update(tournamentRef, { registered: Math.max(0, Number(tournament.data()?.registered ?? 0) - 1), updatedAt: FieldValue.serverTimestamp() }); }); return NextResponse.json({ ok: true }); } catch { return NextResponse.json({ error: "Registration can no longer be withdrawn." }, { status: 409 }); }
}
