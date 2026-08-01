import { NextResponse } from "next/server";
import { getAdminSession } from "../../../lib/session";

export async function POST() {
  const session = await getAdminSession();
  if (!session)
    return NextResponse.json(
      { error: "Your session has expired." },
      { status: 401 },
    );
  return NextResponse.json(
    {
      error:
        "Voyages are created from the fleet itinerary import. Open Voyages and upload the Excel export.",
    },
    { status: 405 },
  );
}
