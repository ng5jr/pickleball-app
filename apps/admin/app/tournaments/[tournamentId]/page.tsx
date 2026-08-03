import { notFound } from "next/navigation";
import AdminSectionShell from "../../../components/AdminSectionShell";
import { adminDb } from "../../../lib/firebase-admin";
import { requireAdminSession } from "../../../lib/session";
import TournamentOperations from "./TournamentOperations";

export default async function TournamentOperationsPage({
  params,
}: {
  params: Promise<{ tournamentId: string }>;
}) {
  const session = await requireAdminSession(),
    { tournamentId } = await params;
  const tournament = await adminDb
    .collection("tournaments")
    .doc(tournamentId)
    .get();
  if (
    !tournament.exists ||
    !session.yachtIds.includes(String(tournament.data()?.yachtId))
  )
    notFound();
  const [matches, registrations, meritAwards] = await Promise.all([
    adminDb
      .collection("matches")
      .where("tournamentId", "==", tournamentId)
      .get(),
    adminDb
      .collection("tournamentRegistrations")
      .where("tournamentId", "==", tournamentId)
      .get(),
    adminDb
      .collection("playerBadgeAwards")
      .where("tournamentId", "==", tournamentId)
      .get(),
  ]);
  const names = Object.fromEntries(
    registrations.docs.map((doc) => [
      String(doc.data().shorePaxId),
      String(doc.data().guestName ?? "Guest"),
    ]),
  );
  return (
    <AdminSectionShell session={session} active="matches">
      <TournamentOperations
        tournament={{
          id: tournament.id,
          name: String(tournament.data()?.name),
          status: String(tournament.data()?.status),
          sessions: tournament.data()?.sessions ?? [],
          voyageId: String(tournament.data()?.voyageId),
          teamSize: Number(tournament.data()?.teamSize ?? 2),
        }}
        names={names}
        manualAwards={meritAwards.docs
          .filter(
            (doc) =>
              doc.data().awardType === "manual" && !doc.data().revokedAt,
          )
          .map((doc) => ({
            meritId: String(doc.data().meritId),
            playerId: String(doc.data().shorePaxId),
            matchId: String(doc.data().sourceId),
          }))}
        matches={matches.docs
          .map((doc) => ({
            id: doc.id,
            round: Number(doc.data().round),
            slot: Number(doc.data().slot),
            teamA: (doc.data().teamA ?? []).map(String),
            teamB: (doc.data().teamB ?? []).map(String),
            scoreA:
              doc.data().scoreA == null ? null : Number(doc.data().scoreA),
            scoreB:
              doc.data().scoreB == null ? null : Number(doc.data().scoreB),
            status: String(doc.data().status),
            calendarDate: String(doc.data().calendarDate ?? ""),
            startTime: String(doc.data().scheduledStartTime ?? ""),
            attendance: doc.data().attendance ?? {},
            completionType: String(doc.data().completionType ?? ""),
          }))
          .sort((a, b) => a.round - b.round || a.slot - b.slot)}
      />
    </AdminSectionShell>
  );
}
