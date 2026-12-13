"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader, Pagina } from "@/components/aat/shell";
import { Panou, Punct, minSec, type Ton } from "@/components/aat/ui";
import { errorMessage, post } from "@/lib/api";
import { useUser } from "@/lib/auth";
import { useServerNow } from "@/lib/clock";
import { useDateReale } from "@/lib/date-reale";
import { interval, ora, ziIso } from "@/lib/format";
import type { LiveApi, LiveSedinta, StareTerapeut } from "@/lib/types";

type Terapeut = LiveApi["therapists"][number];

const ordine: StareTerapeut[] = ["IN_SEDINTA", "PROGRAMAT_NEINCEPUT", "LIBER", "INDISPONIBIL", "CONCEDIU"];

const tonTerapeut: Record<StareTerapeut, Ton> = {
  IN_SEDINTA: "activ",
  PROGRAMAT_NEINCEPUT: "atentie",
  LIBER: "programat",
  INDISPONIBIL: "liniste",
  CONCEDIU: "liniste",
};

function ceasExact(v: number) {
  return new Date(v).toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Europe/Bucharest" });
}

function RandTerapeut({
  t,
  acum,
  coordonator,
  onInchide,
  ultimul,
}: {
  t: Terapeut;
  acum: number | null;
  coordonator: boolean;
  onInchide: (s: LiveSedinta) => void;
  ultimul: boolean;
}) {
  const s = t.sessions[0];
  const scurs = s && acum !== null ? (acum - Date.parse(s.start_real)) / 1000 : null;
  const plan = s?.planned_minutes ?? 60;
  const uitata = s && (s.started_other_day || (scurs !== null && scurs > (plan + 30) * 60));
  const copii = t.sessions.map((x) => x.child).join(" + ");

  let stare: ReactNode;
  let detaliu: ReactNode = null;
  if (t.state === "IN_SEDINTA" && s) {
    stare = (
      <>
        În ședință cu <strong className="font-medium">{copii}</strong>
      </>
    );
    detaliu = (
      <>
        Programat <span className="num">{interval(s.planned_start, s.planned_end)}</span> · pornit{" "}
        <span className="num">{ora(s.start_real)}</span>
        {s.group && s.group_name ? ` · grup ${s.group_name}` : ""}
      </>
    );
  } else if (t.state === "PROGRAMAT_NEINCEPUT") {
    const p = t.planned_now[0];
    stare = (
      <>
        Programat acum cu <strong className="font-medium">{t.planned_now.map((x) => x.child).join(" + ")}</strong>, nepornit
      </>
    );
    detaliu = p && (
      <>
        Programat <span className="num">{interval(p.start, p.end)}</span>
      </>
    );
  } else if (t.state === "LIBER") {
    stare = "Fără ședință activă";
  } else if (t.state === "CONCEDIU") {
    stare = t.day_off ?? "Liber azi";
  } else {
    stare = "În afara programului";
  }

  const urmeaza = t.next ? (
    <>
      Urmează {t.next.child} la <span className="num">{ora(t.next.start)}</span>
    </>
  ) : t.state === "IN_SEDINTA" ? (
    "Ultima ședință a zilei"
  ) : t.appointments_today > 0 ? (
    "Nicio programare rămasă azi"
  ) : (
    "Nicio programare azi"
  );

  return (
    <div
      className={`grid grid-cols-1 items-start gap-x-5 gap-y-3 p-5 sm:grid-cols-[150px_minmax(0,1fr)_150px] ${ultimul ? "" : "border-b border-hair"}`}
    >
      <div>
        <div className="text-base font-medium">{t.name}</div>
        <div className="num mt-1 text-xs text-ink-mute">{t.day_off ?? t.hours_today ?? "fără limite de program"}</div>
      </div>
      <div className="min-w-0">
        <div className="flex items-center gap-2 text-sm">
          <Punct ton={tonTerapeut[t.state]} />
          <span>{stare}</span>
          {s?.flagged && <span className="text-xs text-brand-orange-dark">· de verificat</span>}
        </div>
        {detaliu && <div className="mt-1 text-[13px] text-ink-soft">{detaliu}</div>}
        {s && scurs !== null && (
          <div className="relative mt-3 h-1 overflow-hidden rounded-sm bg-segment">
            <div className="absolute inset-y-0 left-0 bg-act" style={{ width: `${Math.min(100, (scurs / (plan * 60)) * 100)}%` }} />
          </div>
        )}
        {uitata ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-brand-orange-dark">
            Pare uitată deschisă
            {coordonator && (
              <Button size="sm" variant="outline" onClick={() => onInchide(s)}>
                Închide ședința
              </Button>
            )}
          </div>
        ) : (
          <div className="mt-2.5 text-[13px] text-ink-mute">{urmeaza}</div>
        )}
      </div>
      <div className="sm:text-right">
        {s && scurs !== null ? (
          <>
            <div className="num text-2xl leading-[1.1] text-act-ink">{minSec(scurs)}</div>
            <div className="mt-1 text-xs text-ink-mute">
              din <span className="num">{plan}</span> min
            </div>
          </>
        ) : coordonator && t.state === "LIBER" ? (
          <Link href="/coordonator/programari?adauga=1" className={cn(buttonVariants({ variant: "outline" }))}>
            Programează
          </Link>
        ) : null}
      </div>
    </div>
  );
}

