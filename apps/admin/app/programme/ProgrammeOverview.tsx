"use client";

import { useMemo, useState } from "react";
import ArrowIcon from "../../components/ArrowIcon";
import SignOutButton from "../../components/SignOutButton";
import AdminNav from "../../components/AdminNav";
import type { AdminSession } from "../../lib/session";
import type {
  ProgrammeOverviewItem,
  VoyageSummary,
  YachtSummary,
} from "../../lib/voyages";
import shell from "../voyages/voyages.module.css";
import styles from "./programme-overview.module.css";

const statuses = ["all", "draft", "published"];
const displayDate = (date: string) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

function NavIcon({ name }: { name: string }) {
  const paths: Record<string, string> = {
    overview: "M4 4h6v6H4zm10 0h6v10h-6zM4 14h6v6H4zm10 4h6v2h-6z",
    voyages: "M4 17h16M6 17l2-10h8l2 10M10 7V4h4v3",
    programme: "M4 5h16v15H4zM8 3v4m8-4v4M4 10h16",
    guests:
      "M8 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8m8-1a3 3 0 1 0 0-6m-15 15c1-5 3-7 7-7s6 2 7 7m0-6c4 0 6 2 7 6",
    matches: "M5 4h14v16H5zM9 8h6m-6 4h6m-6 4h3",
    leaderboard: "M5 20V10h3v10m4 0V4h3v16m4 0v-7h3v7",
  };
  return (
    <svg viewBox="0 0 24 24">
      <path d={paths[name]} />
    </svg>
  );
}

export default function ProgrammeOverview({
  session,
  yachts,
  voyages,
  initialActivities,
}: {
  session: AdminSession;
  yachts: YachtSummary[];
  voyages: VoyageSummary[];
  initialActivities: ProgrammeOverviewItem[];
}) {
  const [yacht, setYacht] = useState("all"),
    [voyage, setVoyage] = useState("all"),
    [status, setStatus] = useState("all"),
    [date, setDate] = useState("");
  const availableVoyages = useMemo(
    () =>
      yacht === "all"
        ? voyages
        : voyages.filter((item) => item.yachtId === yacht),
    [voyages, yacht],
  );
  const visible = useMemo(
    () =>
      initialActivities.filter(
        (activity) =>
          (yacht === "all" || activity.yachtId === yacht) &&
          (voyage === "all" || activity.voyageId === voyage) &&
          (status === "all" || activity.programmeStatus === status) &&
          (!date || activity.calendarDate === date),
      ),
    [initialActivities, yacht, voyage, status, date],
  );
  const counts = useMemo(
    () => ({
      published: initialActivities.filter((item) => item.status === "published")
        .length,
      live: initialActivities.filter((item) => item.status === "in_progress")
        .length,
      attention: initialActivities.filter((item) =>
        ["draft", "scheduled"].includes(item.status),
      ).length,
    }),
    [initialActivities],
  );
  return (
    <div className={shell.app}>
      <aside className={shell.sidebar}>
        <div className={shell.logo}>
          <img
            src="/brand/rcyc-primary-reverse.png"
            alt="The Ritz-Carlton Yacht Collection"
          />
        </div>
        <div className={shell.product}>
          <span>ONBOARD OPERATIONS</span>
          <strong>Pickleball</strong>
        </div>
        <AdminNav active="programme" activeClassName={shell.active} />
        <div className={shell.user}>
          <span>
            {session.displayName
              .split(" ")
              .map((part) => part[0])
              .join("")
              .slice(0, 2)}
          </span>
          <div>
            <b>{session.displayName}</b>
            <small>
              {session.role === "fleet_admin"
                ? "Fleet administrator"
                : "Yacht administrator"}
            </small>
          </div>
          <SignOutButton />
        </div>
      </aside>
      <div className={shell.workspace}>
        <header>
          <span>ADMINISTRATION</span>
        </header>
        <main className={styles.main}>
          <section className={styles.hero}>
            <div>
              <p>
                {session.role === "fleet_admin"
                  ? "Across the fleet"
                  : yachts[0]?.name}
              </p>
              <h1>Scheduler</h1>
              <span>Every scheduled activity, in one operational view.</span>
            </div>
            <div className={styles.metrics}>
              <div>
                <small>PUBLISHED</small>
                <strong>{counts.published}</strong>
              </div>
              <div>
                <small>LIVE NOW</small>
                <strong>{counts.live}</strong>
              </div>
              <div>
                <small>NEEDS REVIEW</small>
                <strong>{counts.attention}</strong>
              </div>
            </div>
          </section>
          <section className={styles.filters} aria-label="Scheduler filters">
            <label>
              Yacht
              <select
                value={yacht}
                onChange={(event) => {
                  setYacht(event.target.value);
                  setVoyage("all");
                }}
              >
                <option value="all">All yachts</option>
                {yachts.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Voyage
              <select
                value={voyage}
                onChange={(event) => setVoyage(event.target.value)}
              >
                <option value="all">All voyages</option>
                {availableVoyages.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.voyageNumber} · {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Date
              <input
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </label>
            <label>
              Status
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value)}
              >
                {statuses.map((item) => (
                  <option key={item} value={item}>
                    {item === "all"
                      ? "All visibility"
                      : item === "published"
                        ? "Published · live for guests"
                        : "Draft · hidden from guests"}
                  </option>
                ))}
              </select>
            </label>
            <button
              disabled={
                yacht === "all" && voyage === "all" && status === "all" && !date
              }
              onClick={() => {
                setYacht("all");
                setVoyage("all");
                setStatus("all");
                setDate("");
              }}
            >
              Clear filters
            </button>
          </section>
          <div className={styles.listHead}>
            <span>ACTIVITY</span>
            <span>YACHT & VOYAGE</span>
            <span>DATE & TIME</span>
            <span>STATUS</span>
            <span>ACTION</span>
          </div>
          <section className={styles.list} aria-live="polite">
            {visible.length ? (
              visible.map((activity) => (
                <article key={activity.id}>
                  <div className={styles.activity}>
                    <small>
                      {activity.activityType.startsWith("competitive_")
                        ? activity.activityType === "competitive_singles"
                          ? "COMPETITIVE SINGLES"
                          : "COMPETITIVE DOUBLES"
                        : "OPEN PLAY"}
                    </small>
                    <h2>{activity.title}</h2>
                    <p>
                      {activity.location} · {activity.skillLevel}
                    </p>
                  </div>
                  <div className={styles.voyage}>
                    <strong>{activity.yachtName}</strong>
                    <span>{activity.voyageNumber}</span>
                    <small>{activity.voyageName}</small>
                  </div>
                  <div className={styles.when}>
                    <strong>{displayDate(activity.calendarDate)}</strong>
                    <span>
                      {activity.startTime}–{activity.endTime}
                    </span>
                  </div>
                  <span
                    className={`${styles.status} ${styles[activity.programmeStatus]}`}
                  >
                    ●{" "}
                    {activity.programmeStatus === "published"
                      ? "LIVE FOR GUESTS"
                      : "DRAFT"}
                  </span>
                  <div className={styles.actions}>
                    <a href={`/voyages/${activity.voyageId}`}>
                      Edit
                    </a>
                    <a
                      href={`/voyages/${activity.voyageId}/activities/${activity.id}`}
                      aria-label={`Manage ${activity.title}`}
                    >
                      <ArrowIcon />
                    </a>
                  </div>
                </article>
              ))
            ) : (
              <div className={styles.empty}>
                <p>No scheduler activities match these filters.</p>
                <span>Change or clear the filters to see more activities.</span>
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}
