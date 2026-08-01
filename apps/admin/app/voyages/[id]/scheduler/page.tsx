import { redirect } from "next/navigation";

export default async function LegacyVoyageSchedulerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/voyages/${id}`);
}
