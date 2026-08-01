"use client";
import { useMemo, useState } from "react";
import { rankForElo } from "@rcyc/domain";
import styles from "../operations.module.css";
type Guest = {
  shorePaxId: string;
  name: string;
  cabinNo: string;
  yachtId: string;
  voyageId: string;
  elo: number;
  wins: number;
  losses: number;
  registrations: number;
};
export default function GuestDirectory({ guests }: { guests: Guest[] }) {
  const [query, setQuery] = useState("");
  const visible = useMemo(
    () =>
      guests.filter((g) =>
        `${g.name} ${g.cabinNo} ${g.shorePaxId}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [guests, query],
  );
  return (
    <>
      <section className={styles.hero}>
        <div>
          <p>Passenger operations</p>
          <h1>Guests</h1>
          <span>Registration, attendance and competitive profiles.</span>
        </div>
        <strong>
          {guests.length}
          <small>ACTIVE PROFILES</small>
        </strong>
      </section>
      <section className={styles.toolbar}>
        <label>
          Search guests
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name, suite or passenger ID"
          />
        </label>
      </section>
      <div className={styles.guestHead}>
        <span>GUEST</span>
        <span>SUITE</span>
        <span>RANK</span>
        <span>RECORD</span>
        <span>ACTIVE</span>
      </div>
      <section className={styles.directory}>
        {visible.length ? (
          visible.map((g) => (
            <article key={g.shorePaxId}>
              <div>
                <strong>{g.name}</strong>
                <small>{g.shorePaxId}</small>
              </div>
              <span>{g.cabinNo}</span>
              <b>
                {rankForElo(g.elo)} · {g.elo}
              </b>
              <span>
                {g.wins}W – {g.losses}L
              </span>
              <span>{g.registrations}</span>
            </article>
          ))
        ) : (
          <div className={styles.empty}>
            No guest profiles match this search.
          </div>
        )}
      </section>
    </>
  );
}
