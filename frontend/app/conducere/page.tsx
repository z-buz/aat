"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PageHeader, Pagina } from "@/components/aat/shell";
import { Panou, Segmente, Stare, nr, type Ton } from "@/components/aat/ui";
import { api, download, errorMessage } from "@/lib/api";
import { useUser } from "@/lib/auth";
import { ZILE, dataLunga, dataScurta, interval, mutaZi, ore, ziIso } from "@/lib/format";
import type { CopilApi, TerapeutApi } from "@/lib/types";

type Perioada = "zi" | "saptamana" | "luna" | "an";

type Rand = {
  appointment_id: number;
  date: string;
  planned_start: string;
  planned_end: string;
  child: string;
  therapist: string;
  type: string;
  status: string;
  status_label: string;
  reason: string | null;
  planned_minutes: number;
  done: boolean;
  start_real: string | null;
  end_real: string | null;
  real_minutes: number | null;
  needs_review: boolean;
  review_reasons: string[];
  start_delay: number | null;
  start_delay_cause: string | null;
};

type Sumar = {
  id: number;
  name: string;
  appointments: number;
  done: number;
  cancelled_family: number;
  cancelled_association: number;
  absent: number;
  not_done: number;
  planned_minutes_done: number;
  real_minutes: number;
  activity_minutes?: number;
  group_sessions?: number;
  target_therapy_minutes?: number | null;
  therapy_hours_per_day?: number | null;
  working_days?: number;
};

type Raport = {
  totals: {
    appointments: number;
    done: number;
    needs_review: number;
    cancelled_family: number;
    cancelled_association: number;
    absent: number;
    not_done: number;
    planned_minutes_done: number;
    real_minutes: number;
    therapist_activity_minutes: number;
    days_off: number;
  };
  therapists: Sumar[];
  rows: Rand[];
  days_off: { date: string; weekday: number; type_label: string; therapist: string | null; note: string | null }[];
};

const LUNI = [
  "ianuarie",
  "februarie",
  "martie",
  "aprilie",
  "mai",
  "iunie",
  "iulie",
  "august",
  "septembrie",
  "octombrie",
  "noiembrie",
  "decembrie",
];

const zi = (s: string) => new Date(s + "T00:00:00Z");
const iso = (d: Date) => d.toISOString().slice(0, 10);

function intervalPerioada(p: Perioada, ref: string): [string, string] {
  const d = zi(ref);
  if (p === "zi") return [ref, ref];
  if (p === "saptamana") {
    const start = mutaZi(ref, -((d.getUTCDay() + 6) % 7));
    return [start, mutaZi(start, 6)];
  }
  if (p === "luna") {
    return [
      iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1))),
      iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0))),
    ];
  }
  return [`${d.getUTCFullYear()}-01-01`, `${d.getUTCFullYear()}-12-31`];
}

function etichetaInterval(p: Perioada, a: string, b: string) {
  const [da, db] = [zi(a), zi(b)];
  if (p === "zi") return dataLunga(a);
  if (p === "an") return String(da.getUTCFullYear());
  if (p === "luna") return `${LUNI[da.getUTCMonth()]} ${da.getUTCFullYear()}`;
  if (da.getUTCMonth() === db.getUTCMonth())
    return `${da.getUTCDate()}–${db.getUTCDate()} ${LUNI[db.getUTCMonth()]} ${db.getUTCFullYear()}`;
  return `${da.getUTCDate()} ${LUNI[da.getUTCMonth()]} – ${db.getUTCDate()} ${LUNI[db.getUTCMonth()]} ${db.getUTCFullYear()}`;
}

// Opțiunile pentru alegerea săptămânii / lunii / anului, în jurul zilei de azi
function optiuni(p: Perioada, azi: string): { valoare: string; text: string }[] {
  const d = zi(azi);
  if (p === "saptamana") {
    const luni = intervalPerioada("saptamana", azi)[0];
    return Array.from({ length: 21 }, (_, i) => {
      const a = mutaZi(luni, (i - 16) * 7);
      const b = mutaZi(a, 6);
      return { valoare: a, text: etichetaInterval("saptamana", a, b).replace(/ \d{4}$/, "") };
    }).reverse();
  }
  if (p === "luna") {
    return Array.from({ length: 15 }, (_, i) => {
      const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 12 + i, 1));
      return { valoare: iso(x), text: `${LUNI[x.getUTCMonth()]} ${x.getUTCFullYear()}` };
    }).reverse();
  }
  return Array.from({ length: 4 }, (_, i) => {
    const y = d.getUTCFullYear() + 1 - i;
    return { valoare: `${y}-01-01`, text: String(y) };
  });
}

