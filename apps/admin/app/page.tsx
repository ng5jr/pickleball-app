import AdminSectionShell from "../components/AdminSectionShell";
import { adminDb } from "../lib/firebase-admin";
import { requireAdminSession } from "../lib/session";
import { listProgrammeOverview, listVoyages, listYachts } from "../lib/voyages";
import styles from "./dashboard.module.css";

const displayDate = (date: string) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  });

export default async function HomePage() {
  const session = await requireAdminSession(),
    [yachts, registrationSnapshot] = await Promise.all([
      listYachts(session),
      session.yachtIds.length
        ? adminDb
            .collection("registrations")
            .where("yachtId", "in", session.yachtIds)
            .get()
        : null,
    ]),
    voyages = await listVoyages(session, yachts),
    activities = await listProgrammeOverview(session, yachts, voyages),
    today = new Date().toISOString().slice(0, 10),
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
            <a href="/voyages">Open voyages →</a>
            <a href="/voyages">Manage voyages →</a>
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
              <a href="/voyages">All voyages →</a>
            </div>
            <div className={styles.liveGrid}>
              {live.map((activity) => (
                <a href={`/activities/${activity.id}`} key={activity.id}>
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
              <a href="/voyages">Manage →</a>
            </div>
            <div className={styles.schedule}>
              {todayActivities.length ? (
                todayActivities.map((activity) => (
                  <a href={`/activities/${activity.id}`} key={activity.id}>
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
              <a href="/voyages">Full schedule →</a>
            </div>
            <div className={styles.upcoming}>
              {upcoming.length ? (
                upcoming.map((activity) => (
                  <a href={`/activities/${activity.id}`} key={activity.id}>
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
              <a href="/voyages">All voyages →</a>
            </div>
            <div className={styles.fleetGrid}>
              {yachts.map((yacht) => {
                const yachtVoyages = voyages.filter(
                    (voyage) => voyage.yachtId === yacht.id,
                  ),
                  yachtActivities = activities.filter(
                    (activity) => activity.yachtId === yacht.id,
                  );
                return (
                  <article key={yacht.id}>
                    <small>{yacht.code}</small>
                    <h2>{yacht.name}</h2>
                    <div>
                      <span>
                        <b>{yachtVoyages.length}</b> voyages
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
