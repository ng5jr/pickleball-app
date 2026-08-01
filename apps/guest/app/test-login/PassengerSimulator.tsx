"use client";
import { FormEvent, useState } from "react";
import ArrowIcon from "../../components/ArrowIcon";

export default function PassengerSimulator({
  passengers,
  voyages,
}: {
  passengers: {
    shorePaxId: string;
    name: string;
    cabinNo: string;
    bookingNo: string;
  }[];
  voyages: { id: string; name: string; number: string; yacht: string }[];
}) {
  const [error, setError] = useState(""),
    [loading, setLoading] = useState(false);
  async function enter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const response = await fetch("/api/session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        Object.fromEntries(new FormData(event.currentTarget)),
      ),
    });
    const result = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(result.error ?? "Unable to start test session.");
      setLoading(false);
      return;
    }
    window.location.assign("/");
  }
  return (
    <main className="simulator">
      <div className="simBrand">
        <img
          src="/brand/rcyc-primary.png"
          alt="The Ritz-Carlton Yacht Collection"
        />
      </div>
      <section>
        <p className="eyebrow">Passenger simulator</p>
        <h1>
          Step <i>aboard.</i>
        </h1>
        <span>
          This development screen replaces the mobile app passenger injection
          for end-to-end testing.
        </span>
        <form onSubmit={enter}>
          <label>
            Published voyage
            <select name="voyageId" required defaultValue="">
              <option value="" disabled>
                Select a voyage
              </option>
              {voyages.map((voyage) => (
                <option key={voyage.id} value={voyage.id}>
                  {voyage.yacht} · {voyage.number} · {voyage.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Test passenger
            <select name="shorePaxId" required defaultValue="">
              <option value="" disabled>
                Select a passenger
              </option>
              {passengers.map((passenger) => (
                <option key={passenger.shorePaxId} value={passenger.shorePaxId}>
                  {passenger.name} · Suite {passenger.cabinNo}
                </option>
              ))}
            </select>
          </label>
          {!voyages.length && (
            <div className="simNotice">
              Publish a scheduler in the admin app before starting a guest
              session.
            </div>
          )}
          {error && <div className="simError">{error}</div>}
          <button disabled={loading || !voyages.length}>
            {loading ? (
              "Opening…"
            ) : (
              <>
                Enter guest app <ArrowIcon size={16} />
              </>
            )}
          </button>
        </form>
      </section>
      <small>Testing only · No real passenger data</small>
    </main>
  );
}
