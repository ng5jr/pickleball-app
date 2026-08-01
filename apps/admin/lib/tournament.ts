import "server-only";
import { FieldValue } from "firebase-admin/firestore";
import { eloChange } from "@rcyc/domain";
import { adminDb } from "./firebase-admin";

export async function generateTournament(
  eventId: string,
  actorId: string,
  requestedTeams?: string[][],
) {
  const eventRef = adminDb.collection("events").doc(eventId),
    event = await eventRef.get();
  if (
    !event.exists ||
    !["competitive_doubles", "competitive_singles"].includes(
      String(event.data()?.activityType),
    )
  )
    throw new Error("NOT_COMPETITIVE");
  if (event.data()?.tournamentStatus) throw new Error("EXISTS");
  const registrations = await adminDb
    .collection("registrations")
    .where("eventId", "==", eventId)
    .get();
  const players = registrations.docs
    .filter((doc) => doc.data().status === "checked_in")
    .map((doc) => ({
      id: String(doc.data().shorePaxId),
      name: String(doc.data().guestName),
    }));
  const competitionFormat =
    event.data()?.competitionFormat === "game" ? "game" : "tournament";
  const teamSize =
    event.data()?.activityType === "competitive_singles" ? 1 : 2;
  if (players.length < teamSize * 2 || players.length % teamSize !== 0)
    throw new Error("PLAYERS");
  if (competitionFormat === "game" && players.length !== teamSize * 2)
    throw new Error("GAME_PLAYERS");
  const stats = new Map<string, number>();
  await Promise.all(
    players.map(async (player) => {
      const doc = await adminDb.collection("guestStats").doc(player.id).get();
      stats.set(player.id, Number(doc.data()?.elo ?? 1000));
    }),
  );
  players.sort((a, b) => (stats.get(b.id) ?? 1000) - (stats.get(a.id) ?? 1000));
  const checkedIds = players.map((player) => player.id),
    submittedIds = requestedTeams?.flat() ?? [];
  if (
    requestedTeams &&
    (requestedTeams.some((team) => team.length !== teamSize) ||
      new Set(submittedIds).size !== submittedIds.length ||
      submittedIds.length !== checkedIds.length ||
      submittedIds.some((id) => !checkedIds.includes(id)))
  )
    throw new Error("TEAMS");
  const teams: string[][] = requestedTeams
    ? requestedTeams.map((team) => [...team])
    : [];
  while (!requestedTeams && players.length) {
    if (teamSize === 1) teams.push([players.shift()!.id]);
    else {
      const high = players.shift()!;
      const low = players.pop()!;
      teams.push([high.id, low.id]);
    }
  }
  if (!requestedTeams)
    teams.sort(
      (a, b) =>
        (stats.get(b[0]!) ?? 1000) +
        (stats.get(b[1]!) ?? 1000) -
        ((stats.get(a[0]!) ?? 1000) + (stats.get(a[1]!) ?? 1000)),
    );
  const bracketSize = 2 ** Math.ceil(Math.log2(teams.length)),
    rounds = Math.log2(bracketSize),
    matches: Record<string, Record<string, unknown>> = {};
  for (let round = 1; round <= rounds; round++) {
    const count = bracketSize / 2 ** round;
    for (let slot = 0; slot < count; slot++) {
      const id = `${eventId}_r${round}_m${slot + 1}`;
      matches[id] = {
        eventId,
        voyageId: event.data()?.voyageId,
        yachtId: event.data()?.yachtId,
        round,
        slot: slot + 1,
        teamA: [],
        teamB: [],
        playerIds: [],
        scoreA: null,
        scoreB: null,
        winner: null,
        status: "pending",
        nextMatchId:
          round < rounds
            ? `${eventId}_r${round + 1}_m${Math.floor(slot / 2) + 1}`
            : null,
        nextSide: slot % 2 === 0 ? "A" : "B",
        createdAt: FieldValue.serverTimestamp(),
      };
    }
  }
  const seeded: (string[] | undefined)[] = requestedTeams ? [...teams] : [];
  const teamPool = [...teams];
  while (!requestedTeams && seeded.length < bracketSize) {
    seeded.push(teamPool.shift());
    seeded.push(teamPool.pop());
  }
  while (seeded.length < bracketSize) seeded.push(undefined);
  for (let slot = 0; slot < bracketSize / 2; slot++) {
    const id = `${eventId}_r1_m${slot + 1}`,
      teamA = seeded[slot * 2] ?? [],
      teamB = seeded[slot * 2 + 1] ?? [];
    const match = matches[id]!;
    match.teamA = teamA;
    match.teamB = teamB;
    match.playerIds = [...teamA, ...teamB];
    match.status =
      teamA.length && teamB.length
        ? "ready"
        : teamA.length
          ? "completed"
          : "pending";
    if (teamA.length && !teamB.length) {
      match.winner = "A";
      const nextId = match.nextMatchId as string | null;
      if (nextId) {
        const nextMatch = matches[nextId]!,
          side = match.nextSide as string;
        nextMatch[side === "A" ? "teamA" : "teamB"] = teamA;
        nextMatch.playerIds = [...(nextMatch.playerIds as string[]), ...teamA];
      }
    }
  }
  Object.values(matches).forEach((match) => {
    if (
      (match.teamA as string[]).length &&
      (match.teamB as string[]).length &&
      match.status === "pending"
    )
      match.status = "ready";
  });
  const batch = adminDb.batch();
  Object.entries(matches).forEach(([id, data]) =>
    batch.create(adminDb.collection("matches").doc(id), data),
  );
  batch.update(eventRef, {
    tournamentStatus: "active",
    teamCount: teams.length,
    bracketRounds: rounds,
    updatedBy: actorId,
    updatedAt: FieldValue.serverTimestamp(),
  });
  await batch.commit();
  return matches;
}

