import "server-only";
import {
  rankForDurp,
  rcycDurpRating,
  rcycDurpReliability,
  type RegistrationStatus,
} from "@rcyc/domain";
import { guestDb } from "./firebase-admin";
import type { GuestSession } from "./guest-session";

export interface GuestEvent {
  id: string;
  voyageDayId: string;
  title: string;
  activityType: "competitive_doubles" | "competitive_singles" | "open_doubles";
  competitionFormat: "game" | "tournament";
  calendarDate: string;
  startTime: string;
  endTime: string;
  location: string;
  skillLevel: string;
  description: string;
  capacity: number;
  registered: number;
  status: string;
  registrationStatus: RegistrationStatus | null;
}
export interface GuestMatch {
  id: string;
  eventId: string;
  eventTitle: string;
  competitionFormat: "game" | "tournament";
  round: number;
  stageLabel: string;
  slot: number;
  teamA: string[];
  teamB: string[];
  teamANames: string[];
  teamBNames: string[];
  scoreA: number | null;
  scoreB: number | null;
  winner: "A" | "B" | null;
  status: string;
  calendarDate: string;
  startTime: string;
  location: string;
}
export interface GuestTournamentSession {
  id: string;
  tournamentId: string;
  tournamentName: string;
  stageLabel: string;
  activityType: "competitive_singles" | "competitive_doubles";
  calendarDate: string;
  startTime: string;
  endTime: string;
  location: string;
  status: string;
  registered: number;
  capacity: number;
}
export interface LeaderboardEntry {
  shorePaxId: string;
  name: string;
  durpRating: number;
  durpRatedMatches: number;
  durpReliability: number;
  wins: number;
  losses: number;
  matchesPlayed: number;
  tournamentsWon: number;
  rank: string;
}

interface GuestDataOptions {
  includeMatches?: boolean;
  includeLeaderboard?: boolean;
}

function mapStat(
  shorePaxId: string,
  data: FirebaseFirestore.DocumentData | undefined,
  fallbackName = "Guest",
): LeaderboardEntry {
  const durpRating = rcycDurpRating(data),
    durpRatedMatches = Number(data?.durpRatedMatches ?? data?.matchesPlayed ?? 0),
    durpReliability = rcycDurpReliability(durpRatedMatches);
  return {
    shorePaxId,
    name: String(data?.name ?? fallbackName),
    durpRating,
    durpRatedMatches,
    durpReliability,
    wins: Number(data?.wins ?? 0),
    losses: Number(data?.losses ?? 0),
    matchesPlayed: Number(data?.matchesPlayed ?? 0),
    tournamentsWon: Number(data?.tournamentsWon ?? 0),
    rank: rankForDurp(durpRating),
  };
}

function eliminationStageLabel(round: number, totalRounds: number) {
  const roundsFromFinal = totalRounds - round;
  if (roundsFromFinal === 0) return "Final";
  if (roundsFromFinal === 1) return "Semi-finals";
  if (roundsFromFinal === 2) return "Quarter-finals";
  return `Round ${round}`;
}

