import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { adminDb } from "../../../../../../../lib/firebase-admin";
import { getAdminSession } from "../../../../../../../lib/session";

const transitions: Record<string, string[]> = {
  published: ["in_progress", "cancelled"],
  in_progress: ["completed"],
  completed: [],
  cancelled: [],
};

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
  const { id, activityId } = await context.params;
  const voyage = await adminDb.collection("voyages").doc(id).get();
  const eventRef = adminDb.collection("events").doc(activityId),
    event = await eventRef.get();
  if (!voyage.exists || !event.exists || event.data()?.voyageId !== id)
    return NextResponse.json({ error: "Activity not found." }, { status: 404 });
  const yachtId = String(voyage.data()?.yachtId);
  if (!session.yachtIds.includes(yachtId))
    return NextResponse.json(
      { error: "You do not have access to this voyage." },
      { status: 403 },
    );
  const body = (await request.json().catch(() => null)) as {
    status?: string;
    resultSummary?: string;
  } | null;
  const current = String(event.data()?.status),
    next = String(body?.status ?? "");
  if (next === "in_progress" && event.data()?.hasPendingChanges === true)
    return NextResponse.json(
      { error: "Publish the pending activity changes before starting it." },
      { status: 409 },
    );
  if (!transitions[current]?.includes(next))
    return NextResponse.json(
      { error: `This activity cannot move from ${current} to ${next}.` },
      { status: 409 },
    );
  if (next === "in_progress") {
    const day = await adminDb
      .collection("voyageDays")
      .doc(String(event.data()?.voyageDayId))
      .get();
    const offset = Number(day.data()?.timezoneOffset ?? 0),
      voyageToday = new Date(Date.now() + offset * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10),
      activityDate = String(event.data()?.calendarDate ?? "");
    if (activityDate !== voyageToday)
      return NextResponse.json(
        {
          error: `This activity is scheduled for ${activityDate}. Update its date to ${voyageToday} before starting it.`,
        },
        { status: 409 },
      );
  }
  if (
    next === "in_progress" &&
    String(event.data()?.activityType).startsWith("competitive_") &&
    event.data()?.tournamentStatus !== "active"
  )
    return NextResponse.json(
      {
        error: "Generate the tournament bracket before starting this activity.",
      },
      { status: 409 },
    );
  if (
    next === "completed" &&
    String(event.data()?.activityType).startsWith("competitive_") &&
    event.data()?.tournamentStatus !== "completed"
  )
    return NextResponse.json(
      {
        error: "Complete the tournament bracket before closing this activity.",
      },
      { status: 409 },
    );
  const update: Record<string, unknown> = {
    status: next,
    updatedBy: session.uid,
    updatedAt: FieldValue.serverTimestamp(),
  };
  if (next === "in_progress") update.startedAt = FieldValue.serverTimestamp();
  if (next === "completed") {
    update.completedAt = FieldValue.serverTimestamp();
    update.resultSummary = String(body?.resultSummary ?? "").trim();
  }
  if (next === "cancelled") {
    update.registered = 0;
    update.waitlisted = 0;
  }
  const auditRef = adminDb.collection("auditRecords").doc(),
    batch = adminDb.batch();
  batch.update(eventRef, update);
  if (
    next === "in_progress" &&
    String(event.data()?.activityType).startsWith("competitive_")
  ) {
    const readyMatches = await adminDb
      .collection("matches")
      .where("eventId", "==", activityId)
      .where("status", "==", "ready")
      .get();
    readyMatches.docs.forEach((doc) =>
      batch.update(doc.ref, {
        status: "in_progress",
        startedAt: FieldValue.serverTimestamp(),
        startedBy: session.uid,
      }),
    );
  }
  if (next === "completed" || next === "cancelled") {
    const registrations = await adminDb
      .collection("registrations")
      .where("eventId", "==", activityId)
      .get();
    registrations.docs
      .filter((doc) =>
        next === "completed"
          ? doc.data().status === "checked_in"
          : ["registered", "waitlisted"].includes(String(doc.data().status)),
      )
      .forEach((doc) =>
        batch.update(doc.ref, {
          status: next === "completed" ? "completed" : "removed_by_admin",
          updatedAt: FieldValue.serverTimestamp(),
        }),
      );
  }
  batch.create(auditRef, {
    actorType: "admin",
    actorId: session.uid,
    yachtId,
    voyageId: id,
    entityType: "event",
    entityId: activityId,
    action: `activity.${next}`,
    previousValues: { status: current },
    newValues: { status: next },
    timestamp: FieldValue.serverTimestamp(),
  });
  await batch.commit();
  return NextResponse.json({ ok: true });
}
