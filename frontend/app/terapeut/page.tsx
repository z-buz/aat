"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { LogOut } from "lucide-react";
import { toast } from "sonner";
import { ApiError, api, errorMessage, post } from "@/lib/api";
import { serverNow, syncServerTime, useServerNow } from "@/lib/clock";
import { dataLunga, interval, ora, ziIso } from "@/lib/format";
import { logout, useRequireRole } from "@/lib/auth";
import type { OrarApi, ProgramareApi, SedintaApi } from "@/lib/types";
import { ConfirmareOra, ConfirmareStop, PreluareModal, type SedintaDeschisa } from "@/components/PreluareModal";
import { minSec } from "@/components/aat/ui";

type Stare = "programat" | "activ" | "incheiat";

// Un card = o ședință (individuală) sau toți copiii unui grup, la aceeași oră
type Card = {
  key: string;
  items: ProgramareApi[];
  start: string;
  end: string;
  minute: number;
  nume: string;
  stare: Stare;
  sedinta: SedintaApi | null;
  deSosit: ProgramareApi[];
  dePredat: ProgramareApi[];
};

function carduri(items: ProgramareApi[]): Card[] {
  const map = new Map<string, ProgramareApi[]>();
  for (const i of items) {
    const key = i.is_group ? `g${i.group_id}-${i.start_planned}` : `a${i.id}`;
    map.set(key, [...(map.get(key) ?? []), i]);
  }
  return [...map.entries()].map(([key, lst]) => {
    const sesiuni = lst.map((i) => i.session).filter((s): s is SedintaApi => !!s && s.status !== "ANULATA");
    const activa = sesiuni.find((s) => s.status === "ACTIVA");
    const incheiat = !activa && sesiuni.length > 0 && sesiuni.length === lst.length;
    return {
      key,
      items: lst,
      start: lst[0].start_planned,
      end: lst[0].end_planned,
      minute: lst[0].planned_minutes,
      nume: lst.map((i) => i.child_name).join(" + "),
      stare: activa ? "activ" : incheiat ? "incheiat" : "programat",
      sedinta: activa ?? sesiuni[0] ?? null,
      deSosit: lst.filter((i) => i.is_first_of_day && !i.child_arrived_at),
      dePredat: lst.filter((i) => i.is_last_of_day && !i.child_handed_over_at),
    };
  });
}

const cuMajuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
// „Ș.” se termină deja cu punct: nu mai punem încă unul la final de propoziție
const cuPunct = (s?: string | null) => (s ? (s.endsWith(".") ? s : `${s}.`) : "");
const nume = (l: ProgramareApi[]) => l.map((i) => i.child_name).join(" și ");
const pePersoana = (c: Card) => (c.items.length > 1 ? `grup · ${c.items.length} copii, o oră de activitate` : "individuală");

const btnMare =
  "flex h-[52px] w-full cursor-pointer items-center justify-center rounded-[10px] text-base font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45";
const btnAlbastru = `${btnMare} bg-act text-white hover:bg-act-ink`;
const btnInchis = `${btnMare} bg-navy text-white hover:bg-navy-soft`;
const btnAlb = `${btnMare} border border-hair-strong bg-white text-ink hover:bg-page`;

