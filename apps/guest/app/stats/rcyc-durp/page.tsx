import ArrowIcon from "../../../components/ArrowIcon";
import GuestFrame from "../../../components/GuestFrame";
import { requireGuestSession } from "../../../lib/guest-session";

export default async function RcycDurpExplainerPage() {
  const session = await requireGuestSession();

  return (
    <GuestFrame active="stats" name={session.name}>
      <section className="statsExplainerHero">
        <a href="/stats"><ArrowIcon direction="back" size={14} /> My Stats</a>        <h1>RCYC DUPR</h1>
      </section>

      <section className="durpExplainer" aria-labelledby="durp-explainer-title">
        <p className="eyebrow">How it works</p>
        <h2 id="durp-explainer-title">Every played match tells a little more.</h2>
        <p className="durpLead">
          RCYC DUPR is our onboard adaptation of the rating method players know.
          It estimates your current level on a 2.000–8.000 scale and is a skill
          measure—not a points reward or tournament standing.
        </p>
        <ol>
          <li><b>01</b><div><strong>We set an expectation</strong><span>Your rating and the opposing team’s rating establish the expected share of points.</span></div></li>
          <li><b>02</b><div><strong>The score matters</strong><span>Your actual share of points is compared with that expectation. A close 11–9 result is different from 11–2.</span></div></li>
          <li><b>03</b><div><strong>It updates match by match</strong><span>Each completed tournament game is processed immediately. No-shows, byes and walkovers never affect RCYC DUPR.</span></div></li>
          <li><b>04</b><div><strong>It calibrates for life onboard</strong><span>Your first three results can move the rating quickly. Matches four through eight refine it at a moderate pace; from match nine onward, changes become more stable.</span></div></li>
        </ol>
        <aside>
          <strong>What reliability means</strong>
          <p>Reliability shows how much match evidence supports your rating—not how well you played. It rises quickly because voyages are short: roughly 40% after three rated matches, 57% after five and 81% after ten. Your rating and reliability carry forward when you sail again.</p>
        </aside>
      </section>
    </GuestFrame>
  );
}
