"use client";

import Logo from "./Logo";
import NavigationGroups from "./NavigationGroups";
import LogoutButton from "@/components/auth/LogoutButton";
import type { ShellUser } from "./DashboardShell";

interface SidebarProps {
  user: ShellUser;
}

export default function Sidebar({ user }: SidebarProps) {
  return (
    <aside className="sticky top-0 hidden h-screen w-[240px] shrink-0 flex-col border-r border-border bg-surface px-4 lg:flex">
      <Logo />
      <div className="my-1 h-px bg-border" />
      <div className="flex-1 overflow-y-auto py-6">
        <NavigationGroups />
      </div>
      <div className="border-t border-border py-4">
        <div className="flex items-center gap-3 rounded-xl bg-surface-muted p-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
            {user.initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-text">{user.displayName}</p>
            <p className="mt-0.5 truncate text-[11px] text-secondary">{user.email}</p>
            <LogoutButton className="mt-1 text-[11px] text-secondary transition-colors hover:text-text" />
          </div>
        </div>
      </div>
    </aside>
  );
}