const eticheta: Record<Perioada, string> = { zi: "Ziua", saptamana: "Săptămâna", luna: "Luna", an: "Anul" };

const campSelect =
  "h-9 min-w-40 cursor-pointer rounded-lg border border-hair-strong bg-white px-2.5 text-sm text-ink outline-none focus-visible:ring-3 focus-visible:ring-act/40";

function Grafic({ terapeuti }: { terapeuti: Sumar[] }) {
  const maxim = Math.max(1, ...terapeuti.flatMap((t) => [t.planned_minutes_done, t.real_minutes]));
  const brut = maxim / 3.5;
  const putere = 10 ** Math.floor(Math.log10(brut));
  const pas = [1, 2, 2.5, 4, 5, 10].map((m) => m * putere).find((x) => x >= brut) ?? 10 * putere;
  const scala = Math.ceil((maxim * 1.05) / (pas / 2)) * (pas / 2);
  const repere: number[] = [];
  for (let v = 0; v <= scala; v += pas) repere.push(v);
  const pct = (v: number) => (v / scala) * 100;
  const descriere = terapeuti.map((t) => `${t.name} ${t.planned_minutes_done} planificate, ${t.real_minutes} reale`).join("; ");

  return (
    <div role="img" aria-label={descriere} className="mt-6">
      <div className="relative">
        <div aria-hidden="true" className="absolute -top-2 -bottom-2 left-14 right-14">
          {repere.map((v, i) => (
            <span
              key={v}
              className={`absolute inset-y-0 w-px ${i === 0 ? "bg-[rgb(17_24_39/0.16)]" : "bg-[rgb(17_24_39/0.06)]"}`}
              style={{ left: `${pct(v)}%` }}
            />
          ))}
        </div>
        <div className="relative flex flex-col gap-7">
          {terapeuti.map((t) => (
            <div key={t.id} className="flex items-center">
              <div className="w-14 shrink-0 truncate pr-2 text-sm font-medium">{t.name}</div>
              <div className="mr-14 flex-1">
                <div className="relative h-3.5 rounded-r bg-[#DDE2EA]" style={{ width: `${pct(t.planned_minutes_done)}%` }}>
                  <span className="num absolute -top-px left-[calc(100%+8px)] text-xs whitespace-nowrap text-ink-mute">
                    {nr(t.planned_minutes_done)}
                  </span>
                </div>
                <div className="relative mt-1 h-3.5 rounded-r bg-act" style={{ width: `${pct(t.real_minutes)}%` }}>
                  <span className="num absolute -top-px left-[calc(100%+8px)] text-xs whitespace-nowrap text-act-deep">
                    {nr(t.real_minutes)}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div aria-hidden="true" className="mt-5 flex">
        <div className="w-14 shrink-0" />
        <div className="num relative mr-14 h-4 flex-1 text-xs text-ink-mute">
          {repere.map((v, i) => (
            <span key={v} className="absolute" style={i === 0 ? { left: 0 } : { left: `${pct(v)}%`, transform: "translateX(-50%)" }}>
              {nr(v)}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

const tonStatus: Record<string, Ton> = {
  EFECTUAT: "incheiat",
  PLANIFICAT: "programat",
  ANULAT_FAMILIE: "liniste",
  ANULAT_ASOCIATIE: "liniste",
  ABSENT: "rosu",
};

export default function Rapoarte() {
  const token = useUser().user?.token;
  const [azi] = useState(() => ziIso());
  const [perioada, setPerioada] = useState<Perioada>("saptamana");
  const [ref, setRef] = useState(azi);
  const [copil, setCopil] = useState("");
  const [terapeut, setTerapeut] = useState("");
  const [copii, setCopii] = useState<CopilApi[]>([]);
  const [terapeuti, setTerapeuti] = useState<TerapeutApi[]>([]);
  const [raport, setRaport] = useState<Raport | null>(null);
  const [exportez, setExportez] = useState(false);

  const [start, sfarsit] = intervalPerioada(perioada, ref || azi);
  const query = `from=${start}&to=${sfarsit}${copil ? `&child=${copil}` : ""}${terapeut ? `&therapist=${terapeut}` : ""}`;

  useEffect(() => {
    if (!token) return;
    Promise.all([api<CopilApi[]>("/children", {}, token), api<TerapeutApi[]>("/therapists", {}, token)])
      .then(([c, t]) => {
        setCopii(c);
        setTerapeuti(t);
      })
      .catch(() => {});
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let anulat = false;
    api<Raport>(`/reports/data?${query}`, {}, token)
      .then((r) => !anulat && setRaport(r))
      .catch((e) => !anulat && toast.error(errorMessage(e)));
    return () => {
      anulat = true;
    };
  }, [token, query]);

  async function exporta() {
    setExportez(true);
    try {
      await download(`/reports/export.xlsx?${query}`, `raport-aat-${start}-${sfarsit}.xlsx`, token);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setExportez(false);
    }
  }

  function schimbaPerioada(p: Perioada) {
    setPerioada(p);
    setRef(azi);
  }

  const t = raport?.totals;
  const ter = raport?.therapists ?? [];
  const planificate = t ? t.appointments - t.cancelled_family - t.cancelled_association : 0;
  const procent = t && t.planned_minutes_done ? Math.round((t.real_minutes / t.planned_minutes_done) * 100) : null;
  const opt = perioada === "zi" ? [] : optiuni(perioada, azi);
  const valoareRef = intervalPerioada(perioada, ref)[0];
  const fataStart = ter.filter((x) => x.not_done > 0);

  const carduri = t
    ? [
        { titlu: "Ședințe efectuate", valoare: nr(t.done), sub: `din ${nr(planificate)} programate, câte una pe copil` },
        {
          titlu: "Minute reale",
          valoare: nr(t.real_minutes),
          sub: procent !== null ? `${procent}% din ${nr(t.planned_minutes_done)} planificate` : "nicio ședință încheiată",
          culoare: "text-act-ink",
        },
        {
          titlu: "Anulări",
          valoare: nr(t.cancelled_family + t.cancelled_association),
          sub: `${t.cancelled_family} de familie · ${t.cancelled_association} de asociație`,
        },
        {
          titlu: "Absențe",
          valoare: nr(t.absent),
          sub: t.not_done ? `plus ${t.not_done} fără start, de clarificat` : "nicio programare fără start",
        },
      ]
    : [];

  return (
    <Pagina>
      <PageHeader
        titlu="Rapoarte"
        subtitlu={`${etichetaInterval(perioada, start, sfarsit)} · aceleași cifre ca în exportul Excel`}
        actiuni={
          <Button size="lg" onClick={exporta} disabled={exportez}>
            <Download strokeWidth={1.5} aria-hidden /> {exportez ? "Se generează…" : "Exportă în Excel"}
          </Button>
        }
      />

      <div className="flex flex-wrap items-end gap-4">
        <div className="flex flex-col gap-1.5 text-[13px] text-ink-soft">
          <span>Perioadă</span>
          <Segmente
            mic
            eticheta="Perioadă"
            valoare={perioada}
            onChange={schimbaPerioada}
            optiuni={[
              { cheie: "zi", text: "Zi" },
              { cheie: "saptamana", text: "Săptămână" },
              { cheie: "luna", text: "Lună" },
              { cheie: "an", text: "An" },
            ]}
          />
        </div>
        <label className="flex flex-col gap-1.5 text-[13px] text-ink-soft">
          {eticheta[perioada]}
          {perioada === "zi" ? (
            <input type="date" className={campSelect} value={ref} onChange={(e) => e.target.value && setRef(e.target.value)} />
          ) : (
            <select className={campSelect} value={valoareRef} onChange={(e) => setRef(e.target.value)}>
              {!opt.some((o) => o.valoare === valoareRef) && (
                <option value={valoareRef}>{etichetaInterval(perioada, start, sfarsit)}</option>
              )}
              {opt.map((o) => (
                <option key={o.valoare} value={o.valoare}>
                  {o.text}
                </option>
              ))}
            </select>
          )}
        </label>
        <label className="flex flex-col gap-1.5 text-[13px] text-ink-soft">
          Copil
          <select className={campSelect} value={copil} onChange={(e) => setCopil(e.target.value)}>
            <option value="">Toți copiii</option>
            {copii.map((c) => (
              <option key={c.id} value={c.id}>
                {c.full_name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-[13px] text-ink-soft">
          Terapeut
          <select className={campSelect} value={terapeut} onChange={(e) => setTerapeut(e.target.value)}>
            <option value="">Toți terapeuții</option>
            {terapeuti.map((x) => (
              <option key={x.id} value={x.id}>
                {x.full_name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <section aria-label="Totaluri" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {carduri.map((c) => (
          <div key={c.titlu} className="rounded-xl border border-hair bg-white p-5">
            <div className="text-[13px] text-ink-soft">{c.titlu}</div>
            <div className={`num mt-3 text-[32px] leading-none font-medium ${c.culoare ?? ""}`}>{c.valoare}</div>
            <div className="mt-2.5 text-[13px] text-ink-mute">{c.sub}</div>
          </div>
        ))}
        {!t && <p className="text-sm text-ink-mute">Se încarcă…</p>}
      </section>

      {ter.length > 0 && (
        <div className="flex flex-wrap items-stretch gap-6">
          <Panou
            titlu="Minute planificate și reale, pe terapeut"
            id="gr"
            className="flex-[2_1_560px]"
            dreapta={
              <div className="flex gap-4 text-xs text-ink-soft">
                <span className="flex items-center gap-1.5">
                  <span aria-hidden="true" className="size-2.5 rounded-[3px] bg-[#DDE2EA]" />
                  Planificat
                </span>
                <span className="flex items-center gap-1.5">
                  <span aria-hidden="true" className="size-2.5 rounded-[3px] bg-act" />
                  Real
                </span>
              </div>
            }
          >
            <Grafic terapeuti={ter} />
          </Panou>

          <Panou titlu="Normă de terapie" id="nr" className="flex flex-[1_1_280px] flex-col gap-4">
            {ter.map((x) => {
              const tinta = x.target_therapy_minutes;
              const facut = x.activity_minutes ?? 0;
              return (
                <div key={x.id}>
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="font-medium">{x.name}</span>
                    <span className="num text-[13px] text-ink-soft">
                      {ore(facut)}
                      {tinta != null ? ` din ${ore(tinta)}` : ", fără normă setată"}
                    </span>
                  </div>
                  <div className="mt-2 h-1 rounded-sm bg-segment">
                    {tinta ? (
                      <div className="h-1 rounded-sm bg-planned" style={{ width: `${Math.min(100, (facut / tinta) * 100)}%` }} />
                    ) : null}
                  </div>
                </div>
              );
            })}
            <p className="mt-auto text-[13px] leading-5 text-ink-mute">
              Ore de activitate: intervalul unui grup se numără o singură dată. Ținta e norma pe zi înmulțită cu zilele lucrătoare din
              perioadă
            </p>
          </Panou>
        </div>
      )}

      {t && ter.length > 0 && (
        <Panou titlu="Pe terapeut" id="pt" fara>
          <div className="overflow-x-auto">
            <table className="tbl min-w-[760px]">
              <thead>
                <tr>
                  <th scope="col" style={{ width: "14%" }}>
                    Terapeut
                  </th>
                  <th scope="col" style={{ width: "10%", textAlign: "right" }}>
                    Programări
                  </th>
                  <th scope="col" style={{ width: "10%", textAlign: "right" }}>
                    Efectuate
                  </th>
                  <th scope="col" style={{ width: "9%", textAlign: "right" }}>
                    În grup
                  </th>
                  <th scope="col" style={{ width: "15%", textAlign: "right" }}>
                    Anulări / absențe
                  </th>
                  <th scope="col" style={{ width: "14%", textAlign: "right" }}>
                    Min. planificate
                  </th>
                  <th scope="col" style={{ width: "12%", textAlign: "right" }}>
                    Min. reale
                  </th>
                  <th scope="col" style={{ width: "16%", textAlign: "right" }}>
                    Ore activitate
                  </th>
                </tr>
              </thead>
              <tbody>
                {ter.map((x) => (
                  <tr key={x.id}>
                    <th scope="row" className="text-left font-medium">
                      {x.name}
                    </th>
                    <td className="num text-right">{nr(x.appointments)}</td>
                    <td className="num text-right">{nr(x.done)}</td>
                    <td className="num text-right">{nr(x.group_sessions ?? 0)}</td>
                    <td className="num text-right">
                      {x.cancelled_family + x.cancelled_association} / {x.absent}
                    </td>
                    <td className="num text-right">{nr(x.planned_minutes_done)}</td>
                    <td className="num text-right">{nr(x.real_minutes)}</td>
                    <td className="num text-right">{ore(x.activity_minutes ?? 0)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" className="text-left font-medium">
                    Total
                  </th>
                  <td className="num text-right">{nr(t.appointments)}</td>
                  <td className="num text-right">{nr(t.done)}</td>
                  <td className="num text-right">{nr(ter.reduce((s, x) => s + (x.group_sessions ?? 0), 0))}</td>
                  <td className="num text-right">
                    {t.cancelled_family + t.cancelled_association} / {t.absent}
                  </td>
                  <td className="num text-right">{nr(t.planned_minutes_done)}</td>
                  <td className="num text-right">{nr(t.real_minutes)}</td>
                  <td className="num text-right">{ore(t.therapist_activity_minutes)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="border-t border-[rgb(17_24_39/0.06)] px-5 py-3 text-[13px] text-ink-mute">
            Concedii și zile nelucrătoare în perioadă: {raport.days_off.length ? raport.days_off.length : "niciuna"}.
            {fataStart
              .map(
                (x) =>
                  ` ${x.name} are ${x.not_done} ${x.not_done === 1 ? "programare" : "programări"} fără start, de clarificat cu familiile.`,
              )
              .join("")}
          </p>
        </Panou>
      )}

      <Panou
        titlu="Detaliile raportului"
        id="det"
        fara
        dreapta={<span className="text-[13px] text-ink-soft">{raport ? `${raport.rows.length} programări` : ""}</span>}
      >
        {!raport || raport.rows.length === 0 ? (
          <p className="px-5 py-6 text-sm text-ink-mute">{raport ? "Nicio programare pentru filtrele alese." : "Se încarcă…"}</p>
        ) : (
          <div className="max-h-[560px] overflow-auto">
            <table className="tbl min-w-[860px]">
              <thead className="sticky top-0 z-10">
                <tr>
                  <th scope="col" style={{ width: "19%" }}>
                    Data
                  </th>
                  <th scope="col" style={{ width: "9%" }}>
                    Copil
                  </th>
                  <th scope="col" style={{ width: "10%" }}>
                    Terapeut
                  </th>
                  <th scope="col" style={{ width: "15%" }}>
                    Tip
                  </th>
                  <th scope="col" style={{ width: "27%" }}>
                    Stare
                  </th>
                  <th scope="col" style={{ width: "9%", textAlign: "right" }}>
                    Planificat
                  </th>
                  <th scope="col" style={{ width: "11%", textAlign: "right" }}>
                    Real
                  </th>
                </tr>
              </thead>
              <tbody>
                {raport.rows.map((r) => (
                  <tr key={r.appointment_id}>
                    <td className="whitespace-nowrap">
                      {dataScurta(r.date)} <span className="num text-ink-mute">· {interval(r.planned_start, r.planned_end)}</span>
                    </td>
                    <th scope="row" className="text-left font-medium">
                      {r.child}
                    </th>
                    <td>{r.therapist}</td>
                    <td className="text-ink-soft">{r.type.replace(/^Grup \((Grup .*)\)$/, "$1")}</td>
                    <td>
                      <Stare ton={r.needs_review ? "atentie" : (tonStatus[r.status] ?? "incheiat")}>{r.status_label}</Stare>
                      {r.needs_review && (
                        <span className="mt-0.5 block text-xs text-brand-orange-dark">De verificat: {r.review_reasons.join(", ")}</span>
                      )}
                      {r.reason && <span className="mt-0.5 block text-xs text-ink-mute">{r.reason}</span>}
                      {r.start_delay_cause && (
                        <span className="mt-0.5 block text-xs text-ink-mute">
                          Întârziere {r.start_delay} min: {r.start_delay_cause}
                        </span>
                      )}
                    </td>
                    <td className="num text-right">{r.planned_minutes} min</td>
                    <td className="num text-right">
                      {r.done ? (
                        <>
                          <span
                            className={r.real_minutes != null && r.real_minutes < r.planned_minutes * 0.85 ? "text-brand-orange-dark" : ""}
                          >
                            {r.real_minutes} min
                          </span>
                          <span className="block text-xs text-ink-mute">{interval(r.start_real, r.end_real)}</span>
                        </>
                      ) : (
                        <span className="text-ink-mute">–</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panou>

      {raport && raport.days_off.length > 0 && (
        <Panou titlu="Concedii, medical și zile nelucrătoare" id="lib" fara>
          <ul>
            {raport.days_off.map((z, i) => (
              <li
                key={i}
                className="flex flex-wrap items-center gap-3 border-b border-[rgb(17_24_39/0.06)] px-5 py-3 text-sm last:border-b-0"
              >
                <span className="w-44 shrink-0">
                  {dataScurta(z.date)} <span className="text-ink-mute">({ZILE[z.weekday]})</span>
                </span>
                <span className="rounded-md bg-segment px-2 py-0.5 text-xs text-ink-soft">{z.type_label}</span>
                <span className="font-medium">{z.therapist ?? "Toată asociația"}</span>
                {z.note && <span className="text-ink-mute">{z.note}</span>}
              </li>
            ))}
          </ul>
        </Panou>
      )}
    </Pagina>
  );
}
