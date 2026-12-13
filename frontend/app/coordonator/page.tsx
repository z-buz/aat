"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { FileSpreadsheet, Plus } from "lucide-react";
import { cn } from "cn";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader, Pagina } from "@/components/aat/shell";
import { Panou, Punct, minSec, nr, type Ton } from "@/components/aat/ui";
import { useServerNow } from "@/lib/clock";
import { useDateReale } from "@/lib/date-reale";
import { dataLunga, interval, ora, oraIso, ziIso } from "@/lib/format";
import { statusProgramare } from "@/lib/status";
import type { ExceptieApi, LiveApi, ProgramareApi } from "@/lib/types";

const LATIME_NUME = 72; // px, coloana cu numele terapeutului

function minut(v: string | number) {
  const [h, m] = oraIso(new Date(v)).split(":").map(Number);
  return h * 60 + m;
}

function hhmm(min: number) {
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}

function cuMajuscula(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function cand(v?: string | null) {
  if (!v) return "";
  const zi = ziIso(v);
  const azi = ziIso();
  const ieri = ziIso(new Date(Date.now() - 86400000));
  const z =
    zi === azi
      ? "azi"
      : zi === ieri
        ? "ieri"
        : new Date(v).toLocaleDateString("ro-RO", { day: "numeric", month: "short", timeZone: "Europe/Bucharest" });
  return `${z}, ${ora(v)}`;
}

type Bloc = {
  cheie: string;
  copii: string[];
  start: number;
  final: number;
  stare: "activ" | "incheiat" | "programat";
  deAprobat: boolean;
  startReal: string | null;
  titlu: string;
};

function blocuri(lista: ProgramareApi[]): Bloc[] {
  const dupaCheie = new Map<string, ProgramareApi[]>();
  for (const p of lista) {
    const st = statusProgramare(p);
    if (st === "anulata" || st === "absent") continue;
    const k = p.group_id ? `g${p.group_id}-${p.start_planned}` : `a${p.id}`;
    dupaCheie.set(k, [...(dupaCheie.get(k) ?? []), p]);
  }
  return [...dupaCheie.entries()].map(([cheie, ps]) => {
    const p = ps[0];
    const statusuri = ps.map(statusProgramare);
    const stare = statusuri.includes("activa")
      ? "activ"
      : statusuri.every((s) => s === "finalizata" || s === "de_verificat")
        ? "incheiat"
        : "programat";
    const activa = ps.find((x) => x.session?.status === "ACTIVA");
    const copii = ps.map((x) => x.child_name);
    const real = ps.find((x) => x.session?.real_minutes != null)?.session?.real_minutes;
    const descriere =
      stare === "activ" ? "în curs" : stare === "incheiat" ? `încheiată${real != null ? `, ${real} min` : ""}` : "programată";
    return {
      cheie,
      copii,
      start: minut(p.start_planned),
      final: minut(p.end_planned),
      stare,
      deAprobat: ps.some((x) => (x.session?.pending_review.length ?? 0) > 0),
      startReal: activa?.session?.start_real ?? null,
      titlu: `${copii.join(" + ")} · ${interval(p.start_planned, p.end_planned)} · ${descriere}`,
    };
  });
}

function intervale(t: LiveApi["therapists"][number]): [number, number][] | null {
  if (t.day_off || t.hours_today === "nu lucrează azi") return [];
  if (!t.hours_today) return null; // fără limite
  return [...t.hours_today.matchAll(/(\d{2}):(\d{2})–(\d{2}):(\d{2})/g)].map((m) => [
    Number(m[1]) * 60 + Number(m[2]),
    Number(m[3]) * 60 + Number(m[4]),
  ]);
}

function ZiuaDeAzi({
  live,
  program,
  acum,
  incarcat,
}: {
  live: LiveApi | null;
  program: ProgramareApi[];
  acum: number | null;
  incarcat: boolean;
}) {
  const terapeuti = live?.therapists ?? [];
  const toate = terapeuti.map((t) => ({ t, b: blocuri(program.filter((p) => p.therapist_id === t.id)), lucru: intervale(t) }));

  // intervalul zilei: 08–18, lărgit dacă programul sau orele de lucru ies din el
  let inceput = 8 * 60;
  let sfarsit = 18 * 60;
  for (const { b, lucru } of toate) {
    for (const x of b) {
      inceput = Math.min(inceput, x.start);
      sfarsit = Math.max(sfarsit, x.final);
    }
    for (const [a, z] of lucru ?? []) {
      inceput = Math.min(inceput, a);
      sfarsit = Math.max(sfarsit, z);
    }
  }
  inceput = Math.floor(inceput / 60) * 60;
  sfarsit = Math.ceil(sfarsit / 60) * 60;
  const durata = sfarsit - inceput;
  const pct = (m: number) => ((Math.min(Math.max(m, inceput), sfarsit) - inceput) / durata) * 100;
  const repere: number[] = [];
  for (let h = inceput; h <= sfarsit; h += 120) repere.push(h);
  const minutAcum = acum !== null ? minut(acum) : null;
  const linie = minutAcum !== null && minutAcum >= inceput && minutAcum <= sfarsit ? pct(minutAcum) : null;

  const legenda: [string, string][] = [
    ["bg-act", "În curs"],
    ["bg-done", "Încheiată"],
    ["border border-planned", "Programată"],
    ["off-hours border border-[#E6EAF0]", "În afara programului"],
  ];

  return (
    <Panou
      titlu="Ziua de azi"
      id="zi"
      className="flex-[2_1_600px] pb-4"
      dreapta={
        <div className="flex flex-wrap gap-4 text-xs text-ink-soft">
          {legenda.map(([cls, text]) => (
            <span key={text} className="flex items-center gap-1.5">
              <span aria-hidden="true" className={`size-2.5 rounded-[3px] ${cls}`} />
              {text}
            </span>
          ))}
        </div>
      }
    >
      {toate.length === 0 ? (
        <p className="mt-6 text-sm text-ink-mute">{incarcat ? "Niciun terapeut activ." : "Se încarcă…"}</p>
      ) : (
        <div className="-mx-1 overflow-x-auto px-1">
          <div className="min-w-[560px]">
            <div className="mt-5 flex" aria-hidden="true">
              <div style={{ width: LATIME_NUME }} className="shrink-0" />
              <div className="num relative h-4 flex-1 text-xs text-ink-mute">
                {repere.map((h, i) => (
                  <span
                    key={h}
                    className="absolute"
                    style={
                      i === 0
                        ? { left: 0 }
                        : i === repere.length - 1 && h === sfarsit
                          ? { right: 0 }
                          : { left: `${pct(h)}%`, transform: "translateX(-50%)" }
                    }
                  >
                    {String(h / 60).padStart(2, "0")}
                  </span>
                ))}
              </div>
            </div>

            <div className="relative mt-2">
              <div className="flex flex-col gap-2">
                {toate.map(({ t, b, lucru }) => {
                  const pauze: [number, number][] = [];
                  if (lucru) {
                    let c = inceput;
                    for (const [a, z] of [...lucru].sort((x, y) => x[0] - y[0])) {
                      if (a > c) pauze.push([c, a]);
                      c = Math.max(c, z);
                    }
                    if (c < sfarsit) pauze.push([c, sfarsit]);
                  }
                  return (
                    <div key={t.id} className="flex items-center">
                      <div
                        style={{ width: LATIME_NUME }}
                        className="shrink-0 truncate pr-2 text-sm font-medium"
                        title={t.day_off ?? undefined}
                      >
                        {t.name}
                      </div>
                      <div className="relative h-[52px] flex-1 rounded-lg bg-page">
                        {pauze.map(([a, z]) => (
                          <div
                            key={a}
                            className={`off-hours absolute inset-y-0 ${a === inceput ? "rounded-l-lg" : ""} ${z === sfarsit ? "rounded-r-lg" : ""}`}
                            style={{ left: `${pct(a)}%`, width: `${pct(z) - pct(a)}%` }}
                          />
                        ))}
                        {t.day_off && (
                          <span className="absolute inset-y-0 left-3 flex items-center text-xs text-ink-mute">{t.day_off}</span>
                        )}
                        {b.map((x) => {
                          const st = pct(x.start);
                          const lat = pct(x.final) - st;
                          const ingust = lat < 7;
                          const baza = "absolute inset-y-1.5 overflow-hidden rounded-md text-xs";
                          if (x.stare === "activ") {
                            const plan = Math.max(1, x.final - x.start);
                            const pornit = x.startReal ? Math.max(0, minut(x.startReal) - x.start) : 0;
                            const scurs = x.startReal && acum !== null ? (acum - Date.parse(x.startReal)) / 1000 : null;
                            const umplut = scurs !== null ? Math.min(100 - (pornit / plan) * 100, (scurs / 60 / plan) * 100) : 0;
                            return (
                              <div
                                key={x.cheie}
                                title={x.titlu}
                                className={`${baza} border border-act bg-[#E8F1F9]`}
                                style={{ left: `${st}%`, width: `${lat}%` }}
                              >
                                <div
                                  className="absolute inset-y-0 bg-act opacity-[0.18]"
                                  style={{ left: `${(pornit / plan) * 100}%`, width: `${Math.max(0, umplut)}%` }}
                                />
                                <div className="relative flex h-full flex-col justify-center px-2">
                                  <span className="truncate font-medium text-act-deep">{x.copii.join(" + ")}</span>
                                  {scurs !== null && <span className="num text-act-ink">{minSec(scurs)}</span>}
                                </div>
                              </div>
                            );
                          }
                          return (
                            <div
                              key={x.cheie}
                              title={x.titlu}
                              className={`${baza} flex items-center gap-1.5 text-ink-soft ${ingust ? "justify-center px-0.5 text-[11px]" : "px-2"} ${
                                x.stare === "incheiat" ? "bg-done" : "border border-planned bg-white"
                              }`}
                              style={{ left: `${st}%`, width: `${lat}%` }}
                            >
                              <span className={x.copii.length > 1 && !ingust ? "line-clamp-2 leading-[14px]" : "truncate"}>
                                {x.copii.join(" + ")}
                              </span>
                              {x.deAprobat && <span title="De aprobat" className="size-1.5 shrink-0 rounded-full bg-brand-orange-dark" />}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
              {linie !== null && (
                <div
                  aria-hidden="true"
                  className="absolute -top-2 -bottom-1 w-0.5 rounded-[1px] bg-brand-orange"
                  style={{ left: `calc(${LATIME_NUME}px + (100% - ${LATIME_NUME}px) * ${linie / 100})` }}
                />
              )}
            </div>
            {linie !== null && minutAcum !== null && (
              <div className="mt-2 flex">
                <div style={{ width: LATIME_NUME }} className="shrink-0" />
                <div className="relative h-5 flex-1">
                  <span
                    className="num absolute -translate-x-1/2 rounded bg-brand-orange px-1.5 py-px text-xs text-navy"
                    style={{ left: `${linie}%` }}
                  >
                    {hhmm(minutAcum)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </Panou>
  );
}

function descriereExceptie(e: ExceptieApi) {
  if (e.type === "PRELUARE_CONFIRMATA" && e.taken_over_by) {
    return (
      <>
        {e.child} · {e.taken_over_by} a preluat de la {e.therapist} la <span className="num">{ora(e.taken_over_at)}</span>
      </>
    );
  }
  return (
    <>
      {e.child} · {e.therapist} · {cand(e.start_real ?? e.created_at)}
    </>
  );
}

function CopiiAzi({ live, program }: { live: LiveApi | null; program: ProgramareApi[] }) {
  const copii = live?.children ?? [];
  const intarziere = (id: number) => program.find((p) => p.child_id === id && p.is_first_of_day)?.child_arrival_delay_minutes ?? 0;
  return (
    <Panou titlu="Copii azi" id="cc">
      {copii.length === 0 ? (
        <p className="mt-3 text-sm text-ink-mute">Niciun copil programat azi.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-3 text-sm">
          {copii.map((c) => {
            let ton: Ton = "incheiat";
            let text: ReactNode = "";
            if (c.state === "IN_SEDINTA") {
              ton = "activ";
              text = (
                <>
                  cu {c.therapist}
                  {c.arrived_at && (
                    <>
                      , sosit <span className="num">{ora(c.arrived_at)}</span>
                    </>
                  )}
                </>
              );
            } else if (c.state === "IN_CENTRU") {
              text = c.next ? (
                <>
                  în centru, revine la <span className="num">{ora(c.next.start)}</span>
                </>
              ) : (
                "în centru"
              );
            } else if (c.state === "PREDAT") {
              text = (
                <>
                  predat <span className="num">{ora(c.handed_over_at)}</span>
                </>
              );
            } else if (c.state === "NESOSIT") {
              ton = "atentie";
              text = "nesosit, ședința a început";
            } else {
              ton = "programat";
              text = c.next ? (
                <>
                  așteptat la <span className="num">{ora(c.next.start)}</span>
                </>
              ) : (
                "așteptat"
              );
            }
            const intarziat = intarziere(c.id);
            return (
              <li key={c.id} className="flex items-center gap-2.5">
                <Punct ton={ton} />
                <span className="w-10 shrink-0 font-medium">{c.name}</span>
                <span className="min-w-0 flex-1 text-ink-soft">{text}</span>
                {intarziat > 0 && <span className="num text-xs text-brand-orange-dark">+{intarziat} min</span>}
              </li>
            );
          })}
        </ul>
      )}
    </Panou>
  );
}

export default function PanouCoordonator() {
  const { programAzi, live, exceptii, nrExceptiiInAsteptare, incarcat } = useDateReale();
  const acum = useServerNow();

  const statusuri = programAzi.map(statusProgramare);
  const incheiate = statusuri.filter((s) => s === "finalizata" || s === "de_verificat").length;
  const inCurs = statusuri.filter((s) => s === "activa").length;
  const programate = statusuri.filter((s) => s === "programata").length;
  const anulate = statusuri.filter((s) => s === "anulata" || s === "absent").length;

  const terapeuti = live?.therapists ?? [];
  const inSedinta = terapeuti.filter((t) => t.state === "IN_SEDINTA").length;
  const lucreaza = terapeuti.filter((t) => !t.day_off && t.hours_today !== "nu lucrează azi").length;

  const terminate = programAzi.filter((p) => p.session && (p.session.status === "INCHISA" || p.session.status === "NECESITA_VERIFICARE"));
  const minuteReale = terminate.reduce((s, p) => s + (p.session?.real_minutes ?? 0), 0);
  const minutePlan = terminate.reduce((s, p) => s + p.planned_minutes, 0);

  const peTip = new Map<string, number>();
  for (const e of exceptii) peTip.set(e.type_label, (peTip.get(e.type_label) ?? 0) + 1);
  const tipuri = [...peTip.entries()].map(([t, n]) => `${n} ${t.toLowerCase()}`).join(" · ");

  const carduri = [
    {
      titlu: "Programări azi",
      valoare: programAzi.length,
      sub: [`${incheiate} încheiate`, `${inCurs} în curs`, `${programate} programate`, anulate ? `${anulate} anulate` : ""]
        .filter(Boolean)
        .join(" · "),
      href: "/coordonator/programari",
    },
    {
      titlu: "În ședință acum",
      valoare: inSedinta,
      sub: `din ${lucreaza} terapeuți care lucrează azi`,
      href: "/coordonator/live",
      culoare: "text-act-ink",
    },
    {
      titlu: "Minute reale azi",
      valoare: minuteReale,
      sub: `din ${nr(minutePlan)} planificate, ședințe încheiate`,
      href: "/coordonator/programari",
    },
    {
      titlu: "De aprobat",
      valoare: nrExceptiiInAsteptare,
      sub: tipuri || "nimic de verificat",
      href: "/coordonator/aprobari",
      culoare: nrExceptiiInAsteptare ? "text-brand-orange-dark" : "",
      atentie: true,
    },
  ];

  return (
    <Pagina>
      <PageHeader
        titlu="Panou general"
        subtitlu={
          <>
            {cuMajuscula(dataLunga(acum !== null ? new Date(acum) : new Date()))}
            {acum !== null && (
              <>
                {" "}
                · <span className="num">{ora(new Date(acum))}</span>
              </>
            )}
          </>
        }
        actiuni={
          <>
            <Link href="/coordonator/programari?import=1" className={cn(buttonVariants({ variant: "outline", size: "lg" }))}>
              <FileSpreadsheet className="size-4" strokeWidth={1.5} aria-hidden />
              Încarcă orar
            </Link>
            <Link href="/coordonator/programari?adauga=1" className={cn(buttonVariants({ size: "lg" }))}>
              <Plus className="size-4" strokeWidth={1.5} aria-hidden />
              Adaugă programare
            </Link>
          </>
        }
      />

      <section aria-label="Cifrele zilei" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {carduri.map((c) => (
          <Link key={c.titlu} href={c.href} className={`stat ${c.atentie ? "stat-warn" : ""}`}>
            <span className="block text-[13px] text-ink-soft">{c.titlu}</span>
            <span className={`num mt-3 block text-[32px] leading-none font-medium ${c.culoare ?? ""}`}>{nr(c.valoare)}</span>
            <span className="stat-sub block">{c.sub}</span>
          </Link>
        ))}
      </section>

      <div className="flex flex-wrap items-start gap-6">
        <ZiuaDeAzi live={live} program={programAzi} acum={acum} incarcat={incarcat} />

        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-6">
          <Panou
            titlu="De aprobat"
            id="ap"
            dreapta={
              <Link href="/coordonator/aprobari" className="text-[13px] text-act-ink hover:text-act-deep">
                Toate
              </Link>
            }
          >
            {exceptii.length === 0 ? (
              <p className="mt-3 text-sm text-ink-mute">Nimic de aprobat. Totul e în regulă.</p>
            ) : (
              <ul className="mt-3 flex flex-col">
                {exceptii.slice(0, 4).map((e, i, l) => (
                  <li key={e.id} className={`py-3 ${i === l.length - 1 ? "pb-0" : "border-b border-hair"}`}>
                    <div className="text-sm font-medium">{e.type_label}</div>
                    <div className="mt-1 text-[13px] text-ink-soft">{descriereExceptie(e)}</div>
                  </li>
                ))}
              </ul>
            )}
          </Panou>
          <CopiiAzi live={live} program={programAzi} />
        </div>
      </div>
    </Pagina>
  );
}
