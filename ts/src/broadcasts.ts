/** What ships (AIS) and aircraft (ADS-B) say about themselves on the open radio (section 7B; catalog/broadcasts.v1.json): the port of
 *  core/broadcasts.py (contract/vectors/broadcasts.v1.json; `python3 tools/broadcasts_vectors.py` after a change), and LiveAround,
 *  which shows others only while they are fresh, in memory, and never keeps them. Advisory only, never navigation. */
import { BROADCASTS } from "./broadcasts.generated.js";
import { locDistanceM } from "./location.js";
import type { LocFix, LocPlace } from "./location.js";
import { tiJson, tiScaled } from "./trackerin.js";

export type BrSource = keyof typeof BROADCASTS.sources;
export interface BrHeard { kind: "vessel" | "aircraft"; id: string; t: number; name?: string; lat?: number; lon?: number; speed_mms?: number; course_cdeg?: number; height_m?: number; status?: string; distress?: boolean; satellite?: boolean }
export interface BrBad { line: number; why: (typeof BROADCASTS.why)[number] }
const BR_CHARS = "@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_ !\"#$%&'()*+,-./0123456789:;<=>?";
const brRound = (n: number, num: number, den: number): number => { const v = Number((2n * BigInt(Math.abs(n)) * BigInt(num) + BigInt(den)) / (2n * BigInt(den))); return n < 0 && v ? -v : v; };

