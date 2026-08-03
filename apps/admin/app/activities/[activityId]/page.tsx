import { notFound, redirect } from "next/navigation";
import { adminDb } from "../../../lib/firebase-admin";
import { requireAdminSession } from "../../../lib/session";

export default async function LegacyActivityRoute({
  params,
}: {
  params: Promise<{ activityId: string }>;
}) {
  const session = await requireAdminSession();
  const { activityId } = await params;
  const activity = await adminDb.collection("events").doc(activityId).get();
  if (
    !activity.exists ||
    !session.yachtIds.includes(String(activity.data()?.yachtId))
  )
    notFound();
  redirect(
    `/voyages/${String(activity.data()?.voyageId)}/activities/${activityId}`,
  );
}
