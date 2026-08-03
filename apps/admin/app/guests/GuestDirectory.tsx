"use client";
import { rankForDurp } from "@rcyc/domain";
import { useMemo, useState } from "react";
import styles from "../operations.module.css";

type Guest = {
  shorePaxId: string;
  name: string;
  cabinNo: string;
  yachtId: string;
  voyageId: string;
  durpRating: number;
  durpRatedMatches: number;
  durpReliability: number;
  wins: number;
  losses: number;
  registrations: number;
};

export default function GuestDirectory({ guests }: { guests: Guest[] }) {
  const [query, setQuery] = useState("");
  const visible = useMemo(
    () => guests.filter((guest) =>
      `${guest.name} ${guest.cabinNo} ${guest.shorePaxId}`
        .toLowerCase()
        .includes(query.toLowerCase()),
    ),
    [guests, query],
  );

  return (
    <>
      <section className={styles.hero}>
        <div><p>Passenger operations</p><h1>Guests</h1><span>Registration, attendance and RCYC DURP profiles.</span></div>
        <strong>{guests.length}<small>ACTIVE PROFILES</small></strong>
      </section>
      <section className={styles.toolbar}>
        <label>Search guests<input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, suite or passenger ID" /></label>
      </section>
      <div className={styles.guestHead}><span>GUEST</span><span>SUITE</span><span>RCYC DURP</span><span>RECORD</span><span>ACTIVE</span></div>
      <section className={styles.directory}>
        {visible.length ? visible.map((guest) => (
          <article key={guest.shorePaxId}>
            <div><strong>{guest.name}</strong><small>{guest.shorePaxId}</small></div>
            <span>{guest.cabinNo}</span>
            <b>{guest.durpRatedMatches ? `${guest.durpRating.toFixed(3)} · ${rankForDurp(guest.durpRating)}` : "NR · Provisional"}</b>
            <span>{guest.wins}W – {guest.losses}L</span>
            <span>{guest.registrations}</span>
          </article>
        )) : <div className={styles.empty}>No guest profiles match this search.</div>}
      </section>
    </>
  );
}
