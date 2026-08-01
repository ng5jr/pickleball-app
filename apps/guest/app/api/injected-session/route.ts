import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { guestDb } from "../../../lib/firebase-admin";
import { createGuestToken } from "../../../lib/guest-session";

type InjectedPassenger = {
  shorePaxId?: string;
  name?: string;
  cabinNo?: string;
  bookingNo?: string;
  language?: string;
  photo?: unknown;
  email?: string;
};
type VoyageInfo = {
  isMobActive?: boolean;
  shipCode?: "IL" | "EV" | "LU";
  cruiseId?: string;
  cruiseDay?: string;
  startDate?: string;
  endDate?: string;
};

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    voyageId?: string;
    context?: {
      userFirstName?: string;
      userLastName?: string;
      userPassenger?: InjectedPassenger;
    } & InjectedPassenger;
    voyageInfo?: VoyageInfo;
  } | null;
  const context = body?.context,
    passenger = context?.userPassenger ?? context,
    shorePaxId = String(passenger?.shorePaxId ?? "").trim(),
    name = String(
      passenger?.name ??
        `${context?.userFirstName ?? ""} ${context?.userLastName ?? ""}`,
    ).trim(),
    voyageInfo = body?.voyageInfo,
    cruiseId = String(voyageInfo?.cruiseId ?? "").trim(),
    shipCode = String(voyageInfo?.shipCode ?? "").trim().toUpperCase();
  let voyageId = String(body?.voyageId ?? "").trim();
  if (!shorePaxId || !name || (!voyageId && (!cruiseId || !shipCode)))
    return NextResponse.json(
      {
        error:
          "The injection must include shorePaxId, name, shipCode, and cruiseId.",
      },
      { status: 400 },
    );
  if (!voyageId) {
    if (voyageInfo?.isMobActive === false)
      return NextResponse.json(
        { error: "The mobile voyage is not active." },
        { status: 409 },
      );
    const prefix: Record<string, string> = { EV: "11", IL: "12", LU: "13" };
    if (!prefix[shipCode] || !cruiseId.startsWith(prefix[shipCode]))
      return NextResponse.json(
        { error: "The ship code does not match the supplied cruise ID." },
        { status: 400 },
      );
    const voyages = await guestDb
      .collection("voyages")
      .where("voyageNumber", "==", cruiseId)
      .get();
    const match = voyages.docs.find(
      (document) => document.data().programmeStatus === "published",
    );
    if (!match)
      return NextResponse.json(
        { error: `No published scheduler was found for ${shipCode} voyage ${cruiseId}.` },
        { status: 409 },
      );
    voyageId = match.id;
  }
  const voyage = await guestDb.collection("voyages").doc(voyageId).get();
  if (!voyage.exists || voyage.data()?.programmeStatus !== "published")
    return NextResponse.json(
      { error: "Select a voyage with a published scheduler." },
      { status: 409 },
    );
  const profileRef = guestDb.collection("guestProfiles").doc(shorePaxId),
    profile = await profileRef.get();
  await profileRef.set(
    {
      shorePaxId,
      name,
      cabinNo: String(passenger?.cabinNo ?? ""),
      bookingNo: String(passenger?.bookingNo ?? ""),
      language: String(passenger?.language ?? ""),
      email: String(passenger?.email ?? ""),
      photo: passenger?.photo ?? null,
      currentVoyageId: voyageId,
      yachtId: voyage.data()?.yachtId,
      shipCode: shipCode || null,
      cruiseId: cruiseId || String(voyage.data()?.voyageNumber ?? ""),
      cruiseDay: String(voyageInfo?.cruiseDay ?? ""),
      updatedAt: FieldValue.serverTimestamp(),
      ...(profile.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
    },
    { merge: true },
  );
  const statsRef = guestDb.collection("guestStats").doc(shorePaxId),
    stats = await statsRef.get();
  await statsRef.set(
    stats.exists
      ? { shorePaxId, name }
      : {
          shorePaxId,
          name,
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
  const response = NextResponse.json({ ok: true, created: !profile.exists });
  response.cookies.set(
    "guest_session",
    createGuestToken({
      shorePaxId,
      voyageId,
      name,
      cabinNo: String(passenger?.cabinNo ?? ""),
      bookingNo: String(passenger?.bookingNo ?? ""),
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
