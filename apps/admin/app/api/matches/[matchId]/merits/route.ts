import { meritDefinition } from "@rcyc/domain";
import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { adminDb } from "../../../../../lib/firebase-admin";
import { getAdminSession } from "../../../../../lib/session";

export async function POST(
  request: Request,
  context: { params: Promise<{ matchId: string }> },
) {
  const session = await getAdminSession();
  if (!session)
    return NextResponse.json({ error: "Session expired." }, { status: 401 });
  const { matchId } = await context.params,
    body = (await request.json().catch(() => null)) as {
      playerId?: string;
      meritId?: string;
    } | null,
    playerId = String(body?.playerId ?? "").trim(),
    meritId = String(body?.meritId ?? "").trim(),
    merit = meritDefinition(meritId);
  if (!playerId || !merit || merit.awardType !== "manual")
    return NextResponse.json(
      { error: "Select a player and a community merit." },
      { status: 400 },
    );
  const matchRef = adminDb.collection("matches").doc(matchId),
    awardRef = adminDb
      .collection("playerBadgeAwards")
      .doc(`${playerId}__${meritId}__${matchId}`),
    legacyAwardRef = adminDb
      .collection("playerBadgeAwards")
      .doc(`${playerId}__${meritId}`),
    auditRef = adminDb.collection("auditLogs").doc();
  try {
    await adminDb.runTransaction(async (transaction) => {
      const [match, existing, legacy] = await Promise.all([
        transaction.get(matchRef),
        transaction.get(awardRef),
        transaction.get(legacyAwardRef),
      ]);
      if (!match.exists) throw new Error("MISSING");
      if (!session.yachtIds.includes(String(match.data()?.yachtId)))
        throw new Error("ACCESS");
      if (match.data()?.status !== "completed") throw new Error("LOCKED");
      const players = [
        ...(match.data()?.teamA ?? []),
        ...(match.data()?.teamB ?? []),
      ].map(String);
      if (!players.includes(playerId)) throw new Error("PLAYER");
      if (existing.exists && !existing.data()?.revokedAt)
        throw new Error("EXISTS");
      if (
        legacy.exists &&
        !legacy.data()?.revokedAt &&
        legacy.data()?.sourceId === matchId
      )
        throw new Error("EXISTS");
      transaction.set(awardRef, {
        shorePaxId: playerId,
        meritId,
        awardType: "manual",
        sourceType: "admin_match_recognition",
        sourceId: matchId,
        tournamentId: match.data()?.tournamentId ?? null,
        yachtId: String(match.data()?.yachtId ?? ""),
        awardedBy: session.uid,
        awardedAt: FieldValue.serverTimestamp(),
        version: 1,
        revokedAt: null,
      });
      transaction.create(auditRef, {
        action: "player_merit_awarded",
        actorId: session.uid,
        actorEmail: session.email,
        shorePaxId: playerId,
        meritId,
        matchId,
        createdAt: FieldValue.serverTimestamp(),
      });
    });
    return NextResponse.json({ ok: true, meritId });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    const messages: Record<string, string> = {
      MISSING: "Match not found.",
      ACCESS: "Access denied.",
      LOCKED: "Recognition is available after the score is saved.",
      PLAYER: "That player did not participate in this match.",
      EXISTS: "This merit was already awarded to this player for this match.",
    };
    return NextResponse.json(
      { error: messages[code] ?? "The merit could not be awarded." },
      { status: code === "ACCESS" ? 403 : code === "MISSING" ? 404 : 409 },
    );
  }
}
