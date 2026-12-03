"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { friendlyDbError } from "@/lib/errors";
import { useAuth } from "@/hooks/useAuth";
import type { SessionStatus } from "@/types/database";
import { statusLabel } from "@/lib/session";
import SessionChat from "@/components/chat/SessionChat";
import Avatar from "@/components/ui/Avatar";
import Alert from "@/components/ui/Alert";
import EmptyState from "@/components/ui/EmptyState";

interface Thread {
  sessionId: string;
  partnerId: string;
  partnerName: string;
  partnerAvatar: string | null;
  preview: string;
  fromMe: boolean;
  at: string;
  needsYou: boolean;
  skill: string | null;
  status: SessionStatus;
  scheduledAt: string | null;
}

interface ThreadRow {
  session_id: string;
  partner_id: string | null;
  partner_name: string | null;
  partner_avatar: string | null;
  preview: string;
  from_me: boolean;
  at: string;
  needs_you: boolean;
  skill: string | null;
  status: SessionStatus;
  scheduled_at: string | null;
}

function contextLine(t: Thread): string {
  const skill = t.skill ?? "Skill exchange";
  const when = t.scheduledAt
    ? new Date(t.scheduledAt).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      })
    : null;
  return [skill, when, statusLabel(t.status)].filter(Boolean).join(" · ");
}

function relTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.round(diff / 60000);
  if (min < 1) return "now";
  if (min < 60) return `${min}m`;
  const hrs = Math.round(min / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.round(hrs / 24);
  return days === 1 ? "1d" : `${days}d`;
}

export default function MessagesWorkspace() {
  const supabase = createClient();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [threads, setThreads] = useState<Thread[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string>("");

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    const { data, error: rpcError } = await supabase.rpc("get_message_threads", {
      p_limit: 60,
    });

    if (rpcError) {
      setError(friendlyDbError(rpcError.message));
      setThreads([]);
      setLoading(false);
      return;
    }

    const rows = (data as ThreadRow[] | null) ?? [];
    setThreads(
      rows
        .filter((r) => r.partner_id)
        .map((r) => ({
          sessionId: r.session_id,
          partnerId: r.partner_id as string,
          partnerName: r.partner_name ?? "Member",
          partnerAvatar: r.partner_avatar ?? null,
          preview: r.preview,
          fromMe: r.from_me,
          at: r.at,
          needsYou: r.needs_you,
          skill: r.skill,
          status: r.status,
          scheduledAt: r.scheduled_at,
        })),
    );
    setLoading(false);
  }, [supabase, user]);

  useEffect(() => {
    if (!authLoading) void load();
  }, [authLoading, load]);

  function pick(id: string) {
    if (typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches) {
      setSelected(id);
    } else {
      router.push(`/sessions/${id}`);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-1 flex-col lg:h-[calc(100dvh-4rem)] lg:flex-row">
      <section
        aria-label="Conversations"
        className="w-full shrink-0 border-line lg:w-[360px] lg:overflow-y-auto lg:border-r"
      >
        <div className="border-b border-line px-5 py-4">
          <h1 className="display text-[24px] text-ink">Messages</h1>
          <p className="mt-0.5 text-xs text-ink3">
            Conversations from your exchanges
          </p>
        </div>

        {loading ? (
          <div className="space-y-2 p-4" aria-busy="true">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="skeleton h-16" />
            ))}
          </div>
        ) : error ? (
          <div className="p-4">
            <Alert>{error}</Alert>
            <button
              type="button"
              className="btn-secondary mt-3"
              onClick={() => void load()}
            >
              Try again
            </button>
          </div>
        ) : threads.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="No conversations yet"
              body="Messages appear here once you and a partner start talking on a session."
            />
          </div>
        ) : (
          <ul className="p-2">
            {threads.map((t) => {
              const active = selected === t.sessionId;
              return (
                <li key={t.sessionId}>
                  <button
                    type="button"
                    onClick={() => pick(t.sessionId)}
                    aria-current={active ? "true" : undefined}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                      active ? "bg-surface shadow-[var(--shadow-card)]" : "hover:bg-surface/70"
                    }`}
                  >
                    <Avatar
                      name={t.partnerName}
                      src={t.partnerAvatar}
                      size="md"
                      userId={t.partnerId}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-ink">
                          {t.partnerName}
                        </span>
                        {t.needsYou && (
                          <span
                            aria-label="Awaiting your reply"
                            className="h-2 w-2 shrink-0 rounded-full bg-teal-600"
                          />
                        )}
                        <span className="ml-auto shrink-0 text-[11px] text-ink3">
                          {relTime(t.at)}
                        </span>
                      </span>
                      <span className="mt-0.5 block truncate text-[12px] font-medium text-ink3">
                        {contextLine(t)}
                      </span>
                      <span className="mt-0.5 block truncate text-[13px] text-ink2">
                        {t.fromMe && <span className="text-ink3">You: </span>}
                        {t.preview}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section
        aria-label="Conversation"
        className="hidden min-w-0 flex-1 lg:block lg:overflow-y-auto"
      >
        {selected ? (
          <div className="p-6">
            <SessionChat sessionId={selected} />
          </div>
        ) : (
          <div className="flex h-full items-center justify-center p-8">
            <p className="max-w-xs text-center text-sm text-ink3">
              Pick a conversation to read it here. Your chats stay attached to
              each session.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
