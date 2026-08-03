import { requireGuestSession } from "../../lib/guest-session";
import { getPublicPlayerMatches } from "../../lib/player-profile";
import GuestFrame from "../../components/GuestFrame";
import PlayerMatchHistory from "../../components/PlayerMatchHistory";

export default async function MatchesPage() {
  const session = await requireGuestSession(),
    completedMatches = await getPublicPlayerMatches(session.shorePaxId);
  return (
    <GuestFrame active="matches" name={session.name}>
      <section className="pageIntro compact">
        <p className="eyebrow">Competitive play</p>
        <h1>
          My <i>matches.</i>
        </h1>
        <span>Showing the newest results first. RCYC DURP movement is shown per match.</span>
      </section>

      <section className="leaderHistory">
        {/* <header>
          <p className="eyebrow">Results</p>
          <h2>Latest competitive results.</h2>
          <span>Showing the newest results first. RCYC DURP movement is shown per match.</span>
        </header> */}
        <PlayerMatchHistory
          playerId={session.shorePaxId}
          initialMatches={completedMatches.slice(0, 10)}
          total={completedMatches.length}
        />
      </section>
    </GuestFrame>
  );
}
