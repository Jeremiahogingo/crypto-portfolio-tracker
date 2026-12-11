"use client";

import { useState, useEffect } from "react";
import Sidebar from "./Sidebar";
import MobileSidebar from "./MobileSidebar";
import Navbar from "./Navbar";

export interface ShellUser {
  email: string;
  displayName: string;
  initials: string;
}

interface DashboardShellProps {
  user: ShellUser;
  unreadCount: number;
  children: React.ReactNode;
}

export default function DashboardShell({
  user,
  unreadCount,
  children,
}: DashboardShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) setMobileOpen(false);
    };
    window.addEventListener("resize", handleResize, { passive: true });
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  return (
    <div className="min-h-screen bg-background lg:flex">
      <Sidebar user={user} />
      <MobileSidebar
        user={user}
        isOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
      />
      <div className="min-w-0 flex-1">
        <Navbar
          user={user}
          unreadCount={unreadCount}
          onMenuToggle={() => setMobileOpen(true)}
        />
        <main className="mx-auto w-full max-w-[1480px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
