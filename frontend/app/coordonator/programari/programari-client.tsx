"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, FileSpreadsheet, Plus, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader, Pagina } from "@/components/aat/shell";
import { Segmente, Stare, type Ton } from "@/components/aat/ui";
import ImportOrar from "@/components/coordonator/import-orar";
import { ApiError, api, errorMessage, patch, post } from "@/lib/api";
import { useUser } from "@/lib/auth";
import { syncServerTime, useServerNow } from "@/lib/clock";
import { dataLunga, interval, laData, mutaZi, ora, oraIso, ziIso } from "@/lib/format";
import { motivAnulare, statusProgramare, type StatusProgramare } from "@/lib/status";
import type { CopilApi, MutarePlan, OrarApi, ProgramareApi, TerapeutApi } from "@/lib/types";

type Filtru = "toate" | "programata" | "activa" | "incheiate" | "de_verificat" | "anulata" | "absent";
type TipActiune = "modifica" | "anulare" | "absent" | "plecare";
type Dialoguri = { tip: "adauga" } | { tip: TipActiune; p: ProgramareApi } | null;

const filtre: { cheie: Filtru; eticheta: string }[] = [
  { cheie: "toate", eticheta: "Toate" },
  { cheie: "programata", eticheta: "Programate" },
  { cheie: "activa", eticheta: "În curs" },
  { cheie: "incheiate", eticheta: "Încheiate" },
  { cheie: "de_verificat", eticheta: "De verificat" },
  { cheie: "anulata", eticheta: "Anulate" },
  { cheie: "absent", eticheta: "Absențe" },
];

function seIncadreaza(f: Filtru, st: StatusProgramare) {
  if (f === "toate") return true;
  if (f === "incheiate") return st === "finalizata" || st === "de_verificat";
  return f === st;
}

const tonStare: Record<StatusProgramare, Ton> = {
  programata: "programat",
  activa: "activ",
  finalizata: "incheiat",
  de_verificat: "atentie",
  anulata: "liniste",
  absent: "liniste",
};

const textStare: Record<StatusProgramare, string> = {
  programata: "Programată",
  activa: "În curs",
  finalizata: "Încheiată",
  de_verificat: "De verificat",
  anulata: "Anulată",
  absent: "Absent",
};

const butonZi =
  "flex size-9 cursor-pointer items-center justify-center rounded-lg border border-hair-strong bg-white text-ink-soft transition-colors hover:bg-page hover:text-ink";

const selectClass =
  "h-10 w-full rounded-lg border border-[rgb(17_24_39/0.16)] bg-white px-3 text-sm text-ink outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50";

