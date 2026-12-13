"use client";

import { useId, useState, type ReactNode } from "react";
import { CircleAlert, CircleStop, Clock } from "lucide-react";
import { minSec } from "@/components/aat/ui";
import { useServerNow } from "@/lib/clock";
import { ora } from "@/lib/format";

export type SedintaDeschisa = {
  session_id: number;
  child: string;
  therapist: string;
  same_therapist: boolean;
  start_real: string;
};

const motive = ["A uitat să oprească", "Start din greșeală", "Altul"];

const butonPrincipal =
  "flex h-[52px] cursor-pointer items-center justify-center rounded-[10px] bg-act px-4 text-base font-medium text-white transition-colors hover:bg-act-ink disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-act";
const butonOprire =
  "flex h-[52px] cursor-pointer items-center justify-center rounded-[10px] bg-navy px-4 text-base font-medium text-white transition-colors hover:bg-navy-soft disabled:cursor-not-allowed disabled:opacity-45";
const butonSecundar =
  "flex h-[52px] cursor-pointer items-center justify-center rounded-[10px] border border-hair-strong bg-white px-[18px] text-base font-medium text-ink transition-colors hover:bg-page";

// Fereastră de jos (pe telefon) / centrată (pe ecrane late)
export function Sheet({ titlu, icon, children }: { titlu: ReactNode; icon: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy/45 lg:items-center lg:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        className="flex max-h-[92vh] w-full max-w-[480px] flex-col gap-3.5 overflow-y-auto rounded-t-2xl bg-white px-5 pt-2.5 pb-6 text-ink lg:rounded-2xl lg:pt-6"
      >
        <span aria-hidden="true" className="mx-auto h-1 w-10 shrink-0 rounded-full bg-[#DDE2EA] lg:hidden" />
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#FFF3E6] text-brand-orange-dark"
          >
            {icon}
          </span>
          <h2 id={id} className="mt-1.5 text-lg leading-[1.3] font-medium">
            {titlu}
          </h2>
        </div>
        {children}
      </div>
    </div>
  );
}