export async function recordWalkover(
  matchId: string,
  winner: "A" | "B",
  actorId: string,
) {
  const matchRef = adminDb.collection("matches").doc(matchId);
  await adminDb.runTransaction(async (transaction) => {
    const match = await transaction.get(matchRef);
    if (!match.exists || match.data()?.status !== "ready")
      throw new Error("LOCKED");
    const winnerIds = (
      match.data()?.[winner === "A" ? "teamA" : "teamB"] ?? []
    ).map(String);
    if (![1, 2].includes(winnerIds.length)) throw new Error("TEAM");
    const nextId = match.data()?.nextMatchId as string | null,
      nextRef = nextId ? adminDb.collection("matches").doc(nextId) : null,
      next = nextRef ? await transaction.get(nextRef) : null,
      completionRegistrations = !nextId
        ? await transaction.get(
            adminDb
              .collection("registrations")
              .where("eventId", "==", String(match.data()?.eventId)),
          )
        : null;
    transaction.update(matchRef, {
      winner,
      status: "completed",
      completionType: "walkover",
      scoreA: null,
      scoreB: null,
      completedAt: FieldValue.serverTimestamp(),
      updatedBy: actorId,
    });
    if (nextRef && next) {
      const side = String(match.data()?.nextSide),
        other = (next.data()?.[side === "A" ? "teamB" : "teamA"] ??
          []) as string[],
        update: Record<string, unknown> = {
          [side === "A" ? "teamA" : "teamB"]: winnerIds,
          playerIds: [...winnerIds, ...other],
        };
      if (other.length) update.status = "ready";
      transaction.update(nextRef, update);
    } else {
      transaction.update(
        adminDb.collection("events").doc(String(match.data()?.eventId)),
        {
          tournamentStatus: "completed",
          status: "completed",
          completedAt: FieldValue.serverTimestamp(),
          updatedBy: actorId,
          updatedAt: FieldValue.serverTimestamp(),
        },
      );
      completionRegistrations?.docs
        .filter((doc) => doc.data().status === "checked_in")
        .forEach((doc) =>
          transaction.update(doc.ref, {
            status: "completed",
            updatedAt: FieldValue.serverTimestamp(),
          }),
        );
    }
  });
}

