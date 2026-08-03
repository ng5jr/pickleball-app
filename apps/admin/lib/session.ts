import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { adminAuth, adminDb } from "./firebase-admin";

const PROFILE_CACHE_TTL_MS = 60_000;
const PROFILE_CACHE_MAX_ENTRIES = 100;
type CachedProfile = {
  expiresAt: number;
  value: Omit<AdminSession, "uid" | "email"> | null;
};
const profileCache = new Map<string, CachedProfile>();

export interface AdminSession {
  uid: string;
  email: string;
  displayName: string;
  role: "fleet_admin" | "yacht_admin";
  yachtIds: string[];
}

async function getAdminProfile(uid: string) {
  const now = Date.now();
  const cached = profileCache.get(uid);
  if (cached && cached.expiresAt > now) return cached.value;
  if (cached) profileCache.delete(uid);
  const profile = await adminDb.collection("adminUsers").doc(uid).get();
  const data = profile.data();
  const value =
    profile.exists &&
    data?.active === true &&
    (data.role === "fleet_admin" || data.role === "yacht_admin")
      ? {
          displayName: String(data.displayName),
          role: data.role,
          yachtIds: Array.isArray(data.yachtIds)
            ? data.yachtIds.map(String)
            : [],
        }
      : null;
  profileCache.set(uid, {
    expiresAt: now + PROFILE_CACHE_TTL_MS,
    value,
  });
  while (profileCache.size > PROFILE_CACHE_MAX_ENTRIES) {
    const oldestKey = profileCache.keys().next().value;
    if (oldestKey === undefined) break;
    profileCache.delete(oldestKey);
  }
  return value;
}

export async function getAdminSession(): Promise<AdminSession | null> {
  const value = (await cookies()).get("admin_session")?.value;
  if (!value) return null;
  try {
    // Signature and expiry validation are local after Google's signing keys are
    // cached. Revocation is checked at sign-in; forcing it here adds a remote
    // Auth lookup to every page and API request.
    const token = await adminAuth.verifySessionCookie(value, false);
    const profile = await getAdminProfile(token.uid);
    if (!profile) return null;
    return {
      uid: token.uid,
      email: token.email ?? "",
      ...profile,
    };
  } catch {
    return null;
  }
}

export async function requireAdminSession() {
  const session = await getAdminSession();
  if (!session) redirect("/login");
  return session;
}
