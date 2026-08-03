import "server-only";
import {
  MERIT_DEFINITIONS,
  rankForDurp,
  rcycDurpRating,
  rcycDurpReliability,
} from "@rcyc/domain";
import { guestDb } from "./firebase-admin";

export function playerSlug(name: string) {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "player";
}

export type PublicMatch = {
  id: string;
  title: string;
  stage: string;
  date: string;
  partner: string | null;
  opponents: string;
  ownScore: number;
  opponentScore: number;
  result: "Win" | "Loss";
  ratingChange: number | null;
};

function stageLabel(round: number, rounds: number) {
  const fromFinal = rounds - round;
  if (fromFinal === 0) return "Final";
  if (fromFinal === 1) return "Semi-finals";
  if (fromFinal === 2) return "Quarter-finals";
  return `Round ${round}`;
}

export async function getPublicPlayerMatches(playerId: string) {
  const snapshot = await guestDb
    .collection("matches")
    .where("playerIds", "array-contains", playerId)
    .get();
  const completed = snapshot.docs
    .filter(
      (doc) =>
        doc.data().status === "completed" &&
        doc.data().completionType !== "walkover" &&
        doc.data().scoreA != null &&
        doc.data().scoreB != null,
    )
    .sort(
      (left, right) =>
        (right.data().completedAt?.toMillis?.() ?? 0) -
        (left.data().completedAt?.toMillis?.() ?? 0),
    );
  const parentIds = [
      ...new Set(
        completed.map((doc) =>
          String(doc.data().tournamentId ?? doc.data().eventId ?? ""),
        ),
      ),
    ].filter(Boolean),
    playerIds = [
      ...new Set(
        completed.flatMap((doc) => [
          ...(doc.data().teamA ?? []),
          ...(doc.data().teamB ?? []),
        ]).map(String),
      ),
    ],
    [profiles, tournaments, events] = await Promise.all([
      playerIds.length
        ? guestDb.getAll(
            ...playerIds.map((id) => guestDb.collection("guestProfiles").doc(id)),
          )
        : [],
      parentIds.length
        ? guestDb.getAll(
            ...parentIds.map((id) => guestDb.collection("tournaments").doc(id)),
          )
        : [],
      parentIds.length
        ? guestDb.getAll(
            ...parentIds.map((id) => guestDb.collection("events").doc(id)),
          )
        : [],
    ]),
    names = new Map(
      profiles.map((doc, index) => [
        playerIds[index]!,
        String(doc.data()?.name ?? "Guest"),
      ]),
    ),
    parentData = new Map<string, FirebaseFirestore.DocumentData>();
  tournaments.forEach((doc) => {
    if (doc.exists) parentData.set(doc.id, doc.data() ?? {});
  });
  events.forEach((doc) => {
    if (doc.exists && !parentData.has(doc.id))
      parentData.set(doc.id, doc.data() ?? {});
  });

  return completed.map((doc): PublicMatch => {
    const data = doc.data(),
      teamA = (data.teamA ?? []).map(String),
      teamB = (data.teamB ?? []).map(String),
      onA = teamA.includes(playerId),
      ownTeam = onA ? teamA : teamB,
      opponents = onA ? teamB : teamA,
      parentId = String(data.tournamentId ?? data.eventId ?? ""),
      parent = parentData.get(parentId) ?? {},
      rounds = Number(parent.bracketRounds ?? data.round ?? 1),
      isGame = !data.tournamentId && parent.competitionFormat === "game",
      completedAt = data.completedAt?.toDate?.() as Date | undefined;
    return {
      id: doc.id,
      title: String(parent.name ?? parent.title ?? "Competitive Play"),
      stage: isGame
        ? "Competitive game"
        : stageLabel(Number(data.round ?? 1), rounds),
      date: String(
        data.calendarDate ??
          (completedAt ? completedAt.toISOString().slice(0, 10) : ""),
      ),
      partner:
        ownTeam.length > 1
          ? ownTeam
              .filter((id: string) => id !== playerId)
              .map((id: string) => names.get(id) ?? "Guest")
              .join(" & ")
          : null,
      opponents: opponents
        .map((id: string) => names.get(id) ?? "Guest")
        .join(" & "),
      ownScore: Number(onA ? data.scoreA : data.scoreB),
      opponentScore: Number(onA ? data.scoreB : data.scoreA),
      result: data.winner === (onA ? "A" : "B") ? "Win" : "Loss",
      ratingChange:
        data.ratingChanges?.[playerId] == null
          ? null
          : Number(data.ratingChanges[playerId]),
    };
  });
}

export async function getPublicPlayerProfile(playerId: string) {
  const [profile, stats, awards, matches] = await Promise.all([
    guestDb.collection("guestProfiles").doc(playerId).get(),
    guestDb.collection("guestStats").doc(playerId).get(),
    guestDb
      .collection("playerBadgeAwards")
      .where("shorePaxId", "==", playerId)
      .get(),
    getPublicPlayerMatches(playerId),
  ]);
  if (!profile.exists && !stats.exists) return null;
  const stat = stats.data() ?? {},
    name = String(profile.data()?.name ?? stat.name ?? "Guest"),
    rating = rcycDurpRating(stat),
    ratedMatches = Number(stat.durpRatedMatches ?? stat.matchesPlayed ?? 0),
    awarded = awards.docs
      .filter((doc) => !doc.data().revokedAt)
      .reduce<Map<string, FirebaseFirestore.DocumentData[]>>((groups, doc) => {
        const id = String(doc.data().meritId), group = groups.get(id) ?? [];
        group.push(doc.data());
        groups.set(id, group);
        return groups;
      }, new Map());
  return {
    id: playerId,
    slug: playerSlug(name),
    name,
    rating,
    ratedMatches,
    reliability: rcycDurpReliability(ratedMatches),
    rank: rankForDurp(rating),
    wins: Number(stat.wins ?? 0),
    losses: Number(stat.losses ?? 0),
    titles: Number(stat.tournamentsWon ?? 0),
    merits: MERIT_DEFINITIONS.filter(
      (definition) =>
        definition.awardType === "automatic" || awarded.has(definition.id),
    ).map((definition) => {
      const meritAwards = awarded.get(definition.id) ?? [],
        latest = meritAwards.sort((a, b) => Number(b.awardedAt?._seconds ?? 0) - Number(a.awardedAt?._seconds ?? 0))[0],
        date = latest?.awardedAt?.toDate?.() as Date | undefined;
      return {
        ...definition,
        earned: meritAwards.length > 0,
        count: meritAwards.length,
        awardedAt: date ? date.toISOString() : null,
      };
    }),
    matches,
  };
}
