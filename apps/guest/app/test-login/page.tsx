import { guestDb } from "../../lib/firebase-admin";
import { mockPassengers } from "../../lib/mock-passengers";
import PassengerSimulator from "./PassengerSimulator";

export const dynamic = "force-dynamic";

export default async function TestLoginPage() {
  const snapshot = await guestDb
    .collection("voyages")
    .where("programmeStatus", "==", "published")
    .get();
  const voyages = await Promise.all(
    snapshot.docs.map(async (doc) => {
      const data = doc.data();
      const yacht = await guestDb
        .collection("yachts")
        .doc(String(data.yachtId))
        .get();
      return {
        id: doc.id,
        name: String(data.name),
        number: String(data.voyageNumber),
        yacht: String(yacht.data()?.name ?? data.yachtId),
      };
    }),
  );
  return (
    <PassengerSimulator
      passengers={mockPassengers.map(
        ({ shorePaxId, name, cabinNo, bookingNo }) => ({
          shorePaxId,
          name,
          cabinNo,
          bookingNo,
        }),
      )}
      voyages={voyages}
    />
  );
}
