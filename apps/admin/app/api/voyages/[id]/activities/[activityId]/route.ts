import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { adminDb } from "../../../../../../lib/firebase-admin";
import { getAdminSession } from "../../../../../../lib/session";
import { slotsOverlap, tournamentSlots } from "../../../../../../lib/court-schedule";
import { isWithinActivityWindow } from "../../../../../../lib/activity-times";

const types = ["competitive_doubles", "competitive_singles", "open_doubles"];
const text = (data: Record<string, unknown>, key: string) =>
  typeof data[key] === "string" ? data[key].trim() : "";
async function access(voyageId: string, activityId: string) {
  const voyageRef = adminDb.collection("voyages").doc(voyageId),
    eventRef = adminDb.collection("events").doc(activityId);
  const [voyage, event] = await Promise.all([voyageRef.get(), eventRef.get()]);
  return { voyageRef, eventRef, voyage, event };
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; activityId: string }> },
) {
  const session = await getAdminSession();
  if (!session)
    return NextResponse.json(
      { error: "Your session has expired." },
      { status: 401 },
    );
  const { id, activityId } = await context.params,
    refs = await access(id, activityId);
  if (
    !refs.voyage.exists ||
    !refs.event.exists ||
    refs.event.data()?.voyageId !== id
  )
    return NextResponse.json({ error: "Activity not found." }, { status: 404 });
  const yachtId = String(refs.voyage.data()?.yachtId);
  if (!session.yachtIds.includes(yachtId))
    return NextResponse.json(
      { error: "You do not have access to this voyage." },
      { status: 403 },
    );
  if (refs.voyage.data()?.programmeStatus === "completed")
    return NextResponse.json(
      { error: "Completed voyages are read-only." },
      { status: 409 },
    );
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object")
    return NextResponse.json(
      { error: "Invalid activity details." },
      { status: 400 },
    );
  const data = body as Record<string, unknown>,
    voyageDayId = text(data, "voyageDayId"),
    activityType = text(data, "activityType"),
    competitionFormat = "game",
    startTime = text(data, "startTime"),
    endTime = text(data, "endTime");
  const location = text(data, "location"),
    skillLevel = "All ranks",
    description = text(data, "description"),
    imageUrl = "",
    minimumPlayers = Number(data.minimumPlayers),
    capacity =
      activityType === "competitive_singles"
          ? 2
          : 4;
  if (
    !voyageDayId ||
    !types.includes(activityType) ||
    !startTime ||
    !endTime ||
    !location ||
    !Number.isInteger(minimumPlayers) ||
    !Number.isInteger(capacity) ||
    minimumPlayers > capacity
  )
    return NextResponse.json(
      { error: "Complete all required fields." },
      { status: 400 },
    );
  if (startTime >= endTime)
    return NextResponse.json(
      { error: "End time must be later than start time." },
      { status: 400 },
    );
  if (
    minimumPlayers < (activityType === "competitive_singles" ? 2 : 4) ||
    capacity < (activityType === "competitive_singles" ? 2 : 4) ||
    capacity > 100
  )
    return NextResponse.json(
      { error: "Player limits are not valid." },
      { status: 400 },
    );
  const day = await adminDb.collection("voyageDays").doc(voyageDayId).get();
  if (!day.exists || day.data()?.voyageId !== id)
    return NextResponse.json(
      { error: "Select a valid voyage day." },
      { status: 400 },
    );
  if (
    !isWithinActivityWindow(
      {
        dayType: day.data()?.dayType === "sea" ? "sea" : "port",
        arrivalTime: day.data()?.arrivalTime
          ? String(day.data()?.arrivalTime)
          : null,
        departureTime: day.data()?.departureTime
          ? String(day.data()?.departureTime)
          : null,
      },
      startTime,
      endTime,
    )
  )
    return NextResponse.json(
      {
        error:
          "Use 15-minute time slots within the yacht's arrival and departure times.",
      },
      { status: 400 },
    );
  const pendingValues = {
    voyageDayId,
    calendarDate: String(day.data()?.calendarDate),
    activityType,
    competitionFormat,
    startTime,
    endTime,
    minimumPlayers,
    capacity,
    location,
    skillLevel,
    description,
    imageUrl,
  };
  const next = {
    ...pendingValues,
    updatedBy: session.uid,
    updatedAt: FieldValue.serverTimestamp(),
  };
  const auditRef = adminDb.collection("auditRecords").doc();
  try {
    await adminDb.runTransaction(async (transaction) => {
      const [sameDay, tournaments] = await Promise.all([
        transaction.get(adminDb.collection("events").where("voyageDayId", "==", voyageDayId)),
        transaction.get(adminDb.collection("tournaments").where("voyageId", "==", id)),
      ]);
      const overlap = sameDay.docs.some((event) => {
        if (event.id === activityId) return false;
        const current = event.data(),
          existing = current.hasPendingChanges
            ? { ...current, ...(current.pendingChanges ?? {}) }
            : current;
        return (
          startTime < String(existing.endTime) &&
          endTime > String(existing.startTime)
        );
      });
      if (overlap) throw new Error("OVERLAP");
      const slot = { voyageDayId, startTime, endTime };
      if (tournaments.docs.some((doc) => doc.data().status !== "cancelled" && tournamentSlots(doc.data()).some((session) => slotsOverlap(slot, session))))
        throw new Error("OVERLAP");
      const stageChange =
        refs.voyage.data()?.programmeStatus === "published" &&
        refs.event.data()?.status === "published";
      transaction.update(
        refs.eventRef,
        stageChange
          ? {
              pendingChanges: pendingValues,
              hasPendingChanges: true,
              updatedBy: session.uid,
              updatedAt: FieldValue.serverTimestamp(),
            }
          : next,
      );
      transaction.create(auditRef, {
        actorType: "admin",
        actorId: session.uid,
        yachtId,
        voyageId: id,
        entityType: "event",
        entityId: activityId,
        action: "activity.updated",
        previousValues: refs.event.data(),
        newValues: next,
        timestamp: FieldValue.serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message === "OVERLAP")
      return NextResponse.json(
        {
          error:
            "This time overlaps another activity or tournament session on the same day. Only one court is available.",
        },
        { status: 409 },
      );
    throw error;
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; activityId: string }> },
) {
  const session = await getAdminSession();
  if (!session)
    return NextResponse.json(
      { error: "Your session has expired." },
      { status: 401 },
    );
  const { id, activityId } = await context.params,
    refs = await access(id, activityId);
  if (
    !refs.voyage.exists ||
    !refs.event.exists ||
    refs.event.data()?.voyageId !== id
  )
    return NextResponse.json({ error: "Activity not found." }, { status: 404 });
  const yachtId = String(refs.voyage.data()?.yachtId);
  if (!session.yachtIds.includes(yachtId))
    return NextResponse.json(
      { error: "You do not have access to this voyage." },
      { status: 403 },
    );
  if (refs.voyage.data()?.programmeStatus === "completed")
    return NextResponse.json(
      { error: "Completed voyages are read-only." },
      { status: 409 },
    );
  if (Number(refs.event.data()?.registered ?? 0) > 0)
    return NextResponse.json(
      { error: "This activity has registered guests and cannot be deleted." },
      { status: 409 },
    );
  const auditRef = adminDb.collection("auditRecords").doc(),
    batch = adminDb.batch();
  batch.delete(refs.eventRef);
  batch.create(auditRef, {
    actorType: "admin",
    actorId: session.uid,
    yachtId,
    voyageId: id,
    entityType: "event",
    entityId: activityId,
    action: "activity.deleted",
    previousValues: refs.event.data(),
    timestamp: FieldValue.serverTimestamp(),
  });
  await batch.commit();
  return NextResponse.json({ ok: true });
}
