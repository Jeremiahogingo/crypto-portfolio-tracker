"use client";

import { useTransition } from "react";
import { CheckCheck, Check } from "lucide-react";
import { markAllNotificationsRead, markNotificationRead } from "@/lib/actions/notifications";
import PageHeader from "@/components/ui/PageHeader";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import EmptyState from "@/components/ui/EmptyState";
import Badge from "@/components/ui/Badge";

type Item = {
  id: string;
  title: string;
  message: string;
  createdAt: Date;
  readAt: Date | null;
  symbol: string;
  emailStatus: string;
};

export default function NotificationsView({
  items,
  unreadCount,
}: {
  items: Item[];
  unreadCount: number;
}) {
  const [pending, startTransition] = useTransition();

  return (
    <section className="space-y-6">
      <PageHeader
        eyebrow="Inbox"
        title="Notifications"
        description={`${unreadCount} unread · Price-alert updates and delivery status for your account.`}
        actions={
          <Button
            variant="secondary"
            size="sm"
            disabled={pending || unreadCount === 0}
            onClick={() => startTransition(() => { void markAllNotificationsRead(); })}
          >
            <CheckCheck size={15} /> Mark all as read
          </Button>
        }
      />

      {items.length === 0 ? (
        <Card>
          <EmptyState
            icon="✓"
            title="You are all caught up"
            description="Price-alert notifications will appear here."
          />
        </Card>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li key={item.id}>
              <Card className={item.readAt ? "" : "border-primary/25 bg-primary/[0.035]"}>
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-text">{item.title}</p>
                      {!item.readAt && <Badge variant="primary">New</Badge>}
                    </div>
                    <p className="mt-1.5 text-sm leading-6 text-secondary">{item.message}</p>
                    <p className="mt-3 text-xs text-muted">
                      {new Date(item.createdAt).toLocaleString()} · Email: {item.emailStatus}
                    </p>
                  </div>
                  {!item.readAt && (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={pending}
                      onClick={() => startTransition(() => { void markNotificationRead(item.id); })}
                      aria-label={`Mark notification ${item.title} as read`}
                    >
                      <Check size={15} /> <span className="hidden sm:inline">Mark read</span>
                    </Button>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
