/** LynkMap's places on earth (MAP, owner 24 December 2026; rules in catalog/map.v1.json): the same place written four ways
 *  (decimal, degrees, Plus Code, survey grid), reading whatever a person pastes, sizes and directions, day and night, and what
 *  follows the place, the person and the business. A position is two whole micro-degrees. Nothing here needs the internet. */
import { MAP_REG } from "./map.generated.js";
import { locDistanceMm, locLonDiff } from "./location.js";
import type { LocPlace } from "./location.js";

export type MpStyle = (typeof MAP_REG.styles)[number];
const P2 = "23456789CFGHJMPQRVWX", MP_BANDS = "CDEFGHJKLMNPQRSTUVWX", MP_COLS = ["STUVWXYZ", "ABCDEFGH", "JKLMNPQR"], MP_ROWS = "ABCDEFGHJKLMNPQRSTUV";
const mpMod = (a: number, b: number): number => ((a % b) + b) % b;
export const mpPlaceOk = (p: unknown): p is LocPlace => Array.isArray(p) && p.length === 2 && p.every(Number.isSafeInteger) && Math.abs(p[0]) <= 90_000_000 && Math.abs(p[1]) <= 180_000_000;
const mpWrap = (lon: number): number => mpMod(lon + 180_000_000, 360_000_000) - 180_000_000;

// ---- written four ways
export function mpDecimal(p: LocPlace, places = 6): string {
  const d = 10 ** (6 - places);
  return p.map((u) => { const v = Math.sign(u) * Math.round(Math.abs(u) / d) * d; return `${v < 0 ? "-" : ""}${Math.floor(Math.abs(v) / 1e6)}.${String(Math.abs(v) % 1e6).padStart(6, "0").slice(0, places)}`; }).join(", ");
}

/** Degrees, minutes and seconds to a hundredth of a second (about 30 cm). */
export function mpDegrees(p: LocPlace): string {
  return p.map((u, i) => {
    const c = Math.round(Math.abs(u) * 9 / 25), s = c % 6000;
    return `${Math.floor(c / 360_000)}°${String(Math.floor(c / 6000) % 60).padStart(2, "0")}′${String(Math.floor(s / 100)).padStart(2, "0")}.${String(s % 100).padStart(2, "0")}″${i === 0 ? (u < 0 ? "S" : "N") : u < 0 ? "W" : "E"}`;
  }).join(" ");
}

/** The open Plus Code standard. 10 characters is about 14 m, 11 about 3 m, 12 under 1 m. */
export function mpPlus(p: LocPlace, length = 10): string {
  let lat = Math.min(4_499_999_999, Math.max(0, (p[0] + 90_000_000) * 25)), lon = mpMod(Math.floor(((p[1] + 180_000_000) * 8192) / 1000), 2_949_120_000);
  let code = "";
  for (let i = 0; i < 5; i++) { code = P2[(lat % 5) * 4 + (lon % 4)] + code; lat = Math.floor(lat / 5); lon = Math.floor(lon / 4); }
  for (let i = 0; i < 5; i++) { code = P2[lat % 20]! + P2[lon % 20]! + code; lat = Math.floor(lat / 20); lon = Math.floor(lon / 20); }
  const n = Math.max(2, Math.min(15, length > 10 ? length : length - (length % 2)));
  return n < 8 ? `${code.slice(0, n).padEnd(8, "0")}+` : `${code.slice(0, 8)}+${code.slice(8, n)}`;
}

/** The middle of a full Plus Code, or null when it is not one. */
export function mpPlusPlace(raw: string): LocPlace | null {
  const c = raw.trim().toUpperCase(), at = c.indexOf("+");
  if (at !== 8 || c.lastIndexOf("+") !== 8 || c.length === 10) return null;
  const pad = c.indexOf("0"), body = (pad >= 0 ? c.slice(0, pad) : c.slice(0, 8)) + c.slice(9);
  if (pad >= 0 && (pad % 2 || pad === 0 || c.length > 9 || !/^0+$/.test(c.slice(pad, 8)))) return null;
  if (body.length > 15 || [...body].some((x) => !P2.includes(x)) || P2.indexOf(body[0]!) > 8 || P2.indexOf(body[1] ?? "2") > 17) return null;
  let lat = 0, lon = 0, dy = 20 ** 5 * 3125, dx = 20 ** 5 * 1024;
  for (let i = 0; i < Math.min(10, body.length); i += 2) { dy /= 20; dx /= 20; lat += P2.indexOf(body[i]!) * dy; lon += P2.indexOf(body[i + 1]!) * dx; }
  for (const x of body.slice(10)) { dy /= 5; dx /= 4; const v = P2.indexOf(x); lat += Math.floor(v / 4) * dy; lon += (v % 4) * dx; }
  return [Math.min(90_000_000, Math.floor((lat + dy / 2) / 25) - 90_000_000), mpWrap(Math.floor(((lon + dx / 2) * 1000) / 8192) - 180_000_000)];
}

