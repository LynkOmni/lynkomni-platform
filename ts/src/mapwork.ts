/** LynkMap's working tools (MAP, owner 24 December 2026; rules in catalog/map.v1.json): many stops for several vehicles, many units on
 *  one screen, replay, an arrival time as a range with its reasons, unusual stops, roads and speeds learned from enough vehicles,
 *  shared taxis, road news from phone to phone, and map files in and out. Whole numbers only. */
import { MAP_REG } from "./map.generated.js";
import { locDistanceMm, locOffLineMm } from "./location.js";
import type { LocPlace } from "./location.js";
import { mpPlaceOk } from "./mapgeo.js";
import type { MpReportKind } from "./mapnet.js";

// ---- many stops, several vehicles
export interface MpStop { id: string; at: number; from?: number; to?: number; stay_s: number; load: number }
export interface MpVan { id: string; start: number; end: number; room: number; from: number; to: number }
export interface MpDay { van: string; stops: { id: string; arrive: number; start: number; leave: number }[]; m: number; s: number; back: number; load: number }
export type MpWay = (from: number, to: number) => { m: number; s: number } | null;

function mpRun(v: MpVan, list: readonly MpStop[], way: MpWay): MpDay | null {
  let t = v.from, m = 0, at = v.start, load = 0;
  const stops: MpDay["stops"] = [];
  for (const x of list) {
    const w = way(at, x.at);
    if (!w) return null;
    const arrive = t + w.s, start = Math.max(arrive, x.from ?? 0);
    if (x.to !== undefined && start > x.to) return null;
    load += x.load; m += w.m; t = start + x.stay_s; at = x.at;
    stops.push({ id: x.id, arrive, start, leave: t });
  }
  const w = way(at, v.end);
  if (!w || load > v.room || t + w.s > v.to) return null;
  return { van: v.id, stops, m: m + w.m, s: t + w.s - v.from, back: t + w.s, load };
}

/** The days of several vehicles: every promise of time, load and hours is kept, and what cannot be kept is left out and named. */
export function mpPlan(vans: readonly MpVan[], stops: readonly MpStop[], way: MpWay): { days: MpDay[]; left_out: string[]; m: number; estimate: true } {
  const memo = new Map<number, { m: number; s: number } | null>(), W: MpWay = (a, b) => { if (a === b) return { m: 0, s: 0 }; const k = a * 1e7 + b; if (!memo.has(k)) memo.set(k, way(a, b)); return memo.get(k)!; };
  const lists: MpStop[][] = vans.map(() => []), left: string[] = [], cost = (i: number, l: readonly MpStop[]): number | null => { if (!l.length) return 0; const d = mpRun(vans[i]!, l, W); return d ? d.m : null; };
  let now = vans.map(() => 0), todo = [...stops].sort((a, b) => (a.id < b.id ? -1 : 1));
  while (todo.length) {                                                               // the stop that would lose most by waiting goes first
    let pick: { s: MpStop; van: number; at: number; add: number; regret: number } | null = null;
    const none: MpStop[] = [];
    for (const s of todo) {
      const each: { van: number; at: number; add: number }[] = [];
      lists.forEach((l, i) => { let b: { van: number; at: number; add: number } | null = null; for (let k = 0; k <= l.length; k++) { const c = cost(i, [...l.slice(0, k), s, ...l.slice(k)]); if (c !== null && (!b || c - now[i]! < b.add)) b = { van: i, at: k, add: c - now[i]! }; } if (b) each.push(b); });
      if (!each.length) { none.push(s); continue; }
      each.sort((a, b) => a.add - b.add);
      const regret = (each[1]?.add ?? each[0]!.add + 1e9) - each[0]!.add;
      if (!pick || regret > pick.regret || (regret === pick.regret && each[0]!.add < pick.add)) pick = { s, ...each[0]!, regret };
    }
    for (const s of none) left.push(s.id);
    todo = todo.filter((s) => !none.includes(s) && s !== pick?.s);
    if (pick) { lists[pick.van]!.splice(pick.at, 0, pick.s); now[pick.van] = cost(pick.van, lists[pick.van]!)!; }
  }
  for (let better = true, round = 0; better && round < 50; round++) {                 // turn a stretch round, or move a stop to a better place
    better = false;
    lists.forEach((l, i) => { for (let a = 0; a < l.length - 1; a++) for (let b = a + 1; b < l.length; b++) { const n = [...l.slice(0, a), ...l.slice(a, b + 1).reverse(), ...l.slice(b + 1)], c = cost(i, n); if (c !== null && c < now[i]!) { l.splice(0, l.length, ...n); now[i] = c; better = true; } } });
    for (let i = 0; i < lists.length; i++) for (let a = 0; a < lists[i]!.length; a++) {
      const s = lists[i]![a]!, without = lists[i]!.filter((_, k) => k !== a), c0 = cost(i, without);
      if (c0 === null) continue;
      let b: { j: number; k: number; gain: number; c: number } | null = null;
      for (let j = 0; j < lists.length; j++) { const base = j === i ? without : lists[j]!; for (let k = 0; k <= base.length; k++) { const c = cost(j, [...base.slice(0, k), s, ...base.slice(k)]); if (c === null) continue; const gain = j === i ? now[i]! - c : now[i]! + now[j]! - c0 - c; if (gain > 0 && (!b || gain > b.gain)) b = { j, k, gain, c }; } }
      if (b) { lists[i] = without; now[i] = c0; lists[b.j]!.splice(b.k, 0, s); now[b.j] = b.c; better = true; }
    }
  }
  const days = lists.flatMap((l, i) => (l.length ? [mpRun(vans[i]!, l, W)!] : []));
  return { days, left_out: left, m: days.reduce((s, d) => s + d.m, 0), estimate: true };
}

