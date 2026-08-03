import { guestDb } from "../../lib/firebase-admin";
import BrowserInjection from "./BrowserInjection";
import { todayDate } from "../../lib/voyage-availability";

export const dynamic = "force-dynamic";

export default async function EntryPage() {
  const snapshot = await guestDb
    .collection("voyages")
    .where("endDate", ">=", todayDate())
    .get();
  const voyages = await Promise.all(
    snapshot.docs.map(async (document) => {
      const data = document.data(),
        yacht = await guestDb
          .collection("yachts")
          .doc(String(data.yachtId))
          .get();
      return {
        number: String(data.voyageNumber),
        startDate: String(data.startDate),
        label: `${String(yacht.data()?.name ?? data.yachtId)} · ${String(data.voyageNumber)} · ${String(data.name)}`,
      };
    }),
  );
  voyages.sort((left, right) => left.startDate.localeCompare(right.startDate));
  return <BrowserInjection voyages={voyages} />;
}