/** A short code ("RH7X+2Q") said near a known place becomes the full one, the nearest of its kind. */
export function mpPlusNear(short: string, near: LocPlace): string | null {
  const c = short.trim().toUpperCase(), at = c.indexOf("+");
  if (at < 2 || at > 6 || at % 2) return null;
  const drop = 8 - at, step = 20_000_000 / 20 ** (drop / 2 - 1), half = step / 2;
  const p = mpPlusPlace(mpPlus(near).slice(0, drop) + c);
  if (!p) return null;
  let [lat, lon] = p;
  if (near[0] + half < lat && lat - step >= -90_000_000) lat -= step; else if (near[0] - half > lat && lat + step <= 90_000_000) lat += step;
  if (locLonDiff(near[1], lon) > half) lon -= step; else if (locLonDiff(near[1], lon) < -half) lon += step;
  return mpPlus([lat, mpWrap(lon)], c.length - 1 + drop);
}
/** What a person says by phone near a known town: the code without its first four letters. */
export const mpSpoken = (p: LocPlace): string => mpPlus(p).slice(4);

// The survey grid (UTM and MGRS on WGS 84), by the usual series; good to well under a millimetre inside a zone.
const MN = 0.0033528106647474805 / (2 - 0.0033528106647474805), MA = (6378137 / (1 + MN)) * (1 + MN ** 2 / 4 + MN ** 4 / 64), ME = Math.sqrt(0.0033528106647474805 * (2 - 0.0033528106647474805));
const MAL = [MN / 2 - (2 * MN ** 2) / 3 + (5 * MN ** 3) / 16, (13 * MN ** 2) / 48 - (3 * MN ** 3) / 5, (61 * MN ** 3) / 240];
const MBE = [MN / 2 - (2 * MN ** 2) / 3 + (37 * MN ** 3) / 96, MN ** 2 / 48 + MN ** 3 / 15, (17 * MN ** 3) / 480];
const DEG = Math.PI / 180;

export interface MpUtm { zone: number; band: string; east: number; north: number }
export function mpUtm(p: LocPlace): MpUtm | null {
  const lat = p[0] / 1e6, lon = p[1] / 1e6;
  if (lat < -80 || lat > 84) return null;                                          // the poles have their own grid
  let zone = Math.min(60, Math.floor((lon + 180) / 6) + 1);
  const band = MP_BANDS[Math.min(19, Math.floor((lat + 80) / 8))]!;
  if (band === "V" && zone === 31 && lon >= 3) zone = 32;                          // south-west Norway
  if (band === "X" && lon >= 0 && lon < 42) zone = lon < 9 ? 31 : lon < 21 ? 33 : lon < 33 ? 35 : 37;   // Svalbard
  const s = Math.sin(lat * DEG), l = (lon - (zone * 6 - 183)) * DEG;
  const t = Math.sinh(Math.atanh(s) - ME * Math.atanh(ME * s)), xi = Math.atan2(t, Math.cos(l)), eta = Math.asinh(Math.sin(l) / Math.hypot(t, Math.cos(l)));
  let x = eta, y = xi;
  MAL.forEach((a, i) => { const j = 2 * (i + 1); x += a * Math.cos(j * xi) * Math.sinh(j * eta); y += a * Math.sin(j * xi) * Math.cosh(j * eta); });
  return { zone, band, east: 500_000 + 0.9996 * MA * x, north: 0.9996 * MA * y + (lat < 0 ? 10_000_000 : 0) };
}
function mpFromUtm(zone: number, south: boolean, east: number, north: number): LocPlace {
  const xi = (north - (south ? 10_000_000 : 0)) / (0.9996 * MA), eta = (east - 500_000) / (0.9996 * MA);
  let x = eta, y = xi;
  MBE.forEach((b, i) => { const j = 2 * (i + 1); x -= b * Math.cos(j * xi) * Math.sinh(j * eta); y -= b * Math.sin(j * xi) * Math.cosh(j * eta); });
  const chi = Math.asin(Math.sin(y) / Math.cosh(x));
  let f = chi;
  for (let i = 0; i < 6; i++) f = Math.asin(Math.tanh(Math.atanh(Math.sin(chi)) + ME * Math.atanh(ME * Math.sin(f))));
  return [Math.round((f / DEG) * 1e6), mpWrap(Math.round((Math.atan2(Math.sinh(x), Math.cos(y)) / DEG + zone * 6 - 183) * 1e6))];
}

