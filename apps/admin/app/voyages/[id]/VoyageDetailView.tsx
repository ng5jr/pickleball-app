"use client";
import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { AdminSession } from "../../../lib/session";
import type {
  ActivitySummary,
  VoyageDaySummary,
  VoyageSummary,
} from "../../../lib/voyages";
import ConfirmationModal from "../../../components/ConfirmationModal";
import ArrowIcon from "../../../components/ArrowIcon";
import SignOutButton from "../../../components/SignOutButton";
import AdminNav from "../../../components/AdminNav";
import DayActivities from "./DayActivities";
import styles from "./voyage-detail.module.css";

function displayDate(value: string, options: Intl.DateTimeFormatOptions) {
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-GB", options);
}
function duration(start: string, end: string) {
  return (
    Math.round(
      (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) /
        86400000,
    ) + 1
  );
}
function displayOffset(offset: number) {
  const value = Number.isInteger(offset)
    ? offset.toFixed(0)
    : offset.toFixed(1);
  return `UTC${offset >= 0 ? "+" : ""}${value}`;
}
export default function VoyageDetailView({
  session,
  voyage,
  initialDays,
  initialActivities,
}: {
  session: AdminSession;
  voyage: VoyageSummary;
  initialDays: VoyageDaySummary[];
  initialActivities: ActivitySummary[];
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState(false);
  const [editingDay, setEditingDay] = useState<VoyageDaySummary | null>(null);
  const [voyageDialog, setVoyageDialog] = useState(false);
  const [dayType, setDayType] = useState<"port" | "sea">("port");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState<
    { kind: "voyage" } | { kind: "day"; day: VoyageDaySummary } | null
  >(null);
  const [confirmationError, setConfirmationError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [expandedDays, setExpandedDays] = useState<Set<string>>(new Set());
  const [programmeBusy, setProgrammeBusy] = useState(false);
  const [programmeError, setProgrammeError] = useState("");
  const totalDays = Math.max(duration(voyage.startDate, voyage.endDate), 0);
  const suggestedDate = useMemo(() => {
    for (let i = 0; i < totalDays; i++) {
      const date = new Date(`${voyage.startDate}T00:00:00Z`);
      date.setUTCDate(date.getUTCDate() + i);
      const iso = date.toISOString().slice(0, 10);
      if (!initialDays.some((day) => day.calendarDate === iso)) return iso;
    }
    return voyage.startDate;
  }, [initialDays, totalDays, voyage.startDate]);
  async function createDay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const response = await fetch(
      editingDay
        ? `/api/voyages/${voyage.id}/days/${editingDay.id}`
        : `/api/voyages/${voyage.id}/days`,
      {
        method: editingDay ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          Object.fromEntries(new FormData(event.currentTarget)),
        ),
      },
    );
    const result = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(result.error ?? "Unable to save day.");
      setSaving(false);
      return;
    }
    setDialog(false);
    setEditingDay(null);
    setSaving(false);
    router.refresh();
  }
  function openDay(day?: VoyageDaySummary) {
    setEditingDay(day ?? null);
    setDayType(day?.dayType ?? "port");
    setError("");
    setDialog(true);
  }
  async function deleteDay(day: VoyageDaySummary) {
    setConfirming(true);
    setConfirmationError("");
    const response = await fetch(`/api/voyages/${voyage.id}/days/${day.id}`, {
      method: "DELETE",
    });
    const result = (await response.json()) as { error?: string };
    if (!response.ok) {
      setConfirmationError(result.error ?? "Unable to delete day.");
      setConfirming(false);
      return;
    }
    setConfirmation(null);
    setConfirming(false);
    router.refresh();
  }
  async function updateVoyage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const response = await fetch(`/api/voyages/${voyage.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        Object.fromEntries(new FormData(event.currentTarget)),
      ),
    });
    const result = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(result.error ?? "Unable to update voyage.");
      setSaving(false);
      return;
    }
    setVoyageDialog(false);
    setSaving(false);
    router.refresh();
  }
  async function deleteVoyage() {
    setConfirming(true);
    setConfirmationError("");
    const response = await fetch(`/api/voyages/${voyage.id}`, {
      method: "DELETE",
    });
    const result = (await response.json()) as { error?: string };
    if (!response.ok) {
      setConfirmationError(result.error ?? "Unable to delete voyage.");
      setConfirming(false);
      return;
    }
    router.push("/voyages");
  }
  async function publishScheduler() {
    setProgrammeBusy(true);
    setProgrammeError("");
    const response = await fetch(`/api/voyages/${voyage.id}/programme`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "publish" }),
    });
    const result = (await response.json().catch(() => ({}))) as {
      error?: string;
    };
    if (!response.ok) {
      setProgrammeError(
        result.error ?? "Unable to publish the scheduled activities.",
      );
      setProgrammeBusy(false);
      return;
    }
    setProgrammeBusy(false);
    router.refresh();
  }
  return (
    <div className={styles.app}>
      <aside>
        <div className={styles.logo}>
          <img
            src="/brand/rcyc-primary-reverse.png"
            alt="The Ritz-Carlton Yacht Collection"
          />
        </div>
        <div className={styles.product}>
          <span>ONBOARD OPERATIONS</span>
          <strong>Pickleball</strong>
        </div>
        <AdminNav active="voyages" activeClassName={styles.active} />
        <div className={styles.user}>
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
      <div className={styles.workspace}>
        <header>
          <a href="/voyages">
            <ArrowIcon direction="back" />
            All voyages
          </a>
          <div>
            <small>{voyage.yachtName}</small>
            <b>{voyage.voyageNumber}</b>
          </div>
        </header>
        <main>
          <section className={styles.hero}>
            <div>
              <p>
                {voyage.yachtName} · {voyage.voyageNumber}
              </p>
              <h1>
                {voyage.originPort}
                <br />
                <i>to {voyage.destinationPort}</i>
              </h1>
            </div>
            <dl>
              <div>
                <dt>DEPARTURE</dt>
                <dd>
                  {displayDate(voyage.startDate, {
                    day: "2-digit",
                    month: "long",
                    year: "numeric",
                  })}
                  <small>{voyage.departureAt.slice(11, 16)}</small>
                </dd>
              </div>
              <div>
                <dt>ARRIVAL</dt>
                <dd>
                  {displayDate(voyage.endDate, {
                    day: "2-digit",
                    month: "long",
                    year: "numeric",
                  })}
                  <small>{voyage.arrivalAt.slice(11, 16)}</small>
                </dd>
              </div>
            </dl>
            {voyage.programmeStatus !== "completed" && (
              <div className={styles.voyageActions}>
                <button
                  onClick={() => {
                    setError("");
                    setVoyageDialog(true);
                  }}
                >
                  Edit voyage
                </button>
                <button
                  onClick={() => {
                    setConfirmationError("");
                    setConfirmation({ kind: "voyage" });
                  }}
                >
                  Delete voyage
                </button>
              </div>
            )}
          </section>
          <section className={styles.schedulerBar}>
            <div>
              <span>SCHEDULER</span>
              <strong>
                {initialActivities.length}{" "}
                {initialActivities.length === 1 ? "activity" : "activities"}{" "}
                across {initialDays.length} days
              </strong>
            </div>
            <div className={styles.schedulerLegend}>
              <span>
                <i className={styles.draftDot} /> Draft
              </span>
              <span>
                <i className={styles.publishedDot} /> Published
              </span>
            </div>
            {voyage.programmeStatus !== "completed" && (
              <button
                disabled={programmeBusy || !initialActivities.length}
                onClick={publishScheduler}
              >
                {programmeBusy
                  ? "Publishing…"
                  : voyage.programmeStatus === "published"
                    ? "Publish changes"
                    : "Publish activities"}
              </button>
            )}
          </section>
          {programmeError && (
            <div className={styles.programmeError} role="alert">
              {programmeError}
            </div>
          )}
          <section className={styles.itinerary}>
            <div className={styles.sectionHead}>
              <div>
                <p>Day by day</p>
                <h2>Days &amp; activities</h2>
              </div>
              {voyage.programmeStatus !== "completed" && (
                <button onClick={() => openDay()}>+ Add voyage day</button>
              )}
            </div>
            <div className={styles.labels}>
              <span>DAY</span>
              <span>LOCATION</span>
              <span>LOCAL OPERATIONS</span>
              <span>TIMEZONE</span>
              <span>ACTIONS</span>
            </div>
            {initialDays.length ? (
              initialDays.map((day) => {
                const expanded = expandedDays.has(day.id);
                const dayActivities = initialActivities.filter(
                  (activity) => activity.voyageDayId === day.id,
                );
                return (
                <div className={styles.dayGroup} key={day.id}>
                  <article
                    className={day.dayType === "sea" ? styles.sea : ""}
                  >
                  <div className={styles.dayIndex}>
                    <button
                      className={styles.expandDay}
                      aria-expanded={expanded}
                      aria-label={`${expanded ? "Collapse" : "Expand"} day ${day.sequenceNumber}`}
                      onClick={() =>
                        setExpandedDays((current) => {
                          const next = new Set(current);
                          if (next.has(day.id)) next.delete(day.id);
                          else next.add(day.id);
                          return next;
                        })
                      }
                    >
                      <span className={styles.arrow}>›</span>
                    </button>
                    <div>
                      <strong>
                        {String(day.sequenceNumber).padStart(2, "0")}
                      </strong>
                      <span>
                        {displayDate(day.calendarDate, {
                          weekday: "short",
                          day: "2-digit",
                          month: "short",
                        })}
                      </span>
                    </div>
                  </div>
                  <div>
                    <small>
                      {day.dayType === "port" ? "PORT DAY" : "SEA DAY"}
                    </small>
                    <h3>{day.location}</h3>
                  </div>
                  <div>
                    {day.dayType === "port" ? (
                      <>
                        <span>
                          Arrive <b>{day.arrivalTime}</b>
                        </span>
                        <span>
                          Depart <b>{day.departureTime}</b>
                        </span>
                      </>
                    ) : (
                      <span>At sea throughout the day</span>
                    )}
                  </div>
                  <code>{displayOffset(day.timezoneOffset)}</code>
                  {voyage.programmeStatus !== "completed" && (
                    <div className={styles.dayActions}>
                      <button
                        onClick={() => {
                          setConfirmationError("");
                          setConfirmation({ kind: "day", day });
                        }}
                      >
                        Delete
                      </button>
                      <button
                        onClick={() => openDay(day)}
                        aria-label={`Edit day ${day.sequenceNumber}`}
                      >
                        Edit
                      </button>
                    </div>
                  )}
                  </article>
                  {expanded && (
                    <DayActivities
                      voyage={voyage}
                      day={day}
                      activities={dayActivities}
                    />
                  )}
                </div>
              )})
            ) : (
              <div className={styles.empty}>
                <p>Itinerary not started</p>
                <h3>Add the first voyage day.</h3>
                <span>
                  Every day needs its own location, day type, and UTC offset.
                </span>
                <button onClick={() => openDay()}>Add first day</button>
              </div>
            )}
          </section>
        </main>
      </div>
      {dialog && (
        <div
          className={styles.backdrop}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDialog(false);
          }}
        >
          <section
            key={editingDay?.id ?? "new-day"}
            className={styles.dialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="day-title"
          >
            <div className={styles.dialogHead}>
              <div>
                <p>{editingDay ? "EDIT ITINERARY" : "ITINERARY DAY"}</p>
                <h2 id="day-title">
                  {editingDay ? "Edit voyage day" : "Add voyage day"}
                </h2>
              </div>
              <button
                onClick={() => {
                  setDialog(false);
                  setEditingDay(null);
                }}
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <form onSubmit={createDay}>
              <label>
                Date
                <input
                  name="calendarDate"
                  type="date"
                  min={voyage.startDate}
                  max={voyage.endDate}
                  defaultValue={editingDay?.calendarDate ?? suggestedDate}
                  required
                />
              </label>
              <fieldset>
                <legend>Day type</legend>
                <div>
                  <label>
                    <input
                      type="radio"
                      name="dayType"
                      value="port"
                      checked={dayType === "port"}
                      onChange={() => setDayType("port")}
                    />
                    Port day
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="dayType"
                      value="sea"
                      checked={dayType === "sea"}
                      onChange={() => setDayType("sea")}
                    />
                    Sea day
                  </label>
                </div>
              </fieldset>
              <label className={styles.wide}>
                Location
                <input
                  name="location"
                  required={dayType === "port"}
                  placeholder={
                    dayType === "port" ? "Kotor, Montenegro" : "At Sea"
                  }
                  defaultValue={editingDay?.location ?? ""}
                />
              </label>
              {dayType === "port" && (
                <>
                  <label>
                    Arrival time
                    <input
                      name="arrivalTime"
                      type="time"
                      step={900}
                      required
                      defaultValue={editingDay?.arrivalTime ?? ""}
                    />
                  </label>
                  <label>
                    Departure time
                    <input
                      name="departureTime"
                      type="time"
                      step={900}
                      required
                      defaultValue={editingDay?.departureTime ?? ""}
                    />
                  </label>
                </>
              )}
              <label className={styles.wide}>
                UTC offset
                <input
                  name="timezoneOffset"
                  type="number"
                  min="-12"
                  max="13"
                  step="0.5"
                  required
                  placeholder="2"
                  defaultValue={editingDay?.timezoneOffset ?? ""}
                />
                <small>
                  Enter -12 to +13. Half hours such as 5.5 are accepted.
                </small>
              </label>
              {error && (
                <div className={styles.formError} role="alert">
                  {error}
                </div>
              )}
              <div className={styles.actions}>
                <button
                  type="button"
                  onClick={() => {
                    setDialog(false);
                    setEditingDay(null);
                  }}
                >
                  Cancel
                </button>
                <button disabled={saving}>
                  {saving ? "Saving…" : editingDay ? "Save changes" : "Add day"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
      {voyageDialog && (
        <div
          className={styles.backdrop}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setVoyageDialog(false);
          }}
        >
          <section
            className={styles.dialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="voyage-edit-title"
          >
            <div className={styles.dialogHead}>
              <div>
                <p>VOYAGE DETAILS</p>
                <h2 id="voyage-edit-title">Edit voyage</h2>
              </div>
              <button onClick={() => setVoyageDialog(false)} aria-label="Close">
                ×
              </button>
            </div>
            <form onSubmit={updateVoyage}>
              <label>
                Port of origin
                <input
                  name="originPort"
                  required
                  defaultValue={voyage.originPort}
                />
              </label>
              <label>
                Departure date and time
                <input
                  name="departureAt"
                  type="datetime-local"
                  step={900}
                  required
                  defaultValue={voyage.departureAt}
                />
              </label>
              <label>
                Port of destination
                <input
                  name="destinationPort"
                  required
                  defaultValue={voyage.destinationPort}
                />
              </label>
              <label>
                Arrival date and time
                <input
                  name="arrivalAt"
                  type="datetime-local"
                  step={900}
                  required
                  defaultValue={voyage.arrivalAt}
                />
              </label>
              <p className={styles.editNote}>
                The voyage name and number will update automatically.
              </p>
              {error && (
                <div className={styles.formError} role="alert">
                  {error}
                </div>
              )}
              <div className={styles.actions}>
                <button type="button" onClick={() => setVoyageDialog(false)}>
                  Cancel
                </button>
                <button disabled={saving}>
                  {saving ? "Saving…" : "Save voyage"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
      <ConfirmationModal
        open={Boolean(confirmation)}
        eyebrow={
          confirmation?.kind === "day"
            ? "DELETE ITINERARY DAY"
            : "DELETE VOYAGE"
        }
        title={
          confirmation?.kind === "day"
            ? "Delete this day?"
            : "Delete this voyage?"
        }
        description={
          confirmation?.kind === "day"
            ? `Day ${confirmation.day.sequenceNumber}, ${confirmation.day.location}, will be permanently removed.`
            : `${voyage.name} and all of its itinerary days will be permanently removed. This cannot be undone.`
        }
        confirmLabel={
          confirmation?.kind === "day" ? "Delete day" : "Delete voyage"
        }
        destructive
        loading={confirming}
        error={confirmationError}
        onCancel={() => {
          if (!confirming) {
            setConfirmation(null);
            setConfirmationError("");
          }
        }}
        onConfirm={() =>
          confirmation?.kind === "day"
            ? deleteDay(confirmation.day)
            : deleteVoyage()
        }
      />
    </div>
  );
}
