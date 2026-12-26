// The shared location core of LynkMotion, LynkTrace, LynkGuard and LynkSentry (LOCATION UPDATE, owner 2026-11-26; master
// blueprint section 91). The port of core/location.py on catalog/location.v1.json; contract/vectors/location.v1.json proves they
// agree to the millimetre (`python3 tools/location_vectors.py` after a change). Whole numbers only: micro-degrees, metres, seconds
// and millimetres a second; the working of a distance is BigInt fixed point. No function returns a position to a customer.
import { LOCATION } from "./location.generated.js";

export type LocKind = Exclude<keyof typeof LOCATION.kinds, "rule">;
export type LocPlace = readonly [lat: number, lon: number];
export interface LocFix { device: string; seq: number; t: number; lat: number; lon: number; acc_m: number; speed_mms?: number | null; suspect?: boolean; engine_on?: boolean; via?: string }
export type LocState = "ok" | (typeof LOCATION.fix.uncertain)[number];
export interface LocKept extends LocFix { state: LocState }
export interface LocRefused { device: string | null; seq: number | null; why: (typeof LOCATION.fix.refused)[number] }
export type LocZone =
  | { shape: "circle"; lat: number; lon: number; radius_m: number }
  | { shape: "polygon"; points: readonly LocPlace[] }
  | { shape: "corridor"; points: readonly LocPlace[]; width_m: number };
export interface LocMove { what: "entered" | "left" | "stayed_too_long"; t: number }
export interface LocTrip { start: number; end: number; distance_m: number; duration_s: number; stopped_s: number; stops: number; idle_s: number; gaps: number; top_mms: number; open: boolean }

const LOC_KIND = LOCATION.kinds as unknown as Record<LocKind, { max_mms: number; move_mms: number }>;
const FULL = 360_000_000;
const ONE = 10n ** 15n;
const PI = 3_141_592_653_589_793n;
const A_MM = 6_378_137_000n;
const E2 = 6_694_379_990_141n;
const R_MM = 6_371_008_771n;
const NEAR = 1_000_000;

const locWhole = (...v: unknown[]): boolean => v.every((x) => typeof x === "number" && Number.isSafeInteger(x));
const locHalfUp = (mm: number): number => Math.floor((mm + 500) / 1000);

function locRoot(n: bigint): bigint {
  if (n < 2n) return n;
  let x = 1n << BigInt((n.toString(2).length + 1) >> 1);
  for (;;) { const y = (x + n / x) >> 1n; if (y >= x) return x; x = y; }
}

// ---- distance
const rad = (udeg: number | bigint): bigint => (BigInt(udeg) * PI) / 180_000_000n;

function locSin(a: bigint): bigint {
  const x = a > PI / 2n ? PI - a : a;
  const x2 = (x * x) / ONE;
  let term = x, out = x, n = 1n;
  while (term) { term = -((term * x2) / ONE / ((n + 1n) * (n + 2n))); out += term; n += 2n; }
  return out;
}
const cosLat = (lat: number): bigint => locSin(PI / 2n - rad(Math.abs(lat)));

function locAsin(x: bigint): bigint {
  if (2n * x * x > ONE * ONE) { const r = ONE * ONE - x * x; return PI / 2n - locAsin(locRoot(r > 0n ? r : 0n)); }
  const x2 = (x * x) / ONE;
  let power = x, out = x, n = 1n;
  while (power) { power = ((power * x2) / ONE) * n / (n + 1n); out += power / (n + 2n); n += 2n; }
  return out;
}

/** From a to b the short way round, so the date line is an ordinary place. */
export function locLonDiff(a: number, b: number): number {
  const d = (((b - a) % FULL) + FULL) % FULL;
  return d >= FULL / 2 ? d - FULL : d;
}

/** Millimetres over the ground between two places. */
export function locDistanceMm(a: LocPlace, b: LocPlace): number {
  const dlat = Math.abs(b[0] - a[0]), dlon = Math.abs(locLonDiff(a[1], b[1]));
  if (dlat === 0 && dlon === 0) return 0;
  if (dlat <= NEAR && dlon <= NEAR) {
    const mid = Math.trunc((a[0] + b[0]) / 2);
    const s = locSin(rad(Math.abs(mid)));
    const w2 = ONE - (E2 * ((s * s) / ONE)) / ONE;
    const n = (A_MM * ONE) / locRoot(w2 * ONE);
    const m = (n * (ONE - E2)) / w2;
    const y = m * rad(dlat);
    const x = (n * cosLat(mid) * rad(dlon)) / ONE;
    return Number(locRoot(x * x + y * y) / ONE);
  }
  const sy = locSin(rad(dlat) / 2n), sx = locSin(rad(dlon) / 2n);
  const h = (sy * sy) / ONE + (((cosLat(a[0]) * cosLat(b[0])) / ONE) * ((sx * sx) / ONE)) / ONE;
  return Number((2n * R_MM * locAsin(locRoot((h < ONE ? h : ONE) * ONE))) / ONE);
}
export const locDistanceM = (a: LocPlace, b: LocPlace): number => locHalfUp(locDistanceMm(a, b));

