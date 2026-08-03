import { requireAdminSession } from "../../lib/session";
import { listYachtsAndVoyages } from "../../lib/voyages";
import VoyagesView from "./VoyagesView";

export default async function VoyagesPage() {
  const session = await requireAdminSession();
  const { yachts, voyages } = await listYachtsAndVoyages(session);
  return (
    <VoyagesView session={session} yachts={yachts} initialVoyages={voyages} />
  );
}
