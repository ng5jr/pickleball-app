import { notFound } from "next/navigation";
import { adminDb } from "../../../lib/firebase-admin";
import { requireAdminSession } from "../../../lib/session";
import ActivityOperations from "./ActivityOperations";

export default async function ActivityOperationsPage({
  params,
}: {
  params: Promise<{ activityId: string; id?: string }>;
}) {
  const session = await requireAdminSession(),
    { activityId, id: routeVoyageId } = await params;
  const eventDoc = await adminDb.collection("events").doc(activityId).get();
  if (
    !eventDoc.exists ||
    !session.yachtIds.includes(String(eventDoc.data()?.yachtId))
  )
    notFound();
  const data = eventDoc.data()!;
  if (routeVoyageId && String(data.voyageId) !== routeVoyageId) notFound();
  const [voyageDoc, registrationSnapshot, matchSnapshot, meritAwards] = await Promise.all([
    adminDb.collection("voyages").doc(String(data.voyageId)).get(),
    adminDb
      .collection("registrations")
      .where("eventId", "==", activityId)
      .get(),
    adminDb.collection("matches").where("eventId", "==", activityId).get(),
    adminDb.collection("playerBadgeAwards").where("sourceType", "==", "admin_match_recognition").get(),
  ]);
  const playerIds = new Set<string>();
  matchSnapshot.docs.forEach((doc) => {
    (doc.data().teamA ?? []).forEach((id: string) => playerIds.add(id));
    (doc.data().teamB ?? []).forEach((id: string) => playerIds.add(id));
  });
  const names: Record<string, string> = {},
    playerIdList = [...playerIds];
  if (playerIdList.length) {
    const profiles = await adminDb.getAll(
      ...playerIdList.map((id) => adminDb.collection("guestProfiles").doc(id)),
    );
    profiles.forEach((profile, index) => {
      names[playerIdList[index]!] = String(profile.data()?.name ?? "Guest");
    });
  }
  const activityType =
    data.activityType === "competitive_singles"
      ? "competitive_singles"
      : data.activityType === "competitive_doubles"
        ? "competitive_doubles"
        : "open_doubles";
  return (
    <ActivityOperations
      session={session}
      voyage={{
        id: voyageDoc.id,
        name: String(voyageDoc.data()?.name),
        number: String(voyageDoc.data()?.voyageNumber),
      }}
      event={{
        id: eventDoc.id,
        title:
          activityType === "competitive_singles"
            ? "Competitive Play - Singles"
            : activityType === "competitive_doubles"
              ? "Competitive Play - Doubles"
              : "Open Play - Doubles",
        activityType,
        competitionFormat:
          data.competitionFormat === "game" ? "game" : "tournament",
        status: String(data.status),
        calendarDate: String(data.calendarDate),
        startTime: String(data.startTime),
        endTime: String(data.endTime),
        location: String(data.location),
        capacity: Number(data.capacity),
        tournamentStatus: data.tournamentStatus
          ? String(data.tournamentStatus)
          : null,
      }}
      registrations={registrationSnapshot.docs
        .map((doc) => ({
          id: doc.id,
          guestName: String(doc.data().guestName),
          cabinNo: String(doc.data().cabinNo),
          shorePaxId: String(doc.data().shorePaxId),
          status: String(doc.data().status),
          waitlistPosition:
            doc.data().waitlistPosition == null
              ? null
              : Number(doc.data().waitlistPosition),
        }))
        .sort((a, b) => (a.waitlistPosition ?? 0) - (b.waitlistPosition ?? 0))}
      matches={matchSnapshot.docs
        .map((doc) => ({
          id: doc.id,
          round: Number(doc.data().round),
          slot: Number(doc.data().slot),
          teamA: (doc.data().teamA ?? []).map(String),
          teamB: (doc.data().teamB ?? []).map(String),
          scoreA: doc.data().scoreA == null ? null : Number(doc.data().scoreA),
          scoreB: doc.data().scoreB == null ? null : Number(doc.data().scoreB),
          winner: doc.data().winner ? String(doc.data().winner) : null,
          status: String(doc.data().status),
          completionType: doc.data().completionType
            ? String(doc.data().completionType)
            : undefined,
        }))
        .sort((a, b) => a.round - b.round || a.slot - b.slot)}
      names={names}
      manualAwards={meritAwards.docs
        .filter((doc) => !doc.data().revokedAt && matchSnapshot.docs.some((match) => match.id === doc.data().sourceId))
        .map((doc) => ({ meritId: String(doc.data().meritId), playerId: String(doc.data().shorePaxId), matchId: String(doc.data().sourceId) }))}
    />
  );
}