// ---- many units on one screen
export interface MpMark { x: number; y: number; n: number; id: number | null }
/** lat and lon in micro-degrees, two flat lists so 100,000 units stay quick. Every unit in view is counted exactly once. */
export function mpMarks(lat: Int32Array, lon: Int32Array, view: { south: number; west: number; north: number; east: number; w: number; h: number }): { marks: MpMark[]; seen: number; outside: number } {
  const c = MAP_REG.screen.cell_px, cols = Math.ceil(view.w / c), span = view.east > view.west ? view.east - view.west : view.east - view.west + 360_000_000, tall = view.north - view.south, sx = new Map<number, { n: number; x: number; y: number; id: number }>();
  let seen = 0;
  for (let i = 0; i < lat.length; i++) {
    let d = lon[i]! - view.west; if (d < 0) d += 360_000_000;
    if (d >= span || lat[i]! < view.south || lat[i]! >= view.north) continue;
    const x = (d / span) * view.w, y = ((view.north - 1 - lat[i]!) / tall) * view.h, k = Math.floor(y / c) * cols + Math.floor(x / c), g = sx.get(k);
    seen++;
    if (g) { g.n++; g.x += x; g.y += y; } else sx.set(k, { n: 1, x, y, id: i });
  }
  return { marks: [...sx.values()].map((g) => ({ x: Math.round(g.x / g.n), y: Math.round(g.y / g.n), n: g.n, id: g.n === 1 ? g.id : null })), seen, outside: lat.length - seen };
}

