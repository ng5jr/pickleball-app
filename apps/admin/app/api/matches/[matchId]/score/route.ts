import { NextResponse } from "next/server";
import { adminDb } from "../../../../../lib/firebase-admin";
import { getAdminSession } from "../../../../../lib/session";
import { recordMatchScore } from "../../../../../lib/tournament";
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
    scoreA?: number;
    scoreB?: number;
  } | null;
  try {
    await recordMatchScore(
      matchId,
      Number(body?.scoreA),
      Number(body?.scoreB),
      session.uid,
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    return NextResponse.json(
      {
        error:
          code === "SCORE"
            ? "Enter two different whole-number scores."
            : code === "LOCKED"
              ? "This match is not ready or already has a score."
              : "The score could not be saved.",
      },
      { status: 409 },
    );
  }
}
