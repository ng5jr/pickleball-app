import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { guestDb } from "../../../lib/firebase-admin";
import { createGuestToken } from "../../../lib/guest-session";
import { isCurrentOrFutureVoyage } from "../../../lib/voyage-availability";

type EntryPayload = {
  shorePaxId?: string;
  firstName?: string;
  lastName?: string;
  voyageNumber?: string;
};

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as EntryPayload | null,
    shorePaxId = String(body?.shorePaxId ?? "").trim(),
    firstName = String(body?.firstName ?? "").trim(),
    lastName = String(body?.lastName ?? "").trim(),
    voyageNumber = String(body?.voyageNumber ?? "").trim(),
    name = `${firstName} ${lastName}`.trim();

  if (!shorePaxId || !firstName || !lastName || !voyageNumber)
    return NextResponse.json(
      { error: "Shore Pax ID, first name, surname and voyage number are required." },
      { status: 400 },
    );

  const voyages = await guestDb
    .collection("voyages")
    .where("voyageNumber", "==", voyageNumber)
    .get();
  const voyage = voyages.docs.find((document) =>
    isCurrentOrFutureVoyage(document.data()),
  );
  if (!voyage)
    return NextResponse.json(
      { error: `No current or future voyage was found for ${voyageNumber}.` },
      { status: 409 },
    );

  const profileRef = guestDb.collection("guestProfiles").doc(shorePaxId),
    statsRef = guestDb.collection("guestStats").doc(shorePaxId),
    [profile, stats] = await Promise.all([profileRef.get(), statsRef.get()]);

  await Promise.all([
    profileRef.set(
      {
        shorePaxId,
        firstName,
        lastName,
        name,
        currentVoyageId: voyage.id,
        yachtId: voyage.data().yachtId,
        voyageNumber,
        updatedAt: FieldValue.serverTimestamp(),
        ...(profile.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
      },
      { merge: true },
    ),
    statsRef.set(
      stats.exists
        ? { shorePaxId, name }
        : {
            shorePaxId,
            name,
            durpRating: 3.5,
            durpRatedMatches: 0,
            durpReliability: 0,
            ratingSystem: "rcyc_durp_v1",
            wins: 0,
            losses: 0,
            matchesPlayed: 0,
            tournamentsWon: 0,
            currentStreak: 0,
            bestStreak: 0,
          },
      { merge: true },
    ),
  ]);

  const response = NextResponse.json({ ok: true, created: !profile.exists });
  response.cookies.set(
    "guest_session",
    createGuestToken({
      shorePaxId,
      voyageId: voyage.id,
      name,
      cabinNo: "",
      bookingNo: "",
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
