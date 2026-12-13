"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader, Pagina } from "@/components/aat/shell";
import { Panou, Segmente, Stare } from "@/components/aat/ui";
import { api, errorMessage, post } from "@/lib/api";
import { useDateReale } from "@/lib/date-reale";
import { interval, ora, oraIso, ziIso } from "@/lib/format";
import type { ExceptieApi } from "@/lib/types";

type Vedere = "asteptare" | "rezolvate";
type Editare = { id: number; tip: "corectie" | "respingere" };

function cand(v?: string | null) {
  if (!v) return "";
  const zi = ziIso(v);
  const z =
    zi === ziIso()
      ? "azi"
      : zi === ziIso(new Date(Date.now() - 86400000))
        ? "ieri"
        : new Date(v).toLocaleDateString("ro-RO", { day: "numeric", month: "short", timeZone: "Europe/Bucharest" });
  return (
    <>
      {z}, <span className="num">{ora(v)}</span>
    </>
  );
}

function dataScurta(v?: string | null) {
  return v ? new Date(v).toLocaleDateString("ro-RO", { day: "2-digit", month: "2-digit", timeZone: "Europe/Bucharest" }) : "–";
}

// Ora înregistrată la apăsare, tăiată când a fost corectată, urmată de ora corectă
function Ora({ inregistrat, corect }: { inregistrat?: string | null; corect?: string | null }) {
  if (!corect && !inregistrat) return <>în curs</>;
  if (inregistrat && corect && inregistrat !== corect) {
    return (
      <>
        <span className="text-ink-mute line-through">{ora(inregistrat)}</span> {ora(corect)}
      </>
    );
  }
  return <>{ora(corect ?? inregistrat)}</>;
}

function Interval({ e }: { e: ExceptieApi }) {
  return (
    <>
      <Ora inregistrat={e.start_real_recorded} corect={e.start_real} /> →{" "}
      {e.end_real || e.end_real_recorded ? <Ora inregistrat={e.end_real_recorded} corect={e.end_real} /> : "în curs"}
    </>
  );
}

function descriere(e: ExceptieApi): ReactNode {
  if (e.type === "PRELUARE_CONFIRMATA" && e.taken_over_by) {
    return (
      <>
        {e.taken_over_by} a pornit ședința la <span className="num">{ora(e.taken_over_at)}</span> cât timp ședința lui {e.therapist}
        {e.start_real_recorded || e.start_real ? (
          <>
            , pornită la <span className="num">{ora(e.start_real_recorded ?? e.start_real)}</span>,
          </>
        ) : null}{" "}
        era încă deschisă. Ședința lui {e.therapist} s-a închis automat la ora preluării.
        {e.reason ? ` Motivul lui ${e.taken_over_by}: ${e.reason}` : ""}
      </>
    );
  }
  return e.reason;
}