export async function recordMatchScore(
  matchId: string,
  scoreA: number,
  scoreB: number,
  actorId: string,
) {
  if (
    !Number.isInteger(scoreA) ||
    !Number.isInteger(scoreB) ||
    scoreA < 0 ||
    scoreB < 0 ||
    scoreA === scoreB
  )
    throw new Error("SCORE");
  const matchRef = adminDb.collection("matches").doc(matchId),
    initial = await matchRef.get();
  if (!initial.exists) throw new Error("MISSING");
  const playerIds = [
    ...(initial.data()?.teamA ?? []),
    ...(initial.data()?.teamB ?? []),
  ].map(String);
  const statRefs = playerIds.map((id) =>
    adminDb.collection("guestStats").doc(id),
  );
  await adminDb.runTransaction(async (transaction) => {
    const match = await transaction.get(matchRef);
    if (match.data()?.status !== "ready") throw new Error("LOCKED");
    const statDocs = await Promise.all(
      statRefs.map((ref) => transaction.get(ref)),
    );
    const teamA = (match.data()?.teamA ?? []).map(String),
      teamB = (match.data()?.teamB ?? []).map(String),
      winner = scoreA > scoreB ? "A" : "B",
      winnerIds = winner === "A" ? teamA : teamB,
      loserIds = winner === "A" ? teamB : teamA;
    const nextId = match.data()?.nextMatchId as string | null,
      nextRef = nextId ? adminDb.collection("matches").doc(nextId) : null,
      next = nextRef ? await transaction.get(nextRef) : null;
    const completionRegistrations = !nextId
      ? await transaction.get(
          adminDb
            .collection("registrations")
            .where("eventId", "==", String(match.data()?.eventId)),
        )
      : null;
    const ratings = new Map(
      statDocs.map((doc, index) => [
        playerIds[index],
        Number(doc.data()?.elo ?? 1000),
      ]),
    );
    const avg = (ids: string[]) =>
        ids.reduce((sum, id) => sum + (ratings.get(id) ?? 1000), 0) /
        ids.length,
      winDelta = eloChange(avg(winnerIds), avg(loserIds), true),
      loseDelta = eloChange(avg(loserIds), avg(winnerIds), false);
    transaction.update(matchRef, {
      scoreA,
      scoreB,
      winner,
      status: "completed",
      completedAt: FieldValue.serverTimestamp(),
      updatedBy: actorId,
    });
    statDocs.forEach((doc, index) => {
      const id = playerIds[index],
        won = winnerIds.includes(id),
        previous = doc.data() ?? {},
        streak = won ? Number(previous.currentStreak ?? 0) + 1 : 0;
      transaction.set(
        statRefs[index]!,
        {
          shorePaxId: id,
          name: String(previous.name ?? "Guest"),
          elo: Number(previous.elo ?? 1000) + (won ? winDelta : loseDelta),
          wins: Number(previous.wins ?? 0) + (won ? 1 : 0),
          losses: Number(previous.losses ?? 0) + (won ? 0 : 1),
          matchesPlayed: Number(previous.matchesPlayed ?? 0) + 1,
          currentStreak: streak,
          bestStreak: Math.max(Number(previous.bestStreak ?? 0), streak),
          tournamentsWon:
            Number(previous.tournamentsWon ?? 0) + (!nextId && won ? 1 : 0),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    });
    if (nextRef && next) {
      const side = String(match.data()?.nextSide),
        update: Record<string, unknown> = {
          [side === "A" ? "teamA" : "teamB"]: winnerIds,
        };
      const other = (next.data()?.[side === "A" ? "teamB" : "teamA"] ??
        []) as string[];
      update.playerIds = [...winnerIds, ...other];
      if (other.length) update.status = "ready";
      transaction.update(nextRef, update);
    } else {
      const eventRef = adminDb
        .collection("events")
        .doc(String(match.data()?.eventId));
      transaction.update(eventRef, {
        tournamentStatus: "completed",
        status: "completed",
        completedAt: FieldValue.serverTimestamp(),
        updatedBy: actorId,
        updatedAt: FieldValue.serverTimestamp(),
      });
      completionRegistrations?.docs
        .filter((doc) => doc.data().status === "checked_in")
        .forEach((doc) =>
          transaction.update(doc.ref, {
            status: "completed",
            updatedAt: FieldValue.serverTimestamp(),
          }),
        );
    }
  });
}
