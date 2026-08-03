import "server-only";
import { adminDb } from "./firebase-admin";
import type { AdminSession } from "./session";

export interface YachtSummary {
  id: string;
  name: string;
  code: string;
}

const DASHBOARD_FLEET_CACHE_TTL_MS = 60_000;
const DASHBOARD_FLEET_CACHE_MAX_ENTRIES = 25;
type DashboardFleet = {
  yachts: YachtSummary[];
  voyages: VoyageSummary[];
  voyageCounts: Map<string, number>;
};
const dashboardFleetCache = new Map<
  string,
  { expiresAt: number; value: Promise<DashboardFleet> }
>();
export interface VoyageSummary {
  id: string;
  yachtId: string;
  yachtName: string;
  voyageNumber: string;
  name: string;
  originPort: string;
  destinationPort: string;
  departureAt: string;
  arrivalAt: string;
  startDate: string;
  endDate: string;
  status: "planned" | "active" | "completed";
  dayCount: number;
  programmeStatus: "draft" | "published" | "completed";
}
export interface VoyageDaySummary {
  id: string;
  sequenceNumber: number;
  calendarDate: string;
  dayType: "port" | "sea";
  location: string;
  arrivalTime: string | null;
  departureTime: string | null;
  timezoneOffset: number;
}
export type ActivityType =
  | "competitive_doubles"
  | "competitive_singles"
  | "open_doubles";
export interface ActivitySummary {
  id: string;
  voyageDayId: string;
  activityType: ActivityType;
  competitionFormat: "game" | "tournament";
  title: string;
  calendarDate: string;
  startTime: string;
  endTime: string;
  minimumPlayers: number;
  capacity: number;
  location: string;
  skillLevel: string;
  description: string;
  imageUrl: string;
  hasPendingChanges: boolean;
  status:
    | "draft"
    | "scheduled"
    | "published"
    | "in_progress"
    | "completed"
    | "cancelled";
}
export interface ProgrammeOverviewItem extends ActivitySummary {
  voyageId: string;
  voyageName: string;
  voyageNumber: string;
  yachtId: string;
  yachtName: string;
  registered: number;
  programmeStatus: "draft" | "published";
}

export async function listYachts(
  session: AdminSession,
): Promise<YachtSummary[]> {
  if (!session.yachtIds.length) return [];
  const snapshots = await adminDb.getAll(
    ...session.yachtIds.map((id) => adminDb.collection("yachts").doc(id)),
  );
  return snapshots
    .filter((doc) => doc.exists)
    .map((doc) => ({
      id: doc.id,
      name: String(doc.data()?.name),
      code: String(doc.data()?.code),
    }));
}

function mapVoyage(
  id: string,
  data: FirebaseFirestore.DocumentData,
  yachtName: string,
): VoyageSummary {
  const originPort = String(data.originPort ?? "Origin");
  const destinationPort = String(data.destinationPort ?? "Destination");
  return {
    id,
    yachtId: String(data.yachtId),
    yachtName,
    voyageNumber: String(data.voyageNumber),
    name: String(data.name ?? `${originPort} to ${destinationPort}`),
    originPort,
    destinationPort,
    departureAt: String(data.departureAt ?? `${data.startDate}T00:00`),
    arrivalAt: String(data.arrivalAt ?? `${data.endDate}T00:00`),
    startDate: String(data.startDate),
    endDate: String(data.endDate),
    status:
      data.status === "active" || data.status === "completed"
        ? data.status
        : "planned",
    programmeStatus:
      data.programmeStatus === "published" ||
      data.programmeStatus === "completed"
        ? data.programmeStatus
        : "draft",
    dayCount: Number(data.dayCount ?? 0),
  };
}

export async function listVoyages(
  session: AdminSession,
  yachts: YachtSummary[],
): Promise<VoyageSummary[]> {
  if (!session.yachtIds.length) return [];
  const snapshot = await adminDb
    .collection("voyages")
    .where("yachtId", "in", session.yachtIds)
    .get();
  const yachtNames = new Map(yachts.map((yacht) => [yacht.id, yacht.name]));
  return snapshot.docs
    .map((doc) =>
      mapVoyage(
        doc.id,
        doc.data(),
        yachtNames.get(String(doc.data().yachtId)) ?? "Yacht",
      ),
    )
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
}

