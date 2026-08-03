import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { adminDb } from "../../../../../../lib/firebase-admin";
import { getAdminSession } from "../../../../../../lib/session";

function value(record: Record<string, unknown>, key: string) {
  return typeof record[key] === "string" ? record[key].trim() : "";
}
async function contextFor(voyageId: string, dayId: string) {
  const voyageRef = adminDb.collection("voyages").doc(voyageId),
    dayRef = adminDb.collection("voyageDays").doc(dayId);
  const [voyage, day] = await Promise.all([voyageRef.get(), dayRef.get()]);
  return { voyageRef, dayRef, voyage, day };
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; dayId: string }> },
) {
  const session = await getAdminSession();
  if (!session)
    return NextResponse.json(
      { error: "Your session has expired." },
      { status: 401 },
    );
  const { id, dayId } = await context.params;
  const refs = await contextFor(id, dayId);
  if (
    !refs.voyage.exists ||
    !refs.day.exists ||
    refs.day.data()?.voyageId !== id
  )
    return NextResponse.json(
      { error: "Voyage day not found." },
      { status: 404 },
    );
  const voyage = refs.voyage.data()!,
    previous = refs.day.data()!,
    yachtId = String(voyage.yachtId);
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
  const data = body as Record<string, unknown>,
    calendarDate = value(data, "calendarDate"),
    dayType = value(data, "dayType"),
    location =
      dayType === "sea"
        ? value(data, "location") || "At Sea"
        : value(data, "location"),
    arrivalTime = value(data, "arrivalTime"),
    departureTime = value(data, "departureTime"),
    timezoneOffset = Number(value(data, "timezoneOffset"));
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
      { error: "The date must be within this voyage." },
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
  const sequenceNumber =
      Math.floor(
        (Date.parse(`${calendarDate}T00:00:00Z`) -
          Date.parse(`${voyage.startDate}T00:00:00Z`)) /
          86400000,
      ) + 1,
    newRef = adminDb.collection("voyageDays").doc(`${id}_${calendarDate}`),
    auditRef = adminDb.collection("auditRecords").doc();
  const attachedEvents = await adminDb
    .collection("events")
    .where("voyageDayId", "==", dayId)
    .get();
  try {
    await adminDb.runTransaction(async (transaction) => {
      if (newRef.id !== dayId) {
        const duplicate = await transaction.get(newRef);
        if (duplicate.exists) throw new Error("DUPLICATE");
      }
      const next = {
        ...previous,
        calendarDate,
        sequenceNumber,
        dayType,
        location,
        timezoneOffset,
        arrivalTime: dayType === "port" ? arrivalTime : null,
        departureTime: dayType === "port" ? departureTime : null,
        updatedBy: session.uid,
        updatedAt: FieldValue.serverTimestamp(),
      };
      if (newRef.id !== dayId) {
        transaction.create(newRef, next);
        transaction.delete(refs.dayRef);
      } else transaction.update(refs.dayRef, next);
      attachedEvents.docs.forEach((event) => {
        transaction.update(event.ref, {
          voyageDayId: newRef.id,
          calendarDate,
          updatedBy: session.uid,
          updatedAt: FieldValue.serverTimestamp(),
        });
      });
      transaction.create(auditRef, {
        actorType: "admin",
        actorId: session.uid,
        yachtId,
        voyageId: id,
        entityType: "voyageDay",
        entityId: newRef.id,
        action: "voyage_day.updated",
        previousValues: {
          calendarDate: previous.calendarDate,
          dayType: previous.dayType,
          location: previous.location,
          timezoneOffset: previous.timezoneOffset,
          arrivalTime: previous.arrivalTime,
          departureTime: previous.departureTime,
        },
        newValues: {
          calendarDate,
          dayType,
          location,
          timezoneOffset,
          arrivalTime: next.arrivalTime,
          departureTime: next.departureTime,
        },
        timestamp: FieldValue.serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message === "DUPLICATE")
      return NextResponse.json(
        { error: "Another voyage day is already assigned to today." },
        { status: 409 },
      );
    throw error;
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; dayId: string }> },
) {
  const session = await getAdminSession();
  if (!session)
    return NextResponse.json(
      { error: "Your session has expired." },
      { status: 401 },
    );
  if (session.role !== "fleet_admin")
    return NextResponse.json(
      { error: "Only fleet administrators can delete voyage days." },
      { status: 403 },
    );
  const { id, dayId } = await context.params,
    refs = await contextFor(id, dayId);
  if (
    !refs.voyage.exists ||
    !refs.day.exists ||
    refs.day.data()?.voyageId !== id
  )
    return NextResponse.json(
      { error: "Voyage day not found." },
      { status: 404 },
    );
  const voyage = refs.voyage.data()!,
    day = refs.day.data()!,
    yachtId = String(voyage.yachtId);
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
    .where("voyageDayId", "==", dayId)
    .limit(1)
    .get();
  if (!events.empty)
    return NextResponse.json(
      { error: "This day has scheduler activities and cannot be deleted." },
      { status: 409 },
    );
  const auditRef = adminDb.collection("auditRecords").doc();
  await adminDb.runTransaction(async (transaction) => {
    transaction.delete(refs.dayRef);
    transaction.update(refs.voyageRef, {
      dayCount: Math.max(Number(voyage.dayCount ?? 1) - 1, 0),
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
      entityId: dayId,
      action: "voyage_day.deleted",
      previousValues: {
        calendarDate: day.calendarDate,
        dayType: day.dayType,
        location: day.location,
      },
      timestamp: FieldValue.serverTimestamp(),
    });
  });
  return NextResponse.json({ ok: true });
}
