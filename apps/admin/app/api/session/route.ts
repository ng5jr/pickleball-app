import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "../../../lib/firebase-admin";

const COOKIE_AGE_SECONDS = 60 * 60 * 12;

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const idToken =
    body && typeof body === "object" && "idToken" in body
      ? (body as { idToken?: unknown }).idToken
      : null;
  if (typeof idToken !== "string")
    return NextResponse.json(
      { error: "Invalid sign-in request." },
      { status: 400 },
    );
  try {
    // Pay for the remote revocation check once when the administrator signs in,
    // rather than on every authenticated page and API request.
    const decoded = await adminAuth.verifyIdToken(idToken, true);
    const profile = await adminDb
      .collection("adminUsers")
      .doc(decoded.uid)
      .get();
    if (!profile.exists || profile.data()?.active !== true)
      return NextResponse.json(
        { error: "This account is not authorized." },
        { status: 403 },
      );
    const cookie = await adminAuth.createSessionCookie(idToken, {
      expiresIn: COOKIE_AGE_SECONDS * 1000,
    });
    const response = NextResponse.json({ ok: true });
    response.cookies.set("admin_session", cookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: COOKIE_AGE_SECONDS,
    });
    return response;
  } catch {
    return NextResponse.json(
      { error: "Email or password is incorrect." },
      { status: 401 },
    );
  }
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set("admin_session", "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
