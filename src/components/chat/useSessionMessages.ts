"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { friendlyDbError } from "@/lib/errors";
import { useAuth } from "@/hooks/useAuth";
import type { Message } from "@/types/database";

const PAGE_SIZE = 50;

export interface SessionMessages {
  messages: Message[];
  loading: boolean;
  loadingOlder: boolean;
  hasMore: boolean;
  /** Loading or sending failure, already mapped to friendly copy. */
  error: string | null;
  sending: boolean;
  send: (content: string) => Promise<boolean>;
  loadOlder: () => Promise<void>;
}

/**
 * The chat for one session, live over Realtime. RLS restricts rows to the two
 * participants, so this never filters by hand.
 *
 * Loads the latest page first; older messages are fetched on demand so long
 * sessions do not pull unbounded history into the client.
 */
export function useSessionMessages(sessionId: string): SessionMessages {
  const supabase = useMemo(() => createClient(), []);
  const { user, loading: authLoading } = useAuth();

  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const seenIds = useRef<Set<number>>(new Set());

  const mergeRows = useCallback((rows: Message[], mode: "replace" | "prepend" | "append") => {
    setMessages((prev) => {
      const base = mode === "replace" ? [] : prev;
      const next = mode === "prepend" ? [...rows, ...base] : [...base, ...rows];
      const deduped: Message[] = [];
      const ids = new Set<number>();
      for (const m of next) {
        if (ids.has(m.id)) continue;
        ids.add(m.id);
        deduped.push(m);
      }
      seenIds.current = ids;
      return deduped;
    });
  }, []);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const { data, error: loadError } = await supabase
      .from("messages")
      .select("*")
      .eq("session_id", sessionId)
      .order("created_at", { ascending: false })
      .limit(PAGE_SIZE + 1);
    if (loadError) {
      setError(friendlyDbError(loadError.message));
      setLoading(false);
      return;
    }
    const rows = ((data as Message[]) ?? []).slice().reverse();
    const more = rows.length > PAGE_SIZE;
    const visible = more ? rows.slice(rows.length - PAGE_SIZE) : rows;
    mergeRows(visible, "replace");
    setHasMore(more);
    setLoading(false);
  }, [supabase, user, sessionId, mergeRows]);

  const loadOlder = useCallback(async () => {
    if (!user || loadingOlder || !hasMore) return;
    const oldest = messages[0];
    if (!oldest) return;
    setLoadingOlder(true);
    const { data, error: loadError } = await supabase
      .from("messages")
      .select("*")
      .eq("session_id", sessionId)
      .lt("created_at", oldest.created_at)
      .order("created_at", { ascending: false })
      .limit(PAGE_SIZE + 1);
    if (loadError) {
      setError(friendlyDbError(loadError.message));
      setLoadingOlder(false);
      return;
    }
    const rows = ((data as Message[]) ?? []).slice().reverse();
    const more = rows.length > PAGE_SIZE;
    const visible = more ? rows.slice(rows.length - PAGE_SIZE) : rows;
    mergeRows(visible, "prepend");
    setHasMore(more);
    setLoadingOlder(false);
  }, [supabase, user, sessionId, messages, loadingOlder, hasMore, mergeRows]);

  useEffect(() => {
    if (!authLoading) void load();
  }, [authLoading, load]);

  useEffect(() => {
    if (authLoading || !user) return;

    const channel = supabase.channel(`session-messages-${sessionId}`);
    channel.on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "messages",
        filter: `session_id=eq.${sessionId}`,
      },
      (payload) => {
        const incoming = payload.new as Message;
        if (seenIds.current.has(incoming.id)) return;
        mergeRows([incoming], "append");
      },
    );
    channel.subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, user, authLoading, sessionId, mergeRows]);

  // Mark messages as read when received/viewed
  useEffect(() => {
    if (!user || messages.length === 0) return;
    const unread = messages.filter(
      (m) => m.sender_id !== user.id && m.read_at == null,
    );
    if (unread.length === 0) return;
    const now = new Date().toISOString();
    const ids = unread.map((m) => m.id);
    void supabase
      .from("messages")
      .update({ read_at: now })
      .in("id", ids)
      .then(() => {
        setMessages((prev) =>
          prev.map((m) => (ids.includes(m.id) ? { ...m, read_at: now } : m)),
        );
      });
  }, [messages, user, supabase]);

  const send = useCallback(
    async (content: string) => {
      const trimmed = content.trim();
      if (!user || !trimmed) return false;

      setSending(true);
      setError(null);
      const { data, error: sendErr } = await supabase
        .from("messages")
        .insert({ session_id: sessionId, sender_id: user.id, content: trimmed })
        .select("*")
        .single();
      setSending(false);

      if (sendErr) {
        setError(friendlyDbError(sendErr.message));
        return false;
      }
      const inserted = data as Message;
      if (!seenIds.current.has(inserted.id)) {
        mergeRows([inserted], "append");
      }
      return true;
    },
    [supabase, user, sessionId, mergeRows],
  );

  return {
    messages,
    loading: authLoading || loading,
    loadingOlder,
    hasMore,
    error,
    sending,
    send,
    loadOlder,
  };
}
