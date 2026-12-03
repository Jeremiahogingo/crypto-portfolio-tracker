"use client";

import { useTransition } from "react";
import { markAllNotificationsRead, markNotificationRead } from "@/lib/actions/notifications";

type Item = {
  id: string; title: string; message: string; createdAt: Date;
  readAt: Date | null; symbol: string; emailStatus: string;
};

export default function NotificationsView({ items, unreadCount }: { items: Item[]; unreadCount: number }) {
  const [pending, startTransition] = useTransition();

  return (
    <section className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text">Notifications</h1>
          <p className="mt-1 text-sm text-secondary">{unreadCount} unread</p>
        </div>
        <button disabled={pending || unreadCount === 0}
          onClick={() => startTransition(() => { void markAllNotificationsRead(); })}
          className="rounded-lg border border-white/10 px-3 py-2 text-sm text-text disabled:opacity-50">
          Mark all as read
        </button>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-white/10 p-8 text-center">
          <p className="font-medium text-text">You are all caught up</p>
          <p className="mt-1 text-sm text-secondary">Price-alert notifications will appear here.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li key={item.id} className={`rounded-xl border p-4 ${item.readAt ? "border-white/5 bg-surface" : "border-primary/30 bg-primary/5"}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-text">{item.title}</p>
                  <p className="mt-1 text-sm text-secondary">{item.message}</p>
                  <p className="mt-2 text-xs text-secondary">{new Date(item.createdAt).toLocaleString()} · Email: {item.emailStatus}</p>
                </div>
                {!item.readAt && (
                  <button disabled={pending}
                    onClick={() => startTransition(() => { void markNotificationRead(item.id); })}
                    className="shrink-0 text-xs text-primary hover:underline">
                    Mark read
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