export default function VedereLive() {
  const { live, reincarca, conectat, token, incarcat } = useDateReale();
  const coordonator = useUser().user?.role === "coordonator";
  const acum = useServerNow();
  const [deInchis, setDeInchis] = useState<{ s: LiveSedinta; terapeut: string } | null>(null);
  const [oraFinal, setOraFinal] = useState("");
  const [motiv, setMotiv] = useState("");

  const terapeuti = [...(live?.therapists ?? [])].sort((a, b) => ordine.indexOf(a.state) - ordine.indexOf(b.state));
  const inSedinta = terapeuti.filter((t) => t.state === "IN_SEDINTA").length;
  const copii = live?.children ?? [];

  async function inchide() {
    if (!deInchis || motiv.trim().length < 3) return;
    const zi = ziIso(deInchis.s.start_real);
    try {
      await post(
        `/sessions/${deInchis.s.session_id}/close`,
        { reason: motiv.trim(), end_real: oraFinal ? `${zi}T${oraFinal}:00` : null },
        token,
      );
      toast.success("Ședința a fost închisă. Rămâne în istoric, cu motivul.");
      setDeInchis(null);
    } catch (e) {
      toast.error(errorMessage(e));
    }
    reincarca();
  }

  const legenda: [Ton, string][] = [
    ["activ", "În ședință, cu cronometru"],
    ["atentie", "Programat acum, dar nepornit"],
    ["programat", "Fără ședință activă, în program"],
    ["liniste", "În afara programului sau în concediu"],
  ];

  return (
    <Pagina className="gap-5">
      <PageHeader
        titlu="Vedere live"
        subtitlu={
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className={`size-2 rounded-full ${conectat ? "bg-brand-orange" : "bg-quiet"}`} />
            {conectat ? "Se actualizează singur" : "Se reconectează…"}
            {acum !== null && (
              <>
                {" "}
                · <span className="num">{ceasExact(acum)}</span>
              </>
            )}
          </span>
        }
        actiuni={
          <p className="max-w-[360px] text-[13px] text-ink-mute">
            {coordonator
              ? "Pentru o programare nouă, verifică și orarul: un terapeut liber acum poate avea programare peste 10 minute"
              : "Aceeași vedere ca a coordonatorului, doar pentru consultare"}
          </p>
        }
      />

      <div className="flex flex-wrap items-start gap-6">
        <Panou
          titlu="Terapeuți"
          id="ter"
          fara
          className="flex-[2_1_560px]"
          dreapta={
            <span className="text-[13px] text-ink-soft">
              <span className="num">{inSedinta}</span> în ședință · <span className="num">{terapeuti.length - inSedinta}</span> fără ședință
              activă
            </span>
          }
        >
          {terapeuti.length === 0 ? (
            <p className="p-5 text-sm text-ink-mute">{incarcat ? "Niciun terapeut activ." : "Se încarcă…"}</p>
          ) : (
            terapeuti.map((t, i) => (
              <RandTerapeut
                key={t.id}
                t={t}
                acum={acum}
                coordonator={coordonator}
                ultimul={i === terapeuti.length - 1}
                onInchide={(s) => {
                  setDeInchis({ s, terapeut: t.name });
                  setOraFinal("");
                  setMotiv("");
                }}
              />
            ))
          )}
        </Panou>

        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-6">
          <Panou titlu="Copii azi" id="cop" className="!px-5 !pt-4 !pb-2">
            {copii.length === 0 ? (
              <p className="py-3 text-sm text-ink-mute">Niciun copil programat azi.</p>
            ) : (
              <ul className="mt-1">
                {copii.map((c, i) => {
                  let text: ReactNode;
                  let dreapta: ReactNode = null;
                  let ton = "text-ink-mute";
                  if (c.state === "IN_SEDINTA") {
                    text = `În ședință cu ${c.therapist}`;
                    dreapta = acum !== null && c.session_start ? minSec((acum - Date.parse(c.session_start)) / 1000) : null;
                    ton = "text-act-ink";
                  } else if (c.state === "IN_CENTRU") {
                    text = "În centru, între ședințe";
                    dreapta = c.next ? ora(c.next.start) : null;
                  } else if (c.state === "PREDAT") {
                    text = "Predat părintelui";
                    dreapta = ora(c.handed_over_at);
                  } else if (c.state === "NESOSIT") {
                    text = <span className="text-brand-orange-dark">Nesosit, ședința a început</span>;
                  } else {
                    text = c.next ? `Așteptat, cu ${c.next.therapist}` : "Așteptat";
                    dreapta = c.next ? ora(c.next.start) : null;
                  }
                  return (
                    <li
                      key={c.id}
                      className={`grid grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-3 py-3 text-sm ${i === copii.length - 1 ? "" : "border-b border-[rgb(17_24_39/0.06)]"}`}
                    >
                      <strong className="font-medium">{c.name}</strong>
                      <span className="text-ink-soft">{text}</span>
                      <span className={`num text-xs ${ton}`}>{dreapta}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panou>
          <Panou titlu="Stările terapeuților" id="st" className="!px-5 !py-4">
            <ul className="mt-3 flex flex-col gap-2.5 text-sm text-ink-soft">
              {legenda.map(([ton, text]) => (
                <li key={text} className="flex items-center gap-2.5">
                  <Punct ton={ton} />
                  {text}
                </li>
              ))}
            </ul>
          </Panou>
        </div>
      </div>

      <Dialog open={deInchis !== null} onOpenChange={(o) => !o && setDeInchis(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Închide ședința uitată</DialogTitle>
            <DialogDescription>
              {deInchis?.s.child} · {deInchis?.terapeut} · pornită la {ora(deInchis?.s.start_real)}. Închiderea rămâne în istoric, cu
              motivul tău.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label htmlFor="ora-final" className="text-sm font-medium">
                Ora reală de final (gol = acum)
              </label>
              <Input id="ora-final" type="time" value={oraFinal} onChange={(e) => setOraFinal(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="motiv-inchidere" className="text-sm font-medium">
                Motiv <span className="text-rose-600">*</span>
              </label>
              <Textarea
                id="motiv-inchidere"
                placeholder="Ex: terapeutul a uitat să oprească; confirmat telefonic că s-a terminat la 16:00"
                value={motiv}
                onChange={(e) => setMotiv(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeInchis(null)}>
              Renunță
            </Button>
            <Button onClick={inchide} disabled={motiv.trim().length < 3}>
              Închide ședința
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Pagina>
  );
}
