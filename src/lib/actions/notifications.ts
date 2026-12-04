"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { notifications } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/get-current-user";

const IdSchema = z.string().uuid();

export async function markNotificationRead(id: string) {
  const session = await getCurrentUser();
  if (!session) return { error: "Not authenticated" };
  const parsed = IdSchema.safeParse(id);
  if (!parsed.success) return { error: "Invalid notification" };

  await db.update(notifications).set({ readAt: new Date() })
    .where(and(
      eq(notifications.id, parsed.data),
      eq(notifications.userId, session.auth.id),
      isNull(notifications.readAt),
    ));
  revalidatePath("/notifications");
  revalidatePath("/", "layout");
  return { success: true };
}

export async function markAllNotificationsRead() {
  const session = await getCurrentUser();
  if (!session) return { error: "Not authenticated" };

  await db.update(notifications).set({ readAt: new Date() })
    .where(and(
      eq(notifications.userId, session.auth.id),
      isNull(notifications.readAt),
    ));
  revalidatePath("/notifications");
  return { success: true };
}
