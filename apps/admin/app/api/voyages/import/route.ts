import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { adminDb } from "../../../../lib/firebase-admin";
import {
  parseItineraryWorkbook,
  type ImportedVoyage,
  type ItineraryImport,
} from "../../../../lib/itinerary-import";
import { getAdminSession } from "../../../../lib/session";

export const runtime = "nodejs";
export const maxDuration = 120;

type ImportAction = "create" | "update" | "unchanged" | "protected";
type ImportDecision = {
  voyage: ImportedVoyage;
  action: ImportAction;
  changes: string[];
  removedDayIds: string[];
};

const voyageFields = [
  ["voyageNumber", "cruise number"],
  ["name", "voyage name"],
  ["originPort", "origin port"],
  ["destinationPort", "destination port"],
  ["departureAt", "departure"],
  ["arrivalAt", "arrival"],
  ["startDate", "start date"],
  ["endDate", "end date"],
] as const;
const dayFields = [
  ["sequenceNumber", "sequence"],
  ["dayType", "day type"],
  ["location", "location"],
  ["country", "country"],
  ["arrivalTime", "arrival time"],
  ["departureTime", "departure time"],
] as const;

function comparable(value: unknown) {
  return value == null ? "" : String(value);
}

function analyzeImport(
  parsed: ItineraryImport,
  voyages: Map<string, FirebaseFirestore.DocumentData>,
  daysByVoyage: Map<string, Map<string, FirebaseFirestore.DocumentData>>,
  voyagesWithActivities: Set<string>,
): ImportDecision[] {
  return parsed.voyages.map((voyage) => {
    const existing = voyages.get(voyage.id);
    if (!existing)
      return { voyage, action: "create", changes: [], removedDayIds: [] };
    const changes: string[] = [];
    voyageFields.forEach(([field, label]) => {
      if (comparable(existing[field]) !== comparable(voyage[field]))
        changes.push(label);
    });
    const existingDays = daysByVoyage.get(voyage.id) ?? new Map();
    const importedDayIds = new Set(voyage.days.map((day) => day.id));
    voyage.days.forEach((day) => {
      const current = existingDays.get(day.id);
      if (!current) {
        changes.push(`${day.calendarDate}: day added`);
        return;
      }
      dayFields.forEach(([field, label]) => {
        if (comparable(current[field]) !== comparable(day[field]))
          changes.push(`${day.calendarDate}: ${label}`);
      });
    });
    const removedDayIds = [...existingDays]
      .filter(
        ([id, day]) =>
          day.source === "itinerary_excel" && !importedDayIds.has(id),
      )
      .map(([id, day]) => {
        changes.push(`${String(day.calendarDate)}: day removed`);
        return id;
      });
    return {
      voyage,
      action: !changes.length
        ? "unchanged"
        : voyagesWithActivities.has(voyage.id)
          ? "protected"
          : "update",
      changes,
      removedDayIds,
    };
  });
}

