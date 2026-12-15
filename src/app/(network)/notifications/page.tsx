import { redirect } from "next/navigation";
import { NotificationsView } from "@/features/messaging/notifications-view";
import { MarkAllReadButton } from "@/features/messaging/mark-all-read";
import { DirectoryMasthead } from "@/features/identiti/directory-masthead";
import { getAuthContext } from "@/lib/data/query";
import { listNotifications } from "@/lib/data/network";

export default async function NotificationsPage() {
  const session = await getAuthContext();
  if (!session.userId) redirect("/auth/sign-in?next=/notifications");
  const items = await listNotifications(session.userId);
  return (
    <div>
      <DirectoryMasthead
        micro="Notifications"
        title="What needs you"
        body="Follows, applications, messages and verification updates from the live network."
      >
        {items.data.some((item) => !item.readAt) ? <MarkAllReadButton /> : null}
      </DirectoryMasthead>
      <NotificationsView items={items.data} />
    </div>
  );
}
