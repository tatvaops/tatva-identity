"use client";

import Link from "next/link";
import { useTransition, type ReactNode } from "react";
import { markNotificationRead } from "@/lib/actions/growth";

/**
 * A row of the Today panel. When the row stands for unread notifications (an application that
 * changed, a check result), opening it marks them read, as opening them on /notifications does,
 * so the row is gone the next time the member lands here.
 */
export function TodayRowLink({
  href,
  markRead,
  className,
  children,
}: Readonly<{ href: string; markRead?: readonly string[]; className?: string; children: ReactNode }>) {
  const [, start] = useTransition();
  return (
    <Link
      href={href}
      className={className}
      onClick={() => {
        if (!markRead || markRead.length === 0) return;
        const ids = [...markRead];
        start(async () => {
          for (const id of ids) await markNotificationRead(id);
        });
      }}
    >
      {children}
    </Link>
  );
}
