import { notFound } from "next/navigation";
import { requireAdminSession } from "../../../lib/session";
import {
  getVoyage,
  listActivities,
  listVoyageDays,
} from "../../../lib/voyages";
import VoyageDetailView from "./VoyageDetailView";
import { listTournaments } from "../../../lib/tournaments";

export default async function VoyageDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireAdminSession();
  const { id } = await params;
  const voyage = await getVoyage(session, id);
  if (!voyage) notFound();
  const [days, activities, tournaments] = await Promise.all([
    listVoyageDays(session, voyage),
    listActivities(session, voyage),
    listTournaments(session, voyage),
  ]);
  return (
    <VoyageDetailView
      session={session}
      voyage={voyage}
      initialDays={days}
      initialActivities={activities}
      initialTournaments={tournaments}
    />
  );
}
