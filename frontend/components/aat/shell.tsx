"use client";
// Cadrul paginilor de coordonator și conducere: meniul lateral (deschis după logare pe ecrane late; apoi se închide
// și se deschide doar din buton, starea rămâne aceeași de la o pagină la alta) și antetul fiecărei pagini.
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useSyncExternalStore, type ComponentType, type ReactNode } from "react";
import { LogOut, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { logout, roleLabel, type User } from "@/lib/auth";
import { MENIU_KEY } from "@/lib/store";

export type NavItem = {
  href: string;
  eticheta: string;
  Icon: ComponentType<{ className?: string; strokeWidth?: number; "aria-hidden"?: boolean }>;
  numar?: number;
};

const EVENIMENT = "aat-meniu";

function citeste() {
  try {
    const v = localStorage.getItem(MENIU_KEY);
    // nimic salvat (imediat după logare): deschis, cu excepția telefonului, unde meniul ar acoperi pagina
    if (v === null) return window.matchMedia("(min-width: 768px)").matches;
    return v === "1";
  } catch {
    return false;
  }
}

function aboneaza(cb: () => void) {
  window.addEventListener(EVENIMENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENIMENT, cb);
    window.removeEventListener("storage", cb);
  };
}

function seteaza(deschis: boolean) {
  try {
    localStorage.setItem(MENIU_KEY, deschis ? "1" : "0");
  } catch {
    // fără stocare: meniul rămâne cum e până la reîncărcare
  }
  window.dispatchEvent(new Event(EVENIMENT));
}

type Shell = { deschis: boolean; comuta: () => void; inAsteptare: number };
const ShellContext = createContext<Shell>({ deschis: false, comuta: () => {}, inAsteptare: 0 });
export const useShell = () => useContext(ShellContext);

export function AppShell({
  user,
  meniu,
  eticheta,
  acasa,
  inAsteptare = 0,
  children,
}: {
  user: User | null;
  meniu: NavItem[];
  eticheta: string;
  acasa: string;
  inAsteptare?: number;
  children: ReactNode;
}) {
  const deschis = useSyncExternalStore(aboneaza, citeste, () => false);
  const pathname = usePathname();
  const router = useRouter();
  const comuta = () => seteaza(!deschis);
  const initiale = (user?.name ?? "")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  function iesire() {
    logout();
    router.replace("/login");
  }

  return (
    <ShellContext.Provider value={{ deschis, comuta, inAsteptare }}>
      <div className="flex min-h-screen bg-page text-ink">
        {deschis && (
          <>
            {/* pe telefon meniul acoperă pagina; un clic în afara lui îl închide */}
            <button type="button" aria-label="Închide meniul" onClick={comuta} className="fixed inset-0 z-30 bg-navy/30 md:hidden" />
            <aside className="fixed inset-y-0 left-0 z-40 flex w-[248px] shrink-0 flex-col gap-6 overflow-y-auto bg-navy px-3 py-5 md:sticky md:top-0 md:h-screen">
              <div className="flex items-center justify-between gap-2 pl-2">
                <Link href={acasa} className="shrink-0">
                  <Image src="/logo.png" alt="Autism Transilvania" width={87} height={46} priority className="h-10 w-auto" />
                </Link>
                <button
                  type="button"
                  onClick={comuta}
                  aria-label="Închide meniul"
                  title="Închide meniul"
                  className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-[#9AA3B5] transition-colors hover:bg-navy-hover hover:text-white"
                >
                  <PanelLeftClose className="size-4" strokeWidth={1.5} aria-hidden />
                </button>
              </div>
              <nav aria-label={eticheta} className="flex flex-col gap-0.5">
                {meniu.map(({ href, eticheta: text, Icon, numar }) => {
                  const activ = href === acasa ? pathname === href : pathname.startsWith(href);
                  return (
                    <Link
                      key={href}
                      href={href}
                      aria-current={activ ? "page" : undefined}
                      onClick={() => {
                        if (window.matchMedia("(max-width: 767px)").matches) seteaza(false);
                      }}
                      className={`flex h-9 items-center gap-2.5 rounded-lg px-3 text-sm transition-colors ${
                        activ
                          ? "bg-navy-soft text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                          : "text-[#C3CAD6] hover:bg-navy-hover hover:text-white"
                      }`}
                    >
                      <Icon className="size-4" strokeWidth={1.5} aria-hidden />
                      <span className="flex-1">{text}</span>
                      {numar ? <span className="num text-xs text-brand-orange">{numar}</span> : null}
                    </Link>
                  );
                })}
              </nav>
              <div className="mt-auto flex items-center gap-2.5 border-t border-white/8 px-2 pt-3">
                <span
                  aria-hidden="true"
                  className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-orange text-xs font-semibold text-navy"
                >
                  {initiale}
                </span>
                <div className="min-w-0 flex-1 leading-tight">
                  <div className="truncate text-sm text-white">{user?.name}</div>
                  <div className="text-xs text-[#9AA3B5]">{user && roleLabel[user.role]}</div>
                </div>
                <button
                  type="button"
                  onClick={iesire}
                  aria-label="Ieși din cont"
                  title="Ieși din cont"
                  className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-[#9AA3B5] transition-colors hover:bg-navy-hover hover:text-white"
                >
                  <LogOut className="size-4" strokeWidth={1.5} aria-hidden />
                </button>
              </div>
            </aside>
          </>
        )}
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </ShellContext.Provider>
  );
}

// Conținutul paginii: centrat după spațiul rămas lângă meniu
export function Pagina({ children, className = "gap-6" }: { children: ReactNode; className?: string }) {
  return <main className={`mx-auto flex w-full max-w-[1192px] flex-col px-5 pt-7 pb-10 md:px-8 ${className}`}>{children}</main>;
}

// Titlul paginii; cât timp meniul e închis, butonul care îl deschide stă lângă titlu
export function PageHeader({ titlu, subtitlu, actiuni }: { titlu: ReactNode; subtitlu?: ReactNode; actiuni?: ReactNode }) {
  const { deschis, comuta, inAsteptare } = useShell();
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex items-start gap-3">
        {!deschis && (
          <button
            type="button"
            onClick={comuta}
            aria-label={inAsteptare ? `Deschide meniul, ${inAsteptare} aprobări în așteptare` : "Deschide meniul"}
            title="Deschide meniul"
            className="relative -mt-0.5 flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-hair-strong bg-white text-ink-soft transition-colors hover:bg-page hover:text-ink"
          >
            <PanelLeftOpen className="size-4" strokeWidth={1.5} aria-hidden />
            {inAsteptare > 0 && (
              <span aria-hidden="true" className="absolute -top-1 -right-1 size-3 rounded-full border-2 border-page bg-brand-orange" />
            )}
          </button>
        )}
        <div>
          <h1 className="text-[28px] leading-[1.15] font-medium">{titlu}</h1>
          {subtitlu && <p className="mt-1.5 text-sm text-ink-soft">{subtitlu}</p>}
        </div>
      </div>
      {actiuni && <div className="flex flex-wrap items-center gap-2">{actiuni}</div>}
    </header>
  );
}
