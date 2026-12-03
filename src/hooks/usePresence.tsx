"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/hooks/useAuth";

interface PresenceValue {
  /** Member ids currently connected anywhere in the app. */
  online: Set<string>;
  /** True once the channel has reported at least one sync. */
  ready: boolean;
}

/**
 * Default is "we don't know", not "offline": the landing page and any surface
 * rendered outside the signed-in shell should not paint everyone as offline.
 */
const PresenceContext = createContext<PresenceValue>({
  online: new Set(),
  ready: false,
});

/**
 * App-wide "who is here" state, on one Realtime presence channel.
 *
 * Presence is intentionally not a database column: it is live state, it
 * should disappear when a tab closes, and writing a heartbeat to Postgres
 * for every member would be both slower and stale. The channel key is the
 * member id, so `presenceState()` keys are exactly the ids to light up.
 */
export function PresenceProvider({ children }: { children: ReactNode }) {
  const supabase = useMemo(() => createClient(), []);
  const { user } = useAuth();
  const [online, setOnline] = useState<Set<string>>(() => new Set());
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!user) {
      setOnline(new Set());
      setReady(false);
      return;
    }

    const channel = supabase.channel("presence:global", {
      config: { presence: { key: user.id } },
    });

    channel.on("presence", { event: "sync" }, () => {
      setOnline(new Set(Object.keys(channel.presenceState())));
      setReady(true);
    });

    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        void channel.track({ online_at: new Date().toISOString() });
      }
    });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, user]);

  const value = useMemo<PresenceValue>(() => ({ online, ready }), [online, ready]);

  return (
    <PresenceContext.Provider value={value}>{children}</PresenceContext.Provider>
  );
}

export function usePresence(): PresenceValue {
  return useContext(PresenceContext);
}

/**
 * Three-state presence for a member: `null` until the channel is ready,
 * then true/false. Callers render no dot for `null` instead of guessing.
 */
export function useIsOnline(userId: string | null | undefined): boolean | null {
  const { online, ready } = usePresence();
  if (!ready || !userId) return null;
  return online.has(userId);
}
