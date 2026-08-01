import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { adminAuth, adminDb } from "./firebase-admin";

export interface AdminSession {
  uid: string;
  email: string;
  displayName: string;
  role: "fleet_admin" | "yacht_admin";
  yachtIds: string[];
}

export async function getAdminSession(): Promise<AdminSession | null> {
  const value = (await cookies()).get("admin_session")?.value;
  if (!value) return null;
  try {
    const token = await adminAuth.verifySessionCookie(value, true);
    const profile = await adminDb.collection("adminUsers").doc(token.uid).get();
    if (!profile.exists || profile.data()?.active !== true) return null;
    const data = profile.data();
    if (data?.role !== "fleet_admin" && data?.role !== "yacht_admin")
      return null;
    return {
      uid: token.uid,
      email: token.email ?? "",
      displayName: String(data.displayName),
      role: data.role,
      yachtIds: Array.isArray(data.yachtIds) ? data.yachtIds.map(String) : [],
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
