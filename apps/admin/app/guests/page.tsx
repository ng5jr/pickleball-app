import { adminDb } from "../../lib/firebase-admin";
import { requireAdminSession } from "../../lib/session";
import AdminSectionShell from "../../components/AdminSectionShell";
import GuestDirectory from "./GuestDirectory";
import { rcycDurpRating, rcycDurpReliability } from "@rcyc/domain";
export default async function GuestsPage() {
  const session = await requireAdminSession();
  const [snapshot, registrationSnapshot] = session.yachtIds.length
    ? await Promise.all([
        adminDb
          .collection("guestProfiles")
          .where("yachtId", "in", session.yachtIds)
          .get(),
        adminDb
          .collection("registrations")
          .where("yachtId", "in", session.yachtIds)
          .get(),
      ])
    : [null, null];
  const profileDocs = snapshot?.docs ?? [],
    statDocs = profileDocs.length
      ? await adminDb.getAll(
          ...profileDocs.map((doc) =>
            adminDb.collection("guestStats").doc(doc.id),
          ),
        )
      : [],
    statsById = new Map(statDocs.map((doc) => [doc.id, doc.data()])),
    registrationCounts = new Map<string, number>();
  registrationSnapshot?.docs.forEach((doc) => {
    if (
      !["registered", "checked_in", "waitlisted"].includes(
        String(doc.data().status),
      )
    )
      return;
    const id = String(doc.data().shorePaxId);
    registrationCounts.set(id, (registrationCounts.get(id) ?? 0) + 1);
  });
  const guests = profileDocs.map((doc) => {
      const stats = statsById.get(doc.id);
      return {
        shorePaxId: doc.id,
        name: String(doc.data().name),
        cabinNo: String(doc.data().cabinNo),
        yachtId: String(doc.data().yachtId),
        voyageId: String(doc.data().currentVoyageId),
        durpRating: rcycDurpRating(stats),
        durpRatedMatches: Number(stats?.durpRatedMatches ?? stats?.matchesPlayed ?? 0),
        durpReliability: rcycDurpReliability(Number(stats?.durpRatedMatches ?? stats?.matchesPlayed ?? 0)),
        wins: Number(stats?.wins ?? 0),
        losses: Number(stats?.losses ?? 0),
        registrations: registrationCounts.get(doc.id) ?? 0,
      };
    });
  return (
    <AdminSectionShell session={session} active="guests">
      <GuestDirectory guests={guests} />
    </AdminSectionShell>
  );
}
