import { requireAdminSession } from "../../lib/session";
import { listVoyages, listYachts } from "../../lib/voyages";
import VoyagesView from "./VoyagesView";

export default async function VoyagesPage() {
  const session = await requireAdminSession();
  const yachts = await listYachts(session);
  const voyages = await listVoyages(session, yachts);
  return (
    <VoyagesView session={session} yachts={yachts} initialVoyages={voyages} />
  );
}
