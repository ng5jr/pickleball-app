import { FieldValue } from "firebase-admin/firestore";
import { rankForDurp, rcycDurpRating } from "@rcyc/domain";
import { NextResponse } from "next/server";
import { guestDb } from "../../../../../lib/firebase-admin";
import { getGuestSession } from "../../../../../lib/guest-session";

const active = new Set(["registered", "checked_in", "completed"]);
export async function POST(
  _request: Request,
  context: { params: Promise<{ eventId: string }> },
) {
  const session = await getGuestSession();
  if (!session)
    return NextResponse.json(
      { error: "Passenger session required." },
      { status: 401 },
    );
  const { eventId } = await context.params,
    eventRef = guestDb.collection("events").doc(eventId),
    statsRef = guestDb.collection("guestStats").doc(session.shorePaxId),
    registrationRef = guestDb
      .collection("registrations")
      .doc(`${eventId}_${session.shorePaxId}`);
  try {
    await guestDb.runTransaction(async (transaction) => {
      const [event, existing, all, stats] = await Promise.all([
        transaction.get(eventRef),
        transaction.get(registrationRef),
        transaction.get(
          guestDb.collection("registrations").where("eventId", "==", eventId),
        ),
        transaction.get(statsRef),
      ]);
      if (
        !event.exists ||
        event.data()?.voyageId !== session.voyageId ||
        event.data()?.status !== "published"
      )
        throw new Error("UNAVAILABLE");
      const requiredTier = String(event.data()?.skillLevel ?? "All ranks"),
        guestTier = rankForDurp(rcycDurpRating(stats.data()));
      if (
        String(event.data()?.activityType).startsWith("competitive_") &&
        requiredTier !== "All ranks" &&
        requiredTier !== guestTier
      )
        throw new Error("ELO_TIER");
      if (
        existing.exists &&
        ["registered", "checked_in", "completed"].includes(
          String(existing.data()?.status),
        )
      )
        throw new Error("EXISTS");
      const registered = all.docs.filter((doc) =>
        active.has(String(doc.data().status)),
      ).length;
      if (registered >= Number(event.data()?.capacity ?? 0))
        throw new Error("FULL");
      transaction.set(
        registrationRef,
        {
          eventId,
          voyageId: session.voyageId,
          yachtId: event.data()?.yachtId,
          shorePaxId: session.shorePaxId,
          guestName: session.name,
          cabinNo: session.cabinNo,
          status: "registered",
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      transaction.update(eventRef, {
        registered: registered + 1,
        updatedAt: FieldValue.serverTimestamp(),
      });
    });
    return NextResponse.json({ status: "registered" });
  } catch (error) {
    if (error instanceof Error && error.message === "EXISTS")
      return NextResponse.json(
        { error: "You already joined this activity." },
        { status: 409 },
      );
    if (error instanceof Error && error.message === "UNAVAILABLE")
      return NextResponse.json(
        { error: "This activity is not open for registration." },
        { status: 409 },
      );
    if (error instanceof Error && error.message === "FULL")
      return NextResponse.json(
        { error: "This activity is full." },
        { status: 409 },
      );
    if (error instanceof Error && error.message === "ELO_TIER")
      return NextResponse.json(
        { error: "This competitive activity is reserved for a different Rating tier." },
        { status: 403 },
      );
    return NextResponse.json(
      { error: "Registration could not be completed." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ eventId: string }> },
) {
  const session = await getGuestSession();
  if (!session)
    return NextResponse.json(
      { error: "Passenger session required." },
      { status: 401 },
    );
  const { eventId } = await context.params,
    eventRef = guestDb.collection("events").doc(eventId),
    registrationRef = guestDb
      .collection("registrations")
      .doc(`${eventId}_${session.shorePaxId}`);
  try {
    await guestDb.runTransaction(async (transaction) => {
      const [event, registration, all] = await Promise.all([
        transaction.get(eventRef),
        transaction.get(registrationRef),
        transaction.get(
          guestDb.collection("registrations").where("eventId", "==", eventId),
        ),
      ]);
      if (!event.exists || !registration.exists) throw new Error("MISSING");
      if (event.data()?.status !== "published") throw new Error("LOCKED");
      const previous = String(registration.data()?.status);
      if (previous !== "registered") throw new Error("LOCKED");
      transaction.update(registrationRef, {
        status: "withdrawn",
        updatedAt: FieldValue.serverTimestamp(),
      });
      const registered = all.docs.filter((doc) =>
        active.has(String(doc.data().status)),
      ).length;
      transaction.update(eventRef, {
        registered: Math.max(0, registered - 1),
        updatedAt: FieldValue.serverTimestamp(),
      });
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && ["MISSING", "LOCKED"].includes(error.message))
      return NextResponse.json(
        { error: "This registration can no longer be withdrawn." },
        { status: 409 },
      );
    return NextResponse.json(
      { error: "Registration could not be withdrawn." },
      { status: 500 },
    );
  }
}