export function PreluareModal({
  open,
  acum,
  onCancel,
  onConfirm,
}: {
  open: SedintaDeschisa[];
  acum: string;
  onCancel: () => void;
  onConfirm: (motiv: string) => void;
}) {
  const [confirmat, setConfirmat] = useState(false);
  const [motiv, setMotiv] = useState("");
  const [detalii, setDetalii] = useState("");
  const [trimit, setTrimit] = useState(false);
  const motivFinal = motiv === "Altul" ? detalii.trim() : motiv;
  const unul = open.length === 1 ? open[0] : null;
  const dela = unul && !unul.same_therapist ? unul.therapist : null;

  const titlu = unul
    ? unul.same_therapist
      ? `${unul.child} are încă o ședință pornită de tine`
      : `${unul.child} e încă în ședință cu ${unul.therapist}`
    : "Ședința anterioară este încă deschisă";

  return (
    <Sheet titlu={titlu} icon={<CircleAlert className="size-4" strokeWidth={1.5} />}>
      {open.map((o) => (
        <p key={o.session_id} className="text-sm leading-[21px] text-ink-soft">
          {o.same_therapist ? (
            <>
              Ai pornit-o la <span className="num">{ora(o.start_real)}</span> și nu ai oprit-o.
            </>
          ) : (
            <>
              {open.length > 1 ? `${o.child}: ședința` : "Ședința"} lui {o.therapist} a pornit la{" "}
              <span className="num">{ora(o.start_real)}</span> și nu a fost oprită.
            </>
          )}
        </p>
      ))}
      <p className="text-sm leading-[21px] text-ink-soft">
        Dacă ai preluat copilul, ea se închide acum (<span className="num">{acum}</span>), a ta pornește, iar coordonatorul primește cazul
        spre aprobare. Ora înregistrată rămâne vizibilă și dacă se corectează.
      </p>

      <label
        className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-[10px] border px-3.5 text-[15px] transition-colors ${
          confirmat ? "border-act bg-act-tint" : "border-[rgb(17_24_39/0.16)] bg-white"
        }`}
      >
        <input type="checkbox" checked={confirmat} onChange={(e) => setConfirmat(e.target.checked)} className="size-5 accent-[#2A72AE]" />
        Am preluat copilul{dela ? ` de la ${dela}` : ""}
      </label>

      <div>
        <div className="text-[13px] text-ink-soft">Motiv</div>
        <div role="group" aria-label="Motiv" className="mt-2 flex flex-wrap gap-2">
          {motive.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={motiv === m}
              onClick={() => setMotiv(m)}
              className={`h-10 cursor-pointer rounded-full border px-3.5 text-sm transition-colors ${
                motiv === m ? "border-act bg-act-tint text-act-deep" : "border-[rgb(17_24_39/0.16)] bg-white text-ink hover:bg-page"
              }`}
            >
              {m}
            </button>
          ))}
        </div>
        {motiv === "Altul" && (
          <textarea
            value={detalii}
            onChange={(e) => setDetalii(e.target.value)}
            placeholder="Scrie motivul"
            aria-label="Motivul preluării"
            rows={3}
            className="mt-3 w-full rounded-[10px] border border-[rgb(17_24_39/0.16)] bg-white p-3 text-base outline-none focus-visible:border-act focus-visible:ring-3 focus-visible:ring-act/30"
          />
        )}
      </div>

      <div className="flex gap-2.5">
        <button type="button" onClick={onCancel} className={butonSecundar}>
          Renunță
        </button>
        <button
          type="button"
          disabled={!confirmat || !motivFinal || trimit}
          onClick={() => {
            setTrimit(true);
            onConfirm(motivFinal);
          }}
          className={`${butonPrincipal} flex-1`}
        >
          {trimit ? "Se pornește…" : "Preiau ședința"}
        </button>
      </div>
    </Sheet>
  );
}

export function ConfirmareOra({ mesaj, onCancel, onConfirm }: { mesaj: string; onCancel: () => void; onConfirm: () => void }) {
  const [trimit, setTrimit] = useState(false);
  return (
    <Sheet titlu="Pornești în afara orarului?" icon={<Clock className="size-4" strokeWidth={1.5} />}>
      <p className="text-sm leading-[21px] text-ink-soft">{mesaj}</p>
      <p className="text-sm leading-[21px] text-ink-soft">Dacă pornești oricum, ședința ajunge la coordonator spre verificare.</p>
      <div className="flex gap-2.5">
        <button type="button" onClick={onCancel} className={butonSecundar}>
          Renunță
        </button>
        <button
          type="button"
          disabled={trimit}
          onClick={() => {
            setTrimit(true);
            onConfirm();
          }}
          className={`${butonPrincipal} flex-1`}
        >
          Pornește oricum
        </button>
      </div>
    </Sheet>
  );
}

// Confirmare înainte de Stop: ședința se oprește doar dacă terapeutul confirmă
export function ConfirmareStop({
  copil,
  start,
  minutePlan,
  onCancel,
  onConfirm,
}: {
  copil: string;
  start?: string | null;
  minutePlan: number;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const now = useServerNow();
  const [trimit, setTrimit] = useState(false);
  const sec = now !== null && start ? Math.max(0, (now - Date.parse(start)) / 1000) : null;
  return (
    <Sheet titlu={`Oprești ședința cu ${copil}?`} icon={<CircleStop className="size-4" strokeWidth={1.5} />}>
      <p className="text-sm leading-[21px] text-ink-soft">
        Pornită la <span className="num">{ora(start)}</span>
        {sec !== null && (
          <>
            {" "}
            · până acum <span className="num">{minSec(sec)}</span> din <span className="num">{minutePlan}</span> min
          </>
        )}
        . Ora de oprire se salvează acum; după aceea o mai poate corecta doar coordonatorul.
      </p>
      {sec !== null && sec < 180 && (
        <p className="text-sm leading-[21px] text-brand-orange-dark">
          Ședința a durat sub 3 minute, așa că ajunge la coordonator spre verificare.
        </p>
      )}
      <div className="flex gap-2.5">
        <button type="button" onClick={onCancel} className={butonSecundar}>
          Continuă ședința
        </button>
        <button
          type="button"
          disabled={trimit}
          onClick={() => {
            setTrimit(true);
            onConfirm();
          }}
          className={`${butonOprire} flex-1`}
        >
          {trimit ? "Se oprește…" : "Oprește ședința"}
        </button>
      </div>
    </Sheet>
  );
}
