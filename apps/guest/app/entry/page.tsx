import { guestDb } from "../../lib/firebase-admin";
import BrowserInjection from "./BrowserInjection";

export const dynamic = "force-dynamic";

export default async function EntryPage() {
  const snapshot = await guestDb
    .collection("voyages")
    .where("programmeStatus", "==", "published")
    .get();
  const voyages = await Promise.all(
    snapshot.docs.map(async (document) => {
      const data = document.data(),
        yacht = await guestDb
          .collection("yachts")
          .doc(String(data.yachtId))
          .get();
      return {
        id: document.id,
        label: `${String(yacht.data()?.name ?? data.yachtId)} · ${String(data.voyageNumber)} · ${String(data.name)}`,
      };
    }),
  );
  return <BrowserInjection voyages={voyages} />;
}
