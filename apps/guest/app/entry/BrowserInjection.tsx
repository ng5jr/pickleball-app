"use client";

import { FormEvent, useEffect, useState } from "react";
import ArrowIcon from "../../components/ArrowIcon";

const example = `{
  "userFirstName": "Geronimo",
  "userLastName": "Nahuel",
  "userPassenger": {
    "shorePaxId": "REAL-TEST-001",
    "name": "Geronimo Nahuel",
    "bookingNo": "BOOKING-001",
    "cabinNo": "601",
    "language": "en",
    "email": "geronimo@example.com"
  },
  "coPassengers": []
}`;

export default function BrowserInjection({
  voyages,
}: {
  voyages: { id: string; label: string }[];
}) {
  const [json, setJson] = useState(example),
    [voyageId, setVoyageId] = useState(voyages[0]?.id ?? ""),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false);

  async function inject(context: unknown, selectedVoyage = voyageId) {
    setLoading(true);
    setError("");
    const response = await fetch("/api/injected-session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ voyageId: selectedVoyage, context }),
    });
    const result = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(result.error ?? "Unable to inject passenger context.");
      setLoading(false);
      return;
    }
    window.location.assign("/");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await inject(JSON.parse(json));
    } catch {
      setError("The passenger JSON is not valid.");
    }
  }

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.data?.type !== "RCYC_PASSENGER_CONTEXT") return;
      void inject(event.data.context, event.data.voyageId || voyageId);
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [voyageId]);

  return (
    <main className="injectionPage">
      <header>
        <img
          src="/brand/rcyc-primary.png"
          alt="The Ritz-Carlton Yacht Collection"
        />
        <span>Browser passenger injection</span>
      </header>
      <section>
        <div className="injectionIntro">
          <p className="eyebrow">Testing entry point</p>
          <h1>
            Inject a <i>passenger.</i>
          </h1>
          <span>
            Paste the same PassengerContextProps JSON the mobile WebView will
            provide.
          </span>
        </div>
        <form onSubmit={submit}>
          <label>
            Published voyage
            <select
              value={voyageId}
              onChange={(event) => setVoyageId(event.target.value)}
              required
            >
              {voyages.length ? (
                voyages.map((voyage) => (
                  <option key={voyage.id} value={voyage.id}>
                    {voyage.label}
                  </option>
                ))
              ) : (
                <option value="">No published voyages</option>
              )}
            </select>
          </label>
          <label>
            Passenger JSON
            <textarea
              value={json}
              onChange={(event) => setJson(event.target.value)}
              spellCheck={false}
            />
          </label>
          {error && (
            <div className="simError" role="alert">
              {error}
            </div>
          )}
          <button disabled={loading || !voyageId}>
            {loading ? (
              "Injecting…"
            ) : (
              <>
                Inject passenger <ArrowIcon size={16} />
              </>
            )}
          </button>
        </form>
      </section>
    </main>
  );
}
