"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { startNavigation } from "@rcyc/design-system/navigation-loading";
import type { AdminSession } from "../../lib/session";
import type { VoyageSummary, YachtSummary } from "../../lib/voyages";
import ConfirmationModal from "../../components/ConfirmationModal";
import ArrowIcon from "../../components/ArrowIcon";
import SignOutButton from "../../components/SignOutButton";
import AdminNav from "../../components/AdminNav";
import styles from "./voyages.module.css";

function NavIcon({ name }: { name: string }) {
  const paths: Record<string, string> = {
    overview: "M4 4h6v6H4zm10 0h6v10h-6zM4 14h6v6H4zm10 4h6v2h-6z",
    voyages: "M4 17h16M6 17l2-10h8l2 10M10 7V4h4v3",
    programme: "M4 5h16v15H4zM8 3v4m8-4v4M4 10h16",
    guests:
      "M8 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8m8-1a3 3 0 1 0 0-6m-15 15c1-5 3-7 7-7s6 2 7 7m0-6c4 0 6 2 7 6",
    matches: "M5 4h14v16H5zM9 8h6m-6 4h6m-6 4h3",
    leaderboard: "M7 20v-6h4v6m2 0V9h4v11M5 20h14M8 10l4-4 3 3 4-5",
  };
  return (
    <svg viewBox="0 0 24 24">
      <path d={paths[name]} />
    </svg>
  );
}

type ImportPreview = {
  sheetName: string;
  sourceRows: number;
  voyages: number;
  newVoyages: number;
  updatedVoyages: number;
  unchangedVoyages: number;
  protectedVoyages: number;
  conflicts: {
    voyageId: string;
    voyageNumber: string;
    yachtId: string;
    name: string;
    changes: string[];
  }[];
  days: number;
  portDays: number;
  seaDays: number;
  dateFrom: string;
  dateTo: string;
  yachts: { id: string; voyages: number }[];
  warnings: string[];
};
type VoyageGroupKey = "previous" | "active" | "future";

