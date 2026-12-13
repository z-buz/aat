// Doar tipuri; datele vin din backend
import type { StatusProgramare } from "./coordonator";
export type SedintaRaport = {
  id: string;
  data: string; // AAAA-LL-ZZ
  ora: string;
  copil: string;
  terapeut: string;
  tip: string;
  status: Exclude<StatusProgramare, "activa">;
  minPlanificate: number;
  minReale: number;
  motiv?: string;
};

export type ZiLibera = {
  data: string;
  tip: "concediu" | "medical" | "nelucratoare";
  persoana?: string; // lipsă = toată asociația
  descriere: string;
};
