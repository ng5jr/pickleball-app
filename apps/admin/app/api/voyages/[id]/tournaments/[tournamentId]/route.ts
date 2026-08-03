import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { adminDb } from "../../../../../../lib/firebase-admin";
import { getAdminSession } from "../../../../../../lib/session";
import {
  eventSlot,
  slotsOverlap,
  tournamentSlots,
} from "../../../../../../lib/court-schedule";
import { isWithinActivityWindow } from "../../../../../../lib/activity-times";
import {
  eliminationStages,
  endTimeForMatches,
} from "../../../../../../lib/tournament-schedule";

async function authorized(id: string, tournamentId: string) {
  const session = await getAdminSession();
  const tournament = await adminDb
    .collection("tournaments")
    .doc(tournamentId)
    .get();
  return {
    session,
    tournament,
    ok: Boolean(
      session &&
        tournament.exists &&
        tournament.data()?.voyageId === id &&
        session.yachtIds.includes(String(tournament.data()?.yachtId)),
    ),
  };
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; tournamentId: string }> },
) {
  const { id, tournamentId } = await context.params,
    auth = await authorized(id, tournamentId);
  if (!auth.ok || !auth.session)
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  const actorId = auth.session.uid;
  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  const current = String(auth.tournament.data()?.status);
  if (body?.action === "publish") {
    if (current !== "draft")
      return NextResponse.json(
        { error: "Only draft tournaments can be published." },
        { status: 409 },
      );
    await auth.tournament.ref.update({
      status: "published",
      publishedAt: FieldValue.serverTimestamp(),
      updatedBy: auth.session.uid,
      updatedAt: FieldValue.serverTimestamp(),
    });
  } else if (body?.action === "close_registration") {
    if (current !== "published")
      return NextResponse.json(
        { error: "Registration is not open." },
        { status: 409 },
      );
    const registrations = await adminDb
      .collection("tournamentRegistrations")
      .where("tournamentId", "==", tournamentId)
      .get();
    const registeredPlayers = registrations.docs.filter(
      (document) => document.data().status === "registered",
    ).length;
    const teamSize = Number(auth.tournament.data()?.teamSize ?? 2);
    if (registeredPlayers < teamSize * 2 || registeredPlayers % teamSize !== 0)
      return NextResponse.json(
        {
          error: `Registration needs at least ${teamSize * 2} players and must contain complete ${teamSize === 2 ? "two-player teams" : "entries"} before it can close.`,
        },
        { status: 409 },
      );
    await auth.tournament.ref.update({
      status: "registration_closed",
      registrationClosedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  } else if (body?.action === "reopen_registration") {
    if (current !== "registration_closed")
      return NextResponse.json(
        { error: "Registration can no longer be reopened." },
        { status: 409 },
      );
    await auth.tournament.ref.update({
      status: "published",
      registrationClosedAt: null,
      updatedBy: auth.session.uid,
      updatedAt: FieldValue.serverTimestamp(),
    });
  } else if (body && !body.action && ["draft", "published"].includes(current)) {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const description =
      typeof body.description === "string" ? body.description.trim() : "";
    const activityType =
      body.activityType === "competitive_singles"
        ? "competitive_singles"
        : "competitive_doubles";
    const capacity = Number(body.capacity),
      submitted = Array.isArray(body.sessions) ? body.sessions : [];
    if (
      !name ||
      !description ||
      description.length > 280 ||
      !Number.isInteger(capacity) ||
      capacity < (activityType === "competitive_singles" ? 4 : 8) ||
      capacity > 64 ||
      (activityType === "competitive_doubles" && capacity % 2) ||
      !submitted.length
    )
      return NextResponse.json(
        {
          error:
            "Enter valid tournament details, a guest description, and at least one session.",
        },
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
    const sessions: Array<Record<string, unknown>> = [];
    for (let index = 0; index < submitted.length; index++) {
      const item = submitted[index] as Record<string, unknown>,
        voyageDayId = String(item.voyageDayId ?? ""),
        day = days.get(voyageDayId),
        startTime = String(item.startTime ?? ""),
        endTime = String(item.endTime ?? "");
      const stageId = String(item.stageId ?? ""),
        stage = stageMap.get(stageId),
        matchCount = Number(item.matchCount);
      if (
        !day ||
        !stage ||
        !Number.isInteger(matchCount) ||
        matchCount < 1 ||
        matchCount > stage.matches ||
        !/^([01]\d|2[0-3]):(00|15|30|45)$/.test(startTime) ||
        !/^([01]\d|2[0-3]):(00|15|30|45)$/.test(endTime) ||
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
      )
        return NextResponse.json(
          {
            error:
              "Every session must be within its voyage day's arrival and departure window.",
          },
          { status: 400 },
        );
      sessions.push({
        id: String(item.id ?? `${Date.now()}_${index + 1}`),
        voyageDayId,
        calendarDate: String(day.calendarDate),
        startTime,
        endTime,
        stageId,
        matchCount,
        location:
          String(item.location ?? "The Bowl Club").trim() || "The Bowl Club",
        label: stage.label,
        sequence: index + 1,
      });
    }
    if (
      stages.some(
        (stage) =>
          sessions.reduce(
            (total, item) =>
              total + (item.stageId === stage.id ? Number(item.matchCount) : 0),
            0,
          ) !== stage.matches,
      )
    )
      return NextResponse.json(
        {
          error: "Allocate every match in each elimination stage exactly once.",
        },
        { status: 400 },
      );
    sessions.sort((a, b) =>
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
        currentSession = sessions[index]!;
      if (
        previous.calendarDate === currentSession.calendarDate &&
        String(currentSession.startTime) < String(previous.endTime)
      )
        return NextResponse.json(
          { error: "Tournament sessions cannot overlap each other." },
          { status: 409 },
        );
    }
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
            .filter(
              (doc) =>
                doc.id !== tournamentId && doc.data().status !== "cancelled",
            )
            .flatMap((doc) => tournamentSlots(doc.data())),
        ];
        if (
          sessions.some((slot) =>
            occupied.some((existing) =>
              slotsOverlap(
                slot as {
                  voyageDayId: string;
                  startTime: string;
                  endTime: string;
                },
                existing,
              ),
            ),
          )
        )
          throw new Error("COURT_CONFLICT");
        transaction.update(auth.tournament.ref, {
          name,
          description,
          activityType,
          teamSize: activityType === "competitive_singles" ? 1 : 2,
          capacity,
          seedingMethod: body.seedingMethod === "random" ? "random" : "rating",
          sessions,
          estimatedMatchMinutes: 20,
          courtCount: 1,
          updatedBy: actorId,
          updatedAt: FieldValue.serverTimestamp(),
        });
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
  } else
    return NextResponse.json(
      {
        error:
          current === "draft" || current === "published"
            ? "Invalid action."
            : "The tournament setup is locked after registration closes.",
      },
      { status: 409 },
    );
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; tournamentId: string }> },
) {
  const { id, tournamentId } = await context.params,
    auth = await authorized(id, tournamentId);
  if (!auth.ok)
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  if (auth.tournament.data()?.status !== "draft")
    return NextResponse.json(
      { error: "Only draft tournaments can be deleted." },
      { status: 409 },
    );
  await auth.tournament.ref.delete();
  return NextResponse.json({ ok: true });
}
