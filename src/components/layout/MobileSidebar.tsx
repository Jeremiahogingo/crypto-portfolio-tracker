"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import Logo from "./Logo";
import NavigationGroups from "./NavigationGroups";
import LogoutButton from "@/components/auth/LogoutButton";
import type { ShellUser } from "./DashboardShell";

interface MobileSidebarProps {
  user: ShellUser;
  isOpen: boolean;
  onClose: () => void;
}

export default function MobileSidebar({
  user,
  isOpen,
  onClose,
}: MobileSidebarProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 lg:hidden" role="presentation">
      <button
        type="button"
        style={{ backgroundColor: "var(--app-overlay)" }}
        className="absolute inset-0 h-full w-full backdrop-blur-[2px]"
        onClick={onClose}
        aria-label="Close navigation"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Main navigation"
        className="absolute inset-y-0 left-0 flex w-[min(86vw,300px)] flex-col border-r border-border bg-surface px-4 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <Logo />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="rounded-lg p-2 text-secondary transition-colors hover:bg-surface-muted hover:text-text"
          >
            <X size={19} />
          </button>
        </div>
        <div className="my-1 h-px bg-border" />
        <div className="flex-1 overflow-y-auto py-6">
          <NavigationGroups onNavigate={onClose} />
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
    </div>
  );
}
