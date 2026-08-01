import { notFound } from "next/navigation";
import GuestFrame from "../../../components/GuestFrame";
import TournamentBracket from "../../../components/TournamentBracket";
import { guestDb } from "../../../lib/firebase-admin";
import { requireGuestSession } from "../../../lib/guest-session";

export default async function TournamentPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const session = await requireGuestSession(),
    { eventId } = await params;
  const event = await guestDb.collection("events").doc(eventId).get();
  if (
    !event.exists ||
    event.data()?.voyageId !== session.voyageId ||
    !String(event.data()?.activityType).startsWith("competitive_") ||
    !["published", "in_progress", "completed"].includes(
      String(event.data()?.status),
    )
  )
    notFound();

  const matches = await guestDb
    .collection("matches")
    .where("eventId", "==", eventId)
    .get();
  const ids = new Set<string>();
  matches.docs.forEach((doc) => {
    (doc.data().teamA ?? []).forEach((id: string) => ids.add(id));
    (doc.data().teamB ?? []).forEach((id: string) => ids.add(id));
  });
  const names: Record<string, string> = {};
  await Promise.all(
    [...ids].map(async (id) => {
      const profile = await guestDb.collection("guestProfiles").doc(id).get();
      names[id] = String(profile.data()?.name ?? "Guest");
    }),
  );

  const rounds = new Map<number, typeof matches.docs>();
  matches.docs
    .sort(
      (a, b) =>
        Number(a.data().round) - Number(b.data().round) ||
        Number(a.data().slot) - Number(b.data().slot),
    )
    .forEach((doc) => {
      const round = Number(doc.data().round),
        current = rounds.get(round) ?? [];
      current.push(doc);
      rounds.set(round, current);
    });

  const roundEntries = [...rounds.entries()],
    finalMatch = roundEntries.at(-1)?.[1][0],
    finalData = finalMatch?.data(),
    championIds =
      finalData?.winner === "A"
        ? (finalData.teamA ?? [])
        : finalData?.winner === "B"
          ? (finalData.teamB ?? [])
          : [],
    champion = championIds
      .map((id: string) => names[id] ?? "Guest")
      .join(" & ");

  return (
    <GuestFrame active="matches" name={session.name}>
      <section className="pageIntro compact">
        <p className="eyebrow">Ranked competitive doubles</p>
        <h1>
          Tournament
          <br />
          <i>bracket.</i>
        </h1>
        <span>
          {String(event.data()?.calendarDate)} ·{" "}
          {String(event.data()?.startTime)} · {String(event.data()?.location)}
        </span>
      </section>
      {rounds.size ? (
        <TournamentBracket
          roundCount={rounds.size}
          champion={champion}
          matches={roundEntries.flatMap(([round, docs]) =>
            docs.map((doc) => {
              const data = doc.data();
              return {
                id: doc.id,
                round,
                slot: Number(data.slot),
                teamA: (data.teamA ?? [])
                  .map((id: string) => names[id] ?? "Guest")
                  .join(" & "),
                teamB: (data.teamB ?? [])
                  .map((id: string) => names[id] ?? "Guest")
                  .join(" & "),
                scoreA: data.scoreA == null ? null : Number(data.scoreA),
                scoreB: data.scoreB == null ? null : Number(data.scoreB),
                winner:
                  data.winner === "A" || data.winner === "B"
                    ? data.winner
                    : null,
                status: String(data.status),
              };
            }),
          )}
        />
      ) : (
        <div className="guestEmpty">
          <span>Entries open</span>
          <h2>Bracket coming soon</h2>
          <p>The bracket will appear after onboard check-in.</p>
        </div>
      )}
    </GuestFrame>
  );
}
