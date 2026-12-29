/** The timetable of buses, trams, trains and ferries, and the open feed map apps read (LynkMotion; build section 13; rules in
 *  catalog/motion.v1.json lines). It writes and reads the published GTFS files and writes GTFS Realtime trip updates (gtfs.org), without an
 *  outside library. Times of a day are seconds after its start, and may go past midnight; the start is twelve hours before noon there, so a
 *  day when the clocks change is right. Never a driver, a passenger or where a vehicle is. */
import type { AbTrip } from "./arriveboard.js";
import { abProblem } from "./arriveboard.js";
import { locDistanceM } from "./location.js";
import type { LocPlace } from "./location.js";
import { MOTION } from "./motion.generated.js";

const TF = MOTION.lines, TF_DAY = 86_400;
export type TfKind = keyof typeof TF.kinds;
export interface TfStop { id: string; name: string; place: LocPlace; /** null: nobody has said. */ step_free: boolean | null }
export interface TfLine { id: string; short: string; name: string; kind: TfKind }
/** Which days: 0 is Monday. */
export interface TfService { id: string; days: readonly number[]; from: string; to: string; added: readonly string[]; removed: readonly string[] }
export interface TfCall { stop: string; arrive: number; leave: number }
export interface TfRun { id: string; line: string; service: string; head: string; calls: readonly TfCall[] }
export interface TfBook { agency: { name: string; url: string; tz: string; lang: string }; stops: TfStop[]; lines: TfLine[]; services: TfService[]; runs: TfRun[] }
export type TfWhy = "missing" | "twice" | "unknown" | "times" | "calls" | "days" | "place" | "words" | "too_fast" | "too_many" | "zone" | "link" | "kind";
export interface TfWrong { file: "agency" | "stops" | "routes" | "calendar" | "trips" | "stop_times"; id: string; why: TfWhy }

const tfDayOk = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d, tfNo = (d: string): number => Math.round(Date.parse(`${d}T00:00:00Z`) / 86_400_000), tfText = (n: number): string => new Date(n * 86_400_000).toISOString().slice(0, 10);
const tfZone = (tz: string): boolean => { try { new Intl.DateTimeFormat("en", { timeZone: tz }); return tz.length > 0; } catch { return false; } };

