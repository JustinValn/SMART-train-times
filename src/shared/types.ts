export type DayType = "weekday" | "weekend";
export type Direction = "N" | "S";

export interface Station {
  id: string;
  name: string;
  lat: number;
  lon: number;
  sort_order: number;
}

export interface Trip {
  id: string;
  day_type: DayType;
  direction: Direction;
  number: number;
  /** station id -> minutes after midnight, Pacific */
  times: Record<string, number>;
}

export interface ServiceException {
  date: string; // YYYY-MM-DD
  service: "weekend" | "none";
  label: string;
}

export interface Schedule {
  version: { id: number; effective_from: string; source_url: string };
  stations: Station[]; // north (sort_order 1) to south
  trips: Trip[];
  exceptions: ServiceException[];
}
