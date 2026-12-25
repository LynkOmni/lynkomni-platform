/** One adapter for every tracker (section 7B; catalog/trackers.v1.json): what a phone, a tracker, a vehicle's own data or a trip
 *  file sends becomes the location core's positions. The port of core/tracker_in.py; contract/vectors/trackers.v1.json proves they
 *  agree (`python3 tools/trackers_vectors.py` after a change). Numbers are read from their digits, never worked out as decimals. */
import { TRACKERS } from "./trackers.generated.js";
import type { LocFix } from "./location.js";

export type TiSource = keyof typeof TRACKERS.sources;
export type TiSpeed = keyof typeof TRACKERS.speed_units;
export type TiTime = (typeof TRACKERS.time_units)[number];
export type TiField = "lat" | "lon" | "t" | "acc_m" | "speed" | "engine_on" | "good";
export interface TiHow { names?: Partial<Record<TiField, string>>; speed?: TiSpeed; time?: TiTime }
export interface TiBad { line: number; why: (typeof TRACKERS.why)[number] }
type TiRow = Partial<Record<TiField, string | null | undefined>>;
const TI_FIELDS: readonly string[] = ["lat", "lon", "t", "acc_m", "speed", "engine_on", "good"];

/** A written number times num/den, rounded half away from zero, or null. */
export function tiScaled(text: string, num: number, den = 1): number | null {
  const m = /^([+-]?)(\d{1,12})(?:\.(\d{1,20}))?$/.exec(text.trim());
  if (!m) return null;
  const frac = m[3] ?? "", top = BigInt(m[2]! + frac) * BigInt(num), low = BigInt(den) * 10n ** BigInt(frac.length), v = Number((2n * top + low) / (2n * low));
  return m[1] === "-" && v ? -v : v;
}
function tiDay(y: number, mo: number, d: number, h: number, mi: number, s: number): number | null {
  const x = new Date(Date.UTC(y, mo - 1, d, h, mi, s));
  return x.getUTCFullYear() === y && x.getUTCMonth() === mo - 1 && x.getUTCDate() === d && h < 24 && mi < 60 && s < 60 ? x.getTime() / 1000 : null;
}
function tiWhen(text: string, unit: TiTime): number | null {
  if (unit !== "iso") return !/^\d{1,16}$/.test(text.trim()) ? null : unit === "s" ? Number(text) : Math.floor(Number(text) / 1000);
  const m = /^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d):(\d\d)(?:\.\d+)?(Z|[+-]\d\d:?\d\d)$/.exec(text.trim());
  const t = m ? tiDay(Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6])) : null;
  if (t === null) return null;
  const z = m![7]!.replace(":", "");
  return z === "Z" ? t : t - (z[0] === "+" ? 1 : -1) * (Number(z.slice(1, 3)) * 3600 + Number(z.slice(3, 5)) * 60);
}
function tiSpeed(text: string, unit: TiSpeed): number | null { const [a, b] = TRACKERS.speed_units[unit], v = tiScaled(text, a, b); return v === null || v < 0 ? null : v; }

function tiFix(device: string, row: TiRow, su: TiSpeed, tu: TiTime): LocFix | TiBad["why"] {
  const t = tiWhen(row.t ?? "", tu);
  if (t === null) return "no_time";
  const lat = tiScaled(row.lat ?? "", 1_000_000), lon = tiScaled(row.lon ?? "", 1_000_000);
  if (lat === null || lon === null) return "no_place";
  const acc = row.acc_m ? tiScaled(row.acc_m, 1) : null, out: LocFix = { device, seq: t, t, lat, lon, acc_m: acc === null || acc < 0 ? TRACKERS.acc_m.default : acc };
  if (row.speed) { const v = tiSpeed(row.speed, su); if (v !== null) out.speed_mms = v; }
  if (["0", "false"].includes((row.good ?? "").toLowerCase())) out.suspect = true;
  if (row.engine_on) out.engine_on = ["1", "true"].includes(row.engine_on.toLowerCase());
  return out;
}