function cuMajuscula(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function detaliuStare(p: ProgramareApi, st: StatusProgramare) {
  if (p.session?.pending_review.length) return p.session.pending_review.join(", ");
  if (st === "anulata" || st === "absent") return [...new Set([motivAnulare(p), p.status_reason].filter(Boolean))].join(": ");
  if (p.is_first_of_day && (p.child_arrival_delay_minutes ?? 0) > 0) return `sosit cu ${p.child_arrival_delay_minutes} min întârziere`;
  if (p.takeover?.closed_session_therapist) return `preluat de la ${p.takeover.closed_session_therapist}`;
  return null;
}

function Real({ p, st, acum }: { p: ProgramareApi; st: StatusProgramare; acum: number | null }) {
  const s = p.session;
  if (!s || s.status === "ANULATA") return <span className="text-ink-mute">–</span>;
  if (st === "activa" && s.start_real) {
    const min = acum !== null ? Math.max(0, Math.floor((acum - Date.parse(s.start_real)) / 60000)) : null;
    return (
      <>
        {min !== null ? `${min} min` : "–"}
        <span className="block text-xs text-ink-mute">de la {ora(s.start_real)}</span>
      </>
    );
  }
  return (
    <>
      {s.real_minutes != null ? `${s.real_minutes} min` : "–"}
      <span className="block text-xs text-ink-mute">{interval(s.start_real, s.end_real)}</span>
    </>
  );
}

function ziuaCopilului(ps: ProgramareApi[]) {
  const toti = ps.length > 1 ? (ps.length === 2 ? " pentru amândoi" : " pentru toți") : "";
  if (ps.every((p) => p.is_first_of_day && p.is_last_of_day)) return `singura ședință a zilei${toti}`;
  if (ps.every((p) => p.is_first_of_day)) return `prima ședință a zilei${toti}`;
  if (ps.every((p) => p.is_last_of_day)) return `ultima ședință a zilei${toti}`;
  return null;
}

function Detalii({ ps, onActiune }: { ps: ProgramareApi[]; onActiune: (tip: TipActiune) => void }) {
  const clasa = "flex min-w-0 flex-[1_1_280px] flex-col gap-4 rounded-xl border border-hair bg-white p-5 md:max-w-[340px]";
  if (ps.length === 0) {
    return (
      <aside aria-label="Detaliile programării" className={clasa}>
        <p className="text-sm leading-5 text-ink-mute">Alege o programare din listă ca să vezi detaliile și ce poți face cu ea.</p>
      </aside>
    );
  }
  const p = ps[0];
  const st = statusProgramare(p);
  const editabila = st === "programata" && !p.session;
  const zi = ziuaCopilului(ps);
  const rand = "m-0";
  const actiuni: { tip: TipActiune; text: string }[] = [
    { tip: "anulare", text: "Anulează programarea" },
    { tip: "absent", text: "Marchează absența" },
    { tip: "plecare", text: "Pleacă mai devreme" },
  ];
  return (
    <aside aria-labelledby="sel" className={clasa}>
      <div>
        <div className="text-[13px] text-ink-mute">
          {p.is_group ? `Ședință de grup · ${ps.length} copii, o singură oră de activitate` : "Ședință individuală"}
        </div>
        <h2 id="sel" className="mt-1 text-xl leading-[1.3] font-medium">
          {ps.map((x) => x.child_name).join(" + ")} cu {p.therapist_name}
        </h2>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-ink-mute">Ora</dt>
        <dd className={`num ${rand}`}>{interval(p.start_planned, p.end_planned)}</dd>
        <dt className="text-ink-mute">Planificat</dt>
        <dd className={`num ${rand}`}>{p.planned_minutes} min</dd>
        {p.session?.real_minutes != null && (
          <>
            <dt className="text-ink-mute">Real</dt>
            <dd className={`num ${rand}`}>
              {p.session.real_minutes} min · {interval(p.session.start_real, p.session.end_real)}
            </dd>
          </>
        )}
        {p.rescheduled && (
          <>
            <dt className="text-ink-mute">Inițial</dt>
            <dd className={rand}>
              <span className="num">{interval(p.original_start_planned, p.original_end_planned)}</span>
              {p.original_therapist_name ? ` cu ${p.original_therapist_name}` : ""}
            </dd>
          </>
        )}
        {zi && (
          <>
            <dt className="text-ink-mute">Ziua copilului</dt>
            <dd className={rand}>{zi}</dd>
          </>
        )}
        {p.status_reason && (
          <>
            <dt className="text-ink-mute">Motiv</dt>
            <dd className={rand}>{p.status_reason}</dd>
          </>
        )}
      </dl>
      {editabila ? (
        <>
          <div className="flex flex-col gap-2">
            <Button size="lg" onClick={() => onActiune("modifica")}>
              Modifică ora sau terapeutul
            </Button>
            {actiuni.map((a) => (
              <Button key={a.tip} variant="outline" size="lg" className="justify-start font-normal" onClick={() => onActiune(a.tip)}>
                {a.text}
              </Button>
            ))}
          </div>
          <p className="text-[13px] leading-5 text-ink-mute">
            Anularea o scoate din lista terapeutului și rămâne în raport cu motivul. Absența se marchează doar după ce ai vorbit cu familia
          </p>
        </>
      ) : (
        <p className="text-[13px] leading-5 text-ink-mute">
          {st === "activa"
            ? "Ședința e în curs. Dacă a fost uitată deschisă, o poți închide din Vedere live."
            : st === "finalizata" || st === "de_verificat"
              ? "Ședința s-a încheiat. Orele reale se corectează doar din Aprobări, cu motiv."
              : "Programarea nu mai poate fi modificată."}
        </p>
      )}
    </aside>
  );
}

function Probleme({ lista }: { lista: string[] }) {
  if (!lista.length) return null;
  return (
    <ul className="space-y-1 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">
      {lista.map((p) => (
        <li key={p}>• {p}</li>
      ))}
    </ul>
  );
}

export default function ProgramariClient({
  dataInitiala,
  adaugaInitial,
  importInitial,
}: {
  dataInitiala?: string;
  adaugaInitial?: boolean;
  importInitial?: boolean;
}) {
  const token = useUser().user?.token;
  const [azi] = useState(() => ziIso());
  const [zi, setZi] = useState(dataInitiala ?? azi);
  const [lista, setLista] = useState<ProgramareApi[]>([]);
  const [probleme, setProbleme] = useState<MutarePlan[]>([]);
  const [copii, setCopii] = useState<CopilApi[]>([]);
  const [terapeuti, setTerapeuti] = useState<TerapeutApi[]>([]);
  const [filtru, setFiltru] = useState<Filtru>("toate");
  const [dialog, setDialog] = useState<Dialoguri>(adaugaInitial ? { tip: "adauga" } : null);
  const [importDeschis, setImportDeschis] = useState(!!importInitial);
  const [alesId, setAlesId] = useState<number | null>(null);
  const calendar = useRef<HTMLInputElement>(null);
  const acum = useServerNow();

  // câmpurile formularelor
  const [copiiAlesi, setCopiiAlesi] = useState<number[]>([]);
  const [terapeut, setTerapeut] = useState<number | "">("");
  const [data, setData] = useState(zi);
  const [ora1, setOra1] = useState("09:00");
  const [ora2, setOra2] = useState("10:00");
  const [motiv, setMotiv] = useState("");
  const [cine, setCine] = useState<"familie" | "asociatie">("familie");
  const [totGrupul, setTotGrupul] = useState(true);
  const [erori, setErori] = useState<string[]>([]);
  const [trimit, setTrimit] = useState(false);

  const incarca = useCallback(async () => {
    if (!token) return;
    try {
      const [s, pr] = await Promise.all([
        api<OrarApi>(`/schedule?day=${zi}`, {}, token),
        api<MutarePlan[]>(`/planner/problems?date_from=${zi}&date_to=${zi}`, {}, token),
      ]);
      syncServerTime(s.server_time);
      setLista(s.items);
      setProbleme(pr);
    } catch (e) {
      toast.error(errorMessage(e), { id: "programari" });
    }
  }, [token, zi]);

  useEffect(() => {
    const prima = setTimeout(incarca, 0);
    const id = setInterval(incarca, 15000);
    return () => {
      clearTimeout(prima);
      clearInterval(id);
    };
  }, [incarca]);

  useEffect(() => {
    if (!token) return;
    Promise.all([api<CopilApi[]>("/children", {}, token), api<TerapeutApi[]>("/therapists", {}, token)])
      .then(([c, t]) => {
        setCopii(c.filter((x) => x.is_active));
        setTerapeuti(t.filter((x) => x.is_active));
      })
      .catch(() => {});
  }, [token]);

  const eAzi = zi === azi;
  const statusuri = lista.map((p) => ({ p, st: statusProgramare(p) }));
  const numar = (f: Filtru) => statusuri.filter((x) => seIncadreaza(f, x.st)).length;
  const vizibile = statusuri.filter((x) => seIncadreaza(filtru, x.st));

  function deschide(d: NonNullable<Dialoguri>) {
    setErori([]);
    setTrimit(false);
    if (d.tip === "adauga") {
      setCopiiAlesi([]);
      setTerapeut("");
      setData(zi);
      setOra1("09:00");
      setOra2("10:00");
      setMotiv("");
    } else {
      const p = d.p;
      setTerapeut(p.therapist_id);
      setData(ziIso(p.start_planned));
      setOra1(oraIso(p.start_planned));
      setOra2(d.tip === "plecare" ? oraIso(new Date()) : oraIso(p.end_planned));
      setMotiv(d.tip === "anulare" ? "Anulat de familie" : "");
      setCine("familie");
      setTotGrupul(true);
    }
    setDialog(d);
  }

  async function executa(fn: () => Promise<unknown>, mesaj: string) {
    setTrimit(true);
    setErori([]);
    try {
      await fn();
      toast.success(mesaj);
      setDialog(null);
      await incarca();
    } catch (e) {
      setErori(e instanceof ApiError && e.problems.length ? e.problems : [errorMessage(e)]);
    } finally {
      setTrimit(false);
    }
  }

  function confirma() {
    if (!dialog) return;
    if (dialog.tip === "adauga") {
      return executa(
        () =>
          post(
            "/appointments",
            {
              child_ids: copiiAlesi,
              therapist_id: terapeut,
              start_planned: laData(data, ora1),
              end_planned: laData(data, ora2),
              reason: motiv.trim() || null,
            },
            token,
          ),
        copiiAlesi.length > 1 ? "Ședința de grup a fost programată." : "Programarea a fost adăugată.",
      );
    }
    const p = dialog.p;
    if (dialog.tip === "modifica") {
      return executa(
        () =>
          patch(
            `/appointments/${p.id}`,
            {
              therapist_id: terapeut || null,
              start_planned: laData(data, ora1),
              end_planned: laData(data, ora2),
              reason: motiv.trim(),
              whole_group: totGrupul,
            },
            token,
          ),
        "Programarea a fost modificată. Programarea inițială rămâne în istoric.",
      );
    }
    if (dialog.tip === "anulare")
      return executa(() => post(`/appointments/${p.id}/cancel`, { reason: motiv.trim(), by: cine }, token), "Programarea a fost anulată.");
    if (dialog.tip === "absent")
      return executa(() => post(`/appointments/${p.id}/absent`, { reason: motiv.trim() }, token), "Absența a fost marcată.");
    if (dialog.tip === "plecare")
      return executa(
        () => post("/appointments/early-leave", { child_id: p.child_id, leave_at: laData(data, ora2), reason: motiv.trim() }, token),
        "Programul copilului a fost ajustat.",
      );
  }

  const motivObligatoriu = dialog?.tip !== "adauga";
  const poateConfirma =
    !trimit &&
    (!motivObligatoriu || motiv.trim().length >= 3) &&
    (dialog?.tip !== "adauga" || (copiiAlesi.length > 0 && terapeut !== "" && ora1 < ora2)) &&
    (dialog?.tip !== "modifica" || ora1 < ora2);

  const titluDialog: Record<NonNullable<Dialoguri>["tip"], string> = {
    adauga: "Programare nouă",
    modifica: "Modifică programarea",
    anulare: "Anulează programarea",
    absent: "Marchează absența",
    plecare: "Copilul pleacă mai devreme",
  };

  const selectata = lista.find((p) => p.id === alesId) ?? null;
  const grupAles = selectata?.group_id
    ? lista.filter((p) => p.group_id === selectata.group_id && p.start_planned === selectata.start_planned)
    : selectata
      ? [selectata]
      : [];
  const idsAlese = new Set(grupAles.map((p) => p.id));

  return (
    <Pagina className="gap-5">
      <PageHeader
        titlu="Programări"
        subtitlu="Orarul pe zile. Programarea inițială și motivul rămân în istoric"
        actiuni={
          <>
            <Button variant="outline" size="lg" onClick={() => setImportDeschis(true)}>
              <FileSpreadsheet strokeWidth={1.5} aria-hidden /> Încarcă orar
            </Button>
            <Button size="lg" onClick={() => deschide({ tip: "adauga" })}>
              <Plus strokeWidth={1.5} aria-hidden /> Adaugă programare
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <button type="button" aria-label="Ziua anterioară" onClick={() => setZi(mutaZi(zi, -1))} className={butonZi}>
            <ChevronLeft className="size-4" strokeWidth={1.5} aria-hidden />
          </button>
          <span className="relative">
            <button
              type="button"
              onClick={() => {
                try {
                  calendar.current?.showPicker();
                } catch {
                  calendar.current?.focus();
                }
              }}
              className="h-9 cursor-pointer rounded-lg border border-hair-strong bg-white px-3.5 text-sm font-medium transition-colors hover:bg-page"
            >
              {cuMajuscula(dataLunga(zi))}
            </button>
            <input
              ref={calendar}
              type="date"
              aria-label="Alege ziua"
              tabIndex={-1}
              value={zi}
              onChange={(e) => e.target.value && setZi(e.target.value)}
              className="pointer-events-none absolute inset-0 opacity-0"
            />
          </span>
          <button type="button" aria-label="Ziua următoare" onClick={() => setZi(mutaZi(zi, 1))} className={butonZi}>
            <ChevronRight className="size-4" strokeWidth={1.5} aria-hidden />
          </button>
          {eAzi ? (
            <span className="ml-2 text-[13px] text-ink-mute">Azi</span>
          ) : (
            <button
              type="button"
              onClick={() => setZi(azi)}
              className="ml-1 h-9 cursor-pointer rounded-lg px-2.5 text-[13px] text-act-ink hover:bg-act-tint"
            >
              Mergi la azi
            </button>
          )}
        </div>
        <Segmente
          eticheta="Filtru după stare"
          valoare={filtru}
          onChange={setFiltru}
          optiuni={filtre.map((f) => ({ cheie: f.cheie, text: f.eticheta, numar: numar(f.cheie) }))}
        />
      </div>

      {probleme.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-[#F5C291] bg-[#FFF7EE] px-5 py-3 text-sm text-ink">
          <TriangleAlert className="size-4 text-brand-orange-dark" strokeWidth={1.5} aria-hidden />
          {probleme.length === 1 ? "O programare din această zi încalcă" : `${probleme.length} programări din această zi încalcă`} regulile
          de orar (concediu, blocaj, disponibilitate).
          <Link href="/coordonator/planificare" className="font-medium text-act-ink hover:text-act-deep">
            Rezolvă în Planificare
          </Link>
        </div>
      )}

      <div className="flex flex-wrap items-start gap-6">
        <div className="min-w-0 flex-[3_1_560px] overflow-x-auto rounded-xl border border-hair bg-white">
          {vizibile.length === 0 ? (
            <p className="px-6 py-12 text-center text-sm text-ink-mute">
              Nicio programare {filtru === "toate" ? "în această zi" : "pentru acest filtru"}.
            </p>
          ) : (
            <table className="tbl tbl-hover min-w-[680px]">
              <thead>
                <tr>
                  <th scope="col" style={{ width: "19%" }}>
                    Ora
                  </th>
                  <th scope="col" style={{ width: "10%" }}>
                    Copil
                  </th>
                  <th scope="col" style={{ width: "11%" }}>
                    Terapeut
                  </th>
                  <th scope="col" style={{ width: "19%" }}>
                    Tip
                  </th>
                  <th scope="col" style={{ width: "22%" }}>
                    Stare
                  </th>
                  <th scope="col" style={{ width: "19%", textAlign: "right" }}>
                    Real
                  </th>
                </tr>
              </thead>
              <tbody>
                {vizibile.map(({ p, st }) => {
                  const ales = idsAlese.has(p.id);
                  const fundal = ales ? "bg-[#EEF3F9]" : "";
                  const anulata = st === "anulata" || st === "absent";
                  const detaliu = detaliuStare(p, st);
                  return (
                    <tr
                      key={p.id}
                      onClick={() => setAlesId(p.id)}
                      aria-selected={ales}
                      className={`cursor-pointer ${anulata ? "text-ink-mute" : ""}`}
                    >
                      <td className={fundal}>
                        <span className="num">{interval(p.start_planned, p.end_planned)}</span>
                        {p.rescheduled && (
                          <span className="mt-0.5 block text-xs text-ink-mute">
                            inițial <span className="num">{interval(p.original_start_planned, p.original_end_planned)}</span>
                            {p.original_therapist_name && p.original_therapist_name !== p.therapist_name
                              ? ` · ${p.original_therapist_name}`
                              : ""}
                          </span>
                        )}
                      </td>
                      <th scope="row" className={`text-left font-medium ${fundal}`}>
                        <button
                          type="button"
                          onClick={() => setAlesId(p.id)}
                          className="cursor-pointer text-left font-medium"
                          aria-label={`${p.child_name}, ${interval(p.start_planned, p.end_planned)}: vezi detaliile`}
                        >
                          {p.child_name}
                        </button>
                      </th>
                      <td className={fundal}>{p.therapist_name}</td>
                      <td className={`text-ink-soft ${fundal}`}>{p.is_group ? `Grup ${p.group_children.join(" + ")}` : "Individuală"}</td>
                      <td className={fundal}>
                        <Stare ton={tonStare[st]}>{textStare[st]}</Stare>
                        {detaliu && <span className="mt-0.5 block text-xs text-ink-mute">{detaliu}</span>}
                      </td>
                      <td className={`num text-right ${st === "activa" ? "text-act-ink" : ""} ${fundal}`}>
                        <Real p={p} st={st} acum={acum} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <Detalii ps={grupAles} onActiune={(tip) => selectata && deschide({ tip, p: selectata })} />
      </div>
      <Dialog open={importDeschis} onOpenChange={setImportDeschis}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Încarcă orar din Excel</DialogTitle>
            <DialogDescription>Fișierul se verifică întâi; se salvează doar după confirmare.</DialogDescription>
          </DialogHeader>
          <ImportOrar
            zi={zi}
            onGata={(ziua) => {
              setImportDeschis(false);
              toast.success("Orarul a fost importat.");
              if (ziua === zi) incarca();
              else setZi(ziua);
            }}
            onRenunta={() => setImportDeschis(false)}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={dialog !== null} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{dialog ? titluDialog[dialog.tip] : ""}</DialogTitle>
            <DialogDescription>
              {dialog?.tip === "adauga" &&
                "Doi sau mai mulți copii = ședință de grup (doar combinații aprobate). Regulile de orar se verifică automat."}
              {dialog &&
                dialog.tip !== "adauga" &&
                `${dialog.p.child_name} · ${interval(dialog.p.start_planned, dialog.p.end_planned)} · ${dialog.p.therapist_name}. `}
              {dialog?.tip === "absent" &&
                "Marchează absența doar după ce ai clarificat cu familia. Lipsa unui start nu înseamnă automat absență."}
              {dialog?.tip === "anulare" && "Programarea dispare din lista terapeutului și rămâne în raport, cu motivul."}
              {dialog?.tip === "modifica" && "Programarea inițială se păstrează în istoric."}
              {dialog?.tip === "plecare" && "Programarea în curs se scurtează, cele de după se anulează (de familie)."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {dialog?.tip === "adauga" && (
              <div className="space-y-1.5">
                <span className="text-sm font-medium">Copii</span>
                <div className="flex flex-wrap gap-1.5">
                  {copii.map((c) => {
                    const ales = copiiAlesi.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        aria-pressed={ales}
                        onClick={() => setCopiiAlesi((l) => (ales ? l.filter((x) => x !== c.id) : [...l, c.id]))}
                        className={`rounded-full border px-3 py-1 text-sm transition ${
                          ales ? "border-act bg-act-tint text-act-deep" : "border-hair-strong hover:border-act/40"
                        }`}
                      >
                        {c.full_name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {(dialog?.tip === "adauga" || dialog?.tip === "modifica") && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="terapeut" className="text-sm font-medium">
                    Terapeut
                  </label>
                  <select
                    id="terapeut"
                    className={selectClass}
                    value={terapeut}
                    onChange={(e) => setTerapeut(e.target.value ? Number(e.target.value) : "")}
                  >
                    <option value="">Alege terapeutul</option>
                    {terapeuti.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.full_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="data" className="text-sm font-medium">
                    Data
                  </label>
                  <Input id="data" type="date" value={data} onChange={(e) => setData(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="ora1" className="text-sm font-medium">
                    Început
                  </label>
                  <Input id="ora1" type="time" step={300} value={ora1} onChange={(e) => setOra1(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="ora2" className="text-sm font-medium">
                    Final
                  </label>
                  <Input id="ora2" type="time" step={300} value={ora2} onChange={(e) => setOra2(e.target.value)} />
                </div>
                {dialog?.tip === "modifica" && dialog.p.is_group && (
                  <label className="flex items-center gap-2 text-sm sm:col-span-2">
                    <input
                      type="checkbox"
                      checked={totGrupul}
                      onChange={(e) => setTotGrupul(e.target.checked)}
                      className="size-4 accent-[#2A72AE]"
                    />
                    Mută tot grupul ({dialog.p.group_children.join(" + ")}); altfel copilul iese din grup
                  </label>
                )}
              </div>
            )}

            {dialog?.tip === "plecare" && (
              <div className="space-y-1.5">
                <label htmlFor="ora-plecare" className="text-sm font-medium">
                  Pleacă la ora
                </label>
                <Input id="ora-plecare" type="time" step={300} value={ora2} onChange={(e) => setOra2(e.target.value)} />
              </div>
            )}

            {dialog?.tip === "anulare" && (
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ["familie", "Anulat de familie"],
                    ["asociatie", "Anulat de asociație"],
                  ] as const
                ).map(([k, t]) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={cine === k}
                    onClick={() => {
                      setCine(k);
                      setMotiv(t);
                    }}
                    className={`rounded-full border px-3 py-1 text-sm transition ${
                      cine === k ? "border-act bg-act-tint text-act-deep" : "border-hair-strong hover:border-act/40"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="motiv" className="text-sm font-medium">
                {dialog?.tip === "adauga" ? "Notă (opțional)" : "Motiv"} {motivObligatoriu && <span className="text-rose-600">*</span>}
              </label>
              <Textarea
                id="motiv"
                placeholder={
                  dialog?.tip === "absent"
                    ? "Ex: copilul nu s-a prezentat, familia nu a anunțat"
                    : dialog?.tip === "plecare"
                      ? "Ex: părintele îl ia la 13:00"
                      : dialog?.tip === "modifica"
                        ? "Ex: mutat la cererea familiei"
                        : "Detalii"
                }
                value={motiv}
                onChange={(ev) => setMotiv(ev.target.value)}
              />
            </div>
            <Probleme lista={erori} />
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)}>
              Renunță
            </Button>
            <Button onClick={confirma} disabled={!poateConfirma}>
              {trimit ? "Se salvează…" : "Confirmă"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Pagina>
  );
}
