import AdminSectionShell from "../components/AdminSectionShell";
import { adminDb } from "../lib/firebase-admin";
import { requireAdminSession } from "../lib/session";
import { listDashboardFleet } from "../lib/voyages";
import styles from "./dashboard.module.css";
import ArrowIcon from "../components/ArrowIcon";

const displayDate = (date: string) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  });

export default async function HomePage() {
  const session = await requireAdminSession();
  const today = new Date().toISOString().slice(0, 10);
  const [fleet, registrationSnapshot, activitySnapshot] = await Promise.all([
      listDashboardFleet(session, today),
      session.yachtIds.length
        ? adminDb
            .collection("registrations")
            .where("yachtId", "in", session.yachtIds)
            .get()
        : null,
      session.yachtIds.length
        ? adminDb
            .collection("events")
            .where("yachtId", "in", session.yachtIds)
            .get()
        : null,
    ]);
  const { yachts, voyages, voyageCounts } = fleet,
    yachtNames = new Map(yachts.map((yacht) => [yacht.id, yacht.name])),
    voyageDetails = new Map(voyages.map((voyage) => [voyage.id, voyage])),
    activities = (activitySnapshot?.docs ?? []).flatMap((doc) => {
      const source = doc.data(),
        data = source.hasPendingChanges
          ? { ...source, ...(source.pendingChanges ?? {}) }
          : source,
        voyage = voyageDetails.get(String(data.voyageId));
      if (!voyage) return [];
      const activityType =
        data.activityType === "competitive_singles"
          ? "competitive_singles"
          : data.activityType === "competitive_doubles"
            ? "competitive_doubles"
            : "open_doubles";
      return [{
        id: doc.id,
        voyageId: voyage.id,
        voyageDayId: String(data.voyageDayId),
        voyageName: voyage.name,
        voyageNumber: voyage.voyageNumber,
        yachtId: voyage.yachtId,
        yachtName: yachtNames.get(voyage.yachtId) ?? voyage.yachtName,
        activityType,
        competitionFormat: data.competitionFormat === "game" ? "game" : "tournament",
        title: activityType === "competitive_singles" ? "Competitive Play - Singles" : activityType === "competitive_doubles" ? "Competitive Play - Doubles" : "Open Play - Doubles",
        calendarDate: String(data.calendarDate),
        startTime: String(data.startTime),
        endTime: String(data.endTime),
        minimumPlayers: Number(data.minimumPlayers ?? 4),
        capacity: Number(data.capacity ?? 16),
        registered: Number(data.registered ?? 0),
        programmeStatus: voyage.programmeStatus === "draft" ? "draft" : "published",
        location: String(data.location ?? ""),
        skillLevel: String(data.skillLevel ?? "All ranks"),
        description: String(data.description ?? ""),
        imageUrl: String(data.imageUrl ?? ""),
        hasPendingChanges: source.hasPendingChanges === true,
        status: ["scheduled", "published", "in_progress", "completed", "cancelled"].includes(String(data.status)) ? String(data.status) : "draft",
      }];
    }).sort((a, b) => `${a.calendarDate}${a.startTime}`.localeCompare(`${b.calendarDate}${b.startTime}`)),
    live = activities.filter((activity) => activity.status === "in_progress"),
    todayActivities = activities.filter(
      (activity) =>
        activity.calendarDate === today && activity.status !== "cancelled",
    ),
    upcoming = activities
      .filter(
        (activity) =>
          activity.calendarDate >= today &&
          ["scheduled", "published"].includes(activity.status),
      )
      .slice(0, 6),
    registrations = registrationSnapshot?.docs ?? [],
    confirmed = registrations.filter((document) =>
      ["registered", "checked_in"].includes(String(document.data().status)),
    ).length,
    waitlisted = registrations.filter(
      (document) => document.data().status === "waitlisted",
    ).length,
    activeVoyages = voyages.filter(
      (voyage) => voyage.startDate <= today && voyage.endDate >= today,
    ),
    needsAttention = activities.filter((activity) =>
      ["draft", "scheduled"].includes(activity.status),
    ).length;

  return (
    <AdminSectionShell session={session} active="overview">
      <div className={styles.dashboard}>
        <section className={styles.hero}>
          <div>
            <p>
              {session.role === "fleet_admin"
                ? "Fleet operations"
                : yachts[0]?.name}
            </p>
            <h1>Overview</h1>
            <span>
              {displayDate(today)} · Pickleball operations at a glance
            </span>
          </div>
          <div className={styles.heroActions}>
            <a href="/voyages">Open voyages <ArrowIcon /></a>
            <a href="/voyages">Manage voyages <ArrowIcon /></a>
          </div>
        </section>

        <section className={styles.metrics} aria-label="Operational summary">
          <article className={live.length ? styles.liveMetric : ""}>
            <small>LIVE NOW</small>
            <strong>{live.length}</strong>
            <span>activities on court</span>
          </article>
          <article>
            <small>TODAY</small>
            <strong>{todayActivities.length}</strong>
            <span>scheduled activities</span>
          </article>
          <article>
            <small>CONFIRMED</small>
            <strong>{confirmed}</strong>
            <span>guest registrations</span>
          </article>
          <article className={waitlisted ? styles.attentionMetric : ""}>
            <small>WAITLIST</small>
            <strong>{waitlisted}</strong>
            <span>guests waiting</span>
          </article>
          <article>
            <small>ACTIVE VOYAGES</small>
            <strong>{activeVoyages.length}</strong>
            <span>currently sailing</span>
          </article>
          <article className={needsAttention ? styles.attentionMetric : ""}>
            <small>NEEDS REVIEW</small>
            <strong>{needsAttention}</strong>
            <span>draft or scheduled</span>
          </article>
        </section>

        {live.length > 0 && (
          <section className={styles.panel}>
            <div className={styles.panelHead}>
              <div>
                <i className={styles.liveDot} />
                <span>LIVE OPERATIONS</span>
              </div>
              <a href="/voyages">All voyages <ArrowIcon /></a>
            </div>
            <div className={styles.liveGrid}>
              {live.map((activity) => (
                <a href={`/voyages/${activity.voyageId}/activities/${activity.id}`} key={activity.id}>
                  <div>
                    <small>
                      {activity.yachtName} · {activity.voyageNumber}
                    </small>
                    <h2>{activity.title}</h2>
                    <span>
                      {activity.location} · {activity.startTime}–
                      {activity.endTime}
                    </span>
                  </div>
                  <strong>
                    {activity.registered}/{activity.capacity}
                  </strong>
                </a>
              ))}
            </div>
          </section>
        )}

        <div className={styles.columns}>
          <section className={styles.panel}>
            <div className={styles.panelHead}>
              <span>TODAY&apos;S SCHEDULER</span>
              <a href="/voyages">Manage <ArrowIcon /></a>
            </div>
            <div className={styles.schedule}>
              {todayActivities.length ? (
                todayActivities.map((activity) => (
                  <a href={`/voyages/${activity.voyageId}/activities/${activity.id}`} key={activity.id}>
                    <time>{activity.startTime}</time>
                    <div>
                      <strong>{activity.title}</strong>
                      <span>
                        {activity.yachtName} · {activity.location}
                      </span>
                    </div>
                    <b className={styles[activity.status]}>
                      {activity.status.replace("_", " ")}
                    </b>
                  </a>
                ))
              ) : (
                <div className={styles.empty}>
                  No activities scheduled today.
                </div>
              )}
            </div>
          </section>

          <section className={styles.panel}>
            <div className={styles.panelHead}>
              <span>UPCOMING</span>
              <a href="/voyages">Full schedule <ArrowIcon /></a>
            </div>
            <div className={styles.upcoming}>
              {upcoming.length ? (
                upcoming.map((activity) => (
                  <a href={`/voyages/${activity.voyageId}/activities/${activity.id}`} key={activity.id}>
                    <div>
                      <small>
                        {displayDate(activity.calendarDate)} ·{" "}
                        {activity.startTime}
                      </small>
                      <strong>{activity.title}</strong>
                      <span>
                        {activity.yachtName} · {activity.voyageNumber}
                      </span>
                    </div>
                    <b>
                      {activity.registered}/{activity.capacity}
                    </b>
                  </a>
                ))
              ) : (
                <div className={styles.empty}>
                  No upcoming activities published.
                </div>
              )}
            </div>
          </section>
        </div>

        {session.role === "fleet_admin" && (
          <section className={styles.panel}>
            <div className={styles.panelHead}>
              <span>FLEET STATUS</span>
              <a href="/voyages">All voyages <ArrowIcon /></a>
            </div>
            <div className={styles.fleetGrid}>
              {yachts.map((yacht) => {
                const yachtActivities = activities.filter(
                    (activity) => activity.yachtId === yacht.id,
                  );
                return (
                  <article key={yacht.id}>
                    <small>{yacht.code}</small>
                    <h2>{yacht.name}</h2>
                    <div>
                      <span>
                        <b>{voyageCounts.get(yacht.id) ?? 0}</b> voyages
                      </span>
                      <span>
                        <b>
                          {
                            yachtActivities.filter(
                              (item) => item.status === "in_progress",
                            ).length
                          }
                        </b>{" "}
                        live
                      </span>
                      <span>
                        <b>
                          {
                            yachtActivities.filter(
                              (item) => item.status === "published",
                            ).length
                          }
                        </b>{" "}
                        published
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </AdminSectionShell>
  );
}
