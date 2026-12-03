"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import PasswordInput from "@/components/ui/PasswordInput";
import Alert from "@/components/ui/Alert";

/**
 * Collects a new password after a recovery session has been established.
 * The recovery session is created either by verifying a reset OTP code or by
 * the /auth/callback recovery link flow, then the user sets a new password here
 * via supabase.auth.updateUser().
 */
export default function ResetPasswordForm() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const resolvedRef = useRef(false);
  const [state, setState] = useState<"form" | "done" | "expired">("form");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (loading || resolvedRef.current) return;
    resolvedRef.current = true;
    if (!user) setState("expired");
  }, [user, loading]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const client = createClient();
      const { error: updateError } = await client.auth.updateUser({ password });
      if (updateError) {
        setError(friendlyUpdateError(updateError.message));
        setBusy(false);
        return;
      }
      setState("done");
    } catch {
      setError("Something went wrong updating your password. Please try again.");
      setBusy(false);
    }
  }

  if (state === "expired") {
    return (
      <div>
        <h2 className="text-balance text-2xl font-semibold tracking-tight text-slate-900">
          Reset session expired
        </h2>
        <p className="mt-1.5 text-sm text-slate-600">
          Your password reset session is missing or has expired. Request a new
          reset code from the sign-in screen and verify it first.
        </p>
        <button
          type="button"
          onClick={() => router.replace("/?auth=login")}
          className="btn-primary mt-6 w-full"
        >
          Back to sign in
        </button>
      </div>
    );
  }

  if (state === "done") {
    return (
      <div>
        <h2 className="text-balance text-2xl font-semibold tracking-tight text-slate-900">
          Password updated
        </h2>
        <p className="mt-1.5 text-sm text-slate-600">
          Your password has been changed. You&apos;re signed in and ready to go.
        </p>
        <button
          type="button"
          onClick={() => router.replace("/marketplace")}
          className="btn-primary mt-6 w-full"
        >
          Go to marketplace
        </button>
      </div>
    );
  }

  return (
    <div>
      <h2 className="text-balance text-2xl font-semibold tracking-tight text-slate-900">
        Choose a new password
      </h2>
      <p className="mt-1.5 text-sm text-slate-600">
        Use at least 8 characters. This will replace your old password.
      </p>

      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <div>
          <label htmlFor="new-password" className="mb-1.5 block text-sm font-medium text-slate-700">
            New password
          </label>
          <PasswordInput
            id="new-password"
            data-autofocus
            required
            minLength={8}
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="confirm-password" className="mb-1.5 block text-sm font-medium text-slate-700">
            Confirm new password
          </label>
          <PasswordInput
            id="confirm-password"
            required
            autoComplete="new-password"
            placeholder="Repeat password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </div>

        {error && <Alert>{error}</Alert>}

        <button type="submit" className="btn-primary w-full" disabled={busy} aria-busy={busy}>
          {busy ? "Updating..." : "Update password"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-600">
        Remembered it?{" "}
        <button
          type="button"
          onClick={() => router.replace("/?auth=login")}
          className="-my-1.5 py-1.5 font-semibold text-teal-700 hover:text-teal-800 hover:underline"
        >
          Back to sign in
        </button>
      </p>
    </div>
  );
}

function friendlyUpdateError(message: string): string {
  if (message.includes("same as") || message.includes("previously"))
    return "Choose a password you haven't used before on this account.";
  return "Could not update your password. Please try again.";
}