/** Everything that must be put right before a timetable is published. */
export function tfProblems(b: TfBook): TfWrong[] {
  const out: TfWrong[] = [], say = (file: TfWrong["file"], id: string, why: TfWhy): void => { out.push({ file, id, why }); }, stops = new Map<string, TfStop>(), lines = new Map<string, TfLine>(), services = new Map<string, TfService>(), runs = new Set<string>();
  const put = <X extends { id: string }>(file: TfWrong["file"], m: Map<string, X>, x: X): void => { if (!x.id.trim()) say(file, x.id, "missing"); else if (m.has(x.id)) say(file, x.id, "twice"); m.set(x.id, x); };
  if (!b.agency.name.trim()) say("agency", "", "missing"); if (!/^https?:\/\/\S+\.\S+$/.test(b.agency.url)) say("agency", "", "link"); if (!tfZone(b.agency.tz)) say("agency", "", "zone");
  if (b.stops.length > TF.stops_max) say("stops", "", "too_many"); if (b.runs.length > TF.runs_max) say("trips", "", "too_many");
  for (const s of b.stops) { put("stops", stops, s); if (abProblem({ line: "x", place: s.name, bay: "" })) say("stops", s.id, "words"); if (Math.abs(s.place[0]) > 90_000_000 || Math.abs(s.place[1]) > 180_000_000 || !s.place.every(Number.isSafeInteger) || (!s.place[0] && !s.place[1])) say("stops", s.id, "place"); }
  for (const l of b.lines) { put("routes", lines, l); if (abProblem({ line: l.short, place: "x", bay: "" })) say("routes", l.id, "words"); if (!(l.kind in TF.kinds)) say("routes", l.id, "kind"); }
  for (const c of b.services) { put("calendar", services, c); if (![c.from, c.to, ...c.added, ...c.removed].every(tfDayOk) || c.from > c.to || c.days.some((d) => !Number.isInteger(d) || d < 0 || d > 6) || (tfNo(c.to) - tfNo(c.from) < 3_660 && !tfDays(c).length)) say("calendar", c.id, "days"); }
  for (const r of b.runs) {
    if (!r.id.trim()) say("trips", r.id, "missing"); else if (runs.has(r.id)) say("trips", r.id, "twice"); runs.add(r.id);
    if (!lines.has(r.line) || !services.has(r.service)) say("trips", r.id, "unknown"); if (abProblem({ line: "x", place: r.head, bay: "" })) say("trips", r.id, "words");
    if (r.calls.length < 2) { say("stop_times", r.id, "calls"); continue; }
    if (r.calls.some((c) => !stops.has(c.stop))) { say("stop_times", r.id, "unknown"); continue; }
    if (r.calls.some((c, i) => !Number.isSafeInteger(c.arrive) || !Number.isSafeInteger(c.leave) || c.arrive < 0 || c.leave < c.arrive || c.leave > TF.day_s_max || (i > 0 && c.arrive < r.calls[i - 1]!.leave))) { say("stop_times", r.id, "times"); continue; }
    const placed = (id: string): LocPlace | null => { const p = stops.get(id)!.place; return p[0] || p[1] ? p : null; }, most = TF.kinds[lines.get(r.line)?.kind ?? "bus"]?.max_kmh ?? 0;                          // metres in so many seconds; one minute is given because times are often written in whole minutes
    if (most && r.calls.some((c, i) => i > 0 && placed(c.stop) && placed(r.calls[i - 1]!.stop) && locDistanceM(placed(r.calls[i - 1]!.stop)!, placed(c.stop)!) * 3_600 > most * 1_000 * (c.arrive - r.calls[i - 1]!.leave + 60))) say("stop_times", r.id, "too_fast");
  }
  return out;
}
/** The days a service runs. */
export function tfDays(c: TfService): string[] {
  const out = new Set<string>(); for (let d = tfNo(c.from), e = tfNo(c.to); d <= e; d++) if (c.days.includes((d + 3) % 7)) out.add(tfText(d));      // 1 January 1970 was a Thursday
  for (const x of c.added) out.add(x); for (const x of c.removed) out.delete(x); return [...out].sort();
}
export const tfOn = (c: TfService, day: string): boolean => !c.removed.includes(day) && (c.added.includes(day) || (day >= c.from && day <= c.to && c.days.includes((tfNo(day) + 3) % 7)));
/** The moment (UTC seconds) of a time of a service day: twelve hours before noon there, and so many seconds on. */
export function tfAt(day: string, s: number, tz: string): number {
  const there = (ms: number): number => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(ms).map((x) => [x.type, Number(x.value)])) as Record<string, number>; return Date.UTC(p["year"]!, p["month"]! - 1, p["day"], p["hour"], p["minute"], p["second"]); };
  const noon = Date.parse(`${day}T12:00:00Z`); let ms = noon; for (let i = 0; i < 2; i++) ms += noon - there(ms); return Math.round(ms / 1000) - 43_200 + s;
}

/** The runs of one way that leaves every so many minutes, from the first departure to the last. `calls` are minutes after the start. */
export function tfEvery(x: { id: string; line: string; service: string; head: string; calls: readonly { stop: string; min: number }[]; first: number; last: number; every_min: number }): TfRun[] | null {
  const whole = [x.first, x.last, x.every_min, ...x.calls.map((c) => c.min)].every(Number.isSafeInteger); if (!whole || x.every_min < 1 || x.first < 0 || x.last < x.first || x.calls.length < 2 || x.calls[0]!.min !== 0) return null;
  const out: TfRun[] = []; for (let t = x.first; t <= x.last; t += x.every_min * 60) out.push({ id: `${x.id}-${tfClock(t).slice(0, 5).replace(":", "")}`, line: x.line, service: x.service, head: x.head, calls: x.calls.map((c) => ({ stop: c.stop, arrive: t + c.min * 60, leave: t + c.min * 60 })) }); return out;
}