function Caz({
  e,
  editare,
  onEditare,
  onTrimite,
}: {
  e: ExceptieApi;
  editare: Editare | null;
  onEditare: (x: Editare | null) => void;
  onTrimite: (e: ExceptieApi, ruta: "approve" | "reject", corp: object, mesaj: string) => Promise<boolean>;
}) {
  const [start, setStart] = useState(e.start_real ? oraIso(e.start_real) : "");
  const [stop, setStop] = useState(e.end_real ? oraIso(e.end_real) : "");
  const [motiv, setMotiv] = useState("");
  const [trimit, setTrimit] = useState(false);
  const activa = e.session_status === "ACTIVA";
  const deschis = editare?.id === e.id ? editare.tip : null;

  function deschide(tip: Editare["tip"]) {
    setStart(e.start_real ? oraIso(e.start_real) : "");
    setStop(e.end_real ? oraIso(e.end_real) : "");
    setMotiv("");
    onEditare({ id: e.id, tip });
  }

  async function salveaza() {
    if (!motiv.trim() || !deschis) return;
    setTrimit(true);
    if (deschis === "respingere") {
      await onTrimite(e, "reject", { note: motiv.trim() }, "Respinsă: ședința nu se mai numără ca efectuată.");
    } else {
      const zi = ziIso(e.start_real ?? new Date());
      const corp: Record<string, string> = { note: motiv.trim() };
      if (start && e.start_real && start !== oraIso(e.start_real)) corp.start_real = `${zi}T${start}:00`;
      if (stop && (!e.end_real || stop !== oraIso(e.end_real))) corp.end_real = `${zi}T${stop}:00`;
      await onTrimite(e, "approve", corp, "Aprobată cu corecție. Ora înregistrată inițial rămâne în istoric.");
    }
    setTrimit(false);
  }

  const cine =
    e.type === "PRELUARE_CONFIRMATA" && e.taken_over_by ? (
      <>
        {e.child} · {e.therapist} → {e.taken_over_by} · {cand(e.taken_over_at)}
      </>
    ) : (
      <>
        {e.child} · {e.therapist} · {cand(e.start_real ?? e.created_at)}
      </>
    );

  return (
    <article className="flex flex-col gap-4 border-b border-hair p-5 last:border-b-0">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-[640px] flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <h2 className="text-base font-medium">{e.type_label}</h2>
            <span className="text-sm text-ink-soft">{cine}</span>
          </div>
          {descriere(e) && <p className="mt-1.5 text-sm leading-[22px] text-ink-soft">{descriere(e)}</p>}
        </div>
        <dl className="grid grid-cols-[auto_auto] content-start gap-x-4 gap-y-1.5 text-[13px]">
          {e.planned_start && (
            <>
              <dt className="text-ink-mute">Programat</dt>
              <dd className="num">{interval(e.planned_start, e.planned_end)}</dd>
            </>
          )}
          <dt className="text-ink-mute">Înregistrat</dt>
          <dd className="num">
            <Interval e={e} />
          </dd>
          <dt className="text-ink-mute">Real</dt>
          <dd className="num">{e.real_minutes != null ? `${e.real_minutes} min` : activa ? "în curs" : "–"}</dd>
        </dl>
        {!deschis && (
          <div className="flex flex-wrap gap-2 self-start">
            <Button variant="outline" disabled={activa} onClick={() => deschide("respingere")}>
              Respinge
            </Button>
            <Button variant="outline" disabled={activa} onClick={() => deschide("corectie")}>
              Corectează
            </Button>
            <Button onClick={() => onTrimite(e, "approve", {}, "Aprobată.")}>Aprobă</Button>
          </div>
        )}
      </div>
      {activa && !deschis && (
        <p className="-mt-2 text-[13px] text-ink-mute">Ședința e încă pornită: o poți corecta sau respinge după ce se oprește.</p>
      )}

      {deschis && (
        <form
          onSubmit={(ev) => {
            ev.preventDefault();
            salveaza();
          }}
          className={`grid grid-cols-1 gap-3 rounded-[10px] border border-[rgb(17_24_39/0.06)] bg-page p-4 ${
            deschis === "corectie" ? "sm:grid-cols-[140px_140px_minmax(0,1fr)]" : ""
          }`}
        >
          {deschis === "corectie" && (
            <>
              <label className="flex flex-col gap-1.5 text-[13px] text-ink-soft">
                Start corect
                <Input type="time" className="num" value={start} onChange={(ev) => setStart(ev.target.value)} />
              </label>
              <label className="flex flex-col gap-1.5 text-[13px] text-ink-soft">
                Stop corect
                <Input type="time" className="num" value={stop} onChange={(ev) => setStop(ev.target.value)} />
              </label>
            </>
          )}
          <label className="flex flex-col gap-1.5 text-[13px] text-ink-soft">
            {deschis === "corectie" ? "Motiv" : "Motivul respingerii"}
            <Input
              autoFocus
              value={motiv}
              onChange={(ev) => setMotiv(ev.target.value)}
              placeholder={
                deschis === "respingere"
                  ? "Ex: start apăsat din greșeală, copilul nu era prezent"
                  : "Ex: confirmat cu terapeutul că s-a încheiat la 10:00"
              }
            />
          </label>
          <div className="col-span-full flex flex-wrap items-center justify-end gap-2">
            <span className="mr-auto text-xs text-ink-mute">
              {deschis === "respingere"
                ? "Ședința respinsă nu se numără în raport; programarea redevine planificată."
                : "Ora înregistrată inițial rămâne vizibilă în istoric și în export."}
            </span>
            <Button type="button" variant="outline" onClick={() => onEditare(null)}>
              Renunță
            </Button>
            <Button type="submit" disabled={!motiv.trim() || trimit}>
              {trimit ? "Se salvează…" : deschis === "respingere" ? "Respinge" : "Salvează și aprobă"}
            </Button>
          </div>
        </form>
      )}
    </article>
  );
}

