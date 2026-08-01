import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { adminDb } from "../../../../../lib/firebase-admin";
import { getAdminSession } from "../../../../../lib/session";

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
  const voyage = await voyageRef.get();
  if (!voyage.exists)
    return NextResponse.json({ error: "Voyage not found." }, { status: 404 });
  const yachtId = String(voyage.data()?.yachtId);
  if (!session.yachtIds.includes(yachtId))
    return NextResponse.json(
      { error: "You do not have access to this voyage." },
      { status: 403 },
    );
  const body = (await request.json().catch(() => null)) as {
    action?: string;
  } | null;
  const action = body?.action;
  if (voyage.data()?.programmeStatus === "completed")
    return NextResponse.json(
      { error: "Completed voyages are read-only." },
      { status: 409 },
    );
  const [days, events] = await Promise.all([
    adminDb.collection("voyageDays").where("voyageId", "==", id).get(),
    adminDb.collection("events").where("voyageId", "==", id).get(),
  ]);
  if (action === "publish") {
    if (days.empty)
      return NextResponse.json(
        { error: "Create the voyage itinerary before publishing." },
        { status: 409 },
      );
    const scheduledActivities = events.docs.filter(
      (doc) => doc.data().status !== "cancelled",
    );
    if (!scheduledActivities.length)
      return NextResponse.json(
        { error: "Add at least one activity before publishing the scheduler." },
        { status: 409 },
      );
  } else if (action === "complete") {
    if (
      events.docs.some(
        (doc) =>
          !["completed", "cancelled"].includes(String(doc.data().status)),
      )
    )
      return NextResponse.json(
        {
          error:
            "Complete or cancel every activity before completing the scheduler.",
        },
        { status: 409 },
      );
  } else
    return NextResponse.json(
      { error: "Invalid scheduler action." },
      { status: 400 },
    );
  const programmeStatus = action === "complete" ? "completed" : "published";
  const batch = adminDb.batch();
  batch.update(voyageRef, {
    programmeStatus,
    updatedBy: session.uid,
    updatedAt: FieldValue.serverTimestamp(),
  });
  events.docs.forEach((event) => {
    const status = String(event.data().status);
    if (action === "publish" && ["draft", "scheduled"].includes(status))
      batch.update(event.ref, {
        status: "published",
        updatedAt: FieldValue.serverTimestamp(),
      });
    if (action === "publish" && event.data().hasPendingChanges === true)
      batch.update(event.ref, {
        ...(event.data().pendingChanges ?? {}),
        pendingChanges: FieldValue.delete(),
        hasPendingChanges: FieldValue.delete(),
        updatedBy: session.uid,
        updatedAt: FieldValue.serverTimestamp(),
      });
  });
  const auditRef = adminDb.collection("auditRecords").doc();
  batch.create(auditRef, {
    actorType: "admin",
    actorId: session.uid,
    yachtId,
    voyageId: id,
    entityType: "programme",
    entityId: id,
    action: `programme.${action}`,
    timestamp: FieldValue.serverTimestamp(),
  });
  await batch.commit();
  return NextResponse.json({ ok: true, programmeStatus });
}
