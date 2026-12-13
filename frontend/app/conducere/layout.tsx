"use client";

import type { ReactNode } from "react";
import { Activity, ChartColumn } from "lucide-react";
import { useRequireRole } from "@/lib/auth";
import { AppShell, type NavItem } from "@/components/aat/shell";

const meniu: NavItem[] = [
  { href: "/conducere", eticheta: "Rapoarte", Icon: ChartColumn },
  { href: "/conducere/live", eticheta: "Vedere live", Icon: Activity },
];

export default function LayoutConducere({ children }: { children: ReactNode }) {
  const { user, allowed } = useRequireRole("conducere");

  if (!allowed) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-ink-mute">Se verifică accesul…</div>;
  }

  return (
    <AppShell user={user} meniu={meniu} eticheta="Conducere" acasa="/conducere">
      {children}
    </AppShell>
  );
}
