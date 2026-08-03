import fs from "node:fs";
import { createRequire } from "node:module";
import { chromium } from "playwright";
const adminRequire = createRequire(new URL("../apps/admin/package.json", import.meta.url));
const { applicationDefault, cert, getApps, initializeApp } = adminRequire("firebase-admin/app");
const { getAuth } = adminRequire("firebase-admin/auth");
const { getFirestore } = adminRequire("firebase-admin/firestore");

const env = Object.fromEntries(
  fs.readFileSync(new URL("../apps/admin/.env.local", import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith("#") && line.includes("="))
    .map((line) => {
      const index = line.indexOf("=");
      return [line.slice(0, index), line.slice(index + 1).replace(/^['"]|['"]$/g, "")];
    }),
);
const app = getApps()[0] ?? initializeApp({ credential: env.FIREBASE_SERVICE_ACCOUNT_JSON ? cert(JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON)) : applicationDefault(), projectId: env.NEXT_PUBLIC_FIREBASE_PROJECT_ID });
const db = getFirestore(app);
const voyageQuery = await db.collection("voyages").where("voyageNumber", "==", "13260727").limit(1).get();
if (voyageQuery.empty) throw new Error("Voyage 13260727 was not found.");
const customToken = await getAuth(app).createCustomToken("BCTXkvTypAY9I4lDCj9vSBrSxS53");
const tokenResponse = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${env.NEXT_PUBLIC_FIREBASE_API_KEY}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: customToken, returnSecureToken: true }) });
const tokenData = await tokenResponse.json();
if (!tokenResponse.ok) throw new Error("Could not create a visual QA session.");
const browser = await chromium.launch({ headless: true });
fs.mkdirSync(new URL("../artifacts", import.meta.url), { recursive: true });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
await page.goto("http://localhost:3001/login");
await page.evaluate(async (idToken) => {
  const response = await fetch("/api/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ idToken }) });
  if (!response.ok) throw new Error("Session failed");
}, tokenData.idToken);
await page.goto(`http://localhost:3001/voyages/${voyageQuery.docs[0].id}`, { waitUntil: "networkidle" });
await page.locator("#tournaments-title").scrollIntoViewIfNeeded();
await page.screenshot({ path: "artifacts/tournament-admin.png", fullPage: false });
await browser.close();