class BrBits {
  private b: string;
  constructor(payload: string, fill: number) { const b = [...payload].map((c) => { const v = c.charCodeAt(0) - 48; return (v > 40 ? v - 8 : v).toString(2).padStart(6, "0"); }).join(""); this.b = fill ? b.slice(0, -fill) : b; }
  get size(): number { return this.b.length; }
  u(at: number, n: number): number { return parseInt(this.b.slice(at, at + n) || "0", 2); }
  i(at: number, n: number): number { const v = this.u(at, n); return v >= 2 ** (n - 1) ? v - 2 ** n : v; }
  text(at: number, chars: number): string { let out = ""; for (let k = 0; k < chars && at + 6 * k + 6 <= this.b.length; k++) out += BR_CHARS[this.u(at + 6 * k, 6)]!; return out.split("@")[0]!.replace(/\s+$/, ""); }
}
function brOne(b: BrBits, t: number): BrHeard | null {
  const kind = b.u(0, 6), id = String(b.u(8, 30)).padStart(9, "0"), out: BrHeard = { kind: "vessel", id, t };
  if ((BROADCASTS.distress_prefix as readonly string[]).includes(id.slice(0, 3))) out.distress = true;
  if ([1, 2, 3, 18].includes(kind) && b.size >= 144) {
    const o = kind === 18 ? -4 : 0, lon = b.i(61 + o, 28), lat = b.i(89 + o, 27), sog = b.u(50 + o, 10), cog = b.u(116 + o, 12);   // a small boat's message leaves its status and turn out
    if (Math.abs(lon) <= 108_000_000 && Math.abs(lat) <= 54_000_000) { out.lat = brRound(lat, 5, 3); out.lon = brRound(lon, 5, 3); }
    if (sog < 1023) out.speed_mms = brRound(sog, 463, 9);
    if (cog < 3600) out.course_cdeg = cog * 10;
    const s = kind === 18 ? undefined : (BROADCASTS.vessel_status as Record<string, string>)[String(b.u(38, 4))]; if (s) out.status = s;
  } else if (kind === 27 && b.size >= 94) {
    const lon = b.i(44, 18), lat = b.i(62, 17), sog = b.u(79, 6), cog = b.u(85, 9);
    if (Math.abs(lon) <= 108_000 && Math.abs(lat) <= 54_000) { out.lat = brRound(lat, 5000, 3); out.lon = brRound(lon, 5000, 3); out.satellite = true; }
    if (sog < 63) out.speed_mms = brRound(sog, 4630, 9);
    if (cog < 360) out.course_cdeg = cog * 100;
  } else if (kind === 5 && b.size >= 240) out.name = b.text(112, 20);
  else if (kind === 24 && b.u(38, 2) === 0 && b.size >= 160) out.name = b.text(40, 20);
  else return null;
  return out;
}
function brAis(text: string, t: number, good: BrHeard[], bad: BrBad[]): void {
  const parts = new Map<string, { line: number; of: number; p: string[] }>();
  text.split(/\r\n|\n|\r/).forEach((raw, i) => {
    const line = raw.trim(), n = i + 1;
    if (!line) return;
    const m = /^!([A-Z]{2}VD[MO]),(\d),(\d),(\d?),([AB12]?),([0-9:;<=>?@A-W`a-w]*),([0-5])\*([0-9A-Fa-f]{2})$/.exec(line);
    if (!m) { bad.push({ line: n, why: "not_readable" }); return; }
    let total = 0;
    for (const c of line.slice(1).split("*")[0]!) total ^= c.charCodeAt(0);
    if (parseInt(m[8]!, 16) !== total) { bad.push({ line: n, why: "checksum" }); return; }
    const of = Number(m[2]), k = Number(m[3]), key = `${m[4]}|${m[5]}`;
    let one: BrHeard | null;
    if (of === 1) one = brOne(new BrBits(m[6]!, Number(m[7])), t);
    else {
      const have = parts.get(key);
      if (k === 1) parts.set(key, { line: n, of, p: [m[6]!] });
      else if (have && have.of === of && have.p.length === k - 1) have.p.push(m[6]!);
      else { bad.push({ line: n, why: "part_missing" }); return; }
      if (k < of) return;
      const whole = parts.get(key)!.p.join(""); parts.delete(key);
      one = brOne(new BrBits(whole, Number(m[7])), t);
    }
    if (one) good.push(one);
  });
  for (const p of parts.values()) bad.push({ line: p.line, why: "part_missing" });
}
function brPlane(id: string, t: number, name: string, x: { lat: string; lon: string; feet: string; knots: string; track: string; ground: boolean }): BrHeard {
  const out: BrHeard = { kind: "aircraft", id: id.toUpperCase(), t }, la = tiScaled(x.lat, 1_000_000), lo = tiScaled(x.lon, 1_000_000), h = tiScaled(x.feet, 381, 1250), v = tiScaled(x.knots, 4630, 9), c = tiScaled(x.track, 100);
  if (name) out.name = name;
  if (la !== null && lo !== null && Math.abs(la) <= 90_000_000 && Math.abs(lo) <= 180_000_000) { out.lat = la; out.lon = lo; }
  if (h !== null) out.height_m = h;
  if (v !== null && v >= 0) out.speed_mms = v;
  if (c !== null && c >= 0 && c <= 36_000) out.course_cdeg = c % 36_000;
  if (x.ground) out.status = "on_ground";
  return out;
}

/** Everything a receiver or the partner handed over, heard at `t`: the radio itself carries no full time. */
export function brRead(source: BrSource, text: string, t: number): { heard: BrHeard[]; bad: BrBad[] } {
  const good: BrHeard[] = [], bad: BrBad[] = [];
  if (source === "ais") brAis(text, t, good, bad);
  else if (source === "sbs") text.split(/\r\n|\n|\r/).forEach((line, i) => {
    if (!line.trim()) return;
    const f = line.split(",").map((x) => x.trim());
    if (f[0] !== "MSG" || f.length < 22 || !/^[0-9A-Fa-f]{6}$/.test(f[4]!)) { bad.push({ line: i + 1, why: "not_readable" }); return; }
    good.push(brPlane(f[4]!, t, f[10]!, { lat: f[14]!, lon: f[15]!, feet: f[11]!, knots: f[12]!, track: f[13]!, ground: ["1", "-1"].includes(f[21]!) }));
  });
  else {
    let rows: unknown;
    try { rows = (tiJson(text) as { aircraft?: unknown } | null)?.aircraft; } catch { rows = null; }
    if (!Array.isArray(rows)) return { heard: [], bad: [{ line: 1, why: "not_readable" }] };
    rows.forEach((r: unknown, i) => {
      const a = (typeof r === "object" && r && !Array.isArray(r) ? r : {}) as Record<string, unknown>, s = (k: string): string => (typeof a[k] === "string" ? a[k] as string : "");
      if (!/^[0-9A-Fa-f]{6}$/.test(s("hex"))) { bad.push({ line: i + 1, why: "not_readable" }); return; }
      const ground = a["alt_baro"] === "ground";
      good.push(brPlane(s("hex"), t - Math.max(0, tiScaled(s("seen_pos"), 1) ?? 0), s("flight").trim(), { lat: s("lat"), lon: s("lon"), feet: ground ? "" : s("alt_baro"), knots: s("gs"), track: s("track"), ground }));
    });
  }
  return { heard: good, bad: bad.sort((a, b) => a.line - b.line) };
}

export interface BrSeen extends BrHeard { lat: number; lon: number; place_t: number; source: string; away_m: number }
/** Others around a place, live. Nothing is written anywhere: what is no longer fresh is forgotten. */
export class LiveAround {
  private m = new Map<string, BrHeard & { place_t: number; source: string }>();
  constructor(private now: () => number, /** The numbers of the user's own vessels and aircraft, with the device each reports as. */ private own: () => Readonly<Record<string, string>> = () => ({})) {}
  /** Takes in what was heard. The user's own come back as positions for the location core; everyone else stays only here. */
  hear(heard: readonly BrHeard[], source: string): { own: LocFix[] } {
    const mine: LocFix[] = [], own = this.own();
    for (const h of heard) {
      const device = own[h.id];
      if (device !== undefined) { if (h.lat !== undefined && h.lon !== undefined) mine.push({ device, seq: h.t, t: h.t, lat: h.lat, lon: h.lon, acc_m: 25, ...(h.speed_mms === undefined ? {} : { speed_mms: h.speed_mms }) }); continue; }
      const key = `${h.kind}:${h.id}`, was = this.m.get(key);
      if (was && h.t < was.t) continue;
      this.m.set(key, { ...was, ...h, place_t: h.lat === undefined ? was?.place_t ?? 0 : h.t, source: h.lat === undefined && was ? was.source : source });
    }
    this.forget();
    return { own: mine };
  }
  private fresh(x: BrHeard & { place_t: number }): boolean { return this.now() - (x.place_t || x.t) <= (x.satellite ? BROADCASTS.satellite_fresh_s : BROADCASTS.fresh_s[x.kind]); }
  private forget(): void { for (const [k, x] of this.m) if (!this.fresh(x)) this.m.delete(k); }
  /** Those with a fresh place within reach: anyone in distress first, then the nearest. */
  around(here: LocPlace, reach_m: number, kind?: "vessel" | "aircraft"): BrSeen[] {
    this.forget();
    const reach = Math.min(reach_m, BROADCASTS.max_reach_m), out: BrSeen[] = [];
    for (const x of this.m.values()) if (x.lat !== undefined && x.lon !== undefined && (!kind || x.kind === kind)) { const away_m = locDistanceM(here, [x.lat, x.lon]); if (away_m <= reach || x.distress) out.push({ ...x, lat: x.lat, lon: x.lon, away_m }); }
    return out.sort((a, b) => Number(!!b.distress) - Number(!!a.distress) || a.away_m - b.away_m || (a.id < b.id ? -1 : 1)).slice(0, BROADCASTS.max_shown);
  }
  get size(): number { return this.m.size; }
}
