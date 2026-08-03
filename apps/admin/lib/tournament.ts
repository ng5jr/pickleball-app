import "server-only";
import { FieldValue } from "firebase-admin/firestore";
import {
  rcycDurpChange,
  rcycDurpRating,
  rcycDurpReliability,
} from "@rcyc/domain";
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
  const teamSize = event.data()?.activityType === "competitive_singles" ? 1 : 2;
  if (players.length < teamSize * 2 || players.length % teamSize !== 0)
    throw new Error("PLAYERS");
  if (competitionFormat === "game" && players.length !== teamSize * 2)
    throw new Error("GAME_PLAYERS");
  const stats = new Map<string, number>();
  await Promise.all(
    players.map(async (player) => {
      const doc = await adminDb.collection("guestStats").doc(player.id).get();
      stats.set(player.id, rcycDurpRating(doc.data()));
    }),
  );
  players.sort((a, b) => (stats.get(b.id) ?? 3.5) - (stats.get(a.id) ?? 3.5));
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
        (stats.get(b[0]!) ?? 3.5) +
        (stats.get(b[1]!) ?? 3.5) -
        ((stats.get(a[0]!) ?? 3.5) + (stats.get(a[1]!) ?? 3.5)),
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
    const tournamentId = match.data()?.tournamentId
        ? String(match.data()?.tournamentId)
        : null,
      parentId = tournamentId ?? String(match.data()?.eventId),
      nextId = match.data()?.nextMatchId as string | null,
      nextRef = nextId ? adminDb.collection("matches").doc(nextId) : null,
      next = nextRef ? await transaction.get(nextRef) : null,
      completionRegistrations = !nextId
        ? await transaction.get(
            adminDb
              .collection(
                tournamentId ? "tournamentRegistrations" : "registrations",
              )
              .where(tournamentId ? "tournamentId" : "eventId", "==", parentId),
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
    if (tournamentId && nextId)
      transaction.update(adminDb.collection("tournaments").doc(parentId), {
        status: "in_progress",
        updatedAt: FieldValue.serverTimestamp(),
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
        adminDb
          .collection(tournamentId ? "tournaments" : "events")
          .doc(parentId),
        {
          tournamentStatus: "completed",
          status: "completed",
          completedAt: FieldValue.serverTimestamp(),
          updatedBy: actorId,
          updatedAt: FieldValue.serverTimestamp(),
        },
      );
      completionRegistrations?.docs
        .filter((doc) =>
          tournamentId
            ? doc.data().status === "registered"
            : doc.data().status === "checked_in",
        )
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
    if (!["ready", "in_progress"].includes(String(match.data()?.status)))
      throw new Error("LOCKED");
    if (match.data()?.tournamentId) {
      const attendance = (match.data()?.attendance ?? {}) as Record<
        string,
        string
      >;
      const allPlayersPresent = playerIds.every(
        (playerId) => attendance[playerId] === "checked_in",
      );
      if (!allPlayersPresent) throw new Error("CHECK_IN");
    }
    const statDocs = await Promise.all(
      statRefs.map((ref) => transaction.get(ref)),
    );
    const tournamentId = match.data()?.tournamentId
        ? String(match.data()?.tournamentId)
        : null,
      parentId = tournamentId ?? String(match.data()?.eventId),
      teamA = (match.data()?.teamA ?? []).map(String),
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
            .collection(
              tournamentId ? "tournamentRegistrations" : "registrations",
            )
            .where(tournamentId ? "tournamentId" : "eventId", "==", parentId),
        )
      : null;
    const ratings = new Map(
      statDocs.map((doc, index) => [
        playerIds[index],
        rcycDurpRating(doc.data()),
      ]),
    );
    const avg = (ids: string[]) =>
        ids.reduce((sum, id) => sum + (ratings.get(id) ?? 3.5), 0) /
        ids.length;
    const ratingChanges = Object.fromEntries(
      statDocs.map((doc, index) => {
        const id = playerIds[index]!,
          onTeamA = teamA.includes(id),
          ownTeam = onTeamA ? teamA : teamB,
          opponents = onTeamA ? teamB : teamA,
          previous = doc.data() ?? {},
          ratedMatches = Number(
            previous.durpRatedMatches ?? previous.matchesPlayed ?? 0,
          ),
          delta = rcycDurpChange(
            avg(ownTeam),
            avg(opponents),
            onTeamA ? scoreA : scoreB,
            onTeamA ? scoreB : scoreA,
            ratedMatches,
          );
        return [id, delta];
      }),
    );
    transaction.update(matchRef, {
      scoreA,
      scoreB,
      winner,
      status: "completed",
      completedAt: FieldValue.serverTimestamp(),
      updatedBy: actorId,
      ratingSystem: "rcyc_durp_v1",
      ratingChanges,
    });
    if (tournamentId && nextId)
      transaction.update(adminDb.collection("tournaments").doc(parentId), {
        status: "in_progress",
        updatedAt: FieldValue.serverTimestamp(),
      });
    statDocs.forEach((doc, index) => {
      const id = playerIds[index]!,
        won = winnerIds.includes(id),
        previous = doc.data() ?? {},
        streak = won ? Number(previous.currentStreak ?? 0) + 1 : 0,
        matchesPlayed = Number(previous.matchesPlayed ?? 0) + 1,
        wins = Number(previous.wins ?? 0) + (won ? 1 : 0),
        tournamentMatchesPlayed =
          Number(previous.tournamentMatchesPlayed ?? 0) +
          (tournamentId ? 1 : 0),
        tournamentFinalsPlayed =
          Number(previous.tournamentFinalsPlayed ?? 0) +
          (tournamentId && !nextId ? 1 : 0),
        tournamentsWon =
          Number(previous.tournamentsWon ?? 0) +
          (tournamentId && !nextId && won ? 1 : 0),
        ownTeam = teamA.includes(id) ? teamA : teamB,
        partnerIds = [
          ...new Set([
            ...(Array.isArray(previous.partnerIds)
              ? previous.partnerIds.map(String)
              : []),
            ...ownTeam.filter((playerId: string) => playerId !== id),
          ]),
        ],
        yachtIds = [
          ...new Set([
            ...(Array.isArray(previous.ratedYachtIds)
              ? previous.ratedYachtIds.map(String)
              : []),
            String(match.data()?.yachtId ?? ""),
          ].filter(Boolean)),
        ],
        previousRatedMatches = Number(
          previous.durpRatedMatches ?? previous.matchesPlayed ?? 0,
        ),
        ratedMatches = previousRatedMatches + 1,
        durpRating = Number(
          Math.min(
            8,
            Math.max(
              2,
              rcycDurpRating(previous) + Number(ratingChanges[id] ?? 0),
            ),
          ).toFixed(3),
        );
      transaction.set(
        statRefs[index]!,
        {
          shorePaxId: id,
          name: String(previous.name ?? "Guest"),
          durpRating,
          durpRatedMatches: ratedMatches,
          durpReliability: rcycDurpReliability(ratedMatches),
          ratingSystem: "rcyc_durp_v1",
          wins,
          losses: Number(previous.losses ?? 0) + (won ? 0 : 1),
          matchesPlayed,
          currentStreak: streak,
          bestStreak: Math.max(Number(previous.bestStreak ?? 0), streak),
          tournamentsWon,
          tournamentMatchesPlayed,
          tournamentFinalsPlayed,
          partnerIds,
          ratedYachtIds: yachtIds,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      const earned: string[] = [];
      if (Number(previous.matchesPlayed ?? 0) < 1) earned.push("first-match");
      if (won && Number(previous.wins ?? 0) < 1) earned.push("first-victory");
      if (tournamentId && Number(previous.tournamentMatchesPlayed ?? 0) < 1)
        earned.push("tournament-competitor");
      if (
        tournamentId &&
        !nextId &&
        Number(previous.tournamentFinalsPlayed ?? 0) < 1
      )
        earned.push("finalist");
      if (
        tournamentId &&
        !nextId &&
        won &&
        Number(previous.tournamentsWon ?? 0) < 1
      )
        earned.push("tournament-champion");
      if (
        Number(previous.bestStreak ?? 0) < 3 &&
        Math.max(Number(previous.bestStreak ?? 0), streak) >= 3
      )
        earned.push("winning-streak");
      if (
        (Array.isArray(previous.partnerIds)
          ? new Set(previous.partnerIds.map(String)).size
          : 0) < 3 &&
        partnerIds.length >= 3
      )
        earned.push("trusted-partner");
      if (Number(previous.matchesPlayed ?? 0) < 5 && matchesPlayed >= 5)
        earned.push("court-regular");
      if (
        (Array.isArray(previous.ratedYachtIds)
          ? new Set(previous.ratedYachtIds.map(String)).size
          : 0) < 2 &&
        yachtIds.length >= 2
      )
        earned.push("fleet-player");
      if (Number(previous.matchesPlayed ?? 0) < 10 && matchesPlayed >= 10)
        earned.push("seasoned-player");
      earned.forEach((meritId) =>
        transaction.create(
          adminDb
            .collection("playerBadgeAwards")
            .doc(`${id}__${meritId}`),
          {
            shorePaxId: id,
            meritId,
            awardType: "automatic",
            sourceType: tournamentId ? "tournament_match" : "match",
            sourceId: matchId,
            tournamentId,
            yachtId: String(match.data()?.yachtId ?? ""),
            awardedAt: FieldValue.serverTimestamp(),
            version: 1,
          },
        ),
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
        .collection(tournamentId ? "tournaments" : "events")
        .doc(parentId);
      transaction.update(eventRef, {
        tournamentStatus: "completed",
        status: "completed",
        championIds: winnerIds,
        completedAt: FieldValue.serverTimestamp(),
        updatedBy: actorId,
        updatedAt: FieldValue.serverTimestamp(),
      });
      completionRegistrations?.docs
        .filter((doc) =>
          tournamentId
            ? doc.data().status === "registered"
            : doc.data().status === "checked_in",
        )
        .forEach((doc) =>
          transaction.update(doc.ref, {
            status: "completed",
            updatedAt: FieldValue.serverTimestamp(),
          }),
        );
    }
  });
}
