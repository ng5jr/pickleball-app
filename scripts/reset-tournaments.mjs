import fs from "node:fs";
import { createRequire } from "node:module";

const env = Object.fromEntries(
  fs.readFileSync(new URL("../apps/admin/.env.local", import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith("#") && line.includes("="))
    .map((line) => {
      const index = line.indexOf("=");
      return [line.slice(0, index), line.slice(index + 1).replace(/^['"]|['"]$/g, "")];
    }),
);
if (env.GOOGLE_APPLICATION_CREDENTIALS)
  process.env.GOOGLE_APPLICATION_CREDENTIALS = env.GOOGLE_APPLICATION_CREDENTIALS;
const adminRequire = createRequire(new URL("../apps/admin/package.json", import.meta.url));
const { applicationDefault, initializeApp } = adminRequire("firebase-admin/app");
const { getFirestore } = adminRequire("firebase-admin/firestore");
const app = initializeApp({ credential: applicationDefault(), projectId: env.NEXT_PUBLIC_FIREBASE_PROJECT_ID });
const db = getFirestore(app);

const [tournaments, registrations, tournamentMatches] = await Promise.all([
  db.collection("tournaments").get(),
  db.collection("tournamentRegistrations").get(),
  db.collection("matches").where("tournamentId", "!=", null).get(),
]);
const documents = [...tournaments.docs, ...registrations.docs, ...tournamentMatches.docs];
for (let offset = 0; offset < documents.length; offset += 400) {
  const batch = db.batch();
  documents.slice(offset, offset + 400).forEach((document) => batch.delete(document.ref));
  await batch.commit();
}
process.stdout.write(JSON.stringify({ tournaments: tournaments.size, registrations: registrations.size, matches: tournamentMatches.size }));
