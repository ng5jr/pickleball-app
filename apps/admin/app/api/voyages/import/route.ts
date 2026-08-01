import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { adminDb } from "../../../../lib/firebase-admin";
import {
  parseItineraryWorkbook,
  type ItineraryImport,
} from "../../../../lib/itinerary-import";
import { getAdminSession } from "../../../../lib/session";

export const runtime = "nodejs";
export const maxDuration = 120;

function summary(
  parsed: ItineraryImport,
  existingIds: Set<string>,
) {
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
    newVoyages: parsed.voyages.filter((voyage) => !existingIds.has(voyage.id))
      .length,
    updatedVoyages: parsed.voyages.filter((voyage) =>
      existingIds.has(voyage.id),
    ).length,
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
    const [yachtSnapshot, voyageSnapshot] = await Promise.all([
      adminDb.collection("yachts").get(),
      adminDb.collection("voyages").get(),
    ]);
    const yachts = yachtSnapshot.docs.map((document) => ({
      id: document.id,
      name: String(document.data().name ?? document.id),
    }));
    const parsed = await parseItineraryWorkbook(
      Buffer.from(await file.arrayBuffer()),
      yachts,
    );
    const existingIds = new Set(
      voyageSnapshot.docs.map((document) => document.id),
    );
    const result = summary(parsed, existingIds);
    if (new URL(request.url).searchParams.get("mode") === "preview")
      return NextResponse.json({ preview: result });

    const writer = adminDb.bulkWriter();
    writer.onWriteError((error) => error.failedAttempts < 3);
    const timestamp = FieldValue.serverTimestamp();
    for (const voyage of parsed.voyages) {
      const isExisting = existingIds.has(voyage.id);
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
      for (const day of voyage.days)
        writer.set(
          adminDb.collection("voyageDays").doc(day.id),
          {
            ...day,
            timezoneOffset: 0,
            importedBy: session.uid,
            importedAt: timestamp,
            updatedBy: session.uid,
            updatedAt: timestamp,
            createdBy: session.uid,
          },
          { merge: true },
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