function summary(parsed: ItineraryImport, decisions: ImportDecision[]) {
  const yachtCounts = new Map<string, number>();
  parsed.voyages.forEach((voyage) =>
    yachtCounts.set(
      voyage.yachtId,
      (yachtCounts.get(voyage.yachtId) ?? 0) + 1,
    ),
  );
  return {
    sheetName: parsed.sheetName,
    sourceRows: parsed.sourceRows,
    voyages: parsed.voyages.length,
    newVoyages: decisions.filter((item) => item.action === "create").length,
    updatedVoyages: decisions.filter((item) => item.action === "update").length,
    unchangedVoyages: decisions.filter((item) => item.action === "unchanged")
      .length,
    protectedVoyages: decisions.filter((item) => item.action === "protected")
      .length,
    conflicts: decisions
      .filter((item) => item.action === "protected")
      .map((item) => ({
        voyageId: item.voyage.id,
        voyageNumber: item.voyage.voyageNumber,
        yachtId: item.voyage.yachtId,
        name: item.voyage.name,
        changes: item.changes,
      })),
    days: parsed.portDays + parsed.seaDays,
    portDays: parsed.portDays,
    seaDays: parsed.seaDays,
    dateFrom: parsed.dateFrom,
    dateTo: parsed.dateTo,
    yachts: [...yachtCounts].map(([id, voyages]) => ({ id, voyages })),
    warnings: parsed.warnings,
  };
}

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session)
    return NextResponse.json(
      { error: "Your session has expired." },
      { status: 401 },
    );
  if (session.role !== "fleet_admin")
    return NextResponse.json(
      { error: "Only fleet administrators can import itineraries." },
      { status: 403 },
    );

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File))
    return NextResponse.json(
      { error: "Choose an Excel workbook to import." },
      { status: 400 },
    );
  if (!/\.xlsx$/i.test(file.name))
    return NextResponse.json(
      { error: "The itinerary must be an .xlsx Excel workbook." },
      { status: 400 },
    );
  if (file.size > 15 * 1024 * 1024)
    return NextResponse.json(
      { error: "The workbook must be smaller than 15 MB." },
      { status: 413 },
    );

  try {
    const [yachtSnapshot, voyageSnapshot, daySnapshot, eventSnapshot] = await Promise.all([
      adminDb.collection("yachts").get(),
      adminDb.collection("voyages").get(),
      adminDb.collection("voyageDays").get(),
      adminDb.collection("events").select("voyageId").get(),
    ]);
    const yachts = yachtSnapshot.docs.map((document) => ({
      id: document.id,
      name: String(document.data().name ?? document.id),
    }));
    const parsed = await parseItineraryWorkbook(
      Buffer.from(await file.arrayBuffer()),
      yachts,
    );
    const existingVoyages = new Map(
      voyageSnapshot.docs.map((document) => [document.id, document.data()]),
    );
    const daysByVoyage = new Map<
      string,
      Map<string, FirebaseFirestore.DocumentData>
    >();
    daySnapshot.docs.forEach((document) => {
      const voyageId = String(document.data().voyageId);
      const days = daysByVoyage.get(voyageId) ?? new Map();
      days.set(document.id, document.data());
      daysByVoyage.set(voyageId, days);
    });
    const voyagesWithActivities = new Set(
      eventSnapshot.docs.map((document) => String(document.data().voyageId)),
    );
    const decisions = analyzeImport(
      parsed,
      existingVoyages,
      daysByVoyage,
      voyagesWithActivities,
    );
    const result = summary(parsed, decisions);
    if (new URL(request.url).searchParams.get("mode") === "preview")
      return NextResponse.json({ preview: result });

    const writer = adminDb.bulkWriter();
    writer.onWriteError((error) => error.failedAttempts < 3);
    const timestamp = FieldValue.serverTimestamp();
    for (const decision of decisions) {
      if (decision.action === "unchanged" || decision.action === "protected")
        continue;
      const voyage = decision.voyage;
      const isExisting = decision.action === "update";
      writer.set(
        adminDb.collection("voyages").doc(voyage.id),
        {
          yachtId: voyage.yachtId,
          voyageNumber: voyage.voyageNumber,
          name: voyage.name,
          originPort: voyage.originPort,
          destinationPort: voyage.destinationPort,
          departureAt: voyage.departureAt,
          arrivalAt: voyage.arrivalAt,
          startDate: voyage.startDate,
          endDate: voyage.endDate,
          dayCount: voyage.days.length,
          itineraryStatus: "complete",
          itinerarySource: "excel_import",
          sourceSheet: parsed.sheetName,
          importedBy: session.uid,
          importedAt: timestamp,
          updatedBy: session.uid,
          updatedAt: timestamp,
          ...(isExisting
            ? {}
            : {
                status: "planned",
                programmeStatus: "draft",
                createdBy: session.uid,
                createdAt: timestamp,
              }),
        },
        { merge: true },
      );
      for (const day of voyage.days) {
        const existingDay = daysByVoyage.get(voyage.id)?.has(day.id) === true;
        writer.set(
          adminDb.collection("voyageDays").doc(day.id),
          {
            ...day,
            ...(existingDay ? {} : { timezoneOffset: 0 }),
            importedBy: session.uid,
            importedAt: timestamp,
            updatedBy: session.uid,
            updatedAt: timestamp,
            ...(existingDay ? {} : { createdBy: session.uid }),
          },
          { merge: true },
        );
      }
      decision.removedDayIds.forEach((dayId) =>
        writer.delete(adminDb.collection("voyageDays").doc(dayId)),
      );
    }
    await writer.close();
    await adminDb.collection("auditRecords").add({
      actorType: "admin",
      actorId: session.uid,
      entityType: "fleetItinerary",
      entityId: `excel_${Date.now()}`,
      action: "itinerary.imported",
      newValues: {
        fileName: file.name,
        ...result,
        conflicts: result.conflicts.map((conflict) => ({
          voyageId: conflict.voyageId,
          voyageNumber: conflict.voyageNumber,
          changeCount: conflict.changes.length,
        })),
      },
      timestamp: FieldValue.serverTimestamp(),
    });
    return NextResponse.json({ imported: result });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "The itinerary workbook could not be imported.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
