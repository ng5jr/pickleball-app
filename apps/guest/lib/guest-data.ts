import "server-only";
import { rankForElo, type RegistrationStatus } from "@rcyc/domain";
import { guestDb } from "./firebase-admin";
import type { GuestSession } from "./guest-session";

export interface GuestEvent {
  id: string;
  voyageDayId: string;
  title: string;
  activityType:
    | "competitive_doubles"
    | "competitive_singles"
    | "open_doubles";
  competitionFormat: "game" | "tournament";
  calendarDate: string;
  startTime: string;
  endTime: string;
  location: string;
  skillLevel: string;
  description: string;
  capacity: number;
  registered: number;
  waitlisted: number;
  status: string;
  registrationStatus: RegistrationStatus | null;
  waitlistPosition: number | null;
}
export interface GuestMatch {
  id: string;
  eventId: string;
  eventTitle: string;
  round: number;
  slot: number;
  teamA: string[];
  teamB: string[];
  teamANames: string[];
  teamBNames: string[];
  scoreA: number | null;
  scoreB: number | null;
  winner: "A" | "B" | null;
  status: string;
}
export interface LeaderboardEntry {
  shorePaxId: string;
  name: string;
  elo: number;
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
  const elo = Number(data?.elo ?? 1000);
  return {
    shorePaxId,
    name: String(data?.name ?? fallbackName),
    elo,
    wins: Number(data?.wins ?? 0),
    losses: Number(data?.losses ?? 0),
    matchesPlayed: Number(data?.matchesPlayed ?? 0),
    tournamentsWon: Number(data?.tournamentsWon ?? 0),
    rank: rankForElo(elo),
  };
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
    registrationSnapshot,
    ownStatsDoc,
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
      .collection("registrations")
      .where("shorePaxId", "==", session.shorePaxId)
      .get(),
    guestDb.collection("guestStats").doc(session.shorePaxId).get(),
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
        waitlisted: Number(data.waitlisted ?? 0),
        status: String(data.status),
        registrationStatus: registration
          ? (registration.status as RegistrationStatus)
          : null,
        waitlistPosition:
          registration?.waitlistPosition == null
            ? null
            : Number(registration.waitlistPosition),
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
  const eventNames = new Map(events.map((event) => [event.id, event.title]));
  const profileIds = new Set<string>();
  matchSnapshot?.docs.forEach((doc) => {
    doc.data().teamA?.forEach((id: string) => profileIds.add(id));
    doc.data().teamB?.forEach((id: string) => profileIds.add(id));
  });
  const profiles = new Map<string, string>();
  const profileIdList = [...profileIds];
  if (profileIdList.length) {
    const profileDocs = await guestDb.getAll(
      ...profileIdList.map((id) =>
        guestDb.collection("guestProfiles").doc(id),
      ),
    );
    profileDocs.forEach((profile, index) =>
      profiles.set(
        profileIdList[index]!,
        String(profile.data()?.name ?? "Guest"),
      ),
    );
  }
  const matches: GuestMatch[] = (matchSnapshot?.docs ?? [])
    .map((doc) => {
      const data = doc.data();
      const teamA = Array.isArray(data.teamA) ? data.teamA.map(String) : [],
        teamB = Array.isArray(data.teamB) ? data.teamB.map(String) : [];
      return {
        id: doc.id,
        eventId: String(data.eventId),
        eventTitle:
          eventNames.get(String(data.eventId)) ?? "Competitive Play - Doubles",
        round: Number(data.round),
        slot: Number(data.slot),
        teamA,
        teamB,
        teamANames: teamA.map((id) => profiles.get(id) ?? "TBD"),
        teamBNames: teamB.map((id) => profiles.get(id) ?? "TBD"),
        scoreA: data.scoreA == null ? null : Number(data.scoreA),
        scoreB: data.scoreB == null ? null : Number(data.scoreB),
        winner: data.winner === "A" || data.winner === "B" ? data.winner : null,
        status: String(data.status),
      };
    })
    .sort((a, b) => a.round - b.round || a.slot - b.slot);
  const leaderboard: LeaderboardEntry[] = options.includeLeaderboard
    ? (await guestDb.collection("guestStats").get()).docs
        .map((doc) => mapStat(doc.id, doc.data()))
        .sort((a, b) => b.elo - a.elo)
    : [];
  const stats = mapStat(
    session.shorePaxId,
    ownStatsDoc.data(),
    session.name,
  );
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
    matches,
    leaderboard,
    stats,
  };
}
