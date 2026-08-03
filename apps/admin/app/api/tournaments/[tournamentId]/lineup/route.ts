import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { adminDb } from "../../../../../lib/firebase-admin";
import { getAdminSession } from "../../../../../lib/session";

type LineupMatch = { id: string; teamA: string[]; teamB: string[] };

export async function PATCH(
  request: Request,
  context: { params: Promise<{ tournamentId: string }> },
) {
  const session = await getAdminSession();
  if (!session)
    return NextResponse.json({ error: "Session expired." }, { status: 401 });
  const { tournamentId } = await context.params;
  const tournament = await adminDb
    .collection("tournaments")
    .doc(tournamentId)
    .get();
  if (!tournament.exists)
    return NextResponse.json(
      { error: "Tournament not found." },
      { status: 404 },
    );
  if (!session.yachtIds.includes(String(tournament.data()?.yachtId)))
    return NextResponse.json({ error: "Access denied." }, { status: 403 });

  const body = (await request.json().catch(() => null)) as {
    matches?: LineupMatch[];
  } | null;
  if (!Array.isArray(body?.matches))
    return NextResponse.json({ error: "Invalid lineup." }, { status: 400 });

  const snapshot = await adminDb
    .collection("matches")
    .where("tournamentId", "==", tournamentId)
    .get();
  const opening = snapshot.docs.filter((doc) => Number(doc.data().round) === 1);
  const laterStarted = snapshot.docs.some(
    (doc) => Number(doc.data().round) > 1 && doc.data().status === "completed",
  );
  if (
    laterStarted ||
    opening.some(
      (doc) =>
        doc.data().status !== "ready" ||
        Object.values(doc.data().attendance ?? {}).some(
          (value) => value !== "pending",
        ),
    )
  )
    return NextResponse.json(
      { error: "The draw is locked after check-in or play begins." },
      { status: 409 },
    );

  const currentIds = opening
    .flatMap((doc) => [
      ...(doc.data().teamA ?? []),
      ...(doc.data().teamB ?? []),
    ])
    .map(String)
    .sort();
  const submittedIds = body.matches
    .flatMap((match) => [...match.teamA, ...match.teamB])
    .map(String)
    .sort();
  const expectedMatchIds = opening.map((doc) => doc.id).sort();
  const submittedMatchIds = body.matches.map((match) => match.id).sort();
  if (
    JSON.stringify(currentIds) !== JSON.stringify(submittedIds) ||
    new Set(submittedIds).size !== submittedIds.length ||
    JSON.stringify(expectedMatchIds) !== JSON.stringify(submittedMatchIds)
  )
    return NextResponse.json(
      { error: "Every player must appear exactly once in the opening draw." },
      { status: 400 },
    );

  const batch = adminDb.batch();
  body.matches.forEach((match) => {
    const ref = adminDb.collection("matches").doc(match.id);
    batch.update(ref, {
      teamA: match.teamA,
      teamB: match.teamB,
      playerIds: [...match.teamA, ...match.teamB],
      lineupUpdatedAt: FieldValue.serverTimestamp(),
      lineupUpdatedBy: session.uid,
    });
  });
  batch.update(tournament.ref, {
    lineupUpdatedAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  await batch.commit();
  return NextResponse.json({ ok: true });
}