/** The military and survey grid to a metre, as the standard asks: cut, never rounded. */
export function mpGrid(p: LocPlace): string | null {
  const u = mpUtm(p);
  if (!u) return null;
  const col = MP_COLS[u.zone % 3]![Math.floor(u.east / 100_000) - 1]!, row = MP_ROWS[mpMod(Math.floor(u.north / 100_000) + (u.zone % 2 ? 0 : 5), 20)]!;
  return `${u.zone}${u.band} ${col}${row} ${String(Math.floor(u.east) % 100_000).padStart(5, "0")} ${String(Math.floor(u.north) % 100_000).padStart(5, "0")}`;
}
export function mpGridPlace(raw: string): LocPlace | null {
  const m = /^(\d{1,2})([C-HJ-NP-X])([A-HJ-NP-Z])([A-HJ-NP-V])(\d{2,10})$/.exec(raw.toUpperCase().replace(/\s+/g, ""));
  if (!m || m[5]!.length % 2) return null;
  const zone = +m[1]!, band = m[2]!, n = m[5]!.length / 2, cell = 10 ** (5 - n), col = MP_COLS[zone % 3]!.indexOf(m[3]!);
  if (zone < 1 || zone > 60 || col < 0) return null;
  const east = (col + 1) * 100_000 + (+m[5]!.slice(0, n) + 0.5) * cell;
  let north = mpMod(MP_ROWS.indexOf(m[4]!) - (zone % 2 ? 0 : 5), 20) * 100_000 + (+m[5]!.slice(n) + 0.5) * cell;
  const low = -80 + 8 * MP_BANDS.indexOf(band), south = low < 0;
  for (let k = 0; k < 5; k++, north += 2_000_000) {
    const p = mpFromUtm(zone, south, east, north);
    if (p[0] / 1e6 >= low - 1 && p[0] / 1e6 < low + (band === "X" ? 13 : 9)) return mpUtm(p)?.band === band || Math.abs(p[0] / 1e6 - low) < 1 || Math.abs(p[0] / 1e6 - low - 8) < 1 ? p : null;
  }
  return null;
}

