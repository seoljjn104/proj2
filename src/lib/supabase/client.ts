"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * One browser client per tab.
 *
 * `createBrowserClient` builds a new GoTrue + Realtime client every call, and
 * components call `createClient()` in a dozen places. Each instance opens its
 * own websocket, so without this cache a single page could hold several
 * Realtime sockets and duplicate every `postgres_changes` message. Auth
 * storage is cookie-backed either way; the singleton only removes the
 * duplicate connections.
 */
let browserClient: SupabaseClient | null = null;

export function createClient() {
  if (!browserClient) {
    browserClient = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    );
  }
  return browserClient;
}
