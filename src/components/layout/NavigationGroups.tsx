"use client";

import {
  BarChart3,
  Bell,
  LayoutDashboard,
  Newspaper,
  Settings2,
  Star,
  TrendingUp,
  Wallet,
} from "lucide-react";
import NavItem from "./NavItem";

const NAVIGATION_GROUPS = [
  {
    label: "Overview",
    items: [
      { icon: LayoutDashboard, label: "Dashboard", href: "/" },
      { icon: Wallet, label: "Portfolio", href: "/portfolio" },
      { icon: TrendingUp, label: "Markets", href: "/markets" },
      { icon: BarChart3, label: "Analytics", href: "/analytics" },
    ],
  },
  {
    label: "Track",
    items: [
      { icon: Star, label: "Watchlist", href: "/watchlist" },
      { icon: Bell, label: "Alerts", href: "/alerts" },
    ],
  },
  {
    label: "Discover",
    items: [{ icon: Newspaper, label: "News", href: "/news" }],
  },
  {
    label: "Account",
    items: [{ icon: Settings2, label: "Settings", href: "/settings" }],
  },
] as const;

interface NavigationGroupsProps {
  onNavigate?: () => void;
}

export default function NavigationGroups({
  onNavigate,
}: NavigationGroupsProps) {
  return (
    <nav aria-label="Main navigation" className="space-y-6">
      {NAVIGATION_GROUPS.map((group) => (
        <section key={group.label} aria-label={group.label}>
          <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
            {group.label}
          </p>
          <div className="space-y-1">
            {group.items.map((item) => (
              <NavItem
                key={item.href}
                icon={item.icon}
                label={item.label}
                href={item.href}
                onClick={onNavigate}
              />
            ))}
          </div>
        </section>
      ))}
    </nav>
  );
}
