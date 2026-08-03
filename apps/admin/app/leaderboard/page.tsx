import AdminSectionShell from "../../components/AdminSectionShell";
import { adminDb } from "../../lib/firebase-admin";
import { requireAdminSession } from "../../lib/session";
import styles from "./leaderboard.module.css";
import { rcycDurpRating } from "@rcyc/domain";

export default async function LeaderboardPage() {
  const session = await requireAdminSession();
  const profiles = session.yachtIds.length
    ? await adminDb
        .collection("guestProfiles")
        .where("yachtId", "in", session.yachtIds)
        .get()
    : null;
  const profileDocs = profiles?.docs ?? [],
    [stats, yachts] = await Promise.all([
      profileDocs.length
        ? adminDb.getAll(
            ...profileDocs.map((profile) =>
              adminDb.collection("guestStats").doc(profile.id),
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
    statsById = new Map(stats.map((document) => [document.id, document.data()])),
    yachtNames = new Map(
      yachts.map((document) => [
        document.id,
        String(document.data()?.name ?? "Yacht"),
      ]),
    ),
    rows = profileDocs
      .map((profile) => {
        const stat = statsById.get(profile.id),
          durpRating = rcycDurpRating(stat),
          durpRatedMatches = Number(stat?.durpRatedMatches ?? stat?.matchesPlayed ?? 0);
        return {
          id: profile.id,
          name: String(profile.data().name ?? "Guest"),
          yacht: yachtNames.get(String(profile.data().yachtId)) ?? "Yacht",
          suite: String(profile.data().cabinNo ?? "—"),
          durpRating,
          durpRatedMatches,
          wins: Number(stat?.wins ?? 0),
          losses: Number(stat?.losses ?? 0),
          titles: Number(stat?.tournamentsWon ?? 0),
        };
      })
      .sort((a, b) => b.durpRating - a.durpRating);

  return (
    <AdminSectionShell session={session} active="leaderboard">
      <section className={styles.hero}>
        <p>RCYC DURP</p>
        <h1>Leaderboard</h1>
        <span>Ratings are shared across the fleet. Yacht shows the guest’s current voyage assignment.</span>
      </section>
      <section className={styles.table}>
        <header><span>RANK</span><span>GUEST</span><span>YACHT</span><span>RECORD</span><span>RCYC DURP</span></header>
        {rows.map((row, index) => (
          <article key={row.id}>
            <strong>{String(index + 1).padStart(2, "0")}</strong>
            <div><b>{row.name}</b><small>Suite {row.suite}</small></div>
            <span>{row.yacht}</span>
            <span>{row.wins}W · {row.losses}L · {row.titles} titles</span>
            <em>{row.durpRatedMatches ? row.durpRating.toFixed(3) : "NR"}</em>
          </article>
        ))}
      </section>
    </AdminSectionShell>
  );
}
