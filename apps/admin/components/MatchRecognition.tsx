"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { MERIT_DEFINITIONS } from "@rcyc/domain";
import Button from "./Button";
import styles from "./MatchRecognition.module.css";

type Match = {
  id: string;
  round: number;
  slot: number;
  teamA: string[];
  teamB: string[];
  status: string;
  completionType?: string;
};

type Award = {
  meritId: string;
  playerId: string;
  matchId: string;
};

type Feedback = {
  key: string;
  error?: boolean;
  text: string;
};

const merits = MERIT_DEFINITIONS.filter(
  (merit) => merit.awardType === "manual",
);

export default function MatchRecognition({
  matches,
  names,
  awards = [],
}: {
  matches: Match[];
  names: Record<string, string>;
  awards?: Award[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const completed = matches.filter(
    (match) =>
      match.status === "completed" && match.completionType !== "walkover",
  );

  if (!completed.length) return null;

  async function awardSelected(
    event: FormEvent<HTMLFormElement>,
    matchId: string,
    playerId: string,
  ) {
    event.preventDefault();
    const form = event.currentTarget;
    const meritIds = new FormData(form).getAll("meritIds").map(String);
    const key = `${matchId}-${playerId}`;

    if (!meritIds.length) {
      setFeedback({ key, error: true, text: "Select at least one merit." });
      return;
    }

    setBusy(key);
    setFeedback(null);

    for (const meritId of meritIds) {
      const response = await fetch(`/api/matches/${matchId}/merits`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerId, meritId }),
      });
      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        setBusy("");
        setFeedback({
          key,
          error: true,
          text: result.error ?? "The selected merits could not be awarded.",
        });
        router.refresh();
        return;
      }
    }

    form.reset();
    setBusy("");
    setFeedback({
      key,
      text: `${meritIds.length} merit${meritIds.length === 1 ? "" : "s"} awarded.`,
    });
    router.refresh();
  }

  return (
    <section className={styles.section}>
      <div className={styles.header}>
        <span>POST-MATCH RECOGNITION</span>
        <h2>Recognize standout players</h2>
        <p>
          Select every merit earned by each player, then award them together.
          Merits accumulate across future matches.
        </p>
      </div>

      <div className={styles.matches}>
        {completed.map((match) => {
          const players = [...match.teamA, ...match.teamB];
          const matchAwards = awards.filter(
            (item) => item.matchId === match.id,
          );

          return (
            <article className={styles.match} key={match.id}>
              <header>
                <strong>
                  {players.map((id) => names[id] ?? "Guest").join(" · ")}
                </strong>
                <span>
                  {matches.length === 1
                    ? "Competitive game"
                    : `Round ${match.round} · Match ${match.slot}`}
                </span>
              </header>

              <div className={styles.players}>
                {players.map((playerId) => {
                  const key = `${match.id}-${playerId}`;
                  const awardedIds = new Set(
                    matchAwards
                      .filter((award) => award.playerId === playerId)
                      .map((award) => award.meritId),
                  );

                  return (
                    <form
                      className={styles.player}
                      key={playerId}
                      onSubmit={(event) =>
                        awardSelected(event, match.id, playerId)
                      }
                    >
                      <div className={styles.playerHeading}>
                        <strong>{names[playerId] ?? "Guest"}</strong>
                        <span>
                          {awardedIds.size
                            ? `${awardedIds.size} awarded`
                            : "No awards yet"}
                        </span>
                      </div>

                      <fieldset className={styles.meritOptions}>
                        <legend>Select merits</legend>
                        {merits.map((merit) => {
                          const alreadyAwarded = awardedIds.has(merit.id);
                          return (
                            <label
                              className={alreadyAwarded ? styles.awarded : ""}
                              key={merit.id}
                            >
                              <input
                                type="checkbox"
                                name="meritIds"
                                value={merit.id}
                                disabled={alreadyAwarded}
                              />
                              <span>{merit.name}</span>
                              {alreadyAwarded && <small>✓</small>}
                            </label>
                          );
                        })}
                      </fieldset>

                      <Button
                        type="submit"
                        variant="secondary"
                        size="sm"
                        disabled={
                          busy === key || awardedIds.size === merits.length
                        }
                      >
                        {busy === key ? "Awarding…" : "Award selected"}
                      </Button>

                      {feedback?.key === key && (
                        <p
                          className={`${styles.feedback} ${feedback.error ? styles.error : ""}`}
                          role={feedback.error ? "alert" : "status"}
                        >
                          {feedback.text}
                        </p>
                      )}
                    </form>
                  );
                })}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
