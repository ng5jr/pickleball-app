import "server-only";
import { guestDb } from "./firebase-admin";
import type { GuestSession } from "./guest-session";

export interface GuestTournament {
  id: string;
  name: string;
  description: string;
  activityType: "competitive_singles" | "competitive_doubles";
  status: string;
  capacity: number;
  registered: number;
  sessions: Array<{
    id: string;
    calendarDate: string;
    startTime: string;
    endTime: string;
    label: string;
    location: string;
  }>;
  registrationStatus: string | null;
  bracketRounds: number;
  champion: string;
}

export async function listGuestTournaments(
  session: GuestSession,
): Promise<GuestTournament[]> {
  const [snapshot, registrations] = await Promise.all([
    guestDb
      .collection("tournaments")
      .where("voyageId", "==", session.voyageId)
      .get(),
    guestDb
      .collection("tournamentRegistrations")
      .where("shorePaxId", "==", session.shorePaxId)
      .get(),
  ]);
  const own = new Map(
    registrations.docs.map((doc) => [
      String(doc.data().tournamentId),
      String(doc.data().status),
    ]),
  );
  const tournaments = snapshot.docs
    .filter((doc) =>
      [
        "published",
        "registration_closed",
        "bracket_ready",
        "in_progress",
        "completed",
      ].includes(String(doc.data().status)),
    )
    .map((doc) => {
      const data = doc.data();
      const activityType: GuestTournament["activityType"] =
        data.activityType === "competitive_singles"
          ? "competitive_singles"
          : "competitive_doubles";
      return {
        id: doc.id,
        name: String(data.name),
        description: String(data.description ?? ""),
        activityType,
        status: String(data.status),
        capacity: Number(data.capacity),
        registered: Number(data.registered ?? 0),
        sessions: Array.isArray(data.sessions) ? data.sessions : [],
        registrationStatus: own.get(doc.id) ?? null,
        bracketRounds: Number(data.bracketRounds ?? 0),
        championIds: Array.isArray(data.championIds)
          ? data.championIds.map(String)
          : [],
      };
    })
    .sort((a, b) =>
      (a.sessions[0]?.calendarDate ?? "").localeCompare(
        b.sessions[0]?.calendarDate ?? "",
      ),
    );

  return Promise.all(
    tournaments.map(async (tournament) => {
      let championIds = tournament.championIds;
      if (tournament.status === "completed" && !championIds.length) {
        const matches = await guestDb
          .collection("matches")
          .where("tournamentId", "==", tournament.id)
          .get();
        const final = matches.docs.sort(
          (a, b) => Number(b.data().round) - Number(a.data().round),
        )[0];
        championIds =
          final?.data().winner === "A"
            ? (final.data().teamA ?? []).map(String)
            : final?.data().winner === "B"
              ? (final.data().teamB ?? []).map(String)
              : [];
      }
      const profiles = championIds.length
        ? await guestDb.getAll(
            ...championIds.map((id: string) =>
              guestDb.collection("guestProfiles").doc(id),
            ),
          )
        : [];
      return {
        ...tournament,
        champion: profiles
          .map((profile) => String(profile.data()?.name ?? "Guest"))
          .join(" & "),
      };
    }),
  );
}
