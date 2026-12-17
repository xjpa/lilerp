"use client";

import { createAuthClient } from "better-auth/react";
import { useState, type FormEvent } from "react";

const auth = createAuthClient();

export function LoginForm() {
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setPending(true);
    setMessage("");
    try {
      const { error } = await auth.signIn.email({
        email: String(values.get("email")).trim().toLowerCase(),
        password: String(values.get("password")),
      });
      if (!error) {
        window.location.replace(new URL("/", window.location.origin));
        return;
      }
      setMessage(error.status === 429 ? "Too many attempts. Try again in a minute." :
        error.status >= 500 ? "Sign-in is unavailable. Try again shortly." : "Check your email and password.");
    } catch {
      setMessage("Sign-in is unavailable. Try again shortly.");
    }
    setPending(false);
  }

  return <form method="post" className="form-card" onSubmit={signIn}>
    <div className="form-section">
      {message && <p role="alert" className="field-error">{message}</p>}
      <div className="field"><label htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="username" required /></div>
      <div className="field"><label htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete="current-password" required /></div>
      <button className="button button-primary" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
    </div>
  </form>;
}

export function SignOut() {
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState(false);

  async function signOut() {
    setPending(true);
    setFailed(false);
    try {
      const { error } = await auth.signOut();
      if (!error) {
        window.location.replace(new URL("/login", window.location.origin));
        return;
      }
    } catch {
      // Keep the current page open so the user can retry.
    }
    setFailed(true);
    setPending(false);
  }

  return <div><button type="button" className="button button-secondary" disabled={pending} onClick={signOut}>Sign out</button>
    {failed && <p role="alert" className="field-error">Couldn’t sign out. Try again.</p>}</div>;
}
