import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { adminDb } from "../../../../../lib/firebase-admin";
import { getAdminSession } from "../../../../../lib/session";

export async function PATCH(
  _request: Request,
  context: { params: Promise<{ matchId: string }> },
) {
  const session = await getAdminSession();
  if (!session)
    return NextResponse.json({ error: "Session expired." }, { status: 401 });

  const { matchId } = await context.params;
  const matchRef = adminDb.collection("matches").doc(matchId);

  try {
    await adminDb.runTransaction(async (transaction) => {
      const match = await transaction.get(matchRef);
      const data = match.data();
      if (!match.exists || !data?.tournamentId) throw new Error("NOT_FOUND");
      if (!session.yachtIds.includes(String(data.yachtId)))
        throw new Error("FORBIDDEN");
      if (data.status !== "ready") throw new Error("NOT_READY");

      const players = [...(data.teamA ?? []), ...(data.teamB ?? [])].map(String);
      const attendance = (data.attendance ?? {}) as Record<string, string>;
      if (!players.length || !players.every((id) => attendance[id] === "checked_in"))
        throw new Error("CHECK_IN");

      const voyageMatches = await transaction.get(
        adminDb
          .collection("matches")
          .where("voyageId", "==", String(data.voyageId)),
      );
      if (
        voyageMatches.docs.some(
          (candidate) =>
            candidate.id !== matchId && candidate.data().status === "in_progress",
        )
      )
        throw new Error("COURT_BUSY");

      transaction.update(matchRef, {
        status: "in_progress",
        startedAt: FieldValue.serverTimestamp(),
        startedBy: session.uid,
      });
      transaction.update(
        adminDb.collection("tournaments").doc(String(data.tournamentId)),
        { status: "in_progress", updatedAt: FieldValue.serverTimestamp() },
      );
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "NOT_FOUND")
      return NextResponse.json({ error: "Tournament match not found." }, { status: 404 });
    if (code === "FORBIDDEN")
      return NextResponse.json({ error: "Access denied." }, { status: 403 });
    if (code === "CHECK_IN")
      return NextResponse.json({ error: "Check in every player before starting the game." }, { status: 409 });
    if (code === "COURT_BUSY")
      return NextResponse.json({ error: "Another game is already live on the only court." }, { status: 409 });
    return NextResponse.json({ error: "This game is no longer ready to start." }, { status: 409 });
  }
}
