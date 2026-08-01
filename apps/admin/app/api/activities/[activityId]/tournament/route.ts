import { NextResponse } from "next/server";
import { adminDb } from "../../../../../lib/firebase-admin";
import { getAdminSession } from "../../../../../lib/session";
import { generateTournament } from "../../../../../lib/tournament";
export async function POST(
  request: Request,
  context: { params: Promise<{ activityId: string }> },
) {
  const session = await getAdminSession();
  if (!session)
    return NextResponse.json({ error: "Session expired." }, { status: 401 });
  const { activityId } = await context.params,
    event = await adminDb.collection("events").doc(activityId).get();
  if (!event.exists)
    return NextResponse.json({ error: "Activity not found." }, { status: 404 });
  if (!session.yachtIds.includes(String(event.data()?.yachtId)))
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  try {
    const body = (await request.json().catch(() => null)) as {
      teams?: string[][];
    } | null;
    await generateTournament(activityId, session.uid, body?.teams);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    return NextResponse.json(
      {
        error:
          code === "PLAYERS"
            ? "Check in enough guests to form at least two complete sides before continuing."
            : code === "GAME_PLAYERS"
              ? "A competitive game requires exactly the number of guests needed for two complete sides."
            : code === "TEAMS"
              ? "Every checked-in guest must be assigned once to a two-person team."
              : code === "EXISTS"
                ? "A bracket already exists for this activity."
                : "The tournament could not be generated.",
      },
      { status: 409 },
    );
  }
}