// ---- what may be kept and who may see it
export function locMayStore(subject: string, f: { owned?: boolean; consent?: boolean; on_shift?: boolean; share_on?: boolean } = {}): string {
  const how = (LOCATION.subjects as Record<string, { store: string }>)[subject]?.store ?? "never";
  if (how === "owned") return f.owned ? "yes" : "not_owned";
  if (how === "consent_and_shift") return !f.consent ? "no_consent" : f.on_shift ? "yes" : "off_shift";
  if (how === "share_on") return f.share_on ? "yes" : "share_off";
  return "never";
}

export function locMaySee(viewer: string, subject: string, f: { serving?: boolean; share_on?: boolean } = {}): "position" | "trip_share" | "nothing" {
  const v = LOCATION.views as unknown as { position: Record<string, readonly string[]>; trip_share: Record<string, readonly string[]> };
  if ((v.position[subject] ?? []).includes(viewer)) return viewer === "share_grantee" && !f.share_on ? "nothing" : "position";
  return (v.trip_share[subject] ?? []).includes(viewer) && f.serving ? "trip_share" : "nothing";
}

export const locKeepDays = (planDays: number, countryDays: number | null = null): number => countryDays === null ? planDays : Math.min(planDays, countryDays);

// ---- positions as they arrive
const placeOk = (lat: unknown, lon: unknown): boolean => locWhole(lat, lon) && Math.abs(lat as number) <= 90_000_000 && Math.abs(lon as number) <= 180_000_000;

export function locRefuse(x: Partial<LocFix>, now: number, keepS: number): LocRefused["why"] | null {
  if (!locWhole(x.t, x.seq, x.lat, x.lon, x.acc_m) || !(x.speed_mms === undefined || x.speed_mms === null || locWhole(x.speed_mms))) return "not_whole_numbers";
  if (!placeOk(x.lat, x.lon) || x.acc_m! < 0 || (x.speed_mms ?? 0) < 0) return "out_of_range";
  if (x.t! > now + LOCATION.fix.future_s) return "in_the_future";
  return x.t! < now - keepS ? "too_old" : null;
}

const at = (x: LocFix): LocPlace => [x.lat, x.lon];
const reachable = (a: LocFix, b: LocFix, maxMms: number): boolean =>
  locDistanceMm(at(a), at(b)) <= maxMms * Math.max(1, b.t - a.t) + (a.acc_m + b.acc_m) * 1000;

/** Positions from any device, in any order and with repeats, put into one line of time. */
export function locJoin(fixes: readonly LocFix[], kind: LocKind, now: number, keepS: number): { kept: LocKept[]; refused: LocRefused[] } {
  const f = LOCATION.fix, top = LOC_KIND[kind].max_mms;
  const seen = new Set<string>(), good: LocFix[] = [], refused: LocRefused[] = [];
  for (const x of fixes) {
    const key = JSON.stringify([x.device, x.seq]);
    const why = locRefuse(x, now, keepS) ?? (seen.has(key) ? "repeated" : null);
    if (why) { refused.push({ device: x.device ?? null, seq: x.seq ?? null, why }); continue; }
    seen.add(key);
    good.push(x);
  }
  good.sort((a, b) => a.t - b.t || (a.device < b.device ? -1 : a.device > b.device ? 1 : a.seq - b.seq));
  const kept: LocKept[] = [];
  let last: LocFix | null = null, away: LocFix[] = [];
  for (const x of good) {
    let state: LocState;
    if (x.lat === 0 && x.lon === 0) state = "no_real_position";
    else if (x.suspect) state = "device_suspects";
    else if (x.acc_m > f.poor_accuracy_m) state = "poor_accuracy";
    else if (last === null || reachable(last, x, top)) { state = "ok"; away = []; }
    else {
      const before = away[away.length - 1];
      away = !before || reachable(before, x, top) ? [...away, x] : [x];
      state = "jump";
      if (away.length >= f.new_place_after) { state = "ok"; away = []; }
    }
    kept.push({ ...x, state });
    if (state === "ok") last = x;
  }
  return { kept, refused };
}

