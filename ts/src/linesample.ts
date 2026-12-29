/** The sample timetable of LynkMotion's Lines and timetables page and of the stop's board: a bus line and a ferry of a small invented town. */
import { tfEvery } from "./linefeed.js";
import type { TfBook, TfRun } from "./linefeed.js";

export function lineSample(name: string, tz: string, lang: string, year: number): TfBook {
  const stop = (id: string, text: string, lat: number, lon: number, step_free: boolean | null): TfBook["stops"][number] => ({ id, name: text, place: [lat, lon], step_free });
  const way = (id: string, line: string, head: string, calls: readonly [string, number][], first: number, last: number, every_min: number): TfRun[] => tfEvery({ id, line, service: "D1", head, calls: calls.map(([s, min]) => ({ stop: s, min })), first: first * 3600, last: last * 3600, every_min })!;
  return { agency: { name, url: "https://lines.example.com", tz, lang }, stops: [stop("S1", "Harbour", 4_050_000, 9_690_000, true), stop("S2", "Market", 4_058_000, 9_700_000, true), stop("S3", "Hill", 4_070_000, 9_712_000, false), stop("S4", "Island", 4_020_000, 9_640_000, null)],
    lines: [{ id: "L1", short: "4", name: "Harbour to Hill", kind: "bus" }, { id: "L2", short: "F1", name: "Island ferry", kind: "ferry" }], services: [{ id: "D1", days: [0, 1, 2, 3, 4, 5, 6], from: `${year}-01-01`, to: `${year + 1}-12-31`, added: [], removed: [] }],
    runs: [...way("R1", "L1", "Hill", [["S1", 0], ["S2", 6], ["S3", 14]], 5, 23, 15), ...way("R2", "L1", "Harbour", [["S3", 0], ["S2", 8], ["S1", 14]], 5, 23, 15), ...way("R3", "L2", "Island", [["S1", 0], ["S4", 25]], 6, 20, 60), ...way("R4", "L2", "Harbour", [["S4", 0], ["S1", 25]], 6, 20, 60)] };
}
