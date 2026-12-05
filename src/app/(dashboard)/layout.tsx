// src/app/(dashboard)/layout.tsx
//
// Authenticated dashboard layout. Resolves the current user, enforces the
// onboarding gate, and supplies owner-scoped notification metadata to the
// client shell without performing private-data queries in Client Components.

import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/get-current-user";
import { getUnreadNotificationCount } from "@/lib/notifications/queries";
import DashboardShell from "@/components/layout/DashboardShell";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getCurrentUser();

  if (!session) redirect("/login");

  const { auth, profile } = session;

  if (!profile?.onboardedAt) {
    redirect("/onboarding");
  }

  const displayName =
    profile.displayName?.trim() || auth.email?.split("@")[0] || "Account";

  const initials = displayName
    .split(/\s+/)
    .map((part) => part[0])
    .filter(Boolean)
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const unreadCount = await getUnreadNotificationCount(auth.id);

  return (
    <DashboardShell
      user={{ email: auth.email ?? "", displayName, initials }}
      unreadCount={unreadCount}
    >
      {children}
    </DashboardShell>
  );
}
