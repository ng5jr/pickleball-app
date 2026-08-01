"use client";

import { useEffect, useState } from "react";

type VoyageInfo = {
  isMobActive: boolean;
  shipCode: "IL" | "EV" | "LU";
  cruiseId: string;
  cruiseDay: string;
  startDate: string;
  endDate: string;
};

declare global {
  interface Window {
    init?: (passengerContext: unknown, voyageInfo: VoyageInfo) => void;
    ReactNativeWebView?: { postMessage(message: string): void };
  }
}

export default function WebViewBridge() {
  const [state, setState] = useState<"idle" | "loading" | "error">("idle"),
    [message, setMessage] = useState("");

  useEffect(() => {
    window.init = async (passengerContext, voyageInfo) => {
      setState("loading");
      setMessage("");
      try {
        const response = await fetch("/api/injected-session", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ context: passengerContext, voyageInfo }),
        });
        const result = (await response.json()) as { error?: string };
        if (!response.ok)
          throw new Error(result.error ?? "Unable to open the guest session.");
        window.ReactNativeWebView?.postMessage(
          JSON.stringify({ type: "PICKLEBALL_AUTHENTICATED" }),
        );
        window.location.assign("/");
      } catch (error) {
        const text =
          error instanceof Error ? error.message : "Unable to open the guest session.";
        setMessage(text);
        setState("error");
        window.ReactNativeWebView?.postMessage(
          JSON.stringify({ type: "PICKLEBALL_AUTHENTICATION_FAILED", error: text }),
        );
      }
    };
    window.ReactNativeWebView?.postMessage(
      JSON.stringify({ type: "PICKLEBALL_READY" }),
    );
    window.dispatchEvent(new CustomEvent("PICKLEBALL_READY"));
    return () => {
      delete window.init;
    };
  }, []);

  if (state === "idle") return null;
  return (
    <div className="webViewBridgeStatus" role={state === "error" ? "alert" : "status"}>
      <div>
        <img src="/brand/rcyc-primary.png" alt="The Ritz-Carlton Yacht Collection" />
        <strong>{state === "loading" ? "Preparing your scheduler…" : "Unable to open Pickleball"}</strong>
        {message && <span>{message}</span>}
        {state === "error" && <button onClick={() => setState("idle")}>Close</button>}
      </div>
    </div>
  );
}