function tiNmeaDeg(v: string, side: string): number | null {
  const m = /^(\d{2,3})(\d\d(?:\.\d{1,10})?)$/.exec(v);
  if (!m || !["N", "S", "E", "W"].includes(side) || tiScaled(m[2]!, 1)! > 60) return null;
  const n = Number(m[1]) * 1_000_000 + tiScaled(m[2]!, 1_000_000, 60)!;
  return (side === "S" || side === "W") && n ? -n : n;
}
function tiNmea(text: string, device: string, good: LocFix[], bad: TiBad[]): void {
  const acc = new Map<string, number>(), rows: [number, string[]][] = [];
  text.split(/\r\n|\n|\r/).forEach((raw, k) => {
    const line = raw.trim(), i = k + 1;
    if (!line) return;
    const m = /^[$!]([A-Z]{2})([A-Z]{3}),([^*]*)(?:\*([0-9A-Fa-f]{2}))?$/.exec(line);
    if (!m) { bad.push({ line: i, why: "not_readable" }); return; }
    let total = 0;
    for (const ch of new TextEncoder().encode(line.slice(1).split("*")[0]!)) total ^= ch;
    if (m[4] === undefined || parseInt(m[4], 16) !== total) { bad.push({ line: i, why: "checksum" }); return; }
    const f = m[3]!.split(",");
    if (m[2] === "GGA" && f.length >= 8) { const a = tiScaled(f[7]!, TRACKERS.acc_m.a_hdop); if (a !== null && a >= 0) acc.set(f[0]!.slice(0, 6), Math.max(1, a)); }
    else if (m[2] === "RMC") rows.push([i, f]);
  });
  for (const [i, f] of rows) {
    if (f.length < 9 || !/^\d{6}(\.\d+)?$/.test(f[0]!) || !/^\d{6}$/.test(f[8]!)) { bad.push({ line: i, why: "no_time" }); continue; }
    const c = f[0]!, d = f[8]!, t = tiDay(2000 + Number(d.slice(4, 6)), Number(d.slice(2, 4)), Number(d.slice(0, 2)), Number(c.slice(0, 2)), Number(c.slice(2, 4)), Number(c.slice(4, 6)));
    const lat = tiNmeaDeg(f[2]!, f[3]!), lon = tiNmeaDeg(f[4]!, f[5]!);
    if (t === null || lat === null || lon === null) { bad.push({ line: i, why: t === null ? "no_time" : "no_place" }); continue; }
    const x: LocFix = { device, seq: t, t, lat, lon, acc_m: acc.get(c.slice(0, 6)) ?? TRACKERS.acc_m.default }, v = f[6] ? tiSpeed(f[6], "knots") : null;
    if (v !== null) x.speed_mms = v;
    if (f[1] !== "A") x.suspect = true;
    good.push(x);
  }
}

