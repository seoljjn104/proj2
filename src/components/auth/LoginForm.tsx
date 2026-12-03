"use client";

import { useState, type FormEvent } from "react";
import { useAuth } from "@/hooks/useAuth";
import { createClient } from "@/lib/supabase/client";
import { authSessionId } from "@/lib/supabase/session";
import PasswordInput from "@/components/ui/PasswordInput";
import Alert from "@/components/ui/Alert";

interface Props {
  /** Where to send the user after signing in (fallback: /marketplace). */
  next?: string;
  onSwitch?: () => void;
}

type View = "login" | "reset";

export default function LoginForm({ next, onSwitch }: Props) {
  const { signIn } = useAuth();
  const [view, setView] = useState<View>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const message = await signIn(email, password);
    if (message) {
      setError(message);
      setBusy(false);
      return;
    }
    const target =
      next && next.startsWith("/") && !next.startsWith("//")
        ? next
        : "/marketplace";
    // Full navigation: sends the fresh auth cookie so middleware renders the
    // signed-in page on the first request (no manual refresh needed).
    window.location.assign(target);
  }

  if (view === "reset") {
    return <ResetForm email={email} onBack={() => setView("login")} />;
  }

  return (
    <div>
      <h2 className="text-balance text-2xl font-semibold tracking-tight text-slate-900">
        Welcome back
      </h2>
      <p className="mt-1.5 text-sm text-slate-600">
        Sign in to keep trading skills with your peers.
      </p>

      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <div>
          <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-slate-700">
            Institutional email
          </label>
          <input
            id="email"
            data-autofocus
            type="email"
            required
            autoComplete="email"
            className="input"
            placeholder="you@university.edu"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label htmlFor="password" className="block text-sm font-medium text-slate-700">
              Password
            </label>
            <button
              type="button"
              onClick={() => setView("reset")}
              className="-my-1.5 py-1.5 text-xs font-semibold text-teal-700 hover:text-teal-800 hover:underline"
            >
              Forgot password?
            </button>
          </div>
          <PasswordInput
            id="password"
            required
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        {error && <Alert>{error}</Alert>}

        <button type="submit" className="btn-primary w-full" disabled={busy} aria-busy={busy}>
          {busy ? "Signing in..." : "Sign in"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-600">
        New here?{" "}
        <button
          type="button"
          onClick={onSwitch}
          className="-my-1.5 py-1.5 font-semibold text-teal-700 hover:text-teal-800 hover:underline"
        >
          Create your account
        </button>
      </p>
    </div>
  );
}

function ResetForm({
  email,
  onBack,
}: {
  email: string;
  onBack: () => void;
}) {
  const [step, setStep] = useState<"email" | "code">("email");
  const [resetEmail, setResetEmail] = useState(email);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function sendCode(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const client = createClient();
      const { error: sendError } = await client.auth.resetPasswordForEmail(
        resetEmail.trim(),
      );
      if (sendError) {
        setError(friendlyAuthError(sendError.message));
        setBusy(false);
        return;
      }
      setStep("code");
      setBusy(false);
    } catch {
      setError("Something went wrong sending the reset code. Please try again.");
      setBusy(false);
    }
  }

  async function verifyCode(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const client = createClient();
      const { data, error: verifyError } = await client.auth.verifyOtp({
        email: resetEmail.trim(),
        token: code.trim(),
        type: "recovery",
      });
      if (verifyError) {
        setError(friendlyVerifyError(verifyError.message));
        setBusy(false);
        return;
      }
      const sessionId = authSessionId(data.session);
      if (data.session?.user?.id && sessionId) {
        await client.rpc("register_user_session", {
          p_user_id: data.session.user.id,
          p_session_id: sessionId,
          p_user_agent: typeof navigator !== "undefined" ? navigator.userAgent : null,
        });
      }
      // Recovery session is now active; ResetPasswordForm handles the new password.
      window.location.assign("/reset-password");
    } catch {
      setError("Something went wrong verifying the code. Please try again.");
      setBusy(false);
    }
  }

  if (step === "code") {
    return (
      <div>
        <h2 className="text-balance text-2xl font-semibold tracking-tight text-slate-900">
          Enter your reset code
        </h2>
        <p className="mt-1.5 text-sm text-slate-600">
          We sent a 6-digit code to{" "}
          <strong className="break-all">{resetEmail.trim()}</strong>. Enter it
          below to continue.
        </p>

        <form onSubmit={verifyCode} className="mt-6 space-y-4">
          <div>
            <label htmlFor="reset-code" className="mb-1.5 block text-sm font-medium text-slate-700">
              6-digit code
            </label>
            <input
              id="reset-code"
              data-autofocus
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              pattern="[0-9]{6,8}"
              maxLength={8}
              className="input tracking-[0.2em]"
              placeholder="123456"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 8))}
            />
          </div>

          {error && <Alert>{error}</Alert>}

          <button type="submit" className="btn-primary w-full" disabled={busy || code.trim().length < 6} aria-busy={busy}>
            {busy ? "Verifying..." : "Verify code"}
          </button>
        </form>

        <div className="mt-6 flex flex-col gap-2 text-center text-sm text-slate-600 sm:flex-row sm:justify-center sm:gap-4">
          <button
            type="button"
            onClick={() => { setStep("email"); setCode(""); setError(null); }}
            className="-my-1.5 py-1.5 font-semibold text-teal-700 hover:text-teal-800 hover:underline"
          >
            Use a different email
          </button>
          <button
            type="button"
            onClick={onBack}
            className="-my-1.5 py-1.5 font-semibold text-teal-700 hover:text-teal-800 hover:underline"
          >
            Back to sign in
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <h2 className="text-balance text-2xl font-semibold tracking-tight text-slate-900">
        Reset your password
      </h2>
      <p className="mt-1.5 text-sm text-slate-600">
        Enter your institutional email and we&apos;ll send a 6-digit reset code.
      </p>

      <form onSubmit={sendCode} className="mt-6 space-y-4">
        <div>
          <label htmlFor="reset-email" className="mb-1.5 block text-sm font-medium text-slate-700">
            Institutional email
          </label>
          <input
            id="reset-email"
            data-autofocus
            type="email"
            required
            autoComplete="email"
            className="input"
            placeholder="you@university.edu"
            value={resetEmail}
            onChange={(e) => setResetEmail(e.target.value)}
          />
        </div>

        {error && <Alert>{error}</Alert>}

        <button type="submit" className="btn-primary w-full" disabled={busy} aria-busy={busy}>
          {busy ? "Sending..." : "Send reset code"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-600">
        Remembered it?{" "}
        <button
          type="button"
          onClick={onBack}
          className="-my-1.5 py-1.5 font-semibold text-teal-700 hover:text-teal-800 hover:underline"
        >
          Back to sign in
        </button>
      </p>
    </div>
  );
}

function friendlyAuthError(message: string): string {
  if (message.includes("rate limit") || message.includes("Request rate"))
    return "Too many requests. Wait a few minutes and try again.";
  return "Could not send the reset code. Please try again.";
}

function friendlyVerifyError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("expired") || m.includes("invalid")) {
    return "That code is invalid or has expired. Request a new one.";
  }
  if (m.includes("rate limit") || m.includes("too many")) {
    return "Too many attempts. Wait a few minutes and try again.";
  }
  return "Could not verify the code. Please try again.";
}
