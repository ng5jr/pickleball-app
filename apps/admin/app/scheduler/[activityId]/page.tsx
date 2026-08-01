import { redirect } from "next/navigation";

export default async function LegacySchedulerActivityPage({
  params,
}: {
  params: Promise<{ activityId: string }>;
}) {
  const { activityId } = await params;
  redirect(`/activities/${activityId}`);
}