// ---- replay
export interface MpSeen { t: number; at: LocPlace; acc_m: number; speed_mms?: number; c10?: number; fuel?: number }
export interface MpMoment { t: number; what: string; note?: string }
/** Where everything was at one moment, and what happened around it. Between two positions the place is worked out and says so; across a gap it is unknown. */
export function mpReplay(track: readonly MpSeen[], marks: readonly MpMoment[], t: number, gap_s = 600): { at: LocPlace | null; between: boolean; age_s: number | null; seen: MpSeen | null; marks: MpMoment[] } {
  let lo = 0, hi = track.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (track[m]!.t <= t) lo = m + 1; else hi = m; }
  const a = track[lo - 1] ?? null, b = track[lo] ?? null, near = marks.filter((x) => Math.abs(x.t - t) <= 300).sort((x, y) => x.t - y.t);
  if (!a) return { at: null, between: false, age_s: null, seen: null, marks: near };
  if (a.t === t || !b) return { at: t - a.t > gap_s ? null : a.at, between: false, age_s: t - a.t, seen: a, marks: near };
  if (b.t - a.t > gap_s) return { at: null, between: false, age_s: t - a.t, seen: a, marks: near };
  const p = (t - a.t) / (b.t - a.t);
  return { at: [Math.round(a.at[0] + (b.at[0] - a.at[0]) * p), Math.round(a.at[1] + (b.at[1] - a.at[1]) * p)], between: true, age_s: t - a.t, seen: a, marks: near };
}
/** How near a unit came to a door, when, and how long it stayed within reach. */
export function mpWasThere(track: readonly MpSeen[], door: LocPlace, within_m: number): { nearest_m: number | null; at: number | null; from: number | null; to: number | null; stay_s: number } {
  let best: { m: number; t: number } | null = null, from: number | null = null, to: number | null = null;
  for (const x of track) { const m = Math.round(locDistanceMm(x.at, door) / 1000); if (!best || m < best.m) best = { m, t: x.t }; if (m <= within_m) { from ??= x.t; to = x.t; } }
  return { nearest_m: best?.m ?? null, at: best?.t ?? null, from, to, stay_s: from === null ? 0 : to! - from };
}

// ---- arrival as a range, and telling the customer first
export interface MpArrive { early: number; likely: number; late: number; why: string[]; from: "road" | "trips"; trips: number }
/** history: how long finished trips on this way took, in parts of ten thousand of what was planned for them. */
export function mpArrive(now: number, road_s: number, history: readonly number[], more: readonly { why: string; s: number }[] = []): MpArrive {
  const r = MAP_REG.arrival, extra = more.reduce((s, x) => s + x.s, 0), enough = history.length >= r.min_history, h = [...history].sort((a, b) => a - b), at = (p: number): number => h[Math.min(h.length - 1, Math.floor((h.length - 1) * p + 0.5))]!;
  const [e, l, z] = enough ? [at(0.1), at(0.5), at(0.9)] : [r.early_bp, 10_000, r.late_bp], s = (bp: number): number => now + Math.round((road_s * bp) / 10_000) + extra;
  return { early: s(e!), likely: s(l!), late: s(z!), why: more.filter((x) => x.s !== 0).map((x) => x.why), from: enough ? "trips" : "road", trips: history.length };
}
/** Once when it will be late by enough, before the promised time where that can be known, and again only when it changes by as much. */
export function mpTellLate(promised: number, a: MpArrive, told: number | null): { tell: boolean; late_s: number } {
  const late = Math.max(0, a.likely - promised), s = MAP_REG.arrival.tell_late_s;
  return { tell: late >= s && (told === null || Math.abs(a.likely - told) >= s), late_s: late };
}

// ---- unusual, never an accusation
export function mpUnusual(track: readonly MpSeen[], known: readonly LocPlace[], tank_ml: number): { what: "fuel_drop"; from: number; to: number; at: LocPlace; ml: number; please_check: true }[] {
  const u = MAP_REG.unusual, out: ReturnType<typeof mpUnusual> = [];
  for (let i = 0; i < track.length; ) {
    let j = i;
    while (j + 1 < track.length && locDistanceMm(track[i]!.at, track[j + 1]!.at) <= 50_000) j++;
    const a = track[i]!, b = track[j]!, drop = (a.fuel ?? 0) - (b.fuel ?? a.fuel ?? 0);
    if (j > i && b.t - a.t >= u.still_s && drop * 100 >= tank_ml * u.fuel_drop_percent && !known.some((k) => locDistanceMm(k, a.at) <= u.known_place_m * 1000)) out.push({ what: "fuel_drop", from: a.t, to: b.t, at: a.at, ml: drop, please_check: true });
    i = j + 1;
  }
  return out;
}

