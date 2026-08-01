import { redirect } from "next/navigation";

export default async function LegacyVoyageProgrammePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/voyages/${id}`);
}