// ---- reading what a person pastes, in any digits and with either decimal mark
const mpLatin = (s: string): string => s.replace(/\p{Nd}/gu, (d) => { let c = d.codePointAt(0)!, n = 0; while (/\p{Nd}/u.test(String.fromCodePoint(c - 1)) && n < 9) { c--; n++; } return /[0-9]/.test(d) ? d : String(n); });
export function mpRead(raw: string, near: LocPlace | null = null): { place: LocPlace; how: "decimal" | "degrees" | "plus" | "grid" } | null {
  const s = mpLatin(raw).replace(/[\u200e\u200f\u061c]/g, "").replace(/\u2212/g, "-").replace(/٫/g, ".").replace(/[،、，]/g, ",").trim();
  const got = (place: LocPlace | null, how: "decimal" | "degrees" | "plus" | "grid") => (place && mpPlaceOk(place) ? { place, how } : null);
  if (s.includes("+") && /^[23456789CFGHJMPQRVWX0+]+(\s|,|$)/i.test(s)) {
    const code = s.split(/[\s,]/)[0]!, full = code.indexOf("+") === 8 ? code : near ? mpPlusNear(code, near) : null;
    return full ? got(mpPlusPlace(full), "plus") : null;
  }
  const grid = mpGridPlace(s);
  if (grid) return got(grid, "grid");
  const dms = [...s.toUpperCase().matchAll(/([NSEWO])?\s*(\d{1,3})\s*[°D:]\s*(\d{1,2}(?:[.,]\d+)?)\s*[′'’:M]?\s*(?:(\d{1,2}(?:[.,]\d+)?)\s*(?:[″"”S]|''|′′)?)?\s*([NSEWO])?/g)];
  if (dms.length === 2 && /[°:]/.test(s)) {
    const v = dms.map((m) => { const n = (x?: string) => (x ? parseFloat(x.replace(",", ".")) : 0), side = m[1] ?? m[5]; return n(m[3]) < 60 && n(m[4]) < 60 ? { u: Math.round((+m[2]! + n(m[3]) / 60 + n(m[4]) / 3600) * 1e6) * (side === "S" || side === "W" || side === "O" ? -1 : 1), ew: side === "E" || side === "W" || side === "O" } : null; });
    if (v[0] && v[1]) return got(v[0].ew ? [v[1].u, v[0].u] : [v[0].u, v[1].u], "degrees");
  }
  const dec = /^([NSEW])?\s*([+-]?\d{1,3}(?:[.,]\d+)?)\s*°?\s*([NSEW])?\s*(?:[;,\s]\s*)([NSEW])?\s*([+-]?\d{1,3}(?:[.,]\d+)?)\s*°?\s*([NSEW])?$/i.exec(s);
  if (!dec) return null;
  const one = (num: string, side?: string) => ({ u: Math.round(parseFloat(num.replace(",", ".")) * 1e6) * (/[SW]/i.test(side ?? "") ? -1 : 1), ew: /[EW]/i.test(side ?? "") });
  const a = one(dec[2]!, dec[1] ?? dec[3]), b = one(dec[5]!, dec[4] ?? dec[6]);
  return got(a.ew ? [b.u, a.u] : [a.u, b.u], "decimal");
}

// ---- directions and sizes
/** Whole degrees clockwise from north, along the ground at the start. */
export function mpBearing(a: LocPlace, b: LocPlace): number {
  const la = (a[0] / 1e6) * DEG, lb = (b[0] / 1e6) * DEG, d = (locLonDiff(a[1], b[1]) / 1e6) * DEG;
  return mpMod(Math.round(Math.atan2(Math.sin(d) * Math.cos(lb), Math.cos(la) * Math.sin(lb) - Math.sin(la) * Math.cos(lb) * Math.cos(d)) / DEG), 360);
}
export const mpTurn = (from: number, to: number): number => { const d = mpMod(to - from, 360); return d > 180 ? d - 360 : d; };
export const mpLengthM = (pts: readonly LocPlace[]): number => Math.round(pts.slice(1).reduce((s, p, i) => s + locDistanceMm(pts[i]!, p), 0) / 1000);
/** Whole square metres inside a line that closes itself. */
export function mpAreaM2(pts: readonly LocPlace[]): number {
  let s = 0;
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]!; s += (locLonDiff(p[1], q[1]) / 1e6) * DEG * (2 + Math.sin((p[0] / 1e6) * DEG) + Math.sin((q[0] / 1e6) * DEG)); });
  return Math.round(Math.abs((s * 6_371_008.8 ** 2) / 2));
}
/** The place part of the way from a to b, for drawing and estimates. */
export const mpAlong = (a: LocPlace, b: LocPlace, part: number): LocPlace => [Math.round(a[0] + (b[0] - a[0]) * part), mpWrap(Math.round(a[1] + locLonDiff(a[1], b[1]) * part))];

// ---- the sun
/** Whole degrees the sun stands above the horizon; below 0 is night. */
export function mpSun(p: LocPlace, t: number): number {
  const d = t / 86_400 - 10_957.5, g = (357.529 + 0.98560028 * d) * DEG, L = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * DEG, e = 23.439 * DEG;
  const dec = Math.asin(Math.sin(e) * Math.sin(L)), ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), h = (280.46061837 + 360.98564736629 * d + p[1] / 1e6) * DEG - ra, lat = (p[0] / 1e6) * DEG;
  return Math.round(Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(h)) / DEG);
}

// ---- what follows the place, the person and the business
/** Where a place is: the country and its time zone, found on the phone from the exact position, never from the country alone. */
export interface MpWorld { country(p: LocPlace): string | null; zone(p: LocPlace): string }
/** What a country's pack says. Anything missing or unconfirmed is null and shown as not confirmed. */
export interface MpPack { currency: string; tax_bp?: number | null; emergency?: string | null; weekend?: readonly number[] | null; confirmed?: boolean }
export interface MpPerson { locale: string; miles?: boolean; currency?: string | null }
export interface MpHere { country: string | null; zone: string; local: string; offset_min: number; left: boolean | null; sign_unit: "km" | "mi" | null; money: string | null; emergency: string | null; weekend: boolean | null; night: boolean; unit: "km" | "mi"; not_confirmed: string[] }