// ---- learned from enough different vehicles
/** Speeds of a road now. Nothing is said before enough different vehicles passed; each counts once. */
export function mpFlow(passes: readonly { road: string; vehicle: string; t: number; mms: number }[], road: string, now: number): { mms: number; vehicles: number; age_s: number } | null {
  const per = new Map<string, { t: number; mms: number }>();
  for (const p of passes) if (p.road === road && p.t <= now && now - p.t < MAP_REG.learn.speed_window_s && (!per.has(p.vehicle) || per.get(p.vehicle)!.t < p.t)) per.set(p.vehicle, p);
  if (per.size < MAP_REG.learn.min_vehicles) return null;
  const s = [...per.values()].map((x) => x.mms).sort((a, b) => a - b);
  return { mms: s[s.length >> 1]!, vehicles: per.size, age_s: now - Math.max(...[...per.values()].map((x) => x.t)) };
}
/** Places enough different vehicles drove over where no road is drawn, joined into lines: a proposal for a person to check. */
export function mpNewRoads(trips: readonly { vehicle: string; line: readonly LocPlace[] }[], roads: readonly (readonly LocPlace[])[]): { line: LocPlace[]; vehicles: number }[] {
  const cell = 200, seen = new Map<string, { v: Set<string>; lat: number; lon: number; n: number }>(), off = MAP_REG.learn.road_offset_m * 1000;
  for (const t of trips) for (const p of t.line) {
    if (roads.some((r) => locOffLineMm(p, r) <= off)) continue;
    const k = `${Math.round(p[0] / cell)},${Math.round(p[1] / cell)}`, g = seen.get(k) ?? { v: new Set<string>(), lat: 0, lon: 0, n: 0 };
    g.v.add(t.vehicle); g.lat += p[0]; g.lon += p[1]; g.n++; seen.set(k, g);
  }
  const good = [...seen.values()].filter((g) => g.v.size >= MAP_REG.learn.min_vehicles).map((g) => ({ at: [Math.round(g.lat / g.n), Math.round(g.lon / g.n)] as LocPlace, v: g.v.size })), out: { line: LocPlace[]; vehicles: number }[] = [];
  while (good.length) {
    good.sort((a, b) => a.at[0] - b.at[0] || a.at[1] - b.at[1]);
    const line = [good.shift()!];
    for (;;) { let k = -1, d = 150_000, end = true; good.forEach((g, i) => { const x = locDistanceMm(line.at(-1)!.at, g.at), y = locDistanceMm(line[0]!.at, g.at); if (x < d) { d = x; k = i; end = true; } if (y < d) { d = y; k = i; end = false; } }); if (k < 0) break; const g = good.splice(k, 1)[0]!; if (end) line.push(g); else line.unshift(g); }
    if (line.length > 1) out.push({ line: line.map((x) => x.at), vehicles: Math.min(...line.map((x) => x.v)) });
  }
  return out;
}