/** A timetable from its first version on. Whoever wrote one does not publish it, and a published one never changes. */
export class LiveLineBook {
  versions: { n: number; from: string; by: string; book: TfBook; published: string | null; at: number | null }[] = [];
  constructor(public people: readonly { id: string; role: string }[], public now: () => number) {}
  private may(who: string): boolean { return this.people.some((p) => p.id === who && (MOTION.roles.manage as readonly string[]).includes(p.role)); }
  write(book: TfBook, from: string, by: string): { ok: boolean; why?: string; n?: number; wrong?: TfWrong[] } {
    if (!this.may(by)) return { ok: false, why: "not_allowed" }; if (!tfDayOk(from)) return { ok: false, why: "day" };
    const n = this.versions.length + 1; this.versions.push({ n, from, by, book: structuredClone(book), published: null, at: null }); return { ok: true, n, wrong: tfProblems(book) };
  }
  publish(n: number, by: string): { ok: boolean; why?: string; wrong?: TfWrong[] } {
    const v = this.versions.find((x) => x.n === n); if (!v) return { ok: false, why: "no_timetable" }; if (!this.may(by)) return { ok: false, why: "not_allowed" }; if (v.by === by) return { ok: false, why: "same_person" }; if (v.published) return { ok: false, why: "already" };
    const wrong = tfProblems(v.book); if (wrong.length) return { ok: false, why: "mistakes", wrong }; if (v.from < tfText(Math.floor(this.now() / TF_DAY))) return { ok: false, why: "day" };
    v.published = by; v.at = this.now(); return { ok: true };
  }
  /** The published timetable of a day: the one that began last. */
  on(day: string): TfBook | null { return this.versions.filter((v) => v.published && v.from <= day).sort((a, b) => (a.from < b.from ? 1 : a.from > b.from ? -1 : b.at! - a.at! || b.n - a.n))[0]?.book ?? null; }
}