// ---- zones
export function locZoneProblems(z: LocZone): string[] {
  const r = LOCATION.zones, out: string[] = [];
  if (!(r.shapes as readonly string[]).includes(z.shape)) return ["shape"];
  if (z.shape === "circle") {
    if (!placeOk(z.lat, z.lon)) out.push("place");
    if (!locWhole(z.radius_m) || z.radius_m < r.circle_m[0] || z.radius_m > r.circle_m[1]) out.push("size");
    return out;
  }
  const pts = z.points ?? [], [lo, hi] = z.shape === "polygon" ? r.polygon_points : r.corridor_points;
  if (pts.length < lo || pts.length > hi) out.push("points");
  if (pts.some((p) => p.length !== 2 || !placeOk(p[0], p[1]))) return [...out, "place"];
  if (z.shape === "corridor") {
    if (!locWhole(z.width_m) || z.width_m < r.corridor_width_m[0] || z.width_m > r.corridor_width_m[1]) out.push("size");
    if (pts.some((p, i) => i > 0 && Math.max(Math.abs(p[0] - pts[i - 1]![0]), Math.abs(locLonDiff(pts[i - 1]![1], p[1]))) > r.corridor_leg_udeg)) out.push("leg_too_long");
  }
  return out;
}

function inPolygon(p: LocPlace, pts: readonly LocPlace[]): boolean {
  const first = pts[0]![1], here = locLonDiff(first, p[1]), rel = pts.map((q) => [q[0] - p[0], locLonDiff(first, q[1]) - here] as const);     // from the first corner: the other side of the world is never inside
  let inside = false, edge = false;
  rel.forEach(([y1, x1], i) => {
    const [y2, x2] = rel[(i + 1) % rel.length]!;
    if (Math.min(y1, y2) > 0 || Math.max(y1, y2) < 0) return;
    const cross = BigInt(x1) * BigInt(y2) - BigInt(x2) * BigInt(y1);
    if (cross === 0n && Math.min(x1, x2) <= 0 && Math.max(x1, x2) >= 0) edge = true;
    if (y1 > 0 !== y2 > 0 && cross > 0n === y2 > y1) inside = !inside;
  });
  return edge || inside;
}

/** Millimetres from a place to the nearest point of a line (a planned route or a corridor). */
export function locOffLineMm(p: LocPlace, pts: readonly LocPlace[]): number {
  const c = cosLat(p[0]);
  const rel = pts.map((q) => [(BigInt(locLonDiff(p[1], q[1])) * c) / (ONE / 1000n), BigInt(q[0] - p[0]) * 1000n] as const);
  let best: bigint | null = null;
  for (let i = 1; i < rel.length; i++) {
    const [x1, y1] = rel[i - 1]!, [x2, y2] = rel[i]!;
    const dx = x2 - x1, dy = y2 - y1, length = dx * dx + dy * dy, along = -(x1 * dx + y1 * dy);
    const t = along < 0n ? 0n : along > length ? length : along;
    const nx = length ? x1 + (t * dx) / length : x1, ny = length ? y1 + (t * dy) / length : y1;
    const d = locRoot(nx * nx + ny * ny);
    if (best === null || d < best) best = d;
  }
  return Number(((best ?? 0n) * ((R_MM * PI) / 180_000_000n)) / (1000n * ONE));
}

export function locInZone(p: LocPlace, z: LocZone): boolean {
  if (z.shape === "circle") return locDistanceMm(p, [z.lat, z.lon]) <= z.radius_m * 1000;
  return z.shape === "polygon" ? inPolygon(p, z.points) : locOffLineMm(p, z.points) <= z.width_m * 500;
}

/** What a unit did at a zone. The first confirmed state is a start, not an entry. */
export function locZoneMoves(kept: readonly LocKept[], zone: LocZone, maxStayS: number | null = null): LocMove[] {
  const r = LOCATION.zones, out: LocMove[] = [];
  let state: boolean | null = null, since = 0, told = false, seen: boolean | null = null, seenT = 0, times = 0;
  for (const x of kept) {
    if (x.state !== "ok" || x.acc_m > r.accuracy_m) continue;
    const here = locInZone(at(x), zone);
    if (here === seen) times++; else { seen = here; seenT = x.t; times = 1; }
    if (state !== here && times >= r.confirm_fixes) {
      if (state !== null) out.push({ what: here ? "entered" : "left", t: seenT });
      state = here; since = seenT; told = false;
    }
    if (state && here && maxStayS !== null && !told && x.t - since > maxStayS) { out.push({ what: "stayed_too_long", t: x.t }); told = true; }
  }
  return out;
}

// ---- trips
function speedOf(prev: LocFix | null, x: LocFix): number {
  if (x.speed_mms !== undefined && x.speed_mms !== null) return x.speed_mms;
  if (!prev) return 0;
  const d = locDistanceMm(at(prev), at(x));
  return d <= (prev.acc_m + x.acc_m) * 1000 ? 0 : Math.floor(d / Math.max(1, x.t - prev.t));
}