function Istoric({ lista, titlu }: { lista: ExceptieApi[]; titlu: string }) {
  return (
    <Panou titlu={titlu} id="ist" fara>
      {lista.length === 0 ? (
        <p className="px-5 py-6 text-sm text-ink-mute">Niciun caz rezolvat încă.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="tbl min-w-[760px]">
            <thead>
              <tr>
                <th scope="col" style={{ width: "10%" }}>
                  Data
                </th>
                <th scope="col" style={{ width: "9%" }}>
                  Copil
                </th>
                <th scope="col" style={{ width: "10%" }}>
                  Terapeut
                </th>
                <th scope="col" style={{ width: "20%" }}>
                  Caz
                </th>
                <th scope="col" style={{ width: "19%" }}>
                  Ore
                </th>
                <th scope="col" style={{ width: "11%" }}>
                  Decizie
                </th>
                <th scope="col" style={{ width: "21%" }}>
                  Notă
                </th>
              </tr>
            </thead>
            <tbody>
              {lista.map((e) => (
                <tr key={e.id}>
                  <td className="num">{dataScurta(e.start_real ?? e.created_at)}</td>
                  <th scope="row" className="text-left font-medium">
                    {e.child}
                  </th>
                  <td>{e.therapist}</td>
                  <td>{e.type_label}</td>
                  <td className="num">
                    <Interval e={e} />
                  </td>
                  <td>
                    <Stare ton={e.status === "APROBAT" ? "verde" : "rosu"}>{e.status === "APROBAT" ? "Aprobată" : "Respinsă"}</Stare>
                  </td>
                  <td className={e.resolution_note ? "text-ink-soft" : "text-ink-mute"}>
                    {e.resolution_note ?? "–"}
                    {e.resolved_by && <span className="mt-0.5 block text-xs text-ink-mute">{e.resolved_by}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panou>
  );
}

export default function Aprobari() {
  const { exceptii, token, reincarca, incarcat } = useDateReale();
  const [istoric, setIstoric] = useState<ExceptieApi[]>([]);
  const [vedere, setVedere] = useState<Vedere>("asteptare");
  const [editare, setEditare] = useState<Editare | null>(null);

  const incarcaIstoric = useCallback(async () => {
    if (!token) return;
    try {
      const lista = await api<ExceptieApi[]>("/exceptions?status=REZOLVATE&limit=100", {}, token);
      // cele rezolvate cel mai recent, primele
      setIstoric(lista.sort((a, b) => (b.resolved_at ?? "").localeCompare(a.resolved_at ?? "")));
    } catch {
      // reîncercăm la următoarea acțiune
    }
  }, [token]);

  useEffect(() => {
    const t = setTimeout(incarcaIstoric, 0);
    return () => clearTimeout(t);
  }, [incarcaIstoric, exceptii.length]);

  async function trimite(e: ExceptieApi, ruta: "approve" | "reject", corp: object, mesaj: string) {
    let ok = false;
    try {
      await post(`/exceptions/${e.id}/${ruta}`, corp, token);
      toast.success(mesaj);
      setEditare(null);
      ok = true;
    } catch (err) {
      toast.error(errorMessage(err));
    }
    await Promise.all([reincarca(), incarcaIstoric()]);
    return ok;
  }

  return (
    <Pagina className="gap-5">
      <PageHeader
        titlu="Aprobări"
        subtitlu="Corecțiile cer motiv, iar ora înregistrată la apăsare rămâne vizibilă"
        actiuni={
          <Segmente
            eticheta="Filtru"
            valoare={vedere}
            onChange={setVedere}
            optiuni={[
              { cheie: "asteptare", text: "În așteptare", numar: exceptii.length, tonNumar: "atentie" },
              { cheie: "rezolvate", text: "Rezolvate", numar: istoric.length },
            ]}
          />
        }
      />

      {vedere === "asteptare" && (
        <section aria-label="În așteptare" className="overflow-hidden rounded-xl border border-hair bg-white">
          {exceptii.length === 0 ? (
            <p className="px-5 py-6 text-sm text-ink-mute">{incarcat ? "Nimic de aprobat. Totul e în regulă." : "Se încarcă…"}</p>
          ) : (
            exceptii.map((e) => <Caz key={e.id} e={e} editare={editare} onEditare={setEditare} onTrimite={trimite} />)
          )}
        </section>
      )}

      <Istoric
        lista={vedere === "asteptare" ? istoric.slice(0, 5) : istoric}
        titlu={vedere === "asteptare" ? "Rezolvate recent" : "Rezolvate"}
      />
    </Pagina>
  );
}