export async function listYachtsAndVoyages(
  session: AdminSession,
): Promise<{ yachts: YachtSummary[]; voyages: VoyageSummary[] }> {
  if (!session.yachtIds.length) return { yachts: [], voyages: [] };
  const [yachtSnapshots, voyageSnapshot] = await Promise.all([
    adminDb.getAll(
      ...session.yachtIds.map((id) => adminDb.collection("yachts").doc(id)),
    ),
    adminDb
      .collection("voyages")
      .where("yachtId", "in", session.yachtIds)
      .get(),
  ]);
  const yachts = yachtSnapshots
    .filter((doc) => doc.exists)
    .map((doc) => ({
      id: doc.id,
      name: String(doc.data()?.name),
      code: String(doc.data()?.code),
    }));
  const yachtNames = new Map(yachts.map((yacht) => [yacht.id, yacht.name]));
  const voyages = voyageSnapshot.docs
    .map((doc) =>
      mapVoyage(
        doc.id,
        doc.data(),
        yachtNames.get(String(doc.data().yachtId)) ?? "Yacht",
      ),
    )
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  return { yachts, voyages };
}

export async function listDashboardFleet(
  session: AdminSession,
  today: string,
): Promise<DashboardFleet> {
  if (!session.yachtIds.length)
    return { yachts: [], voyages: [], voyageCounts: new Map() };
  const cacheKey = `${[...session.yachtIds].sort().join(",")}:${today}`;
  const now = Date.now();
  const cached = dashboardFleetCache.get(cacheKey);
  if (cached && cached.expiresAt > now) return cached.value;
  if (cached) dashboardFleetCache.delete(cacheKey);
  const value = loadDashboardFleet(session, today);
  dashboardFleetCache.set(cacheKey, {
    expiresAt: now + DASHBOARD_FLEET_CACHE_TTL_MS,
    value,
  });
  while (dashboardFleetCache.size > DASHBOARD_FLEET_CACHE_MAX_ENTRIES) {
    const oldestKey = dashboardFleetCache.keys().next().value;
    if (oldestKey === undefined) break;
    dashboardFleetCache.delete(oldestKey);
  }
  value.catch(() => dashboardFleetCache.delete(cacheKey));
  return value;
}

async function loadDashboardFleet(
  session: AdminSession,
  today: string,
): Promise<DashboardFleet> {
  const [yachtSnapshots, voyageSnapshot, ...countSnapshots] =
    await Promise.all([
      adminDb.getAll(
        ...session.yachtIds.map((id) => adminDb.collection("yachts").doc(id)),
      ),
      adminDb
        .collection("voyages")
        .where("endDate", ">=", today)
        .get(),
      ...session.yachtIds.map((id) =>
        adminDb
          .collection("voyages")
          .where("yachtId", "==", id)
          .count()
          .get(),
      ),
    ]);
  const yachts = yachtSnapshots
    .filter((doc) => doc.exists)
    .map((doc) => ({
      id: doc.id,
      name: String(doc.data()?.name),
      code: String(doc.data()?.code),
    }));
  const yachtNames = new Map(yachts.map((yacht) => [yacht.id, yacht.name]));
  return {
    yachts,
    voyages: voyageSnapshot.docs
      .filter((doc) => session.yachtIds.includes(String(doc.data().yachtId)))
      .map((doc) =>
        mapVoyage(
          doc.id,
          doc.data(),
          yachtNames.get(String(doc.data().yachtId)) ?? "Yacht",
        ),
      )
      .sort((a, b) => a.startDate.localeCompare(b.startDate)),
    voyageCounts: new Map(
      session.yachtIds.map((id, index) => [
        id,
        countSnapshots[index]?.data().count ?? 0,
      ]),
    ),
  };
}

export async function getVoyage(
  session: AdminSession,
  voyageId: string,
): Promise<VoyageSummary | null> {
  const snapshot = await adminDb.collection("voyages").doc(voyageId).get();
  if (!snapshot.exists) return null;
  const data = snapshot.data()!;
  if (!session.yachtIds.includes(String(data.yachtId))) return null;
  const yacht = await adminDb
    .collection("yachts")
    .doc(String(data.yachtId))
    .get();
  return mapVoyage(snapshot.id, data, String(yacht.data()?.name ?? "Yacht"));
}

export async function listVoyageDays(
  session: AdminSession,
  voyage: VoyageSummary,
): Promise<VoyageDaySummary[]> {
  if (!session.yachtIds.includes(voyage.yachtId)) return [];
  const snapshot = await adminDb
    .collection("voyageDays")
    .where("voyageId", "==", voyage.id)
    .get();
  return snapshot.docs
    .map((doc): VoyageDaySummary => {
      const data = doc.data();
      const offset = Number(data.timezoneOffset ?? 0);
      return {
        id: doc.id,
        sequenceNumber: Number(data.sequenceNumber),
        calendarDate: String(data.calendarDate),
        dayType: data.dayType === "sea" ? "sea" : "port",
        location: String(data.location),
        arrivalTime: data.arrivalTime ? String(data.arrivalTime) : null,
        departureTime: data.departureTime ? String(data.departureTime) : null,
        timezoneOffset: Number.isFinite(offset) ? offset : 0,
      };
    })
    .sort((a, b) => a.calendarDate.localeCompare(b.calendarDate));
}

