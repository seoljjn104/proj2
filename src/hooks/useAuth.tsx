"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { authSessionId } from "@/lib/supabase/session";
import { isAllowedEmailDomain, allowedDomainsHint } from "@/lib/email-domains";
import type { Profile } from "@/types/database";

/** Maps raw Supabase auth errors to plain language. */
function friendlyAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("already registered") || m.includes("already exists")) {
    return "An account with this email already exists.";
  }
  if (m.includes("password should be at least")) {
    return "Password is too short. Use at least 8 characters.";
  }
  if (m.includes("email not confirmed")) {
    return "Confirm your email first. Check your inbox for the link.";
  }
  if (m.includes("rate limit") || m.includes("too many")) {
    return "Too many attempts. Please wait a moment and try again.";
  }
  return "Something went wrong. Please try again.";
}

interface SignUpResult {
  error: string | null;
  /** True when Supabase requires email confirmation before login. */
  needsConfirmation: boolean;
}

interface AuthContextValue {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  isAdmin: boolean;
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (
    name: string,
    email: string,
    password: string,
  ) => Promise<SignUpResult>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const supabase = useMemo(() => createClient(), []);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  /**
   * The signed-in user's id, as React last saw it. supabase-js re-emits
   * `SIGNED_IN` every time the tab regains focus (`_recoverAndRefresh`), even
   * when the session did not change — so the event alone cannot be treated as
   * a state change. Comparing ids keeps `user` (and `profile`) referentially
   * stable, which matters because most data hooks list `user` in their effect
   * dependencies.
   */
  const userIdRef = useRef<string | null>(null);

  const loadProfile = useCallback(
    async (uid: string) => {
      const { data } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", uid)
        .maybeSingle();
      setProfile((data as Profile | null) ?? null);
    },
    [supabase],
  );

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (cancelled) return;
      const u = session?.user ?? null;
      userIdRef.current = u?.id ?? null;
      setUser(u);
      if (u) await loadProfile(u.id);
      if (!cancelled) setLoading(false);
    })();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const u = session?.user ?? null;
      const nextId = u?.id ?? null;

      // A focus/visibility event re-emits the session it already had. Bail
      // before touching state: a fresh `user` object would invalidate every
      // `useEffect([user])` in the app, refetching feeds and remounting the
      // call room. Only a real change of signed-in user is a state change.
      if (nextId === userIdRef.current) {
        if (!nextId) setLoading(false);
        return;
      }

      userIdRef.current = nextId;
      setUser(u);
      if (u) {
        void loadProfile(u.id);
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [supabase, loadProfile]);

  // Periodic check: if the current session was revoked (user logged in elsewhere),
  // sign out locally. Runs every 60s.
  useEffect(() => {
    if (!user) return;
    const check = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const sessionId = authSessionId(session);
      if (!sessionId) return;
      const { data: isValid } = await supabase.rpc("is_session_valid", {
        p_user_id: user.id,
        p_session_id: sessionId,
      });
      if (isValid === false) {
        await supabase.auth.signOut();
        window.location.assign("/?auth=login&revoked=1");
      }
    };
    const timer = window.setInterval(check, 60_000);
    return () => window.clearInterval(timer);
  }, [user, supabase]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<string | null> => {
      if (!isAllowedEmailDomain(email)) {
        const hint = allowedDomainsHint();
        return hint
          ? `Only these institutional domains can sign in: ${hint}`
          : "This email domain is not allowed.";
      }
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        return error.message === "Invalid login credentials"
          ? "Invalid email or password."
          : friendlyAuthError(error.message);
      }
      // Register this session, revoking any existing sessions for this user.
      // The JWT `session_id` claim is stable across refresh-token rotation;
      // the refresh token itself is not.
      const sessionId = authSessionId(data.session);
      if (data.session?.user?.id && sessionId) {
        await supabase.rpc("register_user_session", {
          p_user_id: data.session.user.id,
          p_session_id: sessionId,
          p_user_agent: typeof navigator !== "undefined" ? navigator.userAgent : null,
        });
      }
      return null;
    },
    [supabase],
  );

  const signUp = useCallback(
    async (
      name: string,
      email: string,
      password: string,
    ): Promise<SignUpResult> => {
      if (name.trim().length < 2) {
        return { error: "Please enter your name.", needsConfirmation: false };
      }
      if (!isAllowedEmailDomain(email)) {
        const hint = allowedDomainsHint();
        return {
          error: hint
            ? `Signups are restricted to these institutional domains: ${hint}`
            : "This email domain is not allowed.",
        needsConfirmation: false };
      }
      if (password.length < 8) {
        return {
          error: "Password must be at least 8 characters.",
          needsConfirmation: false,
        };
      }

      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { name: name.trim() },
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });

      if (error) return { error: friendlyAuthError(error.message), needsConfirmation: false };

      // When email confirmations are enabled, Supabase can return an obfuscated
      // success for an already-registered email. An empty identities array means
      // the address is already in use.
      if (data.user?.identities?.length === 0) {
        return {
          error: "An account with this email already exists.",
          needsConfirmation: false,
        };
      }

      // Register the new session if confirmed immediately
      const sessionId = authSessionId(data.session);
      if (data.session?.user?.id && sessionId) {
        await supabase.rpc("register_user_session", {
          p_user_id: data.session.user.id,
          p_session_id: sessionId,
          p_user_agent: typeof navigator !== "undefined" ? navigator.userAgent : null,
        });
      }
      return { error: null, needsConfirmation: !data.session };
    },
    [supabase],
  );

  const signOut = useCallback(async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const sessionId = authSessionId(session);
    if (session?.user?.id && sessionId) {
      await supabase.rpc("revoke_user_session", {
        p_user_id: session.user.id,
        p_session_id: sessionId,
      });
    }
    await supabase.auth.signOut();
    // Full reload so middleware re-evaluates with the cleared auth cookie.
    window.location.assign("/");
  }, [supabase]);

  const refreshProfile = useCallback(async () => {
    if (user) await loadProfile(user.id);
  }, [user, loadProfile]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      loading,
      isAdmin: profile?.is_admin === true,
      signIn,
      signUp,
      signOut,
      refreshProfile,
    }),
    [user, profile, loading, signIn, signUp, signOut, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