// ---- shared taxis, minibuses and motorbike taxis
export interface MpLine { id: string; kind: (typeof MAP_REG.transport.kinds)[number]; name: string; stops: { id: string; at: LocPlace }[]; both_ways: boolean }
export interface MpRide { line: string; from: string; to: string; fare: number; currency: string; wait_s: number; ride_s: number; by: string }
/** What people usually pay and wait, from enough different riders; never a promise. */
export function mpUsual(rides: readonly MpRide[], line: string, from: string, to: string, currency: string): { fare: number; currency: string; wait_s: number; ride_s: number; riders: number } | null {
  const x = rides.filter((r) => r.line === line && r.from === from && r.to === to && r.currency === currency), riders = new Set(x.map((r) => r.by)).size, mid = (f: (r: MpRide) => number): number => x.map(f).sort((a, b) => a - b)[(x.length - 1) >> 1]!;
  return riders < MAP_REG.transport.min_trips ? null : { fare: mid((r) => r.fare), currency, wait_s: mid((r) => r.wait_s), ride_s: mid((r) => r.ride_s), riders };
}
/** From one stop to another with the fewest changes, then the fewest stops. Lines change where they share a stop. */
export function mpRideTo(lines: readonly MpLine[], from: string, to: string): { line: string; from: string; to: string; stops: number }[] | null {
  let open: { at: string; legs: { line: string; from: string; to: string; stops: number }[] }[] = [{ at: from, legs: [] }];
  const used = new Set<string>();
  for (let k = 0; k < 4; k++) {
    const next: typeof open = [], hits: typeof open = [];
    for (const o of open) for (const l of lines) {
      if (o.legs.some((x) => x.line === l.id)) continue;
      const a = l.stops.findIndex((s) => s.id === o.at);
      if (a < 0) continue;
      l.stops.forEach((s, b) => { if (b === a || (b < a && !l.both_ways)) return; const g = { at: s.id, legs: [...o.legs, { line: l.id, from: o.at, to: s.id, stops: Math.abs(b - a) }] }; if (s.id === to) hits.push(g); else if (!used.has(s.id)) next.push(g); });
    }
    if (hits.length) return hits.sort((a, b) => a.legs.reduce((s, x) => s + x.stops, 0) - b.legs.reduce((s, x) => s + x.stops, 0))[0]!.legs;
    next.forEach((n) => used.add(n.at)); open = next;
  }
  return null;
}

// ---- road news from phone to phone, with no internet
export interface MpWord { road: string; kind: MpReportKind; t: number; hops: number; key: string; sig: string }
const mpBody = (w: Pick<MpWord, "road" | "kind" | "t">): string => JSON.stringify([w.road, w.kind, w.t]);
export const mpSay = (road: string, kind: MpReportKind, t: number, key: string, sign: (s: string) => string): MpWord => ({ road, kind, t, hops: 0, key, sig: sign(mpBody({ road, kind, t })) });
/** Passed on once, only when it is still true to its first signature, still fresh and has not gone too far. key: a phone's changing key, never who. */
export function mpPass(have: readonly MpWord[], got: MpWord, now: number, check: (key: string, body: string, sig: string) => boolean): { keep: MpWord | null; why?: "changed" | "old" | "too_far" | "known" } {
  if (!check(got.key, mpBody(got), got.sig)) return { keep: null, why: "changed" };
  if (got.t > now + 120 || now - got.t >= MAP_REG.reports.kinds[got.kind].live_s) return { keep: null, why: "old" };
  if (got.hops >= MAP_REG.mesh.max_hops) return { keep: null, why: "too_far" };
  return have.some((h) => h.sig === got.sig) ? { keep: null, why: "known" } : { keep: { ...got, hops: got.hops + 1 } };
}

// ---- files in and out
export interface MpRow { name: string; at: LocPlace; note: string; line?: LocPlace[] }
export type MpFileKind = (typeof MAP_REG.files.in)[number];
const mpEsc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const mpUn = (s: string): string => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&").trim();
const mpSix = (u: number): string => `${u < 0 ? "-" : ""}${Math.floor(Math.abs(u) / 1e6)}.${String(Math.abs(u) % 1e6).padStart(6, "0")}`;
const mpU = (s: unknown): number => { const n = typeof s === "number" ? s : /^\s*[+-]?\d+(\.\d+)?\s*$/.test(String(s)) ? parseFloat(String(s)) : NaN; return Math.round(n * 1e6); };

