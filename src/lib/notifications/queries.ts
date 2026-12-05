import "server-only";

import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { notifications } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/get-current-user";

export async function getUnreadNotificationCount(userId: string): Promise<number> {
  const [result] = await db.select({
    count: sql<number>`count(*)::int`,
  }).from(notifications)
    .where(and(
      eq(notifications.userId, userId),
      isNull(notifications.readAt),
    ));

  return result?.count ?? 0;
}

export async function getNotifications(limit = 30) {
  const session = await getCurrentUser();
  if (!session) return { items: [], unreadCount: 0 };

  const safeLimit = Math.min(Math.max(Math.trunc(limit), 1), 100);
  const [items, unreadCount] = await Promise.all([
    db.select({
      id: notifications.id, title: notifications.title,
      message: notifications.message, createdAt: notifications.createdAt,
      readAt: notifications.readAt, symbol: notifications.symbol,
      emailStatus: notifications.emailStatus,
    }).from(notifications)
      .where(eq(notifications.userId, session.auth.id))
      .orderBy(desc(notifications.createdAt)).limit(safeLimit),
    getUnreadNotificationCount(session.auth.id),
  ]);

  return { items, unreadCount };
}
