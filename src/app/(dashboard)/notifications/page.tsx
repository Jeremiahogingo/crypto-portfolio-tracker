import NotificationsView from "@/components/notifications/NotificationsView";
import { getNotifications } from "@/lib/notifications/queries";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const data = await getNotifications();
  return <NotificationsView items={data.items} unreadCount={data.unreadCount} />;
}
