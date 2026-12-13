"use client";

import { useEffect, useRef, useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { errorMessage, upload } from "@/lib/api";
import { useUser } from "@/lib/auth";
import { ZILE, dataScurta, mutaZi, ziDinSaptamana } from "@/lib/format";

type Rezultat = {
  dry_run: boolean;
  mode: string;
  date_from: string;
  date_to: string;
  dates: string[];
  appointments_created: number;
  duplicates_skipped: number;
  conflicts_skipped: number;
  children_created: string[];
  accounts: { name: string; email: string; password: string }[];
  groups_created: string[];
  rules_applied: boolean;
  blocks_imported: number;
  impossible: { when: string; therapist: string; children: string[]; source: string; reasons: string[] }[];
  warnings: string[];
};

type Mod = "luna" | "saptamani" | "zi";

const selectClass =
  "h-9 w-full rounded-md border border-input bg-white px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50";

export default function ImportOrar({ zi, onGata, onRenunta }: { zi: string; onGata: (ziua: string) => void; onRenunta: () => void }) {
  const token = useUser().user?.token;
  const luni = mutaZi(zi, -ziDinSaptamana(zi));
  const [fisier, setFisier] = useState<File | null>(null);
  const [mod, setMod] = useState<Mod>("luna");
  const [saptamana, setSaptamana] = useState(ziDinSaptamana(zi) >= 5 ? mutaZi(luni, 7) : luni);
  const [ziExcel, setZiExcel] = useState(Math.min(4, ziDinSaptamana(zi)));
  const [dataTinta, setDataTinta] = useState(zi);
  const [r, setR] = useState<Rezultat | null>(null);
  const [eroare, setEroare] = useState("");
  const [lucrez, setLucrez] = useState(false);
  const [verific, setVerific] = useState(false);
  const cerere = useRef(0);

  const reseteaza = () => setR(null);

  // Foaia „Demo 10 copii” și regulile din „Reguli demo” sunt valorile implicite ale serverului
  function parametri(dryRun: boolean) {
    const p = new URLSearchParams({ dry_run: String(dryRun), mode: mod });
    if (mod === "zi") {
      p.set("target_date", dataTinta);
      p.set("source_weekday", String(ziExcel));
      p.set("skip_past", "false");
    } else {
      p.set("week_start", saptamana);
    }
    return p;
  }

  // Verificarea pornește singură când alegi fișierul sau schimbi cum se pune în calendar (nu salvează nimic)
  useEffect(() => {
    if (!fisier || !token) return;
    const nr = ++cerere.current;
    const p = parametri(true);
    const t = setTimeout(async () => {
      const corp = new FormData();
      corp.append("file", fisier);
      setEroare("");
      setVerific(true);
      try {
        const data = await upload<Rezultat>(`/schedule/import?${p}`, corp, token);
        if (nr === cerere.current) setR(data);
      } catch (e) {
        if (nr === cerere.current) setEroare(errorMessage(e));
      } finally {
        if (nr === cerere.current) setVerific(false);
      }
    }, 300);
    return () => clearTimeout(t);
    // parametri() citește exact valorile de mai jos
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fisier, token, mod, saptamana, ziExcel, dataTinta]);

  async function importa() {
    if (!fisier) return;
    const corp = new FormData();
    corp.append("file", fisier);
    setEroare("");
    setLucrez(true);
    try {
      const data = await upload<Rezultat>(`/schedule/import?${parametri(false)}`, corp, token);
      onGata(data.dates[0] ?? data.date_from);
    } catch (e) {
      setEroare(errorMessage(e));
    } finally {
      setLucrez(false);
    }
  }

  return (
    <div className="space-y-4 text-sm">
      <label className="flex w-fit cursor-pointer items-center gap-2 rounded-lg border border-dashed border-act/40 bg-act-tint/60 px-4 py-3 text-sm font-medium text-act-deep hover:bg-act-tint">
        <FileSpreadsheet className="size-5" />
        {fisier?.name ?? "Alege fișierul Excel (.xlsx)"}
        <input
          type="file"
          accept=".xlsx"
          className="hidden"
          onChange={(e) => {
            setFisier(e.target.files?.[0] ?? null);
            reseteaza();
          }}
        />
      </label>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <span className="font-medium">Cum se pune în calendar</span>
          <select
            className={selectClass}
            value={mod}
            onChange={(e) => {
              setMod(e.target.value as Mod);
              reseteaza();
            }}
          >
            <option value="luna">Toată luna (aceeași săptămână se repetă)</option>
            <option value="saptamani">Doar o săptămână</option>
            <option value="zi">O singură zi din Excel, pe o dată aleasă (demo)</option>
          </select>
        </div>
        {mod === "zi" ? (
          <>
            <div className="space-y-1.5">
              <span className="font-medium">Ziua din Excel</span>
              <select
                className={selectClass}
                value={ziExcel}
                onChange={(e) => {
                  setZiExcel(Number(e.target.value));
                  reseteaza();
                }}
              >
                {ZILE.slice(0, 5).map((z, i) => (
                  <option key={z} value={i}>
                    {z}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <span className="font-medium">Pe data</span>
              <Input
                type="date"
                value={dataTinta}
                onChange={(e) => {
                  setDataTinta(e.target.value);
                  reseteaza();
                }}
              />
            </div>
          </>
        ) : (
          <div className="space-y-1.5">
            <span className="font-medium">{mod === "luna" ? "Începând cu săptămâna din" : "Săptămâna din"}</span>
            <Input
              type="date"
              value={saptamana}
              onChange={(e) => {
                setSaptamana(e.target.value);
                reseteaza();
              }}
            />
          </div>
        )}
      </div>

      {eroare && <p className="text-rose-700">{eroare}</p>}

      {r && (
        <div className="max-h-[45vh] space-y-3 overflow-y-auto rounded-lg border bg-page p-3">
          <p>
            {r.dates.length
              ? `${dataScurta(r.dates[0])} – ${dataScurta(r.dates[r.dates.length - 1])} (${r.dates.length} zile)`
              : "Nicio zi viitoare în interval"}
            : <b>{r.appointments_created} programări noi</b>, {r.duplicates_skipped} existau deja,{" "}
            <b className={r.conflicts_skipped ? "text-rose-700" : ""}>{r.conflicts_skipped} imposibil de plasat</b>, {r.blocks_imported}{" "}
            intervale blocate (celule roșii).
          </p>
          {r.accounts.length > 0 && (
            <div>
              <p className="font-medium">Conturi noi de terapeut (parola {r.accounts[0].password}):</p>
              <ul className="list-inside list-disc">
                {r.accounts.map((a) => (
                  <li key={a.email}>
                    {a.name}: <code>{a.email}</code>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {r.children_created.length > 0 && <p>Copii noi: {r.children_created.join(", ")}</p>}
          {r.rules_applied && (
            <p>Reguli demo aplicate{r.groups_created.length ? `; grupuri create: ${r.groups_created.join(", ")}` : ""}.</p>
          )}
          {r.impossible.length > 0 && (
            <div>
              <p className="font-medium text-rose-700">Ședințe imposibil de plasat (rămân vizibile aici):</p>
              <ul className="space-y-1">
                {r.impossible.map((i, k) => (
                  <li key={k}>
                    <b>
                      {i.when} · {i.therapist} cu {i.children.join(" + ")}
                    </b>{" "}
                    <span className="text-muted-foreground">({i.source})</span>: {i.reasons.join("; ")}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {r.warnings.length > 0 && (
            <details>
              <summary className="cursor-pointer font-medium">Necesită clarificare / avertismente ({r.warnings.length})</summary>
              <ul className="mt-1 list-inside list-disc text-muted-foreground">
                {r.warnings.map((w, k) => (
                  <li key={k}>{w}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onRenunta}>
          Renunță
        </Button>
        <Button
          disabled={!fisier || !r || lucrez || verific || (r.appointments_created === 0 && r.blocks_imported === 0)}
          onClick={importa}
        >
          {lucrez ? "Se importă…" : verific ? "Se verifică fișierul…" : r ? `Importă ${r.appointments_created} programări` : "Importă"}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Fișierul se verifică singur, iar nimic nu se salvează până apeși Importă. Se citește foaia „Demo 10 copii” și se aplică regulile din
        „Reguli demo”. Celulele roșii rămân blocate; notațiile cu „?” și blocajele fără oră sunt semnalate pentru clarificare.
      </p>
    </div>
  );
}
