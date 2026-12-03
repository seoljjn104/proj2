import { Suspense, type ReactNode } from "react";
import AppNav from "@/components/layout/AppNav";
import TopBar from "@/components/layout/TopBar";
import MobileTabBar from "@/components/layout/MobileTabBar";
import PageTransition from "@/components/layout/PageTransition";
import SkipLink from "@/components/ui/SkipLink";
import SessionGuard from "@/components/layout/SessionGuard";
import BreakUiToggle from "@/components/dev/BreakUiToggle";
import { NotificationsProvider } from "@/hooks/useNotifications";
import { PresenceProvider } from "@/hooks/usePresence";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <PresenceProvider>
      <NotificationsProvider>
        <div className="min-h-dvh lg:flex">
          <SkipLink />
          <SessionGuard />
          <AppNav />
          <div className="flex min-w-0 flex-1 flex-col">
            <TopBar />
            <main id="main" className="flex min-w-0 flex-1 flex-col pb-[calc(6rem+env(safe-area-inset-bottom,0px))] lg:pb-0">
              <PageTransition>{children}</PageTransition>
            </main>
          </div>
          <MobileTabBar />
          {process.env.NODE_ENV !== "production" && (
            <Suspense fallback={null}>
              <BreakUiToggle />
            </Suspense>
          )}
        </div>
      </NotificationsProvider>
    </PresenceProvider>
  );
}
