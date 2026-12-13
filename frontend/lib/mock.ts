// Doar tipuri; datele vin din backend
export type Status = "programat" | "activ" | "incheiat" | "anulat" | "absent";

export type Appointment = {
  id: string;
  childName: string;
  plannedStart: string;
  plannedEnd: string;
  status: Status;
  isFirstOfDay: boolean;
  isLastOfDay: boolean;
  groupChildren?: string[];
};

export type Upcoming = {
  id: string;
  dayLabel: string;
  childName: string;
  plannedStart: string;
  plannedEnd: string;
};

export type OpenSession = {
  childName: string;
  therapist: string;
  startedAt: string;
};
