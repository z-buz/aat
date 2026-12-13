"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Activity, Calendar, CircleCheck, LayoutDashboard, Shuffle, Users } from "lucide-react";
import { api } from "@/lib/api";
import { useRequireRole } from "@/lib/auth";
import { AppShell, type NavItem } from "@/components/aat/shell";

export default function LayoutCoordonator({ children }: { children: ReactNode }) {
  const { user, allowed } = useRequireRole("coordonator");
  const token = user?.token;
  const [inAsteptare, setInAsteptare] = useState(0);

  useEffect(() => {
    if (!token) return;
    const incarca = () =>
      api<unknown[]>("/exceptions", {}, token)
        .then((l) => setInAsteptare(l.length))
        .catch(() => {});
    incarca();
    const id = setInterval(incarca, 10000);
    return () => clearInterval(id);
  }, [token]);

  if (!allowed) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-ink-mute">Se verifică accesul…</div>;
  }

  const meniu: NavItem[] = [
    { href: "/coordonator", eticheta: "Panou general", Icon: LayoutDashboard },
    { href: "/coordonator/programari", eticheta: "Programări", Icon: Calendar },
    { href: "/coordonator/live", eticheta: "Vedere live", Icon: Activity },
    { href: "/coordonator/aprobari", eticheta: "Aprobări", Icon: CircleCheck, numar: inAsteptare },
    { href: "/coordonator/planificare", eticheta: "Planificare", Icon: Shuffle },
    { href: "/coordonator/resurse", eticheta: "Resurse", Icon: Users },
  ];

  return (
    <AppShell user={user} meniu={meniu} eticheta="Coordonator" acasa="/coordonator" inAsteptare={inAsteptare}>
      {children}
    </AppShell>
  );
}
