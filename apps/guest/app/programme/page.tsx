import { requireGuestSession } from "../../lib/guest-session";
import { getGuestAppData } from "../../lib/guest-data";
import GuestFrame from "../../components/GuestFrame";
import ProgrammeList from "../../components/ProgrammeList";
import { redirect } from "next/navigation";
export default async function ProgrammePage() {
  const session = await requireGuestSession(),
    data = await getGuestAppData(session);
  if (!data) redirect("/test-login");
  return (
    <GuestFrame active="programme" name={session.name}>
      <section className="pageIntro">
        <p className="eyebrow">
          {data.yacht.name} · Voyage {data.voyage.number}
        </p>
        <h1>
          Pickleball
          <br />
          <i>scheduler.</i>
        </h1>
        <span>Reserve open play or enter ranked competitive doubles.</span>
      </section>
      <ProgrammeList
        events={data.events.filter((event) => event.status !== "cancelled")}
        days={data.days}
      />
    </GuestFrame>
  );
}
