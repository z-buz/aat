// Piese mici, comune paginilor de coordonator și conducere
import type { ReactNode } from "react";

export function Panou({
  titlu,
  id,
  dreapta,
  children,
  className = "",
  fara = false,
}: {
  titlu?: ReactNode;
  id?: string;
  dreapta?: ReactNode;
  children: ReactNode;
  className?: string;
  /** fără padding: tabele și liste care merg până la margine */
  fara?: boolean;
}) {
  return (
    <section
      aria-labelledby={titlu && id ? id : undefined}
      className={`min-w-0 rounded-xl border border-hair bg-white ${fara ? "overflow-hidden" : "p-5"} ${className}`}
    >
      {titlu && (
        <div className={`flex flex-wrap items-center justify-between gap-3 ${fara ? "border-b border-hair px-5 py-4" : ""}`}>
          <h2 id={id} className="text-base font-medium">
            {titlu}
          </h2>
          {dreapta}
        </div>
      )}
      {children}
    </section>
  );
}

export type Ton = "activ" | "incheiat" | "programat" | "atentie" | "liniste" | "verde" | "rosu";

const tonuri: Record<Ton, string> = {
  activ: "bg-act",
  incheiat: "bg-quiet",
  programat: "border border-planned",
  atentie: "bg-brand-orange-dark",
  liniste: "bg-[#DDE2EA]",
  verde: "bg-[#16A34A]",
  rosu: "bg-[#DC2626]",
};

export function Punct({ ton, className = "" }: { ton: Ton; className?: string }) {
  return <span aria-hidden="true" className={`inline-block size-2 shrink-0 rounded-full ${tonuri[ton]} ${className}`} />;
}

export function Stare({ ton, children }: { ton: Ton; children: ReactNode }) {
  return (
    <span className="flex items-center gap-2">
      <Punct ton={ton} />
      {children}
    </span>
  );
}

export function Segmente<T extends string>({
  optiuni,
  valoare,
  onChange,
  eticheta,
  mic = false,
}: {
  optiuni: { cheie: T; text: ReactNode; numar?: number; tonNumar?: "atentie" }[];
  valoare: T;
  onChange: (v: T) => void;
  eticheta: string;
  mic?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={eticheta}
      className={`flex w-fit flex-wrap gap-0.5 bg-segment ${mic ? "rounded-lg p-0.5" : "rounded-[10px] p-1"}`}
    >
      {optiuni.map((o) => {
        const activ = o.cheie === valoare;
        return (
          <button
            key={o.cheie}
            type="button"
            aria-pressed={activ}
            onClick={() => onChange(o.cheie)}
            className={`flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-3 text-sm transition-colors ${
              activ ? "bg-white text-ink shadow-[0_1px_2px_rgba(0,0,0,0.05)]" : "text-ink-soft hover:text-ink"
            }`}
          >
            {o.text}
            {o.numar !== undefined && (
              <span className={`num text-xs ${o.tonNumar === "atentie" && o.numar > 0 ? "text-brand-orange-dark" : "text-ink-mute"}`}>
                {o.numar}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

// Formatare de numere ca în model: „2 896”
export function nr(n: number) {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

// Cronometru scurt: „5:12”, „51:03”, „75:10”
export function minSec(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
