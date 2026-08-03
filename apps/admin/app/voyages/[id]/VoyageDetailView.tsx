"use client";
import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { startNavigation } from "@rcyc/design-system/navigation-loading";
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
import { quarterHourOptions } from "../../../lib/activity-times";
import QuarterHourSelect from "../../../components/QuarterHourSelect";
import Button from "../../../components/Button";
import ModalCloseButton from "../../../components/ModalCloseButton";
import TournamentSection from "./TournamentSection";
import type { TournamentSummary } from "../../../lib/tournaments";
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
function normalizedQuarterHour(value: string, fallback = "00:00") {
  const time = value.includes("T") ? value.slice(11, 16) : value,
    parts = time.split(":"),
    hours = Number(parts[0]),
    minutes = Number(parts[1]);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return fallback;
  const optionIndex = Math.min(
    quarterHourOptions.length - 1,
    Math.round((hours * 60 + minutes) / 15),
  );
  return quarterHourOptions[optionIndex] ?? fallback;
}
export default function VoyageDetailView({
  session,
  voyage,
  initialDays,
  initialActivities,
  initialTournaments,
}: {
  session: AdminSession;
  voyage: VoyageSummary;
  initialDays: VoyageDaySummary[];
  initialActivities: ActivitySummary[];
  initialTournaments: TournamentSummary[];
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState(false);
  const [editingDay, setEditingDay] = useState<VoyageDaySummary | null>(null);
  const [voyageDialog, setVoyageDialog] = useState(false);
  const [departureTime, setDepartureTime] = useState(
    normalizedQuarterHour(voyage.departureAt),
  );
  const [arrivalTime, setArrivalTime] = useState(
    normalizedQuarterHour(voyage.arrivalAt),
  );
  const [dayArrivalTime, setDayArrivalTime] = useState("08:00");
  const [dayDepartureTime, setDayDepartureTime] = useState("18:00");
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
    const nextArrival = normalizedQuarterHour(day?.arrivalTime ?? "", "08:00"),
      preferredDeparture = normalizedQuarterHour(
        day?.departureTime ?? "",
        "18:00",
      ),
      nextDeparture =
        preferredDeparture > nextArrival
          ? preferredDeparture
          : (quarterHourOptions.find((time) => time > nextArrival) ?? "");
    setDayArrivalTime(nextArrival);
    setDayDepartureTime(nextDeparture);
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
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const response = await fetch(`/api/voyages/${voyage.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        originPort: fields.originPort,
        destinationPort: fields.destinationPort,
        departureAt: `${fields.departureDate}T${fields.departureTime}`,
        arrivalAt: `${fields.arrivalDate}T${fields.arrivalTime}`,
      }),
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
    startNavigation("Returning to voyages…");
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
                <Button
                  variant="secondary"
                  onClick={() => {
                    setError("");
                    setVoyageDialog(true);
                  }}
                >
                  Edit voyage
                </Button>
                {session.role === "fleet_admin" && (
                  <Button
                    variant="dangerGhost"
                    onClick={() => {
                      setConfirmationError("");
                      setConfirmation({ kind: "voyage" });
                    }}
                  >
                    Delete voyage
                  </Button>
                )}
              </div>
            )}
          </section>
          {programmeError && (
            <div className={styles.programmeError} role="alert">
              {programmeError}
            </div>
          )}
          <section className={styles.itinerary}>
            <div className={styles.sectionHead}>
              <div className={styles.sectionTitle}>
                <p>Day by day</p>
                <h2>Days &amp; activities</h2>
                <span>
                  {initialActivities.length}{" "}
                  {initialActivities.length === 1 ? "activity" : "activities"}{" "}
                  across {initialDays.length} days
                </span>
              </div>
              <div className={styles.sectionActions}>
                <span className={styles.programmeState}>
                  {voyage.programmeStatus}
                </span>
                {(voyage.programmeStatus === "draft" ||
                  (voyage.programmeStatus === "published" &&
                    initialActivities.some(
                      (activity) =>
                        activity.status === "draft" ||
                        activity.status === "scheduled" ||
                        activity.hasPendingChanges,
                    ))) &&
                  initialActivities.length > 0 && (
                    <Button
                      variant="primary"
                      disabled={programmeBusy}
                      onClick={publishScheduler}
                    >
                      {programmeBusy
                        ? "Publishing..."
                        : voyage.programmeStatus === "published"
                          ? "Publish changes"
                          : "Publish activities"}
                    </Button>
                  )}
              </div>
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
                          <Button
                            variant="icon"
                            onClick={() => openDay(day)}
                            aria-label={`Edit day ${day.sequenceNumber}`}
                            title="Edit voyage day"
                          >
                            <svg viewBox="0 0 24 24" aria-hidden="true">
                              <path d="m4 16-.8 4 4-.8L18.5 7.9l-3.2-3.2L4 16Zm9.7-9.7 3.2 3.2M4 16l3.2 3.2" />
                            </svg>
                          </Button>
                          {session.role === "fleet_admin" && (
                            <Button
                              variant="dangerIcon"
                              onClick={() => {
                                setConfirmationError("");
                                setConfirmation({ kind: "day", day });
                              }}
                              aria-label={`Delete day ${day.sequenceNumber}`}
                              title="Delete voyage day"
                            >
                              <svg viewBox="0 0 24 24" aria-hidden="true">
                                <path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5" />
                              </svg>
                            </Button>
                          )}
                        </div>
                      )}
                    </article>
                    {expanded && (
                      <DayActivities
                        voyage={voyage}
                        day={day}
                        days={initialDays}
                        activities={dayActivities}
                        tournamentSessions={initialTournaments.flatMap(
                          (tournament) =>
                            tournament.sessions
                              .filter(
                                (session) => session.voyageDayId === day.id,
                              )
                              .map((session) => ({
                                ...session,
                                tournamentId: tournament.id,
                                tournamentName: tournament.name,
                                tournamentStatus: tournament.status,
                              })),
                        )}
                      />
                    )}
                  </div>
                );
              })
            ) : (
              <div className={styles.empty}>
                <p>Itinerary not started</p>
                <h3>Add the first voyage day.</h3>
                <span>
                  Every day needs its own location, day type, and UTC offset.
                </span>
                <Button variant="primary" onClick={() => openDay()}>
                  Add first day
                </Button>
              </div>
            )}
          </section>
          <TournamentSection
            voyage={voyage}
            days={initialDays}
            tournaments={initialTournaments}
          />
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
              <ModalCloseButton
                onClick={() => {
                  setDialog(false);
                  setEditingDay(null);
                }}
              />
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
                    <QuarterHourSelect
                      name="arrivalTime"
                      value={dayArrivalTime}
                      options={quarterHourOptions.slice(0, -1)}
                      onChange={(next) => {
                        setDayArrivalTime(next);
                        if (dayDepartureTime <= next)
                          setDayDepartureTime(
                            quarterHourOptions.find((time) => time > next) ??
                              "",
                          );
                      }}
                    />
                    <small>15-minute intervals</small>
                  </label>
                  <label>
                    Departure time
                    <QuarterHourSelect
                      name="departureTime"
                      value={dayDepartureTime}
                      options={quarterHourOptions.filter(
                        (time) => time > dayArrivalTime,
                      )}
                      onChange={setDayDepartureTime}
                      disabled={!dayDepartureTime}
                    />
                    <small>Must be after arrival</small>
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
                <Button
                  variant="secondary"
                  onClick={() => {
                    setDialog(false);
                    setEditingDay(null);
                  }}
                >
                  Cancel
                </Button>
                <Button variant="primary" type="submit" disabled={saving}>
                  {saving ? "Saving…" : editingDay ? "Save changes" : "Add day"}
                </Button>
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
              <ModalCloseButton onClick={() => setVoyageDialog(false)} />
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
                Departure date
                <input
                  name="departureDate"
                  type="date"
                  required
                  defaultValue={voyage.departureAt.slice(0, 10)}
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
                Arrival date
                <input
                  name="arrivalDate"
                  type="date"
                  required
                  defaultValue={voyage.arrivalAt.slice(0, 10)}
                />
              </label>
              <label>
                Departure time
                <QuarterHourSelect
                  name="departureTime"
                  value={departureTime}
                  options={quarterHourOptions}
                  onChange={setDepartureTime}
                />
                <small>24-hour time · 15-minute intervals</small>
              </label>
              <label>
                Arrival time
                <QuarterHourSelect
                  name="arrivalTime"
                  value={arrivalTime}
                  options={quarterHourOptions}
                  onChange={setArrivalTime}
                />
                <small>24-hour time · 15-minute intervals</small>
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
                <Button
                  variant="secondary"
                  onClick={() => setVoyageDialog(false)}
                >
                  Cancel
                </Button>
                <Button variant="primary" type="submit" disabled={saving}>
                  {saving ? "Saving…" : "Save voyage"}
                </Button>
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
