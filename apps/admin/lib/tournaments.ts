import "server-only";
import { adminDb } from "./firebase-admin";
import type { AdminSession } from "./session";
import type { VoyageSummary } from "./voyages";

export interface TournamentSession {
  id: string;
  voyageDayId: string;
  calendarDate: string;
  startTime: string;
  endTime: string;
  location: string;
  label: string;
  sequence: number;
  stageId?: string;
  matchCount?: number;
}

export interface TournamentSummary {
  id: string;
  voyageId: string;
  yachtId: string;
  name: string;
  description: string;
  activityType: "competitive_singles" | "competitive_doubles";
  format: "single_elimination";
  status:
    | "draft"
    | "published"
    | "registration_closed"
    | "bracket_ready"
    | "in_progress"
    | "completed"
    | "cancelled";
  capacity: number;
  registered: number;
  teamSize: 1 | 2;
  seedingMethod: "rating" | "random";
  sessions: TournamentSession[];
  bracketRounds: number;
}

export async function listTournaments(
  session: AdminSession,
  voyage: VoyageSummary,
): Promise<TournamentSummary[]> {
  if (!session.yachtIds.includes(voyage.yachtId)) return [];
  const snapshot = await adminDb
    .collection("tournaments")
    .where("voyageId", "==", voyage.id)
    .get();
  return snapshot.docs
    .map((doc) => {
      const data = doc.data();
      const activityType: TournamentSummary["activityType"] =
        data.activityType === "competitive_singles"
          ? "competitive_singles"
          : "competitive_doubles";
      return {
        id: doc.id,
        voyageId: String(data.voyageId),
        yachtId: String(data.yachtId),
        name: String(data.name ?? "Voyage tournament"),
        description: String(data.description ?? ""),
        activityType,
        format: "single_elimination" as const,
        status: ([
          "draft",
          "published",
          "registration_closed",
          "bracket_ready",
          "in_progress",
          "completed",
          "cancelled",
        ].includes(String(data.status))
          ? data.status
          : "draft") as TournamentSummary["status"],
        capacity: Number(data.capacity ?? 8),
        registered: Number(data.registered ?? 0),
        teamSize:
          activityType === "competitive_singles" ? (1 as const) : (2 as const),
        seedingMethod:
          data.seedingMethod === "random"
            ? ("random" as const)
            : ("rating" as const),
        sessions: Array.isArray(data.sessions) ? data.sessions : [],
        bracketRounds: Number(data.bracketRounds ?? 0),
      };
    })
    .sort((a, b) =>
      (a.sessions[0]?.calendarDate ?? "").localeCompare(
        b.sessions[0]?.calendarDate ?? "",
      ),
    );
}
