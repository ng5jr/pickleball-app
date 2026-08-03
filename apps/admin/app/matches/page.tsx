import { adminDb } from "../../lib/firebase-admin";
import { requireAdminSession } from "../../lib/session";
import AdminSectionShell from "../../components/AdminSectionShell";
import styles from "../operations.module.css";
import ArrowIcon from "../../components/ArrowIcon";
export default async function MatchesPage() {
  const session = await requireAdminSession();
  const snapshot = session.yachtIds.length
    ? await adminDb
        .collection("matches")
        .where("yachtId", "in", session.yachtIds)
        .get()
    : null;
  const documents = snapshot?.docs ?? [],
    eventIds = [...new Set(documents.map((doc) => String(doc.data().eventId)))],
    playerIds = [
      ...new Set(
        documents.flatMap((doc) => [
          ...(doc.data().teamA ?? []).map(String),
          ...(doc.data().teamB ?? []).map(String),
        ]),
      ),
    ],
    [eventDocs, profileDocs, yachtDocs] = await Promise.all([
      eventIds.length
        ? adminDb.getAll(
            ...eventIds.map((id) => adminDb.collection("events").doc(id)),
          )
        : [],
      playerIds.length
        ? adminDb.getAll(
            ...playerIds.map((id) =>
              adminDb.collection("guestProfiles").doc(id),
            ),
          )
        : [],
      session.yachtIds.length
        ? adminDb.getAll(
            ...session.yachtIds.map((id) =>
              adminDb.collection("yachts").doc(id),
            ),
          )
        : [],
    ]),
    events = new Map(eventDocs.map((doc) => [doc.id, doc.data()])),
    names = new Map(
      profileDocs.map((doc) => [doc.id, String(doc.data()?.name ?? "Guest")]),
    ),
    yachtNames = new Map(
      yachtDocs.map((doc) => [doc.id, String(doc.data()?.name ?? "Yacht")]),
    ),
    rows = documents.map((doc) => {
      const data = doc.data(),
        eventId = String(data.eventId),
        event = events.get(eventId);
      return {
        id: doc.id,
        eventId,
        voyageId: String(data.voyageId ?? event?.voyageId),
        yacht:
          yachtNames.get(String(data.yachtId ?? event?.yachtId)) ?? "Yacht",
        title:
          event?.activityType === "competitive_singles"
            ? "Competitive Play - Singles"
            : event?.activityType === "competitive_doubles"
              ? "Competitive Play - Doubles"
              : "Activity",
        round: Number(data.round),
        slot: Number(data.slot),
        teamA: (data.teamA ?? []).map(
          (id: string) => names.get(String(id)) ?? "Guest",
        ),
        teamB: (data.teamB ?? []).map(
          (id: string) => names.get(String(id)) ?? "Guest",
        ),
        scoreA: data.scoreA == null ? null : Number(data.scoreA),
        scoreB: data.scoreB == null ? null : Number(data.scoreB),
        status: String(data.status),
      };
    });
  rows.sort((a, b) => a.status.localeCompare(b.status) || a.round - b.round);
  return (
    <AdminSectionShell session={session} active="matches">
      <section className={styles.hero}>
        <div>
          <p>Competition control</p>
          <h1>Matches & results</h1>
          <span>
            Every bracket match and recorded score across your accessible
            yachts.
          </span>
        </div>
        <strong>
          {rows.filter((r) => r.status === "ready").length}
          <small>READY TO SCORE</small>
        </strong>
      </section>
      <div className={styles.matchHead}>
        <span>MATCH</span>
        <span>TEAMS</span>
        <span>SCORE</span>
        <span>STATUS</span>
        <span>ACTION</span>
      </div>
      <section className={styles.matchDirectory}>
        {rows.length ? (
          rows.map((row) => (
            <article key={row.id}>
              <div>
                <strong>
                  Round {row.round} · Match {row.slot}
                </strong>
                <small>
                  {row.yacht} · {row.title}
                </small>
              </div>
              <div>
                <span>{row.teamA.join(" & ") || "TBD"}</span>
                <span>{row.teamB.join(" & ") || "TBD"}</span>
              </div>
              <b>
                {row.scoreA ?? "—"} – {row.scoreB ?? "—"}
              </b>
              <span>{row.status}</span>
              <a href={`/voyages/${row.voyageId}/activities/${row.eventId}`}>
                Manage <ArrowIcon />
              </a>
            </article>
          ))
        ) : (
          <div className={styles.empty}>
            No tournament matches have been generated yet.
          </div>
        )}
      </section>
    </AdminSectionShell>
  );
}