function Eticheta({ ton, children, dreapta }: { ton: "activ" | "urmeaza" | "incheiat"; children: ReactNode; dreapta?: ReactNode }) {
  const punct = {
    activ: "bg-act",
    urmeaza: "border-[1.5px] border-act",
    incheiat: "bg-quiet",
  }[ton];
  return (
    <div className="flex items-center justify-between gap-3 text-[13px]">
      <span className={`flex items-center gap-2 ${ton === "activ" ? "text-act-ink" : "text-ink-soft"}`}>
        <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${punct}`} />
        {children}
      </span>
      {dreapta && <span className="num text-ink-soft">{dreapta}</span>}
    </div>
  );
}

const titluCard = "m-0 text-[28px] leading-[1.2] font-medium";
const textCard = "m-0 text-sm leading-[21px] text-ink-soft";

function stareTakeover(s: string) {
  return s === "IN_ASTEPTARE" ? "la coordonator" : s === "APROBAT" ? "aprobată" : "respinsă";
}

// Ședința în curs: cronometru mare și Stop
function AcumActiv({ c, urmatorul, ocupat, onStop }: { c: Card; urmatorul: Card | null; ocupat: boolean; onStop: () => void }) {
  const now = useServerNow();
  const start = c.sedinta?.start_real ? Date.parse(c.sedinta.start_real) : null;
  const sec = now !== null && start !== null ? Math.max(0, (now - start) / 1000) : 0;
  const procent = Math.min(100, (sec / (c.minute * 60)) * 100);
  const peste = Math.floor(sec / 60) - c.minute;
  const preluare = c.items.find((i) => i.takeover)?.takeover;
  const ultima = c.items.filter((i) => i.is_last_of_day);

  return (
    <>
      <Eticheta ton="activ" dreapta={interval(c.start, c.end)}>
        În ședință
      </Eticheta>
      <h2 className={titluCard}>{c.nume}</h2>
      <div>
        <div className="num text-[56px] leading-none text-act-ink" aria-live="off">
          {now === null ? "–" : minSec(sec)}
        </div>
        <div className="mt-1.5 text-[13px] text-ink-mute">
          din <span className="num">{c.minute}</span> min · pornită la <span className="num">{ora(c.sedinta?.start_real)}</span>
          {peste > 0 && (
            <span className="text-brand-orange-dark">
              {" "}
              · <span className="num">+{peste}</span> min peste
            </span>
          )}
        </div>
      </div>
      <div className="h-1.5 rounded-[3px] bg-segment">
        <div className="h-1.5 rounded-[3px] bg-act transition-[width]" style={{ width: `${procent}%` }} />
      </div>
      {preluare && (
        <p className="m-0 rounded-lg bg-[#FFF3E6] px-3 py-2.5 text-[13px] leading-[19px] text-ink-soft">
          Ai preluat-o de la {cuPunct(preluare.closed_session_therapist)} Ședința lui s-a închis la{" "}
          <span className="num">{ora(preluare.closed_at)}</span> și e {stareTakeover(preluare.status)}
        </p>
      )}
      {c.sedinta?.pending_review.length ? (
        <p className="m-0 text-[13px] leading-[19px] text-brand-orange-dark">
          De verificat de coordonator: {c.sedinta.pending_review.join(", ")}
        </p>
      ) : null}
      <button type="button" className={btnInchis} disabled={ocupat} onClick={onStop}>
        Oprește ședința
      </button>
      <p className="m-0 text-[13px] leading-[19px] text-ink-mute">
        {ultima.length > 0 ? (
          `Ultima ședință a lui ${nume(ultima)} azi: după ce o oprești, ${ultima.length > 1 ? "îi predai" : "îl predai"} părintelui`
        ) : urmatorul ? (
          <>
            Urmează {urmatorul.nume} la <span className="num">{ora(urmatorul.start)}</span>
          </>
        ) : (
          "După ea nu mai ai ședințe azi"
        )}
      </p>
    </>
  );
}

// Următoarea ședință: întâi sosirea (dacă e prima a copilului), apoi Start
function AcumUrmeaza({ c, ocupat, onSosit, onStart }: { c: Card; ocupat: boolean; onSosit: () => void; onStart: () => void }) {
  const now = useServerNow();
  const min = now !== null ? Math.round((Date.parse(c.start) - now) / 60000) : null;
  const cand = min === null ? "" : min > 1 ? ` · în ${min} min` : min >= -5 ? " · acum" : ` · trebuia la ${ora(c.start)}`;
  const sosire = c.items.find((i) => i.is_first_of_day && i.child_arrived_at);
  const respinsa = c.items.some((i) => i.session?.status === "ANULATA");

  return (
    <>
      <Eticheta ton="urmeaza" dreapta={interval(c.start, c.end)}>
        Urmează{cand}
      </Eticheta>
      <h2 className={titluCard}>{c.nume}</h2>
      {c.deSosit.length > 0 ? (
        <p className={textCard}>
          <span className="num">{c.minute}</span> min · prima ședință a lui {nume(c.deSosit)} azi. Marchează sosirea, apoi pornește ședința
        </p>
      ) : sosire ? (
        <p className={textCard}>
          A sosit la <span className="num">{ora(sosire.child_arrived_at)}</span>
          {(sosire.child_arrival_delay_minutes ?? 0) > 0 && (
            <>
              {" "}
              · <span className="num text-brand-orange-dark">+{sosire.child_arrival_delay_minutes} min</span> față de program
            </>
          )}
        </p>
      ) : (
        <p className={textCard}>
          <span className="num">{c.minute}</span> min · {pePersoana(c)}
        </p>
      )}
      {c.items[0].status_reason && (
        <p className="m-0 text-[13px] leading-[19px] text-ink-mute">Notă de la coordonator: {c.items[0].status_reason}</p>
      )}
      {respinsa && (
        <p className="m-0 text-[13px] leading-[19px] text-brand-orange-dark">Ședința pornită anterior a fost respinsă de coordonator</p>
      )}
      {c.deSosit.length > 0 ? (
        <button type="button" className={btnAlbastru} disabled={ocupat} onClick={onSosit}>
          A sosit {nume(c.deSosit)}
        </button>
      ) : (
        <button type="button" className={btnAlbastru} disabled={ocupat} onClick={onStart}>
          Pornește ședința
        </button>
      )}
    </>
  );
}

// După ultima ședință a copilului: predarea la părinte
function AcumPredare({ c, ocupat, onPredat }: { c: Card; ocupat: boolean; onPredat: () => void }) {
  const s = c.sedinta;
  return (
    <>
      <Eticheta ton="incheiat" dreapta={s ? interval(s.start_real, s.end_real) : undefined}>
        Încheiată
        {s?.real_minutes != null && (
          <>
            {" "}
            · <span className="num">{s.real_minutes}</span> din <span className="num">{c.minute}</span> min
          </>
        )}
      </Eticheta>
      <h2 className={titluCard}>{nume(c.dePredat)}</h2>
      <p className={textCard}>
        {nume(c.dePredat)} pleacă acasă. Apasă când {c.dePredat.length > 1 ? "i-ai dat" : "l-ai dat"} părintelui; ora intră în raport
      </p>
      <button type="button" className={btnAlbastru} disabled={ocupat} onClick={onPredat}>
        Predat părintelui
      </button>
    </>
  );
}

function AcumGata({ deAzi, onZile }: { deAzi: Card[]; onZile: () => void }) {
  const minute = deAzi.reduce(
    (n, c) => n + c.items.reduce((m, i) => m + (i.session?.status !== "ANULATA" ? (i.session?.real_minutes ?? 0) : 0), 0) / c.items.length,
    0,
  );
  const predari = deAzi.flatMap((c) => c.items.filter((i) => i.child_handed_over_at));
  const ultima = predari.at(-1);
  return (
    <>
      <Eticheta ton="incheiat">{deAzi.length ? "Gata pe azi" : "Azi"}</Eticheta>
      <h2 className="m-0 text-2xl leading-[1.25] font-medium">{deAzi.length ? "Nu mai ai ședințe azi" : "Nu ai ședințe programate azi"}</h2>
      {deAzi.length > 0 && (
        <p className={textCard}>
          <span className="num">{deAzi.length}</span> {deAzi.length === 1 ? "ședință" : "ședințe"},{" "}
          <span className="num">{Math.round(minute)}</span> min reale
          {ultima && (
            <>
              . {ultima.child_name} a fost predat la <span className="num">{ora(ultima.child_handed_over_at)}</span>
            </>
          )}
        </p>
      )}
      <button type="button" className={btnAlb} onClick={onZile}>
        Vezi următoarele zile
      </button>
    </>
  );
}

function LiniaAcum({ ceas, final = false }: { ceas: string; final?: boolean }) {
  return (
    <div role="separator" aria-label={`Acum, ${ceas}`} className={`flex h-[22px] items-center gap-2 px-5 ${final ? "mb-3.5" : ""}`}>
      <span className="num rounded bg-brand-orange px-1.5 text-xs leading-[18px] text-navy">{ceas}</span>
      <span aria-hidden="true" className="h-0.5 flex-1 rounded-[1px] bg-brand-orange" />
    </div>
  );
}

function Rand({ c, urmatorul }: { c: Card; urmatorul: boolean }) {
  const s = c.sedinta;
  const preluare = c.items.find((i) => i.takeover)?.takeover;
  const sosire = c.items.find((i) => i.is_first_of_day && i.child_arrived_at);
  const predare = c.items.find((i) => i.is_last_of_day && i.child_handed_over_at);
  const deVerificat = s?.status === "NECESITA_VERIFICARE";

  let sub: ReactNode = pePersoana(c);
  let atentie = false;
  if (c.stare === "activ") sub = `pornită la ${ora(s?.start_real)}`;
  else if (c.stare === "incheiat") {
    if (preluare) {
      sub = `preluată de la ${preluare.closed_session_therapist} · ${stareTakeover(preluare.status)}`;
      atentie = preluare.status === "IN_ASTEPTARE";
    } else if (deVerificat) {
      sub = `la coordonator: ${s?.pending_review.join(", ")}`;
      atentie = true;
    } else if (c.dePredat.length) {
      sub = "de predat părintelui";
      atentie = true;
    } else if (predare) sub = `predat la ${ora(predare.child_handed_over_at)}`;
  } else if (c.deSosit.length) sub = c.deSosit.length === c.items.length ? "nu a sosit încă" : `${nume(c.deSosit)} nu a sosit încă`;
  else if (sosire)
    sub = `sosit ${ora(sosire.child_arrived_at)}${(sosire.child_arrival_delay_minutes ?? 0) > 0 ? ` · +${sosire.child_arrival_delay_minutes} min` : ""}`;

  const [punct, culoare, text] =
    c.stare === "activ"
      ? ["bg-act", "text-act-ink", "În curs"]
      : c.stare === "incheiat"
        ? ["bg-quiet", "text-ink-soft", s?.real_minutes != null ? `${s.real_minutes} min` : "Încheiată"]
        : urmatorul
          ? ["border-[1.5px] border-act", "text-ink", "Urmează"]
          : ["border border-planned", "text-ink-mute", "Programată"];

  return (
    <div
      className={`grid grid-cols-[52px_minmax(0,1fr)_auto] items-start gap-3 border-t border-[rgb(17_24_39/0.06)] px-5 py-3 ${c.stare === "activ" ? "bg-[#EEF3F9]" : ""}`}
    >
      <div className="num text-sm leading-5">
        {ora(c.start)}
        <div className="text-xs leading-[18px] text-ink-mute">{ora(c.end)}</div>
      </div>
      <div className="min-w-0">
        <div className="text-[15px] leading-5 font-medium">{c.nume}</div>
        <div className={`text-xs leading-[18px] ${atentie ? "text-brand-orange-dark" : "text-ink-mute"}`}>{sub}</div>
      </div>
      <div className={`flex items-center gap-1.5 text-[13px] leading-5 ${culoare}`}>
        <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${punct}`} />
        <span className={c.stare === "incheiat" && s?.real_minutes != null ? "num" : ""}>{deVerificat ? "De verificat" : text}</span>
      </div>
    </div>
  );
}