interface LocMark { t: number; mm: number; stopped: number; stops: number; idle: number; gaps: number; top: number }

export function locTrips(kept: readonly LocKept[], kind: LocKind): LocTrip[] {
  const r = LOCATION.trips, move = LOC_KIND[kind].move_mms, out: LocTrip[] = [];
  let trip: { start: number; mark: LocMark; mm: number; gaps: number; idle: number; still: boolean } | null = null;
  let prev: LocFix | null = null, anchor: LocPlace | null = null, first: { t: number; mm: number; top: number } | null = null, run = 0;
  const close = (t: { start: number; mark: LocMark }, open: boolean): void => {
    const m = t.mark;
    out.push({ start: t.start, end: m.t, distance_m: locHalfUp(m.mm), duration_s: m.t - t.start, stopped_s: m.stopped, stops: m.stops, idle_s: m.idle, gaps: m.gaps, top_mms: m.top, open });
  };
  for (const x of kept) {
    if (x.state !== "ok") continue;
    const speed = speedOf(prev, x), moving = speed >= move;
    const step = moving && anchor ? locDistanceMm(anchor, at(x)) : 0;
    if (trip && x.t - trip.mark.t >= r.end_still_s && (!moving || trip.still)) { close(trip, false); trip = null; first = null; run = 0; }
    if (!trip) {
      if (moving) {
        run++;
        first = run === 1 || !first ? { t: x.t, mm: 0, top: speed } : { t: first.t, mm: first.mm + step, top: Math.max(first.top, speed) };
        if (run >= r.start_fixes) trip = { start: first.t, mark: { t: x.t, mm: first.mm, stopped: 0, stops: 0, idle: 0, gaps: 0, top: first.top }, mm: first.mm, gaps: 0, idle: 0, still: false };
      } else { run = 0; first = null; }
    } else if (prev) {
      trip.mm += step;
      const gap = x.t - prev.t > r.gap_s;
      if (gap) trip.gaps++;
      if (x.engine_on && !moving && !gap) trip.idle += x.t - prev.t;
      if (moving) {
        const m = trip.mark, pause = trip.still ? prev.t - m.t : 0, stop = pause >= r.stop_s;
        trip.mark = { t: x.t, mm: trip.mm, stopped: m.stopped + (stop ? pause : 0), stops: m.stops + (stop ? 1 : 0), idle: trip.idle, gaps: trip.gaps, top: Math.max(m.top, speed) };
        trip.still = false;
      } else trip.still = true;
    }
    if (moving) anchor = at(x);
    prev = x;
  }
  if (trip) close(trip, true);
  return out;
}

/** Every time the engine ran while the unit stood still for at least a stop's length, inside a trip or after it. */
export function locIdling(kept: readonly LocKept[], kind: LocKind): { start: number; s: number }[] {
  const r = LOCATION.trips, move = LOC_KIND[kind].move_mms, out: { start: number; s: number }[] = [];
  let start: number | null = null, prev: LocFix | null = null;
  const end = (): void => { if (start !== null && prev && prev.t - start >= r.stop_s) out.push({ start, s: prev.t - start }); start = null; };
  for (const x of kept) {
    if (x.state !== "ok") continue;
    const on = !!x.engine_on && speedOf(prev, x) < move;
    if (!on || (prev !== null && x.t - prev.t > r.gap_s)) end();
    if (on && start === null) start = x.t;
    prev = x;
  }
  end();
  return out;
}

// ---- how often, battery and silence
export function locReportEvery(tier: keyof typeof LOCATION.report.moving_s, moving: boolean, battery: number | null = null, sos = false): number {
  const r = LOCATION.report, [low, veryLow] = LOCATION.battery.warn_percent;
  if (sos) return Math.min(...Object.values(r.moving_s));
  const s = moving ? r.moving_s[tier] : r.still_s;
  if (battery !== null && battery <= veryLow) return Math.max(s, r.very_low_battery_s);
  return battery !== null && battery <= low ? s * r.low_battery_times : s;
}

export function locBatterySays(before: number | null, now: number): "warn_20" | "warn_10" | "last_message" | null {
  const b = LOCATION.battery, was = before ?? 101;
  for (const [level, what] of [[b.last_message_percent, "last_message"], [b.warn_percent[1], "warn_10"], [b.warn_percent[0], "warn_20"]] as const) {
    if (now <= level) return level < was ? what : null;
  }
  return null;
}

export function locSilence(lastT: number, everyS: number, now: number, lastBattery: number | null = null): "reporting" | "battery" | "silent" {
  const b = LOCATION.battery;
  if (now - lastT < Math.max(b.silent_min_s, b.silent_times * everyS)) return "reporting";
  return lastBattery !== null && lastBattery <= b.last_message_percent ? "battery" : "silent";
}
