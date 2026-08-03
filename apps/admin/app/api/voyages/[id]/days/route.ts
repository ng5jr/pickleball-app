import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { adminDb } from "../../../../../lib/firebase-admin";
import { getAdminSession } from "../../../../../lib/session";

function value(record: Record<string, unknown>, key: string) {
  return typeof record[key] === "string" ? record[key].trim() : "";
}

export async function POST(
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
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object")
    return NextResponse.json(
      { error: "Invalid day details." },
      { status: 400 },
    );
  const data = body as Record<string, unknown>;
  const calendarDate = value(data, "calendarDate");
  const dayType = value(data, "dayType");
  const timezoneOffset = Number(value(data, "timezoneOffset"));
  const location =
    dayType === "sea"
      ? value(data, "location") || "At Sea"
      : value(data, "location");
  const arrivalTime = value(data, "arrivalTime");
  const departureTime = value(data, "departureTime");
  if (
    !calendarDate ||
    !["port", "sea"].includes(dayType) ||
    !location ||
    !Number.isFinite(timezoneOffset)
  )
    return NextResponse.json(
      { error: "Complete all required fields." },
      { status: 400 },
    );
  if (
    calendarDate < String(voyage.startDate) ||
    calendarDate > String(voyage.endDate)
  )
    return NextResponse.json(
      {
        error:
          "The date must be within this voyage.",
      },
      { status: 400 },
    );
  if (
    timezoneOffset < -12 ||
    timezoneOffset > 13 ||
    !Number.isInteger(timezoneOffset * 2)
  )
    return NextResponse.json(
      { error: "Timezone must be from -12 to +13 in 0.5 increments." },
      { status: 400 },
    );
  if (dayType === "port" && (!arrivalTime || !departureTime))
    return NextResponse.json(
      { error: "Port days require arrival and departure times." },
      { status: 400 },
    );
  if (
    dayType === "port" &&
    (!/^(?:[01]\d|2[0-3]):(00|15|30|45)$/.test(arrivalTime) ||
      !/^(?:[01]\d|2[0-3]):(00|15|30|45)$/.test(departureTime) ||
      departureTime <= arrivalTime)
  )
    return NextResponse.json(
      {
        error:
          "Departure must be later than arrival and use 15-minute intervals.",
      },
      { status: 400 },
    );
  const start = Date.parse(`${voyage.startDate}T00:00:00Z`);
  const current = Date.parse(`${calendarDate}T00:00:00Z`);
  const sequenceNumber = Math.floor((current - start) / 86400000) + 1;
  const dayRef = adminDb.collection("voyageDays").doc(`${id}_${calendarDate}`);
  const auditRef = adminDb.collection("auditRecords").doc();
  try {
    await adminDb.runTransaction(async (transaction) => {
      const [existingDay, latestVoyage] = await Promise.all([
        transaction.get(dayRef),
        transaction.get(voyageRef),
      ]);
      if (existingDay.exists) throw new Error("DUPLICATE");
      transaction.create(dayRef, {
        yachtId,
        voyageId: id,
        calendarDate,
        sequenceNumber,
        dayType,
        location,
        timezoneOffset,
        arrivalTime: dayType === "port" ? arrivalTime : null,
        departureTime: dayType === "port" ? departureTime : null,
        createdBy: session.uid,
        createdAt: FieldValue.serverTimestamp(),
        updatedBy: session.uid,
        updatedAt: FieldValue.serverTimestamp(),
      });
      transaction.update(voyageRef, {
        dayCount: Number(latestVoyage.data()?.dayCount ?? 0) + 1,
        itineraryStatus: "in_progress",
        updatedBy: session.uid,
        updatedAt: FieldValue.serverTimestamp(),
      });
      transaction.create(auditRef, {
        actorType: "admin",
        actorId: session.uid,
        yachtId,
        voyageId: id,
        entityType: "voyageDay",
        entityId: dayRef.id,
        action: "voyage_day.created",
        newValues: {
          calendarDate,
          dayType,
          location,
          timezoneOffset,
          arrivalTime: dayType === "port" ? arrivalTime : null,
          departureTime: dayType === "port" ? departureTime : null,
        },
        timestamp: FieldValue.serverTimestamp(),
      });
    });
    return NextResponse.json({ id: dayRef.id }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "DUPLICATE")
      return NextResponse.json(
        { error: "A voyage day already exists for this date." },
        { status: 409 },
      );
    return NextResponse.json(
      { error: "The voyage day could not be created." },
      { status: 500 },
    );
  }
}
