import React, { useState } from "react";
import { Cloud, CloudOff, LogOut, RefreshCw } from "lucide-react";
import {
  type CloudUser,
  signInCloud,
  signOutCloud,
  signUpCloud,
} from "./cloudSync";

export function CloudSyncDialog({
  cloudUser,
  cloudStatus,
  cloudUpdatedAt,
  onSyncNow,
  onRestoreFromCloud,
}: {
  cloudUser: CloudUser | null;
  cloudStatus: string;
  cloudUpdatedAt: string | null;
  onSyncNow: () => Promise<void>;
  onRestoreFromCloud: () => Promise<void>;
}) {
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    if (!email.trim() || password.length < 6) {
      setError("Enter a valid email and a password of at least 6 characters.");
      return;
    }
    setBusy(true);
    try {
      if (authMode === "signin") {
        await signInCloud(email, password);
        setMessage("Signed in. Checking your cloud study plan...");
      } else {
        const res = await signUpCloud(email, password);
        if (res.needsEmailConfirmation) {
          setMessage(
            "Account created! Check your email inbox to confirm your address, then sign in.",
          );
        } else {
          setMessage("Account created and signed in!");
        }
      }
      setPassword("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Authentication failed. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleAction(fn: () => Promise<void>, okMsg: string) {
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      await fn();
      setMessage(okMsg);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cloud sync failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="details">
      <span className="badge">
        {cloudUser ? <Cloud size={14} /> : <CloudOff size={14} />}
        {cloudStatus}
      </span>

      {!cloudUser ? (
        <>
          <p className="muted">
            Sign in to save your study schedule, completed topics, mock scores,
            and experiment logs online across devices. Your plan still saves
            locally in this browser when signed out.
          </p>

          <div style={{ display: "flex", gap: "0.5rem", marginBottom: "0.5rem" }}>
            <button
              type="button"
              className={authMode === "signin" ? "btn primary" : "btn"}
              onClick={() => {
                setAuthMode("signin");
                setError(null);
                setMessage(null);
              }}
            >
              Sign in
            </button>
            <button
              type="button"
              className={authMode === "signup" ? "btn primary" : "btn"}
              onClick={() => {
                setAuthMode("signup");
                setError(null);
                setMessage(null);
              }}
            >
              Create account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="form">
            <label>
              Email
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </label>
            <label>
              Password
              <input
                type="password"
                required
                minLength={6}
                autoComplete={
                  authMode === "signin" ? "current-password" : "new-password"
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
              />
            </label>
            {error && (
              <p className="muted" style={{ color: "#b91c1c" }} role="alert">
                {error}
              </p>
            )}
            {message && (
              <p className="muted" role="status">
                {message}
              </p>
            )}
            <div className="formEnd">
              <button type="submit" className="btn primary" disabled={busy}>
                {busy
                  ? "Please wait..."
                  : authMode === "signin"
                    ? "Sign in"
                    : "Create account"}
              </button>
            </div>
          </form>
        </>
      ) : (
        <>
          <h3>Signed in as {cloudUser.email}</h3>
          <p className="muted">
            Changes save to this browser immediately and sync automatically to
            your private Supabase account.
            {cloudUpdatedAt
              ? ` Last cloud update: ${new Date(cloudUpdatedAt).toLocaleString()}.`
              : ""}
          </p>
          {error && (
            <p className="muted" style={{ color: "#b91c1c" }} role="alert">
              {error}
            </p>
          )}
          {message && (
            <p className="muted" role="status">
              {message}
            </p>
          )}
          <div className="formEnd" style={{ flexWrap: "wrap", gap: "0.5rem" }}>
            <button
              type="button"
              className="btn primary"
              disabled={busy}
              onClick={() =>
                handleAction(onSyncNow, "Local plan pushed to cloud.")
              }
            >
              <RefreshCw size={15} /> Sync Now (Push to Cloud)
            </button>
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() =>
                handleAction(
                  onRestoreFromCloud,
                  "Restored your saved cloud plan.",
                )
              }
            >
              Restore from Cloud
            </button>
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() =>
                handleAction(signOutCloud, "Signed out. Local copy kept.")
              }
            >
              <LogOut size={15} /> Sign out
            </button>
          </div>
        </>
      )}
    </div>
  );
}
