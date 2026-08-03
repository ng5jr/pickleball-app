"use client";
import { FormEvent, useState } from "react";
import { signInWithEmailAndPassword, signOut } from "firebase/auth";
import { firebaseAuth } from "../../lib/firebase-client";
import { startNavigation } from "@rcyc/design-system/navigation-loading";
import styles from "./login.module.css";

export default function LoginPage() {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);
    const data = new FormData(event.currentTarget);
    try {
      const credential = await signInWithEmailAndPassword(
        firebaseAuth,
        String(data.get("email")),
        String(data.get("password")),
      );
      const idToken = await credential.user.getIdToken();
      const response = await fetch("/api/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ idToken }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Sign-in failed.");
      await signOut(firebaseAuth);
      startNavigation("Opening administration…");
      window.location.assign("/");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Sign-in failed.");
      setLoading(false);
    }
  }
  return (
    <main className={styles.page}>
      <section className={styles.intro}>
        <div className={styles.brand}>
          <img
            src="/brand/rcyc-primary-reverse.png"
            alt="The Ritz-Carlton Yacht Collection"
          />
        </div>
        <div>
          <p>ONBOARD OPERATIONS</p>
          <h1>
            Pickleball,
            <br />
            <i>beautifully managed.</i>
          </h1>
          <span>
            Voyages, scheduling and play—held in one calm operational view.
          </span>
        </div>
        <small>For authorized personnel only</small>
      </section>
      <section className={styles.formPanel}>
        <form onSubmit={submit}>
          <p>ADMINISTRATION</p>
          <h2>Welcome aboard.</h2>
          <span>Sign in with your assigned administrator account.</span>
          <label>
            Email address
            <input name="email" type="email" autoComplete="username" required />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </label>
          {error && (
            <div className={styles.error} role="alert">
              {error}
            </div>
          )}
          <button disabled={loading}>
            {loading ? "Signing in…" : "Sign in"}
          </button>
          <a href="https://pickleball-app-3e7e4.firebaseapp.com/__/auth/action">
            Forgotten your password?
          </a>
        </form>
      </section>
    </main>
  );
}
