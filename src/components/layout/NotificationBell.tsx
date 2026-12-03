"use client";

import { usePathname } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { useNotifications } from "@/hooks/useNotifications";
import NavItem from "./NavItem";
import { NotificationsIcon } from "./icons";

interface Props {
  collapsed?: boolean;
  onNavigate?: () => void;
}

/**
 * Navigation row for /notifications. The count comes from the shared
 * notifications store, which already listens to Realtime — no polling and no
 * query on every route change.
 */
export default function NotificationBell({ collapsed = false, onNavigate }: Props) {
  const { user, loading } = useAuth();
  const { unread } = useNotifications();
  const pathname = usePathname();

  if (loading || !user) return null;

  const badge =
    unread > 0 ? (
      <span className="inline-flex min-w-6 items-center justify-center rounded-full bg-teal-700 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-onbrand">
        {unread > 99 ? "99+" : unread}
      </span>
    ) : null;

  return (
    <NavItem
      href="/notifications"
      label="Notifications"
      icon={NotificationsIcon}
      active={pathname === "/notifications"}
      collapsed={collapsed}
      ariaLabel={
        unread > 0 ? `Notifications, ${unread} unread` : "Notifications"
      }
      badge={badge}
      onClick={onNavigate}
    />
  );
}
