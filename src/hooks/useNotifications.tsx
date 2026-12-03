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
import { createClient } from "@/lib/supabase/client";
import { friendlyDbError } from "@/lib/errors";
import { useAuth } from "@/hooks/useAuth";
import type { Notification } from "@/types/database";

interface NotificationsValue {
  items: Notification[];
  unread: number;
  /** True only while the very first page of notifications is loading. */
  loading: boolean;
  error: string | null;
  /** The id that just arrived over Realtime, for a one-row highlight. */
  flashId: number | null;
  markRead: (id: number) => Promise<void>;
  markAllRead: () => Promise<void>;
  reload: () => Promise<void>;
}

const NotificationsContext = createContext<NotificationsValue | undefined>(
  undefined,
);

const LIMIT = 100;

/**
 * One notifications store for the whole signed-in shell.
 *
 * Before this, the bell, the nav row and the /notifications page each ran
 * their own query on mount and on every route change, and none of them
 * listened for changes — an accepted proposal only appeared after a
 * navigation or a manual refresh. A single Realtime subscription now feeds
 * every surface, so the badge, the dropdown and the page update together.
 */
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const supabase = useMemo(() => createClient(), []);
  const { user, loading: authLoading } = useAuth();
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [flashId, setFlashId] = useState<number | null>(null);
  const flashTimer = useRef<number | null>(null);
  const loadedFor = useRef<string | null>(null);

  const load = useCallback(
    async (showSpinner: boolean) => {
      if (!user) {
        setItems([]);
        setLoading(false);
        return;
      }
      if (showSpinner) setLoading(true);
      setError(null);
      const { data, error: queryError } = await supabase
        .from("notifications")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(LIMIT);
      if (queryError) {
        setError(friendlyDbError(queryError.message));
        if (showSpinner) setItems([]);
      } else {
        setItems((data as Notification[]) ?? []);
      }
      setLoading(false);
    },
    [supabase, user],
  );

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      loadedFor.current = null;
      setItems([]);
      setLoading(false);
      return;
    }
    if (loadedFor.current !== user.id) {
      loadedFor.current = user.id;
      void load(true);
    } else {
      void load(false);
    }
  }, [authLoading, user, load]);

  useEffect(() => {
    if (authLoading || !user) return;

    const channel = supabase.channel(`notifications-${user.id}`);
    channel.on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "notifications",
        filter: `user_id=eq.${user.id}`,
      },
      (payload) => {
        if (payload.eventType === "INSERT") {
          const incoming = payload.new as Notification;
          setItems((prev) => {
            if (prev.some((n) => n.id === incoming.id)) return prev;
            return [incoming, ...prev].slice(0, LIMIT);
          });
          if (!incoming.read_at) {
            setFlashId(incoming.id);
            if (flashTimer.current) window.clearTimeout(flashTimer.current);
            flashTimer.current = window.setTimeout(
              () => setFlashId(null),
              2400,
            );
          }
        } else if (payload.eventType === "UPDATE") {
          const next = payload.new as Notification;
          setItems((prev) =>
            prev.map((n) => (n.id === next.id ? { ...n, ...next } : n)),
          );
        } else if (payload.eventType === "DELETE") {
          const gone = payload.old as { id?: number };
          if (typeof gone.id === "number") {
            setItems((prev) => prev.filter((n) => n.id !== gone.id));
          }
        }
      },
    );
    channel.subscribe();

    return () => {
      if (flashTimer.current) window.clearTimeout(flashTimer.current);
      void supabase.removeChannel(channel);
    };
  }, [supabase, user, authLoading]);

  const markRead = useCallback(
    async (id: number) => {
      const target = items.find((n) => n.id === id);
      if (!target || target.read_at) return;
      const now = new Date().toISOString();
      setItems((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read_at: now } : n)),
      );
      const { error: updateError } = await supabase
        .from("notifications")
        .update({ read_at: now })
        .eq("id", id)
        .is("read_at", null);
      if (updateError) {
        setItems((prev) =>
          prev.map((n) =>
            n.id === id ? { ...n, read_at: target.read_at } : n,
          ),
        );
        setError(friendlyDbError(updateError.message));
      }
    },
    [supabase, items],
  );

  const markAllRead = useCallback(async () => {
    if (!user) return;
    const now = new Date().toISOString();
    const snapshot = items;
    setItems((prev) =>
      prev.map((n) => (n.read_at ? n : { ...n, read_at: now })),
    );
    const { error: updateError } = await supabase
      .from("notifications")
      .update({ read_at: now })
      .eq("user_id", user.id)
      .is("read_at", null);
    if (updateError) {
      setItems(snapshot);
      setError(friendlyDbError(updateError.message));
    }
  }, [supabase, user, items]);

  const unread = items.reduce((n, item) => (item.read_at ? n : n + 1), 0);

  const value = useMemo<NotificationsValue>(
    () => ({
      items,
      unread,
      loading,
      error,
      flashId,
      markRead,
      markAllRead,
      reload: () => load(false),
    }),
    [items, unread, loading, error, flashId, markRead, markAllRead, load],
  );

  return (
    <NotificationsContext.Provider value={value}>
      {children}
    </NotificationsContext.Provider>
  );
}

export function useNotifications(): NotificationsValue {
  const value = useContext(NotificationsContext);
  if (!value) {
    throw new Error("useNotifications must be used inside NotificationsProvider");
  }
  return value;
}
