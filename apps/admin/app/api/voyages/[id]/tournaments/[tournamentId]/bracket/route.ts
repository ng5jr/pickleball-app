import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { legacyEloToDurp } from "@rcyc/domain";
import { adminDb } from "../../../../../../../lib/firebase-admin";
import { getAdminSession } from "../../../../../../../lib/session";

export async function POST(_request: Request, context: { params: Promise<{ id: string; tournamentId: string }> }) {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: "Session expired." }, { status: 401 });
  const { id, tournamentId } = await context.params;
  const ref = adminDb.collection("tournaments").doc(tournamentId), tournament = await ref.get();
  if (!tournament.exists || tournament.data()?.voyageId !== id || !session.yachtIds.includes(String(tournament.data()?.yachtId)))
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  if (!['registration_closed'].includes(String(tournament.data()?.status)))
    return NextResponse.json({ error: "Close registration before generating the bracket." }, { status: 409 });
  const registrations = await adminDb.collection("tournamentRegistrations").where("tournamentId", "==", tournamentId).get();
  const players = registrations.docs.filter((doc) => doc.data().status === "registered").map((doc) => {
    const registration = doc.data(),
      storedRating = Number(registration.rating ?? 1000);
    return {
      id: String(registration.shorePaxId),
      rating: registration.ratingSystem === "rcyc_durp_v1"
        ? storedRating
        : legacyEloToDurp(storedRating),
    };
  });
  const teamSize = Number(tournament.data()?.teamSize ?? 2);
  if (players.length < teamSize * 2 || players.length % teamSize)
    return NextResponse.json({ error: `Registration must produce complete ${teamSize === 2 ? "two-player teams" : "entries"}.` }, { status: 409 });
  if (tournament.data()?.seedingMethod === "random") players.sort(() => Math.random() - .5);
  else players.sort((a, b) => b.rating - a.rating);
  const teams: string[][] = [];
  while (players.length) teams.push(teamSize === 1 ? [players.shift()!.id] : [players.shift()!.id, players.pop()!.id]);
  const bracketSize = 2 ** Math.ceil(Math.log2(teams.length)), rounds = Math.log2(bracketSize);
  const seeded: (string[] | undefined)[] = [];
  const pool = [...teams];
  while (seeded.length < bracketSize) { seeded.push(pool.shift()); seeded.push(pool.pop()); }
  const matches: Record<string, Record<string, unknown>> = {};
  for (let round = 1; round <= rounds; round++) {
    const count = bracketSize / 2 ** round;
    for (let slot = 1; slot <= count; slot++) {
      const matchId = `${tournamentId}_r${round}_m${slot}`;
      matches[matchId] = { tournamentId, voyageId: id, yachtId: tournament.data()?.yachtId, round, slot, teamA: [], teamB: [], playerIds: [], scoreA: null, scoreB: null, winner: null, status: "pending", nextMatchId: round < rounds ? `${tournamentId}_r${round + 1}_m${Math.ceil(slot / 2)}` : null, nextSide: slot % 2 ? "A" : "B", createdAt: FieldValue.serverTimestamp() };
    }
  }
  for (let slot = 1; slot <= bracketSize / 2; slot++) {
    const match = matches[`${tournamentId}_r1_m${slot}`]!, teamA = seeded[(slot - 1) * 2] ?? [], teamB = seeded[(slot - 1) * 2 + 1] ?? [];
    match.teamA = teamA; match.teamB = teamB; match.playerIds = [...teamA, ...teamB]; match.status = teamA.length && teamB.length ? "ready" : teamA.length ? "completed" : "pending";
    if (teamA.length && !teamB.length) { match.winner = "A"; const next = matches[String(match.nextMatchId)]; if (next) { const key = match.nextSide === "A" ? "teamA" : "teamB"; next[key] = teamA; next.playerIds = [...(next.playerIds as string[]), ...teamA]; } }
  }
  const sessions = Array.isArray(tournament.data()?.sessions) ? tournament.data()!.sessions : [];
  Object.values(matches).forEach((match) => {
    const sessionIndex = Math.min(Number(match.round) - 1, Math.max(0, sessions.length - 1)), assigned = sessions[sessionIndex];
    if (assigned) Object.assign(match, { sessionId: assigned.id, voyageDayId: assigned.voyageDayId, calendarDate: assigned.calendarDate, scheduledStartTime: assigned.startTime, location: assigned.location });
    if ((match.teamA as string[]).length && (match.teamB as string[]).length && match.status === "pending") match.status = "ready";
  });
  const batch = adminDb.batch();
  Object.entries(matches).forEach(([matchId, data]) => batch.create(adminDb.collection("matches").doc(matchId), data));
  batch.update(ref, { status: "bracket_ready", bracketRounds: rounds, teamCount: teams.length, bracketGeneratedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
  await batch.commit();
  return NextResponse.json({ matches: Object.keys(matches).length });
}
