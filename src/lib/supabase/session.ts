/**
 * Supabase access tokens carry a `session_id` claim that stays the same for
 * the whole browser session, even though the refresh token rotates on every
 * refresh. Single-session enforcement keys on that claim: a refresh token is
 * the wrong identifier because the value stored at sign-in stops existing
 * minutes later.
 */
export function getSessionIdFromAccessToken(
  accessToken: string | null | undefined,
): string | null {
  if (!accessToken) return null;
  try {
    const payload = accessToken.split(".")[1];
    if (!payload) return null;
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const claims = JSON.parse(atob(padded)) as { session_id?: unknown };
    return typeof claims.session_id === "string" && claims.session_id
      ? claims.session_id
      : null;
  } catch {
    return null;
  }
}

/** Stable session identifier for a Supabase session, with a legacy fallback. */
export function authSessionId(
  session:
    | { access_token?: string | null; refresh_token?: string | null }
    | null
    | undefined,
): string | null {
  return (
    getSessionIdFromAccessToken(session?.access_token) ??
    session?.refresh_token ??
    null
  );
}
