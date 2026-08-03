"use client";

import { startNavigation } from "@rcyc/design-system/navigation-loading";
import { FormEvent, useState } from "react";
import ArrowIcon from "../../components/ArrowIcon";

export default function BrowserInjection({
  voyages,
}: {
  voyages: { number: string; label: string }[];
}) {
  const [error, setError] = useState(""),
    [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const payload = Object.fromEntries(new FormData(event.currentTarget));
    const response = await fetch("/api/injected-session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(result.error ?? "Unable to create this guest session.");
      setLoading(false);
      return;
    }
    startNavigation("Preparing your voyage…");
    window.location.assign("/");
  }

  return (
    <main className="injectionPage">
      <header>
        <img src="/brand/rcyc-primary.png" alt="The Ritz-Carlton Yacht Collection" />
        <span>Guest entry</span>
      </header>
      <section>
        <div className="injectionIntro">
          <p className="eyebrow">Passenger access</p>
          <h1>Step <i>aboard.</i></h1>
          <span>Enter the passenger identity and voyage number to open the guest experience.</span>
        </div>
        <form onSubmit={submit}>
          <div className="entryNameFields">
            <label>First name<input name="firstName" autoComplete="given-name" required /></label>
            <label>Surname<input name="lastName" autoComplete="family-name" required /></label>
          </div>
          <label>
            Shore Pax ID
            <input name="shorePaxId" autoComplete="off" placeholder="e.g. REAL-TEST-001" required />
          </label>
          <label>
            Voyage number
            <input name="voyageNumber" list="available-voyage-numbers" inputMode="numeric" placeholder="e.g. 11260730" required />
            <datalist id="available-voyage-numbers">
              {voyages.map((voyage) => <option key={voyage.number} value={voyage.number}>{voyage.label}</option>)}
            </datalist>
            <small>Only current and future imported voyages are available.</small>
          </label>
          {error && <div className="simError" role="alert">{error}</div>}
          <button disabled={loading || !voyages.length}>
            {loading ? "Opening…" : <>Enter guest app <ArrowIcon size={16} /></>}
          </button>
        </form>
      </section>
    </main>
  );
}