export async function listActivities(
  session: AdminSession,
  voyage: VoyageSummary,
): Promise<ActivitySummary[]> {
  if (!session.yachtIds.includes(voyage.yachtId)) return [];
  const snapshot = await adminDb
    .collection("events")
    .where("voyageId", "==", voyage.id)
    .get();
  return snapshot.docs
    .map((doc): ActivitySummary => {
      const source = doc.data(),
        data = source.hasPendingChanges
          ? { ...source, ...(source.pendingChanges ?? {}) }
          : source;
      const activityType: ActivityType =
        data.activityType === "competitive_singles"
          ? "competitive_singles"
          : data.activityType === "competitive_doubles"
            ? "competitive_doubles"
            : "open_doubles";
      return {
        id: doc.id,
        voyageDayId: String(data.voyageDayId),
        activityType,
        competitionFormat: data.competitionFormat === "game" ? "game" : "tournament",
        title:
          activityType === "competitive_singles"
            ? "Competitive Play - Singles"
            : activityType === "competitive_doubles"
              ? "Competitive Play - Doubles"
              : "Open Play - Doubles",
        calendarDate: String(data.calendarDate),
        startTime: String(data.startTime),
        endTime: String(data.endTime),
        minimumPlayers: Number(data.minimumPlayers ?? 4),
        capacity: Number(data.capacity ?? 16),
        location: String(data.location ?? ""),
        skillLevel: String(data.skillLevel ?? "All ranks"),
        description: String(data.description ?? ""),
        imageUrl: String(data.imageUrl ?? ""),
        hasPendingChanges: source.hasPendingChanges === true,
        status: [
          "scheduled",
          "published",
          "in_progress",
          "completed",
          "cancelled",
        ].includes(String(data.status))
          ? data.status
          : "draft",
      };
    })
    .sort((a, b) =>
      `${a.calendarDate}${a.startTime}`.localeCompare(
        `${b.calendarDate}${b.startTime}`,
      ),
    );
}

export async function listProgrammeOverview(
  session: AdminSession,
  yachts: YachtSummary[],
  voyages: VoyageSummary[],
): Promise<ProgrammeOverviewItem[]> {
  if (!session.yachtIds.length) return [];
  const snapshot = await adminDb
    .collection("events")
    .where("yachtId", "in", session.yachtIds)
    .get();
  const yachtNames = new Map(yachts.map((yacht) => [yacht.id, yacht.name]));
  const voyageDetails = new Map(voyages.map((voyage) => [voyage.id, voyage]));
  return snapshot.docs
    .map((doc): ProgrammeOverviewItem | null => {
      const source = doc.data(),
        data = source.hasPendingChanges
          ? { ...source, ...(source.pendingChanges ?? {}) }
          : source;
      const voyageId = String(data.voyageId);
      const voyage = voyageDetails.get(voyageId);
      if (!voyage) return null;
      const activityType: ActivityType =
        data.activityType === "competitive_singles"
          ? "competitive_singles"
          : data.activityType === "competitive_doubles"
            ? "competitive_doubles"
            : "open_doubles";
      const allowedStatuses = [
        "scheduled",
        "published",
        "in_progress",
        "completed",
        "cancelled",
      ] as const;
      const rawStatus = String(data.status);
      const status = allowedStatuses.includes(
        rawStatus as (typeof allowedStatuses)[number],
      )
        ? (rawStatus as ProgrammeOverviewItem["status"])
        : "draft";
      return {
        id: doc.id,
        voyageId,
        voyageDayId: String(data.voyageDayId),
        voyageName: voyage.name,
        voyageNumber: voyage.voyageNumber,
        yachtId: voyage.yachtId,
        yachtName: yachtNames.get(voyage.yachtId) ?? voyage.yachtName,
        activityType,
        competitionFormat: data.competitionFormat === "game" ? "game" : "tournament",
        title:
          activityType === "competitive_singles"
            ? "Competitive Play - Singles"
            : activityType === "competitive_doubles"
              ? "Competitive Play - Doubles"
              : "Open Play - Doubles",
        calendarDate: String(data.calendarDate),
        startTime: String(data.startTime),
        endTime: String(data.endTime),
        minimumPlayers: Number(data.minimumPlayers ?? 4),
        capacity: Number(data.capacity ?? 16),
        registered: Number(data.registered ?? 0),
        programmeStatus:
          voyage.programmeStatus === "draft" ? "draft" : "published",
        location: String(data.location ?? ""),
        skillLevel: String(data.skillLevel ?? "All ranks"),
        description: String(data.description ?? ""),
        imageUrl: String(data.imageUrl ?? ""),
        hasPendingChanges: source.hasPendingChanges === true,
        status,
      };
    })
    .filter((item): item is ProgrammeOverviewItem => item !== null)
    .sort((a, b) =>
      `${a.calendarDate}${a.startTime}`.localeCompare(
        `${b.calendarDate}${b.startTime}`,
      ),
    );
}
