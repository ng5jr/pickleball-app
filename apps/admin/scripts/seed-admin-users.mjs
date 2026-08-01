import { applicationDefault, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

const app = initializeApp({
  credential: applicationDefault(),
  projectId: "pickleball-app-3e7e4",
});
const db = getFirestore(app);
const users = [
  [
    "BCTXkvTypAY9I4lDCj9vSBrSxS53",
    "geronimo.nahuel@ritz-carltonyachtcollection.com",
    "Geronimo Nahuel",
    "fleet_admin",
    ["evrima", "ilma", "luminara"],
  ],
  [
    "r6dAva4lcPTQrzU4QPW12nrcLK92",
    "ev_entertdirector@ritz-carltonyachtcollection.com",
    "Evrima Entertainment Director",
    "yacht_admin",
    ["evrima"],
  ],
  [
    "Okqpg7UqJefMWK4h8G4Yf9lu53F2",
    "il_EntertainmentDirector@ritz-carltonyachtcollection.com",
    "Ilma Entertainment Director",
    "yacht_admin",
    ["ilma"],
  ],
  [
    "0GepD44pPvMys5wwMyrBOc4ICwx2",
    "lu_EntertainmentDirector@rcyc.com",
    "Luminara Entertainment Director",
    "yacht_admin",
    ["luminara"],
  ],
];
const batch = db.batch();
const yachts = [
  ["evrima", "Evrima", "EV"],
  ["ilma", "Ilma", "IL"],
  ["luminara", "Luminara", "LU"],
];
for (const [id, name, code] of yachts) {
  batch.set(
    db.collection("yachts").doc(id),
    {
      name,
      code,
      status: "active",
      defaultTimezone: "Europe/Rome",
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
}
for (const [uid, email, displayName, role, yachtIds] of users) {
  batch.set(
    db.collection("adminUsers").doc(uid),
    {
      email,
      displayName,
      role,
      yachtIds,
      active: true,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
}
await batch.commit();
console.log(
  `Seeded ${users.length} administrators and ${yachts.length} yachts.`,
);
