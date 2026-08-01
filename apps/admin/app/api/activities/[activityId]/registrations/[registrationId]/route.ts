import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { adminDb } from "../../../../../../lib/firebase-admin";
import { getAdminSession } from "../../../../../../lib/session";
export async function PATCH(
  request: Request,
  context: { params: Promise<{ activityId: string; registrationId: string }> },
) {
  const session = await getAdminSession();
  if (!session)
    return NextResponse.json({ error: "Session expired." }, { status: 401 });
  const { activityId, registrationId } = await context.params,
    event = await adminDb.collection("events").doc(activityId).get(),
    ref = adminDb.collection("registrations").doc(registrationId),
    registration = await ref.get();
  if (
    !event.exists ||
    !registration.exists ||
    registration.data()?.eventId !== activityId
  )
    return NextResponse.json(
      { error: "Registration not found." },
      { status: 404 },
    );
  if (!session.yachtIds.includes(String(event.data()?.yachtId)))
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  const body = (await request.json().catch(() => null)) as {
      status?: string;
    } | null,
    status = String(body?.status);
  if (!["checked_in", "no_show", "registered"].includes(status))
    return NextResponse.json(
      { error: "Invalid attendance status." },
      { status: 400 },
    );
  await adminDb.runTransaction(async (transaction) => {
    const [latest, all] = await Promise.all([
      transaction.get(ref),
      transaction.get(
        adminDb.collection("registrations").where("eventId", "==", activityId),
      ),
    ]);
    const previous = String(latest.data()?.status);
    transaction.update(ref, {
      status,
      updatedBy: session.uid,
      updatedAt: FieldValue.serverTimestamp(),
    });
    if (
      status === "no_show" &&
      ["registered", "checked_in"].includes(previous)
    ) {
      const waitlist = all.docs
        .filter((doc) => doc.data().status === "waitlisted")
        .sort(
          (a, b) =>
            (a.data().createdAt?.toMillis?.() ?? 0) -
            (b.data().createdAt?.toMillis?.() ?? 0),
        );
      const promote = waitlist[0];
      if (promote)
        transaction.update(promote.ref, {
          status: "registered",
          waitlistPosition: null,
          promotedAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
      waitlist
        .slice(1)
        .forEach((doc, index) =>
          transaction.update(doc.ref, { waitlistPosition: index + 1 }),
        );
      transaction.update(event.ref, {
        registered: FieldValue.increment(promote ? 0 : -1),
        waitlisted: FieldValue.increment(promote ? -1 : 0),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
  });
  return NextResponse.json({ ok: true });
}