// ---- the open feed
const tfCsv = (head: readonly string[], rows: readonly (readonly (string | number)[])[]): string => [head, ...rows].map((r) => r.map((c) => { const s = String(c); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(",")).join("\r\n") + "\r\n";
const tfDeg = (u: number): string => { const a = Math.abs(u); return `${u < 0 ? "-" : ""}${Math.floor(a / 1_000_000)}.${String(a % 1_000_000).padStart(6, "0")}`; }, tfClock = (s: number): string => [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((x) => String(x).padStart(2, "0")).join(":"), tfYmd = (d: string): string => d.replace(/-/g, "");
/** The files of the feed, by their published names. `version` tells two feeds apart. */
export function tfFiles(b: TfBook, version: string): [string, string][] {
  const A = b.agency, all = b.services.flatMap((c) => [c.from, c.to, ...c.added]).sort(), used = new Set(b.runs.flatMap((r) => r.calls.map((c) => c.stop)));
  return [["agency.txt", tfCsv(["agency_id", "agency_name", "agency_url", "agency_timezone", "agency_lang"], [["1", A.name, A.url, A.tz, A.lang]])],
    ["stops.txt", tfCsv(["stop_id", "stop_name", "stop_lat", "stop_lon", "wheelchair_boarding"], b.stops.filter((s) => used.has(s.id)).map((s) => [s.id, s.name, tfDeg(s.place[0]), tfDeg(s.place[1]), s.step_free === null ? 0 : s.step_free ? 1 : 2]))],
    ["routes.txt", tfCsv(["route_id", "agency_id", "route_short_name", "route_long_name", "route_type"], b.lines.map((l) => [l.id, "1", l.short, l.name === l.short ? "" : l.name, TF.kinds[l.kind].code]))],
    ["calendar.txt", tfCsv(["service_id", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "start_date", "end_date"], b.services.map((c) => [c.id, ...[0, 1, 2, 3, 4, 5, 6].map((d) => (c.days.includes(d) ? 1 : 0)), tfYmd(c.from), tfYmd(c.to)]))],
    ["calendar_dates.txt", tfCsv(["service_id", "date", "exception_type"], b.services.flatMap((c) => [...c.added.filter((d) => !c.removed.includes(d)).map((d) => [c.id, tfYmd(d), 1]), ...c.removed.map((d) => [c.id, tfYmd(d), 2])]))],
    ["trips.txt", tfCsv(["route_id", "service_id", "trip_id", "trip_headsign"], b.runs.map((r) => [r.line, r.service, r.id, r.head]))],
    ["stop_times.txt", tfCsv(["trip_id", "arrival_time", "departure_time", "stop_id", "stop_sequence"], b.runs.flatMap((r) => r.calls.map((c, i) => [r.id, tfClock(c.arrive), tfClock(c.leave), c.stop, i + 1])))],
    ["feed_info.txt", tfCsv(["feed_publisher_name", "feed_publisher_url", "feed_lang", "feed_start_date", "feed_end_date", "feed_version"], [[A.name, A.url, A.lang, tfYmd(all[0] ?? ""), tfYmd(all.at(-1) ?? ""), version]])]];
}
/** Rows of a comma file by the names of its columns. Quotes, commas and new lines inside a cell are kept. */
export function tfRows(text: string): Record<string, string>[] {
  const rows: string[][] = [[]], s = text.replace(/^\uFEFF/, ""); let cell = "", quoted = false;
  const end = (): void => { rows.at(-1)!.push(cell); cell = ""; };
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!; if (quoted) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (c === '"' && !cell) quoted = true; else if (c === ",") end(); else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; end(); rows.push([]); } else cell += c;
  }
  end(); const all = rows.filter((r) => r.length > 1 || r[0]?.trim()), head = (all.shift() ?? []).map((h) => h.trim()); return all.map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? "").trim()])));
}
/** Somebody else's feed as a timetable: what is missing or not understood is named, never made up. Stops without a time get none, so their run is named. */
export function tfRead(files: Readonly<Record<string, string>>): { book: TfBook; wrong: TfWrong[] } {
  const get = (n: string): Record<string, string>[] => tfRows(files[n] ?? ""), day = (v = ""): string => (/^\d{8}$/.test(v) ? `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6)}` : v), secs = (v = ""): number => { const m = /^(\d{1,3}):([0-5]\d):([0-5]\d)$/.exec(v); return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : NaN; };
  const deg = (v = ""): number => { const m = /^(-?)(\d{1,3})(?:\.(\d+))?$/.exec(v); if (!m) return NaN; const f = `${m[3] ?? ""}0000000`; return (m[1] ? -1 : 1) * (Number(m[2]) * 1_000_000 + Number(f.slice(0, 6)) + (Number(f[6]) >= 5 ? 1 : 0)); };
  const kind = (code: string): TfKind | "" => (Object.keys(TF.kinds) as TfKind[]).find((k) => String(TF.kinds[k].code) === code) ?? "", a = get("agency.txt")[0] ?? {}, services = new Map<string, { id: string; days: number[]; from: string; to: string; added: string[]; removed: string[] }>();
  for (const c of get("calendar.txt")) services.set(c["service_id"] ?? "", { id: c["service_id"] ?? "", days: ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"].flatMap((d, i) => (c[d] === "1" ? [i] : [])), from: day(c["start_date"]), to: day(c["end_date"]), added: [], removed: [] });
  for (const c of get("calendar_dates.txt")) { const id = c["service_id"] ?? "", d = day(c["date"]), s = services.get(id) ?? { id, days: [], from: d, to: d, added: [], removed: [] }; services.set(id, s); (c["exception_type"] === "2" ? s.removed : s.added).push(d); if (!s.days.length) { if (d < s.from) s.from = d; if (d > s.to) s.to = d; } }
  const calls = new Map<string, { n: number; c: TfCall }[]>(); for (const c of get("stop_times.txt")) { const l = calls.get(c["trip_id"] ?? "") ?? []; l.push({ n: Number(c["stop_sequence"]), c: { stop: c["stop_id"] ?? "", arrive: secs(c["arrival_time"] || c["departure_time"]), leave: secs(c["departure_time"] || c["arrival_time"]) } }); calls.set(c["trip_id"] ?? "", l); }
  const stops = get("stops.txt").filter((s) => (s["location_type"] || "0") === "0").map((s): TfStop => ({ id: s["stop_id"] ?? "", name: s["stop_name"] ?? "", place: [deg(s["stop_lat"]), deg(s["stop_lon"])], step_free: s["wheelchair_boarding"] === "1" ? true : s["wheelchair_boarding"] === "2" ? false : null })), name = new Map(stops.map((s) => [s.id, s.name]));
  const book: TfBook = { agency: { name: a["agency_name"] ?? "", url: a["agency_url"] ?? "", tz: a["agency_timezone"] ?? "", lang: a["agency_lang"] ?? "" }, stops, lines: get("routes.txt").map((r) => ({ id: r["route_id"] ?? "", short: r["route_short_name"] || (r["route_long_name"] ?? "").slice(0, 12), name: r["route_long_name"] || (r["route_short_name"] ?? ""), kind: kind(r["route_type"] ?? "") as TfKind })), services: [...services.values()],
    runs: get("trips.txt").map((t) => { const c = (calls.get(t["trip_id"] ?? "") ?? []).sort((x, y) => x.n - y.n).map((x) => x.c); return { id: t["trip_id"] ?? "", line: t["route_id"] ?? "", service: t["service_id"] ?? "", head: t["trip_headsign"] || (name.get(c.at(-1)?.stop ?? "") ?? ""), calls: c }; }) };
  return { book, wrong: tfProblems(book) };
}

// ---- the stop's board, and live times for map apps
/** One run of one day is said by the same id on the board and to map apps. */
export const tfTrip = (run: string, day: string, call: number, way: "in" | "out"): string => `${run}|${day}|${call}|${way}`;
/** What stops at a stop around now, for LiveArrivals.plan. Step-free is said only when every stop of the run is: nobody must arrive where they cannot get out. The last stop of a run has no departure and the first no arrival. */
export function tfBoard(b: TfBook, stop: string, now: number, ahead_s = 7_200): AbTrip[] {
  const lines = new Map(b.lines.map((l) => [l.id, l])), services = new Map(b.services.map((c) => [c.id, c])), names = new Map(b.stops.map((s) => [s.id, s])), today = Math.floor(now / TF_DAY), out: AbTrip[] = [];
  for (let d = today - 2; d <= today + 1; d++) {                                                      // a run of the day before may still be on its way after midnight
    const day = tfText(d), start = tfAt(day, 0, b.agency.tz);
    for (const r of b.runs) {
      if (!r.calls.some((c) => c.stop === stop) || !tfOn(services.get(r.service)!, day)) continue;
      r.calls.forEach((c, i) => {
        if (c.stop !== stop) return; const line = lines.get(r.line)!.short, ramp = r.calls.every((x) => names.get(x.stop)!.step_free === true) ? { ramp: true } : {}, near = (t: number): boolean => t >= now - 1_800 && t <= now + ahead_s;
        if (i > 0 && near(start + c.arrive)) out.push({ id: tfTrip(r.id, day, i, "in"), way: "in", line, place: names.get(r.calls[0]!.stop)!.name, bay: "", planned: (start + c.arrive) * 1000, ...ramp });
        if (i < r.calls.length - 1 && near(start + c.leave)) out.push({ id: tfTrip(r.id, day, i, "out"), way: "out", line, place: r.head, bay: "", planned: (start + c.leave) * 1000, ...ramp });
      });
    }
  }
  return out.sort((x, y) => x.planned - y.planned || (x.id < y.id ? -1 : 1));
}
/** What is known now of one run: cancelled, or the times of some of its stops (UTC seconds). */
export interface TfLive { run: string; day: string; heard: number; off?: boolean; calls?: readonly { call: number; arrive?: number; leave?: number }[] }
/** GTFS Realtime trip updates as the published protocol buffer. A run nobody knows about is left out, never called on time. */
export function tfRealtime(b: TfBook, live: readonly TfLive[], now: number, fresh_s: number): Uint8Array {
  const enc = new TextEncoder(), num = (n: number): number[] => { const o: number[] = []; let x = BigInt.asUintN(64, BigInt(n)); do { const c = Number(x & 127n); x >>= 7n; o.push(x ? c | 128 : c); } while (x); return o; };
  const int = (f: number, n: number): number[] => [...num(f * 8), ...num(n)], box = (f: number, v: readonly number[] | string): number[] => { const d = typeof v === "string" ? [...enc.encode(v)] : v; return [...num(f * 8 + 2), ...num(d.length), ...d]; };
  const runs = new Map(b.runs.map((r) => [r.id, r])), services = new Map(b.services.map((c) => [c.id, c])), out = box(1, [...box(1, "2.0"), ...int(2, 0), ...int(3, now)]);
  for (const x of live) {
    const r = runs.get(x.run); if (!r || !tfOn(services.get(r.service)!, x.day) || tfAt(x.day, r.calls.at(-1)!.leave, b.agency.tz) < now - 7_200 || x.heard > now || (!x.off && (now - x.heard > fresh_s || !x.calls?.length))) continue;
    const trip = [...box(1, x.run), ...box(3, tfYmd(x.day)), ...(x.off ? int(4, 3) : [])], start = tfAt(x.day, 0, b.agency.tz);
    const at = (f: number, t: number | undefined, plan: number): number[] => (t === undefined ? [] : box(f, [...int(1, t - start - plan), ...int(2, t)]));
    const calls = x.off ? [] : [...x.calls!].filter((c) => r.calls[c.call]).sort((p, q) => p.call - q.call).flatMap((c) => box(2, [...int(1, c.call + 1), ...at(2, c.arrive, r.calls[c.call]!.arrive), ...at(3, c.leave, r.calls[c.call]!.leave), ...box(4, r.calls[c.call]!.stop)]));
    out.push(...box(2, [...box(1, `${x.run}|${x.day}`), ...box(3, [...box(1, trip), ...calls, ...int(4, x.heard)])]));
  }
  return Uint8Array.from(out);
}
