import { NextResponse } from "next/server";
import { getGuestSession } from "../../../../../lib/guest-session";
import { getPublicPlayerMatches } from "../../../../../lib/player-profile";

export async function GET(
  request: Request,
  context: { params: Promise<{ playerId: string }> },
) {
  if (!(await getGuestSession()))
    return NextResponse.json({ error: "Guest session required." }, { status: 401 });
  const { playerId } = await context.params,
    offset = Math.max(
      0,
      Math.min(1000, Number(new URL(request.url).searchParams.get("offset") ?? 0)),
    ),
    matches = await getPublicPlayerMatches(playerId);
  return NextResponse.json({
    matches: matches.slice(offset, offset + 10),
    total: matches.length,
  });
}
