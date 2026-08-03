import { notFound } from "next/navigation";
import ActivityRegistration from "../../../components/ActivityRegistration";
import ArrowIcon from "../../../components/ArrowIcon";
import GuestFrame from "../../../components/GuestFrame";
import TournamentBracket, {
  type BracketMatch,
} from "../../../components/TournamentBracket";
import { guestDb } from "../../../lib/firebase-admin";
import { requireGuestSession } from "../../../lib/guest-session";

export default async function ActivityPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const session = await requireGuestSession(),
    { eventId } = await params,
    eventDoc = await guestDb.collection("events").doc(eventId).get();
  if (
    !eventDoc.exists ||
    eventDoc.data()?.voyageId !== session.voyageId ||
    !["published", "in_progress", "completed", "cancelled"].includes(
      String(eventDoc.data()?.status),
    )
  )
    notFound();
  const event = eventDoc.data()!,
    [registrationDoc, registrationSnapshot, matchSnapshot, voyageDoc] =
      await Promise.all([
        guestDb
          .collection("registrations")
          .doc(`${eventId}_${session.shorePaxId}`)
          .get(),
        guestDb
          .collection("registrations")
          .where("eventId", "==", eventId)
          .get(),
        guestDb.collection("matches").where("eventId", "==", eventId).get(),
        guestDb.collection("voyages").doc(String(event.voyageId)).get(),
      ]),
    activityType =
      event.activityType === "competitive_singles"
        ? "competitive_singles"
        : event.activityType === "competitive_doubles"
          ? "competitive_doubles"
          : "open_doubles",
    competitionFormat =
      event.competitionFormat === "game" ? "game" : "tournament",
    title =
      activityType === "competitive_singles"
        ? "Competitive Play - Singles"
        : activityType === "competitive_doubles"
          ? "Competitive Play - Doubles"
          : "Open Play - Doubles",
    activeRegistrations = registrationSnapshot.docs
      .filter((document) =>
        ["registered", "checked_in", "completed"].includes(
          String(document.data().status),
        ),
      )
      .map((document) => ({
        id: document.id,
        name: String(document.data().guestName ?? "Guest"),
        status: String(document.data().status),
      })),
    profileIds = new Set<string>();
  matchSnapshot.docs.forEach((document) => {
    (document.data().teamA ?? []).forEach((id: string) => profileIds.add(id));
    (document.data().teamB ?? []).forEach((id: string) => profileIds.add(id));
  });
  const names = new Map<string, string>();
  await Promise.all(
    [...profileIds].map(async (id) => {
      const profile = await guestDb.collection("guestProfiles").doc(id).get();
      names.set(id, String(profile.data()?.name ?? "Guest"));
    }),
  );
  const matches: BracketMatch[] = matchSnapshot.docs
      .map((document) => {
        const data = document.data();
        return {
          id: document.id,
          round: Number(data.round),
          slot: Number(data.slot),
          teamA: (data.teamA ?? [])
            .map((id: string) => names.get(id) ?? "Guest")
            .join(" & "),
          teamB: (data.teamB ?? [])
            .map((id: string) => names.get(id) ?? "Guest")
            .join(" & "),
          scoreA: data.scoreA == null ? null : Number(data.scoreA),
          scoreB: data.scoreB == null ? null : Number(data.scoreB),
          winner:
            data.winner === "A" || data.winner === "B" ? data.winner : null,
          status: String(data.status),
          calendarDate: String(data.calendarDate ?? event.calendarDate ?? ""),
          startTime: String(data.scheduledStartTime ?? data.startTime ?? event.startTime ?? ""),
          location: String(data.location ?? event.location ?? "The Bowl Club"),
        };
      })
      .sort((a, b) => a.round - b.round || a.slot - b.slot),
    roundCount = matches.reduce(
      (maximum, match) => Math.max(maximum, match.round),
      0,
    ),
    finalMatch = matches.find(
      (match) => match.round === roundCount && match.slot === 1,
    ),
    champion =
      finalMatch?.winner === "A"
        ? finalMatch.teamA
        : finalMatch?.winner === "B"
          ? finalMatch.teamB
          : "",
    status = String(event.status),
    registered = Number(event.registered ?? activeRegistrations.length),
    capacity = Number(event.capacity ?? 0);

  return (
    <GuestFrame active="programme" name={session.name}>
      <article className="activityDetail">
        <section className="activityDetailHero">
          <div>
            <a className="activityBack" href="/scheduler">
              <ArrowIcon direction="back" size={14} /> Scheduler
            </a>
            <div className="activityDetailChips">
              <span>
                {activityType.startsWith("competitive_")
                  ? activityType === "competitive_singles"
                    ? "Ranked singles"
                    : "Ranked doubles"
                  : "Open play"}
              </span>
              <span>{String(event.skillLevel ?? "All ranks")}</span>
              <b
                className={`activityDetailStatus activityDetailStatus--${status}`}
              >
                {status === "in_progress" ? "Live now" : status}
              </b>
            </div>
            <h1>{title}</h1>
            <p>
              {String(
                event.description ||
                  "Join fellow guests for an organised pickleball session at The Bow Club.",
              )}
            </p>
          </div>
        </section>
        <section className="activityFacts">
          <div>
            <small>DATE</small>
            <strong>
              {new Date(
                `${String(event.calendarDate)}T00:00:00`,
              ).toLocaleDateString("en-GB", {
                weekday: "long",
                day: "numeric",
                month: "long",
              })}
            </strong>
          </div>
          <div>
            <small>TIME</small>
            <strong>
              {String(event.startTime)}–{String(event.endTime)}
            </strong>
          </div>
          <div>
            <small>LOCATION</small>
            <strong>{String(event.location)}</strong>
          </div>
          <div>
            <small>VOYAGE</small>
            <strong>{String(voyageDoc.data()?.voyageNumber ?? "")}</strong>
          </div>
        </section>
        <section className="activityAvailability">
          <div>
            <span>
              {registered} of {capacity} places reserved
            </span>
            <div>
              <i
                style={{
                  width: `${capacity ? Math.min(100, (registered / capacity) * 100) : 0}%`,
                }}
              />
            </div>
            <small>
              {Math.max(0, capacity - registered)} places remaining · Minimum{" "}
              {Number(event.minimumPlayers ?? 2)} players
            </small>
          </div>
          <ActivityRegistration
            eventId={eventId}
            status={status}
            registrationStatus={
              registrationDoc.exists
                ? String(registrationDoc.data()?.status)
                : null
            }
            full={registered >= capacity}
          />
        </section>
        <section className="activityParticipants">
          <header>
            <div>
              <p className="eyebrow">Player field</p>
              <h2>Who&apos;s playing</h2>
            </div>
            <span>{activeRegistrations.length} confirmed</span>
          </header>
          {activeRegistrations.length ? (
            <div>
              {activeRegistrations.map((player, index) => (
                <article key={player.id}>
                  <i>
                    {player.name
                      .split(" ")
                      .map((part) => part[0])
                      .join("")
                      .slice(0, 2)}
                  </i>
                  <span>
                    <strong>{player.name}</strong>
                    <small>
                      {player.status === "checked_in"
                        ? "Checked in"
                        : player.status === "completed"
                          ? "Played"
                          : "Confirmed"}
                    </small>
                  </span>
                  <b>{String(index + 1).padStart(2, "0")}</b>
                </article>
              ))}
            </div>
          ) : (
            <div className="activityDetailEmpty">No players confirmed yet.</div>
          )}
        </section>
        {activityType.startsWith("competitive_") && (
          <section className="activityBracketSection">
            <header>
              <p className="eyebrow">
                {competitionFormat === "game" ? "Competitive game" : "Tournament"}
              </p>
              <h2>
                {matches.length
                  ? competitionFormat === "game"
                    ? "Match & result"
                    : "Bracket & results"
                  : competitionFormat === "game"
                    ? "Match starting soon"
                    : "Bracket starting soon"}
              </h2>
              <span>
                {matches.length
                  ? competitionFormat === "game"
                    ? "The score updates here after it is confirmed by the onboard team."
                    : "Teams and progression update as the tournament unfolds."
                  : competitionFormat === "game"
                    ? "Teams appear after onboard check-in and team confirmation."
                    : "The bracket appears after onboard check-in and team confirmation."}
              </span>
            </header>
            {matches.length > 0 &&
              (competitionFormat === "game" ? (
                <div className="matchList">
                  <article>
                    <div className="matchMeta">
                      <span>MATCH</span>
                      <b className={matches[0]!.status}>
                        {matches[0]!.status === "in_progress"
                          ? "Live now"
                          : matches[0]!.status.replace("_", " ")}
                      </b>
                    </div>
                    <div
                      className={`team ${matches[0]!.winner === "A" ? "winner" : ""}`}
                    >
                      <span>{matches[0]!.teamA || "TBD"}</span>
                      <strong>{matches[0]!.scoreA ?? "—"}</strong>
                    </div>
                    <div
                      className={`team ${matches[0]!.winner === "B" ? "winner" : ""}`}
                    >
                      <span>{matches[0]!.teamB || "TBD"}</span>
                      <strong>{matches[0]!.scoreB ?? "—"}</strong>
                    </div>
                  </article>
                </div>
              ) : (
                <TournamentBracket
                  matches={matches}
                  roundCount={roundCount}
                  champion={champion}
                />
              ))}
          </section>
        )}
      </article>
    </GuestFrame>
  );
}
