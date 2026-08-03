import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { adminDb } from "../../../../lib/firebase-admin";
import { getAdminSession } from "../../../../lib/session";

function value(record: Record<string, unknown>, key: string) {
  return typeof record[key] === "string" ? record[key].trim() : "";
}
const YACHT_NUMBER_PREFIX: Readonly<Record<string, string>> = {
  evrima: "11",
  ilma: "12",
  luminara: "13",
};

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getAdminSession();
  if (!session)
    return NextResponse.json(
      { error: "Your session has expired." },
      { status: 401 },
    );
  const { id } = await context.params;
  const voyageRef = adminDb.collection("voyages").doc(id);
  const snapshot = await voyageRef.get();
  if (!snapshot.exists)
    return NextResponse.json({ error: "Voyage not found." }, { status: 404 });
  const previous = snapshot.data()!;
  const yachtId = String(previous.yachtId);
  if (!session.yachtIds.includes(yachtId))
    return NextResponse.json(
      { error: "You do not have access to this voyage." },
      { status: 403 },
    );
  if (previous.programmeStatus === "completed")
    return NextResponse.json(
      { error: "Completed voyages are read-only." },
      { status: 409 },
    );
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object")
    return NextResponse.json(
      { error: "Invalid voyage details." },
      { status: 400 },
    );
  const data = body as Record<string, unknown>;
  const originPort = value(data, "originPort"),
    destinationPort = value(data, "destinationPort"),
    departureAt = value(data, "departureAt"),
    arrivalAt = value(data, "arrivalAt");
  if (!originPort || !destinationPort || !departureAt || !arrivalAt)
    return NextResponse.json(
      { error: "Complete all required fields." },
      { status: 400 },
    );
  const quarterHourDateTime = /^\d{4}-\d{2}-\d{2}T\d{2}:(00|15|30|45)$/;
  if (
    !quarterHourDateTime.test(departureAt) ||
    !quarterHourDateTime.test(arrivalAt)
  )
    return NextResponse.json(
      { error: "Departure and arrival times must use 15-minute intervals." },
      { status: 400 },
    );
  if (arrivalAt <= departureAt)
    return NextResponse.json(
      { error: "Arrival must be after departure." },
      { status: 400 },
    );
  const prefix = YACHT_NUMBER_PREFIX[yachtId];
  if (!prefix)
    return NextResponse.json({ error: "Unknown yacht." }, { status: 400 });
  const voyageNumber = `${prefix}${departureAt.slice(2, 4)}${departureAt.slice(5, 7)}${departureAt.slice(8, 10)}`;
  const startDate = departureAt.slice(0, 10),
    endDate = arrivalAt.slice(0, 10),
    name = `${originPort} to ${destinationPort}`;
  const days = await adminDb
    .collection("voyageDays")
    .where("voyageId", "==", id)
    .get();
  if (
    days.docs.some(
      (day) =>
        String(day.data().calendarDate) <= startDate ||
        String(day.data().calendarDate) >= endDate,
    )
  )
    return NextResponse.json(
      {
        error:
          "One or more itinerary days fall outside the new playable dates. Edit or delete those days first.",
      },
      { status: 409 },
    );
  const duplicates = await adminDb
    .collection("voyages")
    .where("yachtId", "==", yachtId)
    .where("voyageNumber", "==", voyageNumber)
    .get();
  if (duplicates.docs.some((doc) => doc.id !== id))
    return NextResponse.json(
      { error: "A voyage already exists for this yacht and departure date." },
      { status: 409 },
    );
  const yachtVoyages = await adminDb
    .collection("voyages")
    .where("yachtId", "==", yachtId)
    .get();
  const overlap = yachtVoyages.docs.some((voyage) => {
    if (voyage.id === id) return false;
    const current = voyage.data();
    return (
      departureAt < String(current.arrivalAt) &&
      arrivalAt > String(current.departureAt)
    );
  });
  if (overlap)
    return NextResponse.json(
      {
        error:
          "These dates overlap another voyage on this yacht. Choose a departure after the existing voyage arrives.",
      },
      { status: 409 },
    );
  const auditRef = adminDb.collection("auditRecords").doc();
  const batch = adminDb.batch();
  batch.update(voyageRef, {
    voyageNumber,
    name,
    originPort,
    destinationPort,
    departureAt,
    arrivalAt,
    startDate,
    endDate,
    updatedBy: session.uid,
    updatedAt: FieldValue.serverTimestamp(),
  });
  batch.create(auditRef, {
    actorType: "admin",
    actorId: session.uid,
    yachtId,
    voyageId: id,
    entityType: "voyage",
    entityId: id,
    action: "voyage.updated",
    previousValues: {
      voyageNumber: previous.voyageNumber,
      name: previous.name,
      originPort: previous.originPort,
      destinationPort: previous.destinationPort,
      departureAt: previous.departureAt,
      arrivalAt: previous.arrivalAt,
    },
    newValues: {
      voyageNumber,
      name,
      originPort,
      destinationPort,
      departureAt,
      arrivalAt,
    },
    timestamp: FieldValue.serverTimestamp(),
  });
  await batch.commit();
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getAdminSession();
  if (!session)
    return NextResponse.json(
      { error: "Your session has expired." },
      { status: 401 },
    );
  if (session.role !== "fleet_admin")
    return NextResponse.json(
      { error: "Only fleet administrators can delete voyages." },
      { status: 403 },
    );
  const { id } = await context.params;
  const voyageRef = adminDb.collection("voyages").doc(id);
  const voyageSnapshot = await voyageRef.get();
  if (!voyageSnapshot.exists)
    return NextResponse.json({ error: "Voyage not found." }, { status: 404 });
  const voyage = voyageSnapshot.data()!;
  const yachtId = String(voyage.yachtId);
  if (!session.yachtIds.includes(yachtId))
    return NextResponse.json(
      { error: "You do not have access to this voyage." },
      { status: 403 },
    );
  if (voyage.programmeStatus === "completed")
    return NextResponse.json(
      { error: "Completed voyages are read-only." },
      { status: 409 },
    );
  const events = await adminDb
    .collection("events")
    .where("voyageId", "==", id)
    .limit(1)
    .get();
  if (!events.empty)
    return NextResponse.json(
      {
        error:
          "This voyage already has scheduler activities and cannot be deleted.",
      },
      { status: 409 },
    );
  const days = await adminDb
    .collection("voyageDays")
    .where("voyageId", "==", id)
    .get();
  const batch = adminDb.batch();
  days.docs.forEach((day) => batch.delete(day.ref));
  batch.delete(voyageRef);
  const auditRef = adminDb.collection("auditRecords").doc();
  batch.create(auditRef, {
    actorType: "admin",
    actorId: session.uid,
    yachtId,
    voyageId: id,
    entityType: "voyage",
    entityId: id,
    action: "voyage.deleted",
    previousValues: {
      voyageNumber: voyage.voyageNumber,
      name: voyage.name,
      dayCount: days.size,
    },
    timestamp: FieldValue.serverTimestamp(),
  });
  await batch.commit();
  return NextResponse.json({ ok: true });
}