function ImportSuccessModal({
  result,
  onClose,
}: {
  result: ImportPreview | null;
  onClose: () => void;
}) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!result) return;
    closeRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "Tab" && dialogRef.current) {
        const controls = Array.from(
          dialogRef.current.querySelectorAll<HTMLButtonElement>(
            "button:not([disabled])",
          ),
        );
        const first = controls[0];
        const last = controls.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [result, onClose]);

  if (!result) return null;

  return (
    <div
      className={`${styles.backdrop} ${styles.resultBackdrop}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={dialogRef}
        className={styles.resultDialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <button
          className={styles.resultClose}
          aria-label="Close import summary"
          onClick={onClose}
        >
          ×
        </button>
        <div className={styles.resultHero}>
          <span className={styles.resultMark} aria-hidden="true">
            <svg viewBox="0 0 32 32">
              <path d="m8 17 5 5L24 10" />
            </svg>
          </span>
          <div>
            <p>IMPORT COMPLETE</p>
            <h2 id={titleId}>Fleet itinerary updated</h2>
            <span>
              The workbook was processed successfully. Your voyage list is now
              up to date.
            </span>
          </div>
        </div>

        <div className={styles.resultMetrics} aria-label="Import results">
          <div>
            <strong>{result.newVoyages}</strong>
            <span>Created</span>
          </div>
          <div>
            <strong>{result.updatedVoyages}</strong>
            <span>Updated</span>
          </div>
          <div>
            <strong>{result.unchangedVoyages}</strong>
            <span>Unchanged</span>
          </div>
        </div>

        <div className={styles.resultCoverage}>
          <div>
            <span>Coverage</span>
            <strong>
              {result.dateFrom} → {result.dateTo}
            </strong>
          </div>
          <div>
            <span>Source</span>
            <strong>
              {result.sourceRows.toLocaleString()} rows ·{" "}
              {result.days.toLocaleString()} voyage days
            </strong>
          </div>
        </div>

        {result.protectedVoyages > 0 && (
          <div className={styles.resultProtected}>
            <span aria-hidden="true">!</span>
            <div>
              <strong>
                {result.protectedVoyages} voyage
                {result.protectedVoyages === 1 ? " was" : "s were"} protected
              </strong>
              <p>
                Existing activities were preserved for voyage
                {result.protectedVoyages === 1 ? " " : "s "}
                {result.conflicts
                  .map((conflict) => conflict.voyageNumber)
                  .join(", ")}
                .
              </p>
            </div>
          </div>
        )}

        <footer className={styles.resultFooter}>
          <span>{result.sheetName} sheet imported</span>
          <button ref={closeRef} onClick={onClose}>
            View voyages
          </button>
        </footer>
      </section>
    </div>
  );
}

export default function VoyagesView({
  session,
  yachts,
  initialVoyages,
}: {
  session: AdminSession;
  yachts: YachtSummary[];
  initialVoyages: VoyageSummary[];
}) {
  const router = useRouter();
  const [selectedYacht, setSelectedYacht] = useState(
    session.role === "fleet_admin" ? "all" : (yachts[0]?.id ?? "all"),
  );
  const [importDialog, setImportDialog] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState("");
  const [lastImport, setLastImport] = useState<ImportPreview | null>(null);
  const [listError, setListError] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<VoyageSummary | null>(
    null,
  );
  const [resetDialog, setResetDialog] = useState(false);
  const [resetText, setResetText] = useState("");
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState("");
  const [openGroups, setOpenGroups] = useState<Record<VoyageGroupKey, boolean>>(
    {
      previous: false,
      active: true,
      future: false,
    },
  );
  const today = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }, []);
  const visible = useMemo(
    () =>
      selectedYacht === "all"
        ? initialVoyages
        : initialVoyages.filter((voyage) => voyage.yachtId === selectedYacht),
    [initialVoyages, selectedYacht],
  );
  const voyageGroups = useMemo(
    () => ({
      previous: visible
        .filter((voyage) => voyage.endDate < today)
        .sort((a, b) => b.endDate.localeCompare(a.endDate)),
      active: visible.filter(
        (voyage) => voyage.startDate <= today && voyage.endDate >= today,
      ),
      future: visible.filter((voyage) => voyage.startDate > today),
    }),
    [today, visible],
  );
  function selectYacht(yachtId: string) {
    setSelectedYacht(yachtId);
    setOpenGroups({ previous: false, active: true, future: false });
  }
  async function previewImport(file: File) {
    setSelectedFile(file);
    setPreview(null);
    setImportError("");
    setPreviewing(true);
    const body = new FormData();
    body.set("file", file);
    const response = await fetch("/api/voyages/import?mode=preview", {
      method: "POST",
      body,
    });
    const result = (await response.json()) as {
      preview?: ImportPreview;
      error?: string;
    };
    if (!response.ok) {
      setImportError(result.error ?? "Unable to read this workbook.");
      setPreviewing(false);
      return;
    }
    setPreview(result.preview ?? null);
    setPreviewing(false);
  }
  async function importItinerary() {
    if (!selectedFile || !preview) return;
    setImporting(true);
    setImportError("");
    const body = new FormData();
    body.set("file", selectedFile);
    const response = await fetch("/api/voyages/import", {
      method: "POST",
      body,
    });
    const result = (await response.json()) as {
      imported?: ImportPreview;
      error?: string;
    };
    if (!response.ok) {
      setImportError(result.error ?? "Unable to import this workbook.");
      setImporting(false);
      return;
    }
    setLastImport(result.imported ?? null);
    setImportDialog(false);
    setSelectedFile(null);
    setPreview(null);
    setImporting(false);
    router.refresh();
  }
  async function deleteVoyage() {
    const voyage = pendingDelete;
    if (!voyage) return;
    setDeletingId(voyage.id);
    setListError("");
    const response = await fetch(`/api/voyages/${voyage.id}`, {
      method: "DELETE",
    });
    const result = (await response.json()) as { error?: string };
    if (!response.ok) {
      setListError(result.error ?? "Unable to delete voyage.");
      setDeletingId(null);
      return;
    }
    setPendingDelete(null);
    router.refresh();
    setDeletingId(null);
  }
  async function resetDatabase() {
    setResetting(true);
    setResetError("");
    const response = await fetch("/api/fleet-reset", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ confirmation: resetText }),
    });
    const result = (await response.json()) as { error?: string };
    if (!response.ok) {
      setResetError(result.error ?? "Unable to reset operational data.");
      setResetting(false);
      return;
    }
    setResetDialog(false);
    setResetText("");
    setResetting(false);
    router.refresh();
  }
  function renderVoyage(voyage: VoyageSummary) {
    return (
      <article key={voyage.id}>
        <div>
          <small>{voyage.voyageNumber}</small>
          <h2>{voyage.name}</h2>
        </div>
        <b>{voyage.yachtName}</b>
        <div className={styles.dates}>
          <strong>
            {new Date(`${voyage.startDate}T00:00:00`).toLocaleDateString(
              "en-GB",
              { day: "2-digit", month: "short" },
            )}
          </strong>
          <span>—</span>
          <strong>
            {new Date(`${voyage.endDate}T00:00:00`).toLocaleDateString(
              "en-GB",
              { day: "2-digit", month: "short", year: "numeric" },
            )}
          </strong>
        </div>
        <span className={styles.status}>
          ●{" "}
          {voyage.programmeStatus === "completed"
            ? "Completed"
            : voyage.programmeStatus === "published"
              ? "Published"
              : "Planned"}
        </span>
        <div className={styles.rowActions}>
          {session.role === "fleet_admin" &&
            voyage.programmeStatus !== "completed" && (
              <button
                className={styles.deleteAction}
                onClick={() => {
                  setListError("");
                  setPendingDelete(voyage);
                }}
                disabled={deletingId === voyage.id}
                aria-label={
                  deletingId === voyage.id
                    ? `Deleting ${voyage.name}`
                    : `Delete ${voyage.name}`
                }
                title="Delete voyage"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5" />
                </svg>
              </button>
            )}
          <button
            className={styles.openAction}
            onClick={() => {
              startNavigation("Opening voyage details…");
              router.push(`/voyages/${voyage.id}`);
            }}
            aria-label={`Open ${voyage.name}`}
          >
            <ArrowIcon size={22} />
          </button>
        </div>
      </article>
    );
  }
  return (
    <div className={styles.app}>
      <aside className={styles.sidebar}>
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
          <span>ADMINISTRATION</span>
        </header>
        <main>
          <section className={styles.hero}>
            <div>
              <p>
                {session.role === "fleet_admin"
                  ? "Across the fleet"
                  : yachts[0]?.name}
              </p>
              <h1>Voyages</h1>
              <span>
                Import the fleet itinerary, then shape each voyage&apos;s
                pickleball scheduler.
              </span>
            </div>
            {session.role === "fleet_admin" && (
              <button onClick={() => setImportDialog(true)}>
                Import itinerary
              </button>
            )}
          </section>
          <section className={styles.controls} aria-label="Voyage filters">
            <div role="tablist" aria-label="Yachts">
              {session.role === "fleet_admin" && (
                <button
                  role="tab"
                  aria-selected={selectedYacht === "all"}
                  onClick={() => selectYacht("all")}
                >
                  All yachts
                </button>
              )}
              {yachts.map((yacht) => (
                <button
                  key={yacht.id}
                  role="tab"
                  aria-selected={selectedYacht === yacht.id}
                  onClick={() => selectYacht(yacht.id)}
                >
                  {yacht.name}
                </button>
              ))}
            </div>
            <span>
              {visible.length} {visible.length === 1 ? "voyage" : "voyages"}
            </span>
          </section>
          <section className={styles.list} aria-label="Voyages">
            {visible.length ? (
              <div className={styles.voyageGroups}>
                {(["previous", "active", "future"] as const).map((key) => {
                  const labels = {
                      previous: "Previous Voyages",
                      active: "Active Voyages",
                      future: "Future Voyages",
                    },
                    voyages = voyageGroups[key],
                    open = openGroups[key],
                    panelId = `voyage-group-${key}`;
                  return (
                    <section className={styles.voyageGroup} key={key}>
                      <button
                        className={styles.groupTrigger}
                        aria-expanded={open}
                        aria-controls={panelId}
                        onClick={() =>
                          setOpenGroups((current) => ({
                            ...current,
                            [key]: !current[key],
                          }))
                        }
                      >
                        <span>
                          <span>
                            <b>{labels[key]}</b>
                            <em>
                              {key === "previous"
                                ? "Ended before today"
                                : key === "active"
                                  ? "Sailing today"
                                  : "Starts after today"}
                            </em>
                          </span>
                          <small>{voyages.length}</small>
                        </span>
                        <svg viewBox="0 0 12 8" aria-hidden="true">
                          <path d="m1 1 5 5 5-5" />
                        </svg>
                      </button>
                      {open && (
                        <div id={panelId} className={styles.groupPanel}>
                          {voyages.length ? (
                            <>
                              <div className={styles.labels}>
                                <span>VOYAGE</span>
                                <span>YACHT</span>
                                <span>DATES</span>
                                <span>STATUS</span>
                                <span>ACTIONS</span>
                              </div>
                              {voyages.map(renderVoyage)}
                            </>
                          ) : (
                            <p className={styles.emptyGroup}>
                              No {labels[key].toLowerCase()} for this yacht.
                            </p>
                          )}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            ) : (
              <div className={styles.empty}>
                <p>No sailings yet</p>
                <h2>Import the fleet itinerary.</h2>
                <span>
                  Voyage and day records are created from the fleet Excel
                  export.
                </span>
                {session.role === "fleet_admin" && (
                  <button onClick={() => setImportDialog(true)}>
                    Import itinerary
                  </button>
                )}
              </div>
            )}
          </section>
          {session.role === "fleet_admin" && (
            <section className={styles.dangerZone}>
              <div>
                <p>TEMPORARY TESTING CONTROL</p>
                <h2>Start again with an empty operation.</h2>
                <span>
                  Removes all voyages, schedulers, guests, registrations,
                  matches, ratings and audit history. Admin access and yachts
                  are preserved.
                </span>
              </div>
              <button onClick={() => setResetDialog(true)}>
                Delete database
              </button>
            </section>
          )}
        </main>
      </div>
      {importDialog && (
        <div
          className={styles.backdrop}
          role="presentation"
          onMouseDown={(event) => {
            if (
              event.target === event.currentTarget &&
              !previewing &&
              !importing
            )
              setImportDialog(false);
          }}
        >
          <section
            className={`${styles.dialog} ${styles.importDialog}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="import-title"
          >
            <div className={styles.dialogHead}>
              <div>
                <p>FLEET ITINERARY</p>
                <h2 id="import-title">Import voyages</h2>
              </div>
              <button
                type="button"
                disabled={previewing || importing}
                onClick={() => setImportDialog(false)}
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <div className={styles.importBody}>
              <div className={styles.importIntro}>
                <span>01</span>
                <div>
                  <h3>Select the fleet export</h3>
                  <p>
                    The importer reads the <strong>ALL</strong> sheet and
                    matches Yacht, Cruise Number, Date, Destination, Country,
                    ETA and ETD.
                  </p>
                </div>
              </div>
              <label className={styles.fileDrop}>
                <input
                  type="file"
                  accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  disabled={previewing || importing}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void previewImport(file);
                  }}
                />
                <b>{previewing ? "Reading workbook…" : "Choose Excel file"}</b>
                <span>
                  {selectedFile
                    ? `${selectedFile.name} · ${(selectedFile.size / 1024 / 1024).toFixed(1)} MB`
                    : ".xlsx · maximum 15 MB"}
                </span>
              </label>
              {preview && (
                <div className={styles.importPreview}>
                  <div className={styles.previewHeading}>
                    <div>
                      <small>READY TO IMPORT</small>
                      <h3>
                        {preview.voyages} voyages across {preview.yachts.length}{" "}
                        yachts
                      </h3>
                    </div>
                    <span>{preview.sheetName} sheet</span>
                  </div>
                  <div className={styles.importMetrics}>
                    <div>
                      <strong>{preview.newVoyages}</strong>
                      <span>New voyages</span>
                    </div>
                    <div>
                      <strong>{preview.updatedVoyages}</strong>
                      <span>Updates</span>
                    </div>
                    <div>
                      <strong>{preview.unchangedVoyages}</strong>
                      <span>Unchanged</span>
                    </div>
                    <div>
                      <strong>{preview.protectedVoyages}</strong>
                      <span>Protected</span>
                    </div>
                  </div>
                  <div className={styles.importRange}>
                    <span>DATE COVERAGE</span>
                    <b>
                      {preview.dateFrom} → {preview.dateTo}
                    </b>
                    <small>
                      {preview.sourceRows.toLocaleString()} source rows ·{" "}
                      {preview.days.toLocaleString()} merged voyage days
                    </small>
                  </div>
                  {preview.conflicts.length > 0 && (
                    <div className={styles.importConflicts}>
                      <b>
                        {preview.conflicts.length} changed voyage
                        {preview.conflicts.length === 1 ? " is" : "s are"}{" "}
                        protected
                      </b>
                      <p>
                        These voyages will not be changed because activities
                        already exist.
                      </p>
                      {preview.conflicts.map((conflict) => (
                        <div key={conflict.voyageId}>
                          <strong>
                            {conflict.voyageNumber} · {conflict.name}
                          </strong>
                          <span>
                            {conflict.changes.slice(0, 5).join(" · ")}
                            {conflict.changes.length > 5
                              ? ` · +${conflict.changes.length - 5} more`
                              : ""}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  {preview.warnings.length > 0 && (
                    <div className={styles.importWarnings}>
                      <b>{preview.warnings.length} import warnings</b>
                      {preview.warnings.slice(0, 4).map((warning) => (
                        <span key={warning}>{warning}</span>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {importError && (
                <div className={styles.formError} role="alert">
                  {importError}
                </div>
              )}
              <div className={styles.actions}>
                <button
                  type="button"
                  disabled={previewing || importing}
                  onClick={() => setImportDialog(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!preview || previewing || importing}
                  onClick={importItinerary}
                >
                  {importing ? "Importing fleet…" : "Import safe changes"}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
      <ImportSuccessModal
        result={lastImport}
        onClose={() => setLastImport(null)}
      />
      <ConfirmationModal
        open={Boolean(pendingDelete)}
        eyebrow="DELETE VOYAGE"
        title="Delete this voyage?"
        description={`${pendingDelete?.name ?? "This voyage"} and all of its itinerary days will be permanently removed. This cannot be undone.`}
        confirmLabel="Delete voyage"
        destructive
        loading={Boolean(deletingId)}
        error={listError}
        onCancel={() => {
          if (!deletingId) {
            setPendingDelete(null);
            setListError("");
          }
        }}
        onConfirm={deleteVoyage}
      />
      {resetDialog && (
        <div className={styles.resetBackdrop} role="presentation">
          <section
            className={styles.resetDialog}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="reset-title"
          >
            <p>FLEET ADMINISTRATOR · DESTRUCTIVE ACTION</p>
            <h2 id="reset-title">Delete all operational data?</h2>
            <span>
              This permanently removes every voyage, voyage day, scheduler,
              registration, match, guest profile, rating and audit record.
              Administrator access and yacht definitions will remain.
            </span>
            <label>
              Type <strong>DELETE DATABASE</strong> to continue
              <input
                autoFocus
                value={resetText}
                onChange={(event) => setResetText(event.target.value)}
                disabled={resetting}
              />
            </label>
            {resetError && <div role="alert">{resetError}</div>}
            <footer>
              <button
                disabled={resetting}
                onClick={() => {
                  setResetDialog(false);
                  setResetText("");
                  setResetError("");
                }}
              >
                Cancel
              </button>
              <button
                disabled={resetText !== "DELETE DATABASE" || resetting}
                onClick={resetDatabase}
              >
                {resetting ? "Deleting…" : "Delete everything"}
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}