/** JSON with every number kept as it was written. */
export function tiJson(text: string): unknown {
  JSON.parse(text);                                                                             // refuses what is not JSON
  return JSON.parse(text.replace(/"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g, (x) => (x[0] === '"' ? x : `"${x}"`)));
}
function tiDig(o: unknown, path: string): string | null {
  let x: unknown = o;
  for (const k of path.split(".")) { if (typeof x !== "object" || x === null || Array.isArray(x) || !Object.hasOwn(x, k)) return null; x = (x as Record<string, unknown>)[k]; }
  return x === null || typeof x === "object" ? null : String(x);
}
const tiCells = (line: string): string[] => line.split(line.split(";").length > line.split(",").length ? ";" : ",").map((c) => c.trim().replace(/^"+|"+$/g, ""));
const TI_CSV: Record<string, readonly string[]> = { lat: ["lat", "latitude"], lon: ["lon", "lng", "long", "longitude"], t: ["time", "timestamp", "date", "datetime"], speed: ["speed", "speed_kmh"], acc_m: ["accuracy", "accuracy_m"] };
const tiClock = (t: string): TiTime => (t.includes("-") ? "iso" : t.length > 11 ? "ms" : "s");

/** Everything one message or file holds. `how` names the fields and units of an outside tracker or a maker's data. */
export function tiRead(source: TiSource, device: string, text: string, how: TiHow = {}): { fixes: LocFix[]; bad: TiBad[] } {
  const good: LocFix[] = [], bad: TiBad[] = [], none = (why: TiBad["why"]): { fixes: LocFix[]; bad: TiBad[] } => ({ fixes: [], bad: [{ line: 1, why }] });
  const add = (line: number, row: TiRow, su: TiSpeed, tu: TiTime): void => { const x = tiFix(device, row, su, tu); if (typeof x === "string") bad.push({ line, why: x }); else good.push(x); };
  if (source === "nmea") tiNmea(text, device, good, bad);
  else if (source === "query") {
    const q: Record<string, string> = {};
    for (const part of text.trim().replace(/^\?+/, "").split("&")) { const n = part.indexOf("="), k = n < 0 ? part : part.slice(0, n); q[k] = (n < 0 ? "" : part.slice(n + 1)).replace(/%3A/g, ":").replace(/%2B/g, "+").replace(/%20/g, " "); }
    const h = q["hdop"] ? tiScaled(q["hdop"], TRACKERS.acc_m.a_hdop) : null, ts = q["timestamp"] ?? "";
    add(1, { lat: q["lat"], lon: q["lon"], t: ts, speed: q["speed"], acc_m: q["accuracy"] || (h === null ? null : String(h)), good: q["valid"], engine_on: q["ignition"] }, "knots", tiClock(ts));
  } else if (source === "fields") {
    let o: unknown;
    try { o = tiJson(text); } catch { return none("not_readable"); }
    const names = Object.entries(how.names ?? {}) as [TiField, string][];
    if (names.some(([k]) => !TI_FIELDS.includes(k))) throw new Error("unknown field");
    (Array.isArray(o) ? o : [o]).forEach((one, i) => add(i + 1, Object.fromEntries(names.map(([k, p]) => [k, tiDig(one, p)])), how.speed ?? "kmh", how.time ?? "s"));
  } else if (source === "gpx") {
    let i = 0;
    for (const m of text.matchAll(/<trkpt\b([^>]*)>([\s\S]*?)<\/trkpt>/g)) {
      const a: TiRow = {};
      for (const g of m[1]!.matchAll(/\b(lat|lon)\s*=\s*["']([^"']*)["']/g)) a[g[1] as "lat" | "lon"] = g[2]!;
      const h = /<hdop>\s*([^<]*?)\s*<\/hdop>/.exec(m[2]!), acc = h ? tiScaled(h[1]!, TRACKERS.acc_m.a_hdop) : null;
      add(++i, { ...a, t: /<time>\s*([^<]*?)\s*<\/time>/.exec(m[2]!)?.[1] ?? "", acc_m: acc === null ? null : String(acc) }, "ms", "iso");
    }
    if (!i) return none("not_readable");
  } else {
    const lines = text.replace(/^\ufeff/, "").split(/\r\n|\n|\r/).filter((x) => x.trim()), head = lines[0] ? tiCells(lines[0]).map((c) => c.toLowerCase()) : [];
    const at = Object.fromEntries(Object.entries(TI_CSV).map(([k, names]) => { const n = names.find((x) => head.includes(x)); return [k, n === undefined ? -1 : head.indexOf(n)]; })) as Record<string, number>;
    if (["lat", "lon", "t"].some((k) => at[k]! < 0)) return none("not_readable");
    lines.slice(1).forEach((line, i) => { const c = tiCells(line), row = Object.fromEntries(Object.entries(at).filter(([, n]) => n >= 0 && n < c.length).map(([k, n]) => [k, c[n]!])) as TiRow; add(i + 2, row, how.speed ?? "kmh", tiClock(row.t ?? "")); });
  }
  if (good.length > TRACKERS.max_rows) return none("too_many");
  return { fixes: good, bad: bad.sort((a, b) => a.line - b.line) };
}
