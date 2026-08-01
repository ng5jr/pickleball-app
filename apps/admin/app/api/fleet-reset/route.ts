import { NextResponse } from "next/server";
import { adminDb } from "../../../lib/firebase-admin";
import { getAdminSession } from "../../../lib/session";

const operationalCollections = [
  "matches",
  "registrations",
  "events",
  "voyageDays",
  "voyages",
  "guestStats",
  "guestProfiles",
  "auditRecords",
] as const;

async function emptyCollection(name: string) {
  let deleted = 0;
  while (true) {
    const snapshot = await adminDb.collection(name).limit(400).get();
    if (snapshot.empty) return deleted;
    const batch = adminDb.batch();
    snapshot.docs.forEach((document) => batch.delete(document.ref));
    await batch.commit();
    deleted += snapshot.size;
  }
}

export async function DELETE(request: Request) {
  const session = await getAdminSession();
  if (!session)
    return NextResponse.json({ error: "Session expired." }, { status: 401 });
  if (session.role !== "fleet_admin")
    return NextResponse.json(
      { error: "Only the fleet administrator can reset operational data." },
      { status: 403 },
    );
  const body = (await request.json().catch(() => null)) as {
    confirmation?: string;
  } | null;
  if (body?.confirmation !== "DELETE DATABASE")
    return NextResponse.json(
      { error: "Enter DELETE DATABASE to confirm." },
      { status: 400 },
    );
  try {
    const deleted: Record<string, number> = {};
    for (const collection of operationalCollections)
      deleted[collection] = await emptyCollection(collection);
    return NextResponse.json({ ok: true, deleted });
  } catch {
    return NextResponse.json(
      {
        error:
          "The reset stopped before completion. Run it again to remove any remaining operational records.",
      },
      { status: 500 },
    );
  }
}
