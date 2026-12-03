import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { authSessionId } from "./session";

const PROTECTED_PREFIXES = [
  "/home",
  "/marketplace",
  "/matches",
  "/sessions",
  "/messages",
  "/notifications",
  "/profile",
  "/settings",
  "/help",
  "/admin",
];

const SESSION_CHECK_COOKIE = "sg_schk";
const SESSION_CHECK_TTL_MS = 5 * 60 * 1000;

function shouldCheckSession(request: NextRequest, sessionId: string): boolean {
  const raw = request.cookies.get(SESSION_CHECK_COOKIE)?.value;
  if (!raw) return true;
  const [checkedAtRaw, checkedSessionId] = raw.split(".", 2);
  const checkedAt = Number(checkedAtRaw);
  if (checkedSessionId !== sessionId || !Number.isFinite(checkedAt)) return true;
  return Date.now() - checkedAt > SESSION_CHECK_TTL_MS;
}

function markSessionChecked(response: NextResponse, sessionId: string) {
  response.cookies.set(SESSION_CHECK_COOKIE, `${Date.now()}.${sessionId}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

/**
 * Refreshes the Supabase auth cookie on every request, keeps unauthenticated
 * users out of the signed-in area (pointing them at the landing popup), and
 * disables the browser back/forward cache on protected pages so a signed-out
 * user can't press Back and see a stale authenticated view.
 *
 * Also enforces single-session-per-user: if the current session was revoked
 * (user logged in elsewhere), clear the auth cookie and redirect to login.
 * The DB validity check is throttled to avoid an RPC on every request; the
 * client also performs periodic checks.
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Do not run anything between createServerClient and getSession():
  // it can randomly log the user out.
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const user = session?.user ?? null;
  const sessionId = authSessionId(session);

  // Single-session enforcement: the JWT's stable `session_id` claim, not the
  // refresh token, which Supabase rotates on every refresh.
  if (user && sessionId && shouldCheckSession(request, sessionId)) {
    const { data: isValid } = await supabase.rpc("is_session_valid", {
      p_user_id: user.id,
      p_session_id: sessionId,
    });
    if (isValid === false) {
      // Session was revoked — clear auth cookies and redirect to login.
      const url = request.nextUrl.clone();
      url.pathname = "/";
      const params = new URLSearchParams();
      params.set("auth", "login");
      params.set("revoked", "1");
      url.search = params.toString();
      const response = NextResponse.redirect(url);
      // Clear all Supabase auth cookies
      request.cookies.getAll().forEach((cookie) => {
        if (cookie.name.startsWith("sb-")) {
          response.cookies.set(cookie.name, "", { maxAge: 0, path: "/" });
        }
      });
      response.cookies.set(SESSION_CHECK_COOKIE, "", { maxAge: 0, path: "/" });
      return response;
    }
    markSessionChecked(supabaseResponse, sessionId);
  }

  const path = request.nextUrl.pathname;
  const isProtected = PROTECTED_PREFIXES.some(
    (p) => path === p || path.startsWith(`${p}/`),
  );
  const isAuthPage = path === "/login" || path === "/signup";

  if (!user && isProtected) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    const params = new URLSearchParams();
    params.set("auth", "login");
    if (path !== "/home") params.set("next", path);
    url.search = params.toString();
    return NextResponse.redirect(url);
  }

  if (user && isAuthPage) {
    const url = request.nextUrl.clone();
    url.pathname = "/home";
    url.search = "";
    return NextResponse.redirect(url);
  }

  if (isProtected && user) {
    // Never serve a signed-in view from the bfcache after sign-out.
    supabaseResponse.headers.set("Cache-Control", "no-store");
  }

  return supabaseResponse;
}
