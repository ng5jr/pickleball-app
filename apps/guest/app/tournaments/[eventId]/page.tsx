import { notFound } from "next/navigation";
import GuestFrame from "../../../components/GuestFrame";
import TournamentBracket from "../../../components/TournamentBracket";
import { guestDb } from "../../../lib/firebase-admin";
import { requireGuestSession } from "../../../lib/guest-session";

function stageLabel(round: number, totalRounds: number) {
  const roundsFromFinal = totalRounds - round;
  if (roundsFromFinal === 0) return "Final";
  if (roundsFromFinal === 1) return "Semi-finals";
  if (roundsFromFinal === 2) return "Quarter-finals";
  return `Round ${round}`;
}

export default async function TournamentPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const session = await requireGuestSession(),
    { eventId } = await params;
  const event = await guestDb.collection("tournaments").doc(eventId).get();
  if (
    !event.exists ||
    event.data()?.voyageId !== session.voyageId ||
    ![
      "published",
      "registration_closed",
      "bracket_ready",
      "in_progress",
      "completed",
    ].includes(String(event.data()?.status))
  )
    notFound();

  const matches = await guestDb
    .collection("matches")
    .where("tournamentId", "==", eventId)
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
    myNextMatch = matches.docs
      .filter((doc) => {
        const data = doc.data();
        return (
          [...(data.teamA ?? []), ...(data.teamB ?? [])].includes(
            session.shorePaxId,
          ) && ["ready", "pending"].includes(String(data.status))
        );
      })
      .sort((a, b) =>
        `${String(a.data().calendarDate ?? "")}${String(a.data().scheduledStartTime ?? "")}`.localeCompare(
          `${String(b.data().calendarDate ?? "")}${String(b.data().scheduledStartTime ?? "")}`,
        ),
      )[0],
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
      .join(" & "),
    bracketMatches = roundEntries.flatMap(([round, docs]) =>
      docs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          round,
          slot: Number(data.slot),
          teamA: (data.teamA ?? []).map((id: string) => names[id] ?? "Guest").join(" & "),
          teamB: (data.teamB ?? []).map((id: string) => names[id] ?? "Guest").join(" & "),
          scoreA: data.scoreA == null ? null : Number(data.scoreA),
          scoreB: data.scoreB == null ? null : Number(data.scoreB),
          winner: data.winner === "A" || data.winner === "B" ? data.winner : null,
          status: String(data.status),
          calendarDate: String(data.calendarDate ?? ""),
          startTime: String(data.scheduledStartTime ?? data.startTime ?? ""),
          location: String(data.location ?? "The Bowl Club"),
        };
      }),
    ),
    bracket = rounds.size ? (
      <TournamentBracket
        roundCount={rounds.size}
        champion={champion}
        matches={bracketMatches}
      />
    ) : null;

  return (
    <GuestFrame active="tournaments" name={session.name}>
      <section className="pageIntro compact tournamentIntro">
        <p className="eyebrow">
          {event.data()?.activityType === "competitive_singles"
            ? "Ranked singles"
            : "Ranked doubles"}
        </p>
        <h1>{String(event.data()?.name)}</h1>
        <span className="tournamentDescription">
          {String(
            event.data()?.description ??
              "A ranked knockout tournament played throughout the voyage.",
          )}
        </span>
      </section>
      {myNextMatch && (
        <section
          className="tournamentMyMatch"
          aria-labelledby="your-tournament-time"
        >
          <span>YOUR NEXT TOURNAMENT MATCH</span>
          <h2 id="your-tournament-time">
            {myNextMatch.data().calendarDate
              ? new Date(
                  `${String(myNextMatch.data().calendarDate)}T00:00:00`,
                ).toLocaleDateString("en-GB", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                })
              : "Date to be confirmed"}
          </h2>
          <p>
            {String(myNextMatch.data().scheduledStartTime ?? "Time TBC")} ·{" "}
            {String(myNextMatch.data().location ?? "The Bowl Club")} ·{" "}
            {stageLabel(Number(myNextMatch.data().round), rounds.size)}, Match{" "}
            {Number(myNextMatch.data().slot)}
          </p>
        </section>
      )}
      {bracket ? (
        bracket
      ) : (
        <div className="guestEmpty">
          <span>Entries open</span>
          <h2>Bracket coming soon</h2>
          <p>The bracket will appear after onboard check-in.</p>
        </div>
      )}
      {bracketMatches.length > 0 && (
        <section className="leaderHistory">
          <header>
            {/* <p className="eyebrow">Results</p> */}
            <h2>Results</h2>
          </header>
          <div className="matchList">
            {bracketMatches.map((match) => (
              <article key={match.id}>
                <div className="matchMeta">
                  <span>
                    {stageLabel(match.round, rounds.size).toUpperCase()} · MATCH {match.slot}
                  </span>
                  <b className={match.status}>{match.status.replace("_", " ")}</b>
                </div>
                <div className={`team ${match.winner === "A" ? "winner" : ""}`}>
                  <span>{match.teamA || "TBD"}</span>
                  <strong>{match.scoreA ?? "—"}</strong>
                </div>
                <div className={`team ${match.winner === "B" ? "winner" : ""}`}>
                  <span>{match.teamB || "TBD"}</span>
                  <strong>{match.scoreB ?? "—"}</strong>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </GuestFrame>
  );
}