export function mpOffsetMin(zone: string, t: number): number {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" }), v: Record<string, number> = {};
  for (const x of f.formatToParts(new Date(t * 1000))) v[x.type] = +x.value;
  return Math.round((Date.UTC(v.year!, v.month! - 1, v.day, v.hour, v.minute, v.second) / 1000 - t) / 60);
}
export const mpClock = (zone: string, t: number, locale: string): string => new Intl.DateTimeFormat(locale, { timeZone: zone, hour: "2-digit", minute: "2-digit" }).format(new Date(t * 1000));

export function mpHere(p: LocPlace, t: number, person: MpPerson, world: MpWorld, packs: (code: string) => MpPack | null): MpHere {
  const country = world.country(p), zone = world.zone(p), pack = country ? packs(country) : null, g = MAP_REG.geo, miss: string[] = [], offset = mpOffsetMin(zone, t);
  const has = (list: readonly string[]): boolean | null => (country ? list.includes(country) : null);
  const day = new Date((t + offset * 60) * 1000).getUTCDay(), mph = has(g.speed_mph);
  const need = <T>(name: string, v: T | null | undefined): T | null => { if (v === null || v === undefined || !pack?.confirmed) miss.push(name); return v ?? null; };
  if (country) { need("road_side", has(g.drives_left)); }
  const emergency = country ? (pack?.confirmed ? need("emergency", pack.emergency) : (miss.push("emergency"), null)) : null;
  return { country, zone, local: mpClock(zone, t, person.locale), offset_min: offset, left: has(g.drives_left), sign_unit: mph === null ? null : mph ? "mi" : "km", money: pack?.currency ?? null, emergency, weekend: pack?.weekend ? pack.weekend.includes(day) : null, night: mpSun(p, t) < 0, unit: person.miles ? "mi" : "km", not_confirmed: miss };
}

/** What changes when a trip goes from one country to the next, said once before the border. */
export function mpBorder(a: MpHere, b: MpHere): { from: string | null; to: string | null; clock_min: number; side: "left" | "right" | null; sign_unit: "km" | "mi" | null; money: string | null; emergency: string | null; not_confirmed: string[] } | null {
  if (a.country === b.country && a.offset_min === b.offset_min) return null;
  return { from: a.country, to: b.country, clock_min: b.offset_min - a.offset_min, side: a.left === b.left || b.left === null ? null : b.left ? "left" : "right", sign_unit: a.sign_unit === b.sign_unit ? null : b.sign_unit, money: a.money === b.money ? null : b.money, emergency: a.country === b.country ? null : b.emergency, not_confirmed: a.country === b.country ? [] : b.not_confirmed };
}

/** Two amounts side by side: what is really paid there, and the person's own money only with a fresh rate. The first never changes. */
export function mpMoney(minor: number, currency: string, mine: string | null, rate: { num: number; den: number; t: number; source: string } | null, now: number, fresh_s = 86_400): { minor: number; currency: string; mine: { minor: number; currency: string; source: string; t: number } | null } {
  const ok = mine && mine !== currency && rate && rate.den > 0 && now - rate.t <= fresh_s && now >= rate.t;
  return { minor, currency, mine: ok ? { minor: Number((BigInt(minor) * BigInt(rate.num) * 2n + BigInt(rate.den)) / (2n * BigInt(rate.den))), currency: mine, source: rate.source, t: rate.t } : null };
}
/** A written address, whole first and then its parts without the number of the house, the way a map that doesn't know the house can still find the
 *  street or the town: what looks like a street with its number first, then the last part, then the rest. */
export function mpParts(said: string): string[] {
  const whole = said.trim().replace(/\s+/g, " "), l = whole.split(/[,;，、،]/).map((x, i, all) => ({ no: /\d/.test(x), last: i === all.length - 1, name: x.replace(/(^|\s)(?:n[º°o.]*\s*)?\d[\p{L}\d/-]*(?=\s|$)/gu, " ").replace(/\s+/g, " ").trim() })).filter((x) => x.name.length > 1);
  const rank = (x: (typeof l)[number]): number => x.no && !x.last && x.name.length > 7 ? 0 : x.last ? 1 : 2; return [...new Set([whole, ...l.sort((a, b) => rank(a) - rank(b)).map((x) => x.name)])].slice(0, 8);
}
/** The place another page of LynkOmni sent somebody here with (an address in an email). It stands after the # of the address, which no server ever sees. */
export function mpSent(hash: string): string {
  const m = /^#find=([^&#]{1,1500})$/.exec(hash); if (!m) return ""; try { return decodeURIComponent(m[1]!).replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, 200); } catch { return ""; }
}
