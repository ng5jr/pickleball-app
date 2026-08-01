import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { guestDb } from "../../../lib/firebase-admin";
import { createGuestToken } from "../../../lib/guest-session";
import { contextForPassenger } from "../../../lib/mock-passengers";

export async function POST(request: Request) {
  if (
    process.env.NODE_ENV === "production" &&
    process.env.GUEST_SIMULATOR_ENABLED !== "true"
  )
    return NextResponse.json(
      { error: "Passenger simulator is disabled." },
      { status: 403 },
    );
  const body = (await request.json().catch(() => null)) as {
    shorePaxId?: string;
    voyageId?: string;
  } | null;
  const voyageId = String(body?.voyageId ?? "").trim();
  const context = contextForPassenger(String(body?.shorePaxId ?? ""));
  if (!context || !voyageId)
    return NextResponse.json(
      { error: "Select a passenger and voyage." },
      { status: 400 },
    );
  const voyage = await guestDb.collection("voyages").doc(voyageId).get();
  if (!voyage.exists || voyage.data()?.programmeStatus !== "published")
    return NextResponse.json(
      { error: "This voyage scheduler is not published." },
      { status: 409 },
    );
  const passenger = context.userPassenger;
  await guestDb.collection("guestProfiles").doc(passenger.shorePaxId).set(
    {
      shorePaxId: passenger.shorePaxId,
      name: passenger.name,
      cabinNo: passenger.cabinNo,
      bookingNo: passenger.bookingNo,
      language: passenger.language,
      photo: passenger.photo,
      currentVoyageId: voyageId,
      yachtId: voyage.data()?.yachtId,
      updatedAt: FieldValue.serverTimestamp(),
      createdAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
  const statsRef = guestDb.collection("guestStats").doc(passenger.shorePaxId),
    stats = await statsRef.get();
  await statsRef.set(
    stats.exists
      ? { shorePaxId: passenger.shorePaxId, name: passenger.name }
      : {
          shorePaxId: passenger.shorePaxId,
          name: passenger.name,
          elo: 1000,
          wins: 0,
          losses: 0,
          matchesPlayed: 0,
          tournamentsWon: 0,
          currentStreak: 0,
          bestStreak: 0,
        },
    { merge: true },
  );
  const response = NextResponse.json({ ok: true });
  response.cookies.set(
    "guest_session",
    createGuestToken({
      shorePaxId: passenger.shorePaxId,
      voyageId,
      name: passenger.name,
      cabinNo: passenger.cabinNo,
      bookingNo: passenger.bookingNo,
    }),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 14,
    },
  );
  return response;
}
export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set("guest_session", "", { path: "/", maxAge: 0 });
  return response;
}