export default function TerapeutPage() {
  const { user, allowed } = useRequireRole("terapeut");
  const token = user?.token;
  const acum = useServerNow();
  const [tab, setTab] = useState<"azi" | "viitoare">("azi");
  const [items, setItems] = useState<ProgramareApi[]>([]);
  const [incarcat, setIncarcat] = useState(false);
  const [ocupat, setOcupat] = useState(false);
  const [preluare, setPreluare] = useState<{ card: Card; open: SedintaDeschisa[]; outside: boolean } | null>(null);
  const [confirmOra, setConfirmOra] = useState<{ card: Card; mesaj: string } | null>(null);
  const [deOprit, setDeOprit] = useState<Card | null>(null);

  const incarca = useCallback(async () => {
    if (!token) return;
    try {
      const r = await api<OrarApi>("/schedule/me", {}, token);
      syncServerTime(r.server_time);
      setItems(r.items);
      setIncarcat(true);
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 401)) toast.error(errorMessage(e), { id: "incarcare" });
    }
  }, [token]);

  useEffect(() => {
    const prima = setTimeout(incarca, 0);
    const id = setInterval(incarca, 15000);
    const vizibil = () => document.visibilityState === "visible" && incarca();
    document.addEventListener("visibilitychange", vizibil);
    return () => {
      clearTimeout(prima);
      clearInterval(id);
      document.removeEventListener("visibilitychange", vizibil);
    };
  }, [incarca]);

  const azi = ziIso(new Date(acum ?? serverNow()));
  const deAzi = useMemo(() => carduri(items.filter((i) => ziIso(i.start_planned) === azi)), [items, azi]);
  const viitoare = useMemo(() => {
    const zile = new Map<string, Card[]>();
    for (const c of carduri(items.filter((i) => ziIso(i.start_planned) > azi))) {
      const z = ziIso(c.start);
      zile.set(z, [...(zile.get(z) ?? []), c]);
    }
    return [...zile.entries()];
  }, [items, azi]);

  // Ce ai de făcut acum: ședința pornită, apoi predarea la părinte, apoi următoarea ședință
  const activ = deAzi.find((c) => c.stare === "activ") ?? null;
  const dePredat = deAzi.find((c) => c.stare === "incheiat" && c.dePredat.length > 0) ?? null;
  const urmator = deAzi.find((c) => c.stare === "programat") ?? null;
  const urmatorDupaActiv = activ ? (deAzi.find((c) => c.stare === "programat" && c.start >= activ.end) ?? null) : null;
  const ceas = acum !== null ? ora(new Date(acum)) : "";
  const pozAcum = acum === null ? -1 : deAzi.findIndex((c) => c.stare === "activ" || Date.parse(c.end) > acum);

  async function actiune(fn: () => Promise<unknown>) {
    setOcupat(true);
    try {
      await fn();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setOcupat(false);
      await incarca();
    }
  }

  async function porneste(card: Card, extra: { takeover?: boolean; reason?: string; confirm_outside_schedule?: boolean } = {}) {
    setOcupat(true);
    try {
      await post("/sessions/start", { appointment_id: card.items[0].id, ...extra }, token);
      setPreluare(null);
      setConfirmOra(null);
    } catch (e) {
      if (e instanceof ApiError && e.code === "IN_AFARA_ORARULUI") {
        setConfirmOra({ card, mesaj: e.message });
      } else if (e instanceof ApiError && e.code === "SEDINTA_DESCHISA") {
        const d = e.detail as { open?: SedintaDeschisa[] };
        setConfirmOra(null);
        setPreluare({ card, open: d.open ?? [], outside: !!extra.confirm_outside_schedule });
      } else {
        setPreluare(null);
        setConfirmOra(null);
        toast.error(errorMessage(e));
      }
    } finally {
      setOcupat(false);
      await incarca();
    }
  }

  const sosit = (c: Card) =>
    actiune(async () => {
      for (const i of c.deSosit) {
        await post(`/children/${i.child_id}/arrived`, {}, token).catch((e) => {
          if (!(e instanceof ApiError && e.status === 409)) throw e;
        });
      }
    });

  const predat = (c: Card) =>
    actiune(async () => {
      for (const i of c.dePredat) {
        await post(`/children/${i.child_id}/handed-over`, {}, token).catch((e) => {
          if (!(e instanceof ApiError && e.status === 409 && e.message.startsWith("Deja"))) throw e;
        });
      }
    });

  const stop = (c: Card) => actiune(() => post(`/sessions/${c.sedinta!.id}/stop`, {}, token));

  if (!allowed) return null;

  const initiale = (user?.name ?? "")
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const fila = (activa: boolean) =>
    `h-9 cursor-pointer rounded-[7px] text-sm transition-colors ${activa ? "bg-white text-ink shadow-[0_1px_2px_rgba(0,0,0,0.05)]" : "text-ink-soft hover:text-ink"}`;

  let acumCard: ReactNode;
  if (!incarcat) acumCard = <p className="m-0 text-sm text-ink-mute">Se încarcă programul…</p>;
  else if (activ) acumCard = <AcumActiv c={activ} urmatorul={urmatorDupaActiv} ocupat={ocupat} onStop={() => setDeOprit(activ)} />;
  else if (dePredat) acumCard = <AcumPredare c={dePredat} ocupat={ocupat} onPredat={() => predat(dePredat)} />;
  else if (urmator) acumCard = <AcumUrmeaza c={urmator} ocupat={ocupat} onSosit={() => sosit(urmator)} onStart={() => porneste(urmator)} />;
  else acumCard = <AcumGata deAzi={deAzi} onZile={() => setTab("viitoare")} />;

  const nrSedinte = deAzi.length;

  return (
    <div className="min-h-screen bg-page text-ink">
      <header className="flex h-14 items-center justify-between bg-navy pr-2 pl-4">
        <Image src="/logo.png" alt="Autism Transilvania" width={87} height={46} priority className="h-[30px] w-auto" />
        <div className="flex items-center gap-1">
          <span
            aria-hidden="true"
            title={user?.name}
            className="flex size-8 items-center justify-center rounded-full bg-brand-orange text-xs font-semibold text-navy"
          >
            {initiale}
          </span>
          <button
            type="button"
            onClick={logout}
            aria-label="Ieși din cont"
            title="Ieși din cont"
            className="flex size-11 cursor-pointer items-center justify-center rounded-lg text-[#9AA3B5] transition-colors hover:bg-navy-hover hover:text-white"
          >
            <LogOut className="size-4" strokeWidth={1.5} aria-hidden />
          </button>
        </div>
      </header>

      <main className="mx-auto flex max-w-[480px] flex-col gap-4 px-4 pt-5 pb-8 lg:max-w-[960px] lg:px-8">
        <div>
          <h1 className="m-0 text-2xl leading-[1.2] font-medium">Ziua mea</h1>
          <p className="mt-1.5 text-sm text-ink-soft">
            {cuMajuscula(dataLunga(azi))}
            {ceas && (
              <>
                {" "}
                · <span className="num">{ceas}</span>
              </>
            )}
          </p>
        </div>

        <div role="group" aria-label="Ce vezi" className="grid grid-cols-2 gap-0.5 rounded-[10px] bg-segment p-1 lg:max-w-sm">
          <button type="button" aria-pressed={tab === "azi"} className={fila(tab === "azi")} onClick={() => setTab("azi")}>
            Azi
          </button>
          <button type="button" aria-pressed={tab === "viitoare"} className={fila(tab === "viitoare")} onClick={() => setTab("viitoare")}>
            Următoarele zile
          </button>
        </div>

        {tab === "azi" && (
          <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6">
            <section aria-label="Acum" className="flex flex-col gap-3.5 rounded-xl border border-hair bg-white p-5">
              {acumCard}
            </section>

            <section aria-labelledby="prog" className="overflow-hidden rounded-xl border border-hair bg-white">
              <div className="flex items-baseline justify-between px-5 pt-4 pb-3">
                <h2 id="prog" className="m-0 text-base font-medium">
                  Programul de azi
                </h2>
                <span className="text-[13px] text-ink-mute">
                  <span className="num">{nrSedinte}</span> {nrSedinte === 1 ? "ședință" : "ședințe"}
                </span>
              </div>
              {deAzi.length === 0 ? (
                <p className="m-0 border-t border-[rgb(17_24_39/0.06)] px-5 py-4 text-sm text-ink-mute">
                  {incarcat ? "Nicio ședință azi." : "Se încarcă…"}
                </p>
              ) : (
                <>
                  {deAzi.map((c, i) => (
                    <div key={c.key}>
                      {i === pozAcum && <LiniaAcum ceas={ceas} />}
                      <Rand c={c} urmatorul={c === urmator} />
                    </div>
                  ))}
                  {acum !== null && pozAcum === -1 && <LiniaAcum ceas={ceas} final />}
                </>
              )}
            </section>
          </div>
        )}

        {tab === "viitoare" && (
          <div className="flex flex-col gap-4">
            {viitoare.length === 0 ? (
              <p className="m-0 rounded-xl border border-hair bg-white p-5 text-sm text-ink-mute">
                Nicio programare în următoarele două săptămâni.
              </p>
            ) : (
              <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6">
                {viitoare.map(([zi, lst]) => (
                  <section key={zi} aria-labelledby={`z${zi}`} className="flex flex-col gap-2">
                    <h2 id={`z${zi}`} className="m-0 text-[13px] font-medium text-ink-soft">
                      {cuMajuscula(dataLunga(zi))}
                    </h2>
                    <div className="overflow-hidden rounded-xl border border-hair bg-white">
                      {lst.map((c, i) => (
                        <div
                          key={c.key}
                          className={`grid grid-cols-[52px_minmax(0,1fr)_auto] items-start gap-3 px-5 py-3 ${i ? "border-t border-[rgb(17_24_39/0.06)]" : ""}`}
                        >
                          <div className="num text-sm leading-5">
                            {ora(c.start)}
                            <div className="text-xs leading-[18px] text-ink-mute">{ora(c.end)}</div>
                          </div>
                          <div className="min-w-0">
                            <div className="text-[15px] leading-5 font-medium">{c.nume}</div>
                            <div className="text-xs leading-[18px] text-ink-mute">{pePersoana(c)}</div>
                          </div>
                          <div className="num text-[13px] leading-5 text-ink-mute">{c.minute} min</div>
                        </div>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}
            <p className="m-0 text-[13px] leading-[19px] text-ink-mute">
              Programul pe două săptămâni. Schimbările făcute de coordonator apar aici singure
            </p>
          </div>
        )}
      </main>

      {confirmOra && (
        <ConfirmareOra
          mesaj={confirmOra.mesaj}
          onCancel={() => setConfirmOra(null)}
          onConfirm={() => porneste(confirmOra.card, { confirm_outside_schedule: true })}
        />
      )}
      {deOprit && (
        <ConfirmareStop
          copil={deOprit.nume}
          start={deOprit.sedinta?.start_real}
          minutePlan={deOprit.minute}
          onCancel={() => setDeOprit(null)}
          onConfirm={async () => {
            await stop(deOprit);
            setDeOprit(null);
          }}
        />
      )}
      {preluare && (
        <PreluareModal
          open={preluare.open}
          acum={ora(new Date(serverNow()))}
          onCancel={() => setPreluare(null)}
          onConfirm={(motiv) => porneste(preluare.card, { takeover: true, reason: motiv, confirm_outside_schedule: preluare.outside })}
        />
      )}
    </div>
  );
}
