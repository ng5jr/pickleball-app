import { NextResponse } from "next/server";
import { adminDb } from "../../../../../lib/firebase-admin";
import { getAdminSession } from "../../../../../lib/session";
import { recordWalkover } from "../../../../../lib/tournament";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ matchId: string }> },
) {
  const session = await getAdminSession();
  if (!session)
    return NextResponse.json({ error: "Session expired." }, { status: 401 });
  const { matchId } = await context.params,
    match = await adminDb.collection("matches").doc(matchId).get();
  if (!match.exists)
    return NextResponse.json({ error: "Match not found." }, { status: 404 });
  if (!session.yachtIds.includes(String(match.data()?.yachtId)))
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  const body = (await request.json().catch(() => null)) as {
    winner?: "A" | "B";
  } | null;
  if (body?.winner !== "A" && body?.winner !== "B")
    return NextResponse.json(
      { error: "Select the advancing team." },
      { status: 400 },
    );
  try {
    await recordWalkover(matchId, body.winner, session.uid);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "This match can no longer be resolved as a walkover." },
      { status: 409 },
    );
  }
}