export function mpOut(kind: MpFileKind, rows: readonly MpRow[]): string {
  const c = (p: LocPlace): string => `${mpSix(p[1])},${mpSix(p[0])}`, safe = (s: string): string => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s), q = (s: string): string => `"${safe(s).replace(/"/g, '""')}"`;
  if (kind === "csv") return `name,latitude,longitude,note\r\n${rows.map((r) => `${q(r.name)},${mpSix(r.at[0])},${mpSix(r.at[1])},${q(r.note)}\r\n`).join("")}`;
  if (kind === "geojson") return `{"type":"FeatureCollection","features":[${rows.map((r) => `{"type":"Feature","properties":{"name":${JSON.stringify(r.name)},"note":${JSON.stringify(r.note)}},"geometry":${r.line ? `{"type":"LineString","coordinates":[${r.line.map((p) => `[${c(p)}]`).join(",")}]}` : `{"type":"Point","coordinates":[${c(r.at)}]}`}}`).join(",")}]}`;
  if (kind === "gpx") return `<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="LynkMap" xmlns="http://www.topografix.com/GPX/1/1">${rows.filter((r) => !r.line).map((r) => `<wpt lat="${mpSix(r.at[0])}" lon="${mpSix(r.at[1])}"><name>${mpEsc(r.name)}</name><desc>${mpEsc(r.note)}</desc></wpt>`).join("")}${rows.filter((r) => r.line).map((r) => `<trk><name>${mpEsc(r.name)}</name><desc>${mpEsc(r.note)}</desc><trkseg>${r.line!.map((p) => `<trkpt lat="${mpSix(p[0])}" lon="${mpSix(p[1])}"/>`).join("")}</trkseg></trk>`).join("")}</gpx>`;
  return `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>${rows.map((r) => `<Placemark><name>${mpEsc(r.name)}</name><description>${mpEsc(r.note)}</description>${r.line ? `<LineString><coordinates>${r.line.map(c).join(" ")}</coordinates></LineString>` : `<Point><coordinates>${c(r.at)}</coordinates></Point>`}</Placemark>`).join("")}</Document></kml>`;
}
function mpCsv(text: string): string[][] {
  const sep = [",", ";", "\t"].sort((a, b) => text.split("\n")[0]!.split(b).length - text.split("\n")[0]!.split(a).length)[0]!, rows: string[][] = [[]];
  let cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) { const x = text[i]!; if (quoted) { if (x === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += x; } else if (x === '"') quoted = true; else if (x === sep) { rows.at(-1)!.push(cell); cell = ""; } else if (x === "\n") { rows.at(-1)!.push(cell); cell = ""; rows.push([]); } else if (x !== "\r") cell += x; }
  rows.at(-1)!.push(cell);
  return rows.filter((r) => r.some((c) => c.trim()));
}
/** Everything a file holds, with each row that cannot be used named. Nothing is brought in by this: the person looks first. */
export function mpIn(kind: MpFileKind, text: string): { rows: MpRow[]; bad: { row: number; why: "place" | "name" }[]; why?: "unreadable" | "columns" | "too_many" } {
  const rows: MpRow[] = [], bad: { row: number; why: "place" | "name" }[] = [];
  let n = 0;
  const put = (name: string, note: string, pts: LocPlace[], line: boolean): void => { n++; if (!pts.length || pts.some((p) => !mpPlaceOk(p))) bad.push({ row: n, why: "place" }); else if (!name.trim()) bad.push({ row: n, why: "name" }); else rows.push({ name: name.trim().slice(0, MAP_REG.places.name_max), at: pts[0]!, note: note.trim().slice(0, MAP_REG.places.note_max), ...(line ? { line: pts } : {}) }); };
  try {
    if (kind === "csv") {
      const all = mpCsv(text.replace(/^\ufeff/, "")), head = (all[0] ?? []).map((h) => h.trim().toLowerCase()), col = (...w: string[]): number => head.findIndex((h) => w.includes(h)), la = col("latitude", "lat", "y"), lo = col("longitude", "lon", "lng", "long", "x"), nm = col("name", "title", "place"), nt = col("note", "notes", "description", "comment");
      if (la < 0 || lo < 0 || nm < 0) return { rows, bad, why: "columns" };
      for (const r of all.slice(1)) put((r[nm] ?? "").replace(/^'(?=[=+\-@])/, ""), nt < 0 ? "" : (r[nt] ?? "").replace(/^'(?=[=+\-@])/, ""), [[mpU((r[la] ?? "").replace(",", ".")), mpU((r[lo] ?? "").replace(",", "."))]], false);
    } else if (kind === "geojson") {
      const j = JSON.parse(text) as { features?: { properties?: Record<string, unknown>; geometry?: { type: string; coordinates: unknown } }[] };
      for (const f of j.features ?? []) { const p = f.properties ?? {}, g = f.geometry, c = (g?.type === "Point" ? [g.coordinates] : g?.type === "LineString" ? g.coordinates : []) as number[][]; put(String(p.name ?? p.title ?? p.Name ?? ""), String(p.note ?? p.description ?? ""), c.map((x) => [mpU(x[1]), mpU(x[0])]), g?.type === "LineString"); }
      if (!j.features) return { rows, bad, why: "unreadable" };
    } else if (kind === "gpx") {
      if (!/<gpx[\s>]/i.test(text)) return { rows, bad, why: "unreadable" };
      const tag = (s: string, t: string): string => mpUn(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`, "i").exec(s)?.[1] ?? ""), at = (s: string): LocPlace => [mpU(/\blat="([^"]*)"/.exec(s)?.[1]), mpU(/\blon="([^"]*)"/.exec(s)?.[1])];
      for (const m of text.matchAll(/<wpt\b([^>]*?)(?:\/>|>([\s\S]*?)<\/wpt>)/gi)) put(tag(m[2] ?? "", "name"), tag(m[2] ?? "", "desc"), [at(m[1]!)], false);
      for (const m of text.matchAll(/<(trk|rte)\b[^>]*>([\s\S]*?)<\/\1>/gi)) put(tag(m[2]!, "name"), tag(m[2]!, "desc"), [...m[2]!.matchAll(/<(?:trkpt|rtept)\b([^>]*)/gi)].map((p) => at(p[1]!)), true);
    } else {
      if (!/<kml[\s>]/i.test(text)) return { rows, bad, why: "unreadable" };
      for (const m of text.matchAll(/<Placemark\b[^>]*>([\s\S]*?)<\/Placemark>/gi)) { const s = m[1]!, tag = (t: string): string => mpUn(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`, "i").exec(s)?.[1] ?? ""), line = /<LineString\b/i.test(s); put(tag("name"), tag("description"), tag("coordinates").split(/\s+/).filter(Boolean).map((c) => { const [x, y] = c.split(","); return [mpU(y), mpU(x)] as LocPlace; }), line); }
    }
  } catch { return { rows: [], bad: [], why: "unreadable" }; }
  return n > MAP_REG.files.max_rows ? { rows: [], bad: [], why: "too_many" } : { rows, bad };
}

// ---- a basic phone: short numbered lines, no picture, no internet
export interface MpTextRow { name: string; m: number; toward: string; open: boolean | null; code: string }
/** Lines for a text or USSD page. words are the reader's own; each page stays within the length a basic phone shows. */
export function mpText(rows: readonly MpTextRow[], words: { open: string; closed: string; unknown: string; km: string; m: string }, max = 160): string[] {
  const pages: string[] = [];
  rows.forEach((r, i) => {
    const far = r.m < 1000 ? `${r.m} ${words.m}` : `${Math.floor(Math.round(r.m / 100) / 10)}.${Math.round(r.m / 100) % 10} ${words.km}`, line = `${i + 1} ${r.name}, ${far} ${r.toward}, ${r.open === null ? words.unknown : r.open ? words.open : words.closed}, ${r.code}`, last = pages.at(-1);
    if (last !== undefined && last.length + 1 + line.length <= max) pages[pages.length - 1] = `${last}\n${line}`; else pages.push(line.slice(0, max));
  });
  return pages;
}
