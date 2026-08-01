import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export interface GuestSession {
  shorePaxId: string;
  voyageId: string;
  name: string;
  cabinNo: string;
  bookingNo: string;
}
const secret = () =>
  process.env.GUEST_SESSION_SECRET || "local-pickleball-guest-testing-only";
const encode = (value: string) => Buffer.from(value).toString("base64url");
function signature(payload: string) {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}
export function createGuestToken(session: GuestSession) {
  const payload = encode(JSON.stringify(session));
  return `${payload}.${signature(payload)}`;
}
export function readGuestToken(token?: string): GuestSession | null {
  if (!token) return null;
  const [payload, supplied] = token.split(".");
  if (!payload || !supplied) return null;
  const expected = signature(payload);
  if (
    expected.length !== supplied.length ||
    !timingSafeEqual(Buffer.from(expected), Buffer.from(supplied))
  )
    return null;
  try {
    const value = JSON.parse(
      Buffer.from(payload, "base64url").toString(),
    ) as GuestSession;
    return value.shorePaxId && value.voyageId ? value : null;
  } catch {
    return null;
  }
}
export async function getGuestSession() {
  return readGuestToken((await cookies()).get("guest_session")?.value);
}
export async function requireGuestSession() {
  const session = await getGuestSession();
  if (!session) redirect("/test-login");
  return session;
}