export async function getGuestAppData(
  session: GuestSession,
  options: GuestDataOptions = {},
) {
  const voyageDoc = await guestDb
    .collection("voyages")
    .doc(session.voyageId)
    .get();
  if (!voyageDoc.exists) return null;
  const voyage = voyageDoc.data()!;
  const [
    yachtDoc,
    daySnapshot,
    eventSnapshot,
    tournamentSnapshot,
    registrationSnapshot,
    ownStatsDoc,
    liveMatchSnapshot,
  ] = await Promise.all([
    guestDb.collection("yachts").doc(String(voyage.yachtId)).get(),
    guestDb
      .collection("voyageDays")
      .where("voyageId", "==", session.voyageId)
      .get(),
    guestDb
      .collection("events")
      .where("voyageId", "==", session.voyageId)
      .get(),
    guestDb
      .collection("tournaments")
      .where("voyageId", "==", session.voyageId)
      .get(),
    guestDb
      .collection("registrations")
      .where("shorePaxId", "==", session.shorePaxId)
      .get(),
    guestDb.collection("guestStats").doc(session.shorePaxId).get(),
    guestDb
      .collection("matches")
      .where("voyageId", "==", session.voyageId)
      .get(),
  ]);
  const registrations = new Map(
    registrationSnapshot.docs.map((doc) => [
      String(doc.data().eventId),
      doc.data(),
    ]),
  );
  const events: GuestEvent[] = eventSnapshot.docs
    .filter((doc) =>
      ["published", "in_progress", "completed", "cancelled"].includes(
        String(doc.data().status),
      ),
    )
    .map((doc) => {
      const data = doc.data();
      const registration = registrations.get(doc.id);
      const activityType: GuestEvent["activityType"] =
        data.activityType === "competitive_singles"
          ? "competitive_singles"
          : data.activityType === "competitive_doubles"
            ? "competitive_doubles"
            : "open_doubles";
      return {
        id: doc.id,
        voyageDayId: String(data.voyageDayId),
        title:
          activityType === "competitive_singles"
            ? "Competitive Play - Singles"
            : activityType === "competitive_doubles"
              ? "Competitive Play - Doubles"
              : "Open Play - Doubles",
        activityType,
        competitionFormat: (data.competitionFormat === "game"
          ? "game"
          : "tournament") as GuestEvent["competitionFormat"],
        calendarDate: String(data.calendarDate),
        startTime: String(data.startTime),
        endTime: String(data.endTime),
        location: String(data.location),
        skillLevel: String(data.skillLevel),
        description: String(data.description ?? ""),
        capacity: Number(data.capacity),
        registered: Number(data.registered ?? 0),
        status: String(data.status),
        registrationStatus: registration
          ? (registration.status as RegistrationStatus)
          : null,
      };
    })
    .sort((a, b) =>
      `${a.calendarDate}${a.startTime}`.localeCompare(
        `${b.calendarDate}${b.startTime}`,
      ),
    );
  const matchSnapshot = options.includeMatches
    ? await guestDb
        .collection("matches")
        .where("playerIds", "array-contains", session.shorePaxId)
        .get()
    : null;
  const tournamentSessions: GuestTournamentSession[] = tournamentSnapshot.docs
    .filter((doc) =>
      [
        "published",
        "registration_closed",
        "bracket_ready",
        "in_progress",
        "completed",
      ].includes(String(doc.data().status)),
    )
    .flatMap((doc) => {
      const data = doc.data();
      const activityType: GuestTournamentSession["activityType"] =
        data.activityType === "competitive_singles"
          ? "competitive_singles"
          : "competitive_doubles";
      return (Array.isArray(data.sessions) ? data.sessions : []).map(
        (item: Record<string, unknown>) => ({
          id: `${doc.id}_${String(item.id)}`,
          tournamentId: doc.id,
          tournamentName: String(data.name ?? "Voyage tournament"),
          stageLabel: String(item.label ?? "Tournament session"),
          activityType,
          calendarDate: String(item.calendarDate),
          startTime: String(item.startTime),
          endTime: String(item.endTime),
          location: String(item.location ?? "The Bowl Club"),
          status: String(data.status),
          registered: Number(data.registered ?? 0),
          capacity: Number(data.capacity ?? 0),
        }),
      );
    })
    .sort((left, right) =>
      `${left.calendarDate}${left.startTime}`.localeCompare(
        `${right.calendarDate}${right.startTime}`,
      ),
    );
  const tournamentIds = [
    ...new Set(
      [...(matchSnapshot?.docs ?? []), ...liveMatchSnapshot.docs.filter((doc) => doc.data().status === "in_progress")]
        .map((doc) =>
          doc.data().tournamentId ? String(doc.data().tournamentId) : "",
        )
        .filter(Boolean),
    ),
  ];
  const tournamentDocs = tournamentIds.length
    ? await guestDb.getAll(
        ...tournamentIds.map((id) => guestDb.collection("tournaments").doc(id)),
      )
    : [];
  const eventNames = new Map([
    ...events.map((event) => [event.id, event.title] as const),
    ...tournamentDocs.map(
      (doc) =>
        [doc.id, String(doc.data()?.name ?? "Voyage tournament")] as const,
    ),
  ]);
  const bracketRounds = new Map([
    ...events.map((event) => [event.id, 0] as const),
    ...eventSnapshot.docs.map(
      (doc) => [doc.id, Number(doc.data().bracketRounds ?? 0)] as const,
    ),
    ...tournamentDocs.map(
      (doc) => [doc.id, Number(doc.data()?.bracketRounds ?? 0)] as const,
    ),
  ]);
  const eventDetails = new Map(
    eventSnapshot.docs.map((doc) => {
      const eventData = doc.data();
      return [
        doc.id,
        {
          competitionFormat: (eventData.competitionFormat === "game"
            ? "game"
            : "tournament") as "game" | "tournament",
          calendarDate: String(eventData.calendarDate ?? ""),
          startTime: String(eventData.startTime ?? ""),
          location: String(eventData.location ?? ""),
        },
      ] as const;
    }),
  );
  const profileIds = new Set<string>();
  [...(matchSnapshot?.docs ?? []), ...liveMatchSnapshot.docs.filter((doc) => doc.data().status === "in_progress")].forEach((doc) => {
    doc.data().teamA?.forEach((id: string) => profileIds.add(id));
    doc.data().teamB?.forEach((id: string) => profileIds.add(id));
  });
  const profiles = new Map<string, string>();
  const profileIdList = [...profileIds];
  if (profileIdList.length) {
    const profileDocs = await guestDb.getAll(
      ...profileIdList.map((id) => guestDb.collection("guestProfiles").doc(id)),
    );
    profileDocs.forEach((profile, index) =>
      profiles.set(
        profileIdList[index]!,
        String(profile.data()?.name ?? "Guest"),
      ),
    );
  }
  const mapMatch = (doc: FirebaseFirestore.QueryDocumentSnapshot): GuestMatch => {
      const data = doc.data();
      const teamA = Array.isArray(data.teamA) ? data.teamA.map(String) : [],
        teamB = Array.isArray(data.teamB) ? data.teamB.map(String) : [];
      const parentId = String(data.tournamentId ?? data.eventId);
      const round = Number(data.round);
      const details = eventDetails.get(parentId);
      const competitionFormat: "game" | "tournament" =
        data.tournamentId ? "tournament" : (details?.competitionFormat ?? "tournament");
      return {
        id: doc.id,
        eventId: parentId,
        eventTitle: eventNames.get(parentId) ?? "Competitive Play - Doubles",
        competitionFormat,
        round,
        stageLabel:
          competitionFormat === "game"
            ? "Competitive game"
            : eliminationStageLabel(round, bracketRounds.get(parentId) ?? 0),
        slot: Number(data.slot),
        teamA,
        teamB,
        teamANames: teamA.map((id) => profiles.get(id) ?? "TBD"),
        teamBNames: teamB.map((id) => profiles.get(id) ?? "TBD"),
        scoreA: data.scoreA == null ? null : Number(data.scoreA),
        scoreB: data.scoreB == null ? null : Number(data.scoreB),
        winner: data.winner === "A" || data.winner === "B" ? data.winner : null,
        status: String(data.status),
        calendarDate: String(data.calendarDate ?? details?.calendarDate ?? ""),
        startTime: String(
          data.scheduledStartTime ?? data.startTime ?? details?.startTime ?? "",
        ),
        location: String(data.location ?? details?.location ?? "The Bowl Club"),
      };
    };
  const sortMatches = (a: GuestMatch, b: GuestMatch) =>
    `${a.calendarDate}${a.startTime}`.localeCompare(
      `${b.calendarDate}${b.startTime}`,
    ) || a.round - b.round || a.slot - b.slot;
  const matches: GuestMatch[] = (matchSnapshot?.docs ?? [])
    .map(mapMatch)
    .sort(
      sortMatches,
    );
  const liveMatches = liveMatchSnapshot.docs
    .filter((doc) => doc.data().status === "in_progress")
    .map(mapMatch)
    .sort(sortMatches);
  const leaderboard: LeaderboardEntry[] = options.includeLeaderboard
    ? (await guestDb.collection("guestStats").get()).docs
        .map((doc) => mapStat(doc.id, doc.data()))
        .sort((a, b) => b.durpRating - a.durpRating)
    : [];
  const stats = mapStat(session.shorePaxId, ownStatsDoc.data(), session.name);
  return {
    session,
    yacht: {
      id: String(voyage.yachtId),
      name: String(yachtDoc.data()?.name ?? voyage.yachtId),
    },
    voyage: {
      id: voyageDoc.id,
      name: String(voyage.name),
      number: String(voyage.voyageNumber),
      startDate: String(voyage.startDate),
      endDate: String(voyage.endDate),
      programmeStatus: String(voyage.programmeStatus),
    },
    days: daySnapshot.docs
      .map((doc) => ({
        id: doc.id,
        calendarDate: String(doc.data().calendarDate),
        sequenceNumber: Number(doc.data().sequenceNumber),
        location: String(doc.data().location),
        dayType: String(doc.data().dayType),
      }))
      .sort((a, b) => a.calendarDate.localeCompare(b.calendarDate)),
    events,
    tournamentSessions,
    matches,
    liveMatches,
    leaderboard,
    stats,
  };
}
