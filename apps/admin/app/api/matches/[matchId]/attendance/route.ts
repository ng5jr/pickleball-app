import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { adminDb } from "../../../../../lib/firebase-admin";
import { getAdminSession } from "../../../../../lib/session";
import { recordWalkover } from "../../../../../lib/tournament";

type AttendanceStatus = "checked_in" | "no_show" | "pending";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ matchId: string }> },
) {
  const session = await getAdminSession();
  if (!session)
    return NextResponse.json({ error: "Session expired." }, { status: 401 });

  const { matchId } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    playerId?: string;
    status?: AttendanceStatus;
  } | null;
  const playerId = String(body?.playerId ?? "");
  if (
    !playerId ||
    !["checked_in", "no_show", "pending"].includes(String(body?.status))
  )
    return NextResponse.json(
      { error: "Invalid attendance update." },
      { status: 400 },
    );

  const matchRef = adminDb.collection("matches").doc(matchId);
  const match = await matchRef.get();
  const data = match.data();
  if (!match.exists || !data?.tournamentId)
    return NextResponse.json(
      { error: "Tournament match not found." },
      { status: 404 },
    );
  if (!session.yachtIds.includes(String(data.yachtId)))
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  if (data.status !== "ready")
    return NextResponse.json(
      { error: "Attendance is locked for this match." },
      { status: 409 },
    );

  const teamA = (data.teamA ?? []).map(String);
  const teamB = (data.teamB ?? []).map(String);
  if (![...teamA, ...teamB].includes(playerId))
    return NextResponse.json(
      { error: "Player is not in this match." },
      { status: 400 },
    );

  const attendance = {
    ...((data.attendance ?? {}) as Record<string, AttendanceStatus>),
    [playerId]: body!.status!,
  };

  try {
    if (body?.status === "no_show") {
      const winner = teamA.includes(playerId) ? "B" : "A";
      await recordWalkover(matchId, winner, session.uid);
      await matchRef.update({
        attendance,
        noShowPlayerId: playerId,
        attendanceUpdatedAt: FieldValue.serverTimestamp(),
      });
      return NextResponse.json({ ok: true, walkover: true });
    }

    await matchRef.update({
      attendance,
      attendanceUpdatedAt: FieldValue.serverTimestamp(),
      attendanceUpdatedBy: session.uid,
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Attendance could not be updated. Refresh and try again." },
      { status: 409 },
    );
  }
}
