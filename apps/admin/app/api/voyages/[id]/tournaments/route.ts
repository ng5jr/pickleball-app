import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { adminDb } from "../../../../../lib/firebase-admin";
import { getAdminSession } from "../../../../../lib/session";
import {
  eventSlot,
  slotsOverlap,
  tournamentSlots,
} from "../../../../../lib/court-schedule";
import { isWithinActivityWindow } from "../../../../../lib/activity-times";
import {
  eliminationStages,
  endTimeForMatches,
} from "../../../../../lib/tournament-schedule";

const timePattern = /^([01]\d|2[0-3]):(00|15|30|45)$/;

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getAdminSession();
  if (!session)
    return NextResponse.json({ error: "Session expired." }, { status: 401 });
  const { id } = await context.params;
  const voyage = await adminDb.collection("voyages").doc(id).get();
  if (!voyage.exists)
    return NextResponse.json({ error: "Voyage not found." }, { status: 404 });
  const yachtId = String(voyage.data()?.yachtId);
  if (!session.yachtIds.includes(yachtId))
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const description =
    typeof body?.description === "string" ? body.description.trim() : "";
  const activityType =
    body?.activityType === "competitive_singles"
      ? "competitive_singles"
      : "competitive_doubles";
  const capacity = Number(body?.capacity);
  const submitted = Array.isArray(body?.sessions) ? body.sessions : [];
  if (
    !name ||
    !description ||
    description.length > 280 ||
    !Number.isInteger(capacity) ||
    capacity < (activityType === "competitive_singles" ? 4 : 8) ||
    capacity > 64
  )
    return NextResponse.json(
      { error: "Enter a name, guest description, and valid player capacity." },
      { status: 400 },
    );
  if (activityType === "competitive_doubles" && capacity % 2)
    return NextResponse.json(
      { error: "Doubles capacity must be an even number." },
      { status: 400 },
    );
  if (!submitted.length)
    return NextResponse.json(
      { error: "Add at least one tournament session." },
      { status: 400 },
    );
  const dayDocs = await adminDb
    .collection("voyageDays")
    .where("voyageId", "==", id)
    .get();
  const days = new Map(dayDocs.docs.map((doc) => [doc.id, doc.data()]));
  const teamCount =
    activityType === "competitive_singles" ? capacity : capacity / 2;
  const stages = eliminationStages(teamCount),
    stageMap = new Map(stages.map((stage) => [stage.id, stage]));
  const invalidSession = submitted.some((value) => {
    const item = value as Record<string, unknown>;
    const startTime = String(item.startTime ?? ""),
      endTime = String(item.endTime ?? "");
    const day = days.get(String(item.voyageDayId ?? ""));
    const stage = stageMap.get(String(item.stageId ?? "")),
      matchCount = Number(item.matchCount);
    return (
      !day ||
      !stage ||
      !Number.isInteger(matchCount) ||
      matchCount < 1 ||
      matchCount > stage.matches ||
      !timePattern.test(startTime) ||
      !timePattern.test(endTime) ||
      endTime !== endTimeForMatches(startTime, matchCount) ||
      !isWithinActivityWindow(
        {
          dayType: day.dayType === "port" ? "port" : "sea",
          arrivalTime: day.arrivalTime ? String(day.arrivalTime) : null,
          departureTime: day.departureTime ? String(day.departureTime) : null,
        },
        startTime,
        endTime,
      )
    );
  });
  if (invalidSession)
    return NextResponse.json(
      {
        error:
          "Every session needs a valid stage, match count, and enough time within its voyage day.",
      },
      { status: 400 },
    );
  const allocationInvalid = stages.some(
    (stage) =>
      submitted.reduce((total, value) => {
        const item = value as Record<string, unknown>;
        return (
          total + (item.stageId === stage.id ? Number(item.matchCount) : 0)
        );
      }, 0) !== stage.matches,
  );
  if (allocationInvalid)
    return NextResponse.json(
      { error: "Allocate every match in each elimination stage exactly once." },
      { status: 400 },
    );
  const sessions = submitted
    .map((value, index) => {
      const item = value as Record<string, unknown>;
      const voyageDayId = String(item.voyageDayId ?? ""),
        day = days.get(voyageDayId);
      const startTime = String(item.startTime ?? ""),
        endTime = String(item.endTime ?? "");
      const stageId = String(item.stageId),
        stage = stageMap.get(stageId),
        matchCount = Number(item.matchCount);
      if (!day) throw new Error("Invalid tournament session.");
      return {
        id: `${Date.now()}_${index + 1}`,
        voyageDayId,
        calendarDate: String(day.calendarDate),
        startTime,
        endTime,
        location:
          String(item.location ?? "The Bowl Club").trim() || "The Bowl Club",
        stageId,
        matchCount,
        label: stage?.label ?? `Session ${index + 1}`,
        sequence: index + 1,
      };
    })
    .sort((a, b) =>
      `${a.calendarDate}${a.startTime}`.localeCompare(
        `${b.calendarDate}${b.startTime}`,
      ),
    );
  if (
    sessions.some(
      (item, index) =>
        index > 0 &&
        stages.findIndex((stage) => stage.id === item.stageId) <
          stages.findIndex(
            (stage) => stage.id === sessions[index - 1]!.stageId,
          ),
    )
  )
    return NextResponse.json(
      { error: "Tournament stages must be scheduled in bracket order." },
      { status: 400 },
    );
  for (let index = 1; index < sessions.length; index++) {
    const previous = sessions[index - 1]!,
      current = sessions[index]!;
    if (
      previous.calendarDate === current.calendarDate &&
      current.startTime < previous.endTime
    )
      return NextResponse.json(
        { error: "Tournament sessions cannot overlap." },
        { status: 409 },
      );
  }
  const ref = adminDb.collection("tournaments").doc();
  const record = {
    voyageId: id,
    yachtId,
    name,
    description,
    activityType,
    teamSize: activityType === "competitive_singles" ? 1 : 2,
    format: "single_elimination",
    capacity,
    registered: 0,
    waitlisted: 0,
    estimatedMatchMinutes: 20,
    courtCount: 1,
    seedingMethod: body?.seedingMethod === "random" ? "random" : "rating",
    status: "draft",
    sessions,
    createdBy: session.uid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };
  try {
    await adminDb.runTransaction(async (transaction) => {
      const [events, existingTournaments] = await Promise.all([
        transaction.get(
          adminDb.collection("events").where("voyageId", "==", id),
        ),
        transaction.get(
          adminDb.collection("tournaments").where("voyageId", "==", id),
        ),
      ]);
      const occupied = [
        ...events.docs
          .filter((doc) => doc.data().status !== "cancelled")
          .map((doc) => eventSlot(doc.data())),
        ...existingTournaments.docs
          .filter((doc) => doc.data().status !== "cancelled")
          .flatMap((doc) => tournamentSlots(doc.data())),
      ];
      if (
        sessions.some((slot) =>
          occupied.some((existing) => slotsOverlap(slot, existing)),
        )
      )
        throw new Error("COURT_CONFLICT");
      transaction.create(ref, record);
    });
  } catch (error) {
    if (error instanceof Error && error.message === "COURT_CONFLICT")
      return NextResponse.json(
        {
          error:
            "A tournament session overlaps an activity or another tournament session on that voyage day.",
        },
        { status: 409 },
      );
    throw error;
  }
  return NextResponse.json({ id: ref.id }, { status: 201 });
}
