// Doar tipuri; datele vin din backend
export type StatusProgramare =
  | "programata"
  | "activa"
  | "finalizata"
  | "anulata"
  | "absent";

export type Programare = {
  id: string;
  data: string; // AAAA-LL-ZZ
  ora: string;
  durataMin: number;
  copil: string;
  terapeut: string;
  tip: string;
  status: StatusProgramare;
  deAprobat?: boolean;
};

export type Terapeut = {
  id: string;
  nume: string;
  inSesiune: boolean;
};

export type TipExceptie = "preluare" | "start_stop_suspect";

export type Exceptie = {
  id: string;
  tip: TipExceptie;
  copil: string;
  terapeut: string;
  descriere: string;
  start: string;
  stop: string;
  motivTerapeut?: string;
};

export type SesiuneActiva = {
  id: string;
  terapeut: string;
  copil: string;
  tip: string;
  sala: string;
  pornitaAcumMin: number;
  durataPlanificataMin: number;
};
