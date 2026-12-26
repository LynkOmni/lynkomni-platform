/** LynkGate's prices and codes (GATE UPDATE, master blueprint section 90): the port of core/gate.py on catalog/gate.v1.json. Shared
 *  cases in contract/vectors/gate.v1.json (python3 tools/gate_vectors.py after a change). Whole numbers only; every price is worked
 *  exactly and rounded once, half up. */
import { GATE_RULES } from "./gate.generated.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const G_DAY = 86_400;
const gtWhole = (...v: readonly unknown[]): boolean => v.every((x) => typeof x === "number" && Number.isSafeInteger(x) && x >= 0);
/** num / den rounded half up. */
export const gtHalfUp = (num: bigint, den: bigint): number => Number((2n * num + den) / (2n * den));

// ---- parking ---------------------------------------------------------------------------------------------------------------
export interface GtParking { free_s: number; steps: readonly { up_to_s: number; price: number }[]; block_s: number; block: number; day_max: number }
/** Why a parking price cannot be used, or null: steps grow in time and never get cheaper. */
export function gtParkingProblem(t: GtParking): "price" | "steps" | "day_max" | null {
  if (!gtWhole(t.free_s, t.block_s, t.block, t.day_max) || t.block_s <= 0 || !t.steps.length) return "price";
  let s0 = 0, p0 = 0;
  for (const s of t.steps) { if (!gtWhole(s.up_to_s, s.price) || s.up_to_s <= s0 || s.price < p0) return "steps"; s0 = s.up_to_s; p0 = s.price; }
  return s0 > G_DAY || t.day_max < p0 ? "day_max" : null;
}
function gtPart(t: GtParking, s: number): number {
  if (s <= 0) return 0;
  for (const x of t.steps) if (s <= x.up_to_s) return Math.min(x.price, t.day_max);
  const last = t.steps[t.steps.length - 1]!;
  return Math.min(last.price + Math.ceil((s - last.up_to_s) / t.block_s) * t.block, t.day_max);
}
/** What a stay costs. Free when the driver leaves within the free minutes; a shop's minutes come off the end. */
export function gtParkingPrice(t: GtParking, came: number, left: number, given = 0): number {
  if (!gtWhole(came, left, given) || left < came) throw new Error("times");
  const stay = left - came; if (stay <= t.free_s) return 0;
  const pay = Math.max(0, stay - given);
  return Math.floor(pay / G_DAY) * t.day_max + gtPart(t, pay % G_DAY);
}

// ---- tolls -----------------------------------------------------------------------------------------------------------------
export interface GtHours { days: readonly number[]; from_min: number; to_min: number }
export interface GtToll { classes: Readonly<Record<string, number>>; per_km?: Readonly<Record<string, number>>; weight?: readonly { up_to_g: number | null; price: number }[]; times?: readonly (GtHours & { bp: number })[]; space?: readonly { used_bp: number | null; bp: number }[]; emission?: Readonly<Record<string, number>>; trailer_bp?: number; max?: number | null; offset_s?: number }
export interface GtPassage { cls: string; t: number; metres?: number; grams?: number; used_bp?: number; emission?: string; discount_bp?: number; exempt?: boolean; trailer?: boolean }
export interface GtPrice { price: number; base: number; factors: [string, number][]; exempt: boolean }
/** The local weekday (Monday is 0) and the minute of the day. */
export function gtLocal(t: number, offset: number): [number, number] { const x = t + offset; return [((Math.floor(x / G_DAY) + 3) % 7 + 7) % 7, Math.floor((((x % G_DAY) + G_DAY) % G_DAY) / 60)]; }
/** Is this moment inside the hours? Hours that end before they start run past midnight and belong to the day they started. */
export function gtInHours(h: GtHours, t: number, offset: number): boolean {
  const [d, m] = gtLocal(t, offset);
  if (h.from_min < h.to_min) return h.days.includes(d) && h.from_min <= m && m < h.to_min;
  return (h.days.includes(d) && m >= h.from_min) || (h.days.includes((d + 6) % 7) && m < h.to_min);
}
export function gtTollPrice(t: GtToll, x: GtPassage): GtPrice {
  if (x.exempt) return { price: 0, base: 0, factors: [], exempt: true };
  const flat = Object.hasOwn(t.classes, x.cls) ? t.classes[x.cls]! : null; if (flat === null) throw new Error("class");
  if (!gtWhole(x.t, x.metres ?? 0, x.grams ?? 0, x.used_bp ?? 0, x.discount_bp ?? 0) || (x.discount_bp ?? 0) > 10_000) throw new Error("not_whole");
  let num = BigInt(flat) * 1000n + BigInt(t.per_km?.[x.cls] ?? 0) * BigInt(x.metres ?? 0);
  if (t.weight?.length) num += BigInt((t.weight.find((b) => b.up_to_g === null || (x.grams ?? 0) <= b.up_to_g) ?? t.weight[t.weight.length - 1]!).price) * 1000n;
  const base = gtHalfUp(num, 1000n), factors: [string, number][] = [];
  if (x.trailer && t.trailer_bp !== undefined) factors.push(["trailer", t.trailer_bp]);
  const time = t.times?.find((h) => gtInHours(h, x.t, t.offset_s ?? 0)); if (time) factors.push(["time", time.bp]);
  if (t.space?.length) factors.push(["space", (t.space.find((b) => b.used_bp === null || (x.used_bp ?? 0) <= b.used_bp) ?? t.space[t.space.length - 1]!).bp]);
  if (t.emission) factors.push(["emission", t.emission[x.emission ?? "unknown"] ?? t.emission["unknown"]!]);
  if (x.discount_bp) factors.push(["discount", 10_000 - x.discount_bp]);
  let den = 1000n; for (const [, bp] of factors) { num *= BigInt(bp); den *= 10_000n; }
  const price = gtHalfUp(num, den);
  return { price: t.max === undefined || t.max === null ? price : Math.min(price, t.max), base, factors, exempt: false };
}
export interface GtAxles { axles: number; height_mm: number; length_mm: number; trailer_axles?: number }
export interface GtSort { cls: string | null; trailer: boolean; why: (typeof GATE_RULES.sorting.whys)[number] | null }
/** The kind of vehicle from the lane's camera (null: there is none) and its own sensor, or why a person has to say. */
export function gtSort(camera: { cls: string; sure: number } | null, sensor: GtAxles | null): GtSort {
  const r = GATE_RULES.sorting, truck = (c: string | null): boolean => !!c?.startsWith("truck_"), cam = camera && camera.sure >= r.sure ? camera.cls : null, out = (cls: string | null, trailer = false, why: GtSort["why"] = null): GtSort => ({ cls, trailer, why });
  if (!sensor || !gtWhole(sensor.axles, sensor.height_mm, sensor.length_mm, sensor.trailer_axles ?? 0) || sensor.axles - (sensor.trailer_axles ?? 0) < 1) return cam ? out(cam) : out(null, false, "class_unsure");
  if (sensor.height_mm >= r.heavy_mm) {
    if (cam && cam !== "bus" && !truck(cam)) return out(null, false, "class_differs");
    if (cam === "bus") return sensor.axles <= 3 ? out("bus") : out(null, false, "class_differs");
    return cam || !camera || sensor.axles > 3 ? out(`truck_${Math.min(Math.max(sensor.axles, 2), r.axles_max)}`) : out(null, false, "class_unsure");
  }
  if (cam === "bus" || truck(cam)) return out(null, false, "class_differs");
  return out(cam ?? (sensor.length_mm < r.motorbike_mm ? "motorbike" : sensor.length_mm <= r.car_mm ? "car" : "van"), (sensor.trailer_axles ?? 0) > 0);
}
/** Is a zone's charge due for this entry? Once a local day, only within its hours. */
export function gtZoneDue(hours: readonly GtHours[], seen: readonly number[], t: number, offset: number): boolean {
  if (!hours.some((h) => gtInHours(h, t, offset))) return false;
  const day = Math.floor((t + offset) / G_DAY); return seen.every((s) => Math.floor((s + offset) / G_DAY) !== day);
}
/** Shares that add up to the total exactly: each is cut down, what is left goes one by one to the largest remainders. */
export function gtSplit(total: number, bp: readonly number[]): number[] {
  if (!gtWhole(total, ...bp) || bp.reduce((a, b) => a + b, 0) !== 10_000) throw new Error("shares");
  const exact = bp.map((b) => BigInt(total) * BigInt(b)), cut = exact.map((e) => Number(e / 10_000n)), rem = exact.map((e) => Number(e % 10_000n));
  const order = cut.map((_, i) => i).sort((a, b) => rem[b]! - rem[a]! || a - b);
  for (const i of order.slice(0, total - cut.reduce((a, b) => a + b, 0))) cut[i]!++;
  return cut;
}

// ---- plates and passes -------------------------------------------------------------------------------------------------------
function gtHmac(key: string, msg: string): string {
  let k = shaUtf8(key); if (k.length > 64) k = sha256(k);
  const m = shaUtf8(msg), a = new Uint8Array(64 + m.length), b = new Uint8Array(96);
  for (let i = 0; i < 64; i++) { a[i] = (k[i] ?? 0) ^ 0x36; b[i] = (k[i] ?? 0) ^ 0x5c; }
  a.set(m, 64); b.set(sha256(a), 64); return shaHex(sha256(b));
}
/** ab-123 cd, AB 123CD and full-width letters are one plate: letters and digits only, capitals. */
export const gtPlateNorm = (s: string): string => s.normalize("NFKC").toUpperCase().replace(/[^\p{L}\p{N}\p{Mn}\p{Mc}]/gu, "");
/** One-way: made with the site's own key, so a list can be compared but never read back as plates. */
export function gtPlateCode(key: string, s: string): string | null { const p = gtPlateNorm(s); return p ? gtHmac(key, `plate|${p}`) : null; }
/** The codes of the plates a camera could have meant (0 and O, 1 and I, and the rest). */
export function gtPlateNear(key: string, s: string): string[] {
  const pairs = new Map<string, string>(); for (const c of GATE_RULES.plate.confused) { pairs.set(c[0]!, c[1]!); pairs.set(c[1]!, c[0]!); }
  const p = gtPlateNorm(s), seen = new Set([p]); let level = [p];
  for (let n = 0; n < GATE_RULES.plate.swaps_max; n++) {
    const next: string[] = [];
    for (const w of level) { const L = [...w]; L.forEach((ch, i) => { const o = pairs.get(ch); if (!o) return; const v = [...L.slice(0, i), o, ...L.slice(i + 1)].join(""); if (!seen.has(v)) { seen.add(v); next.push(v); } }); }
    level = next;
  }
  seen.delete(p); return [...seen].map((v) => gtHmac(key, `plate|${v}`)).sort();
}
export function gtPassToken(key: string, id: string, from: number, until: number): string {
  const body = `${GATE_RULES.pass.token}.${id}.${from}.${until}`; return `${body}.${gtHmac(key, `pass|${body}`).slice(0, 32)}`;
}
/** The pass in a QR, or null when it was changed or belongs to another site. Works without the internet. */
export function gtPassRead(key: string, token: string): { id: string; from: number; until: number } | null {
  const p = token.split("."); if (p.length !== 5 || p[0] !== GATE_RULES.pass.token || !/^[0-9]+$/.test(p[2]!) || !/^[0-9]+$/.test(p[3]!)) return null;
  const want = gtHmac(key, `pass|${p.slice(0, 4).join(".")}`).slice(0, 32); if (want.length !== p[4]!.length) return null;
  let d = 0; for (let i = 0; i < want.length; i++) d |= want.charCodeAt(i) ^ p[4]!.charCodeAt(i);
  return d ? null : { id: p[1]!, from: Number(p[2]), until: Number(p[3]) };
}
/** A pass as eight digits, for a visitor or a host with a basic phone. Only the site's own list of passes tells whose it is. */
export const gtPassShort = (key: string, id: string, from: number, until: number): string => String(parseInt(gtHmac(key, `short|${id}|${from}|${until}`).slice(0, 12), 16) % 100_000_000).padStart(8, "0");
/** Could one tag be at both gates in this time? */
export const gtTooFast = (metres: number, seconds: number): boolean => metres > 0 && metres * 3600 > GATE_RULES.clone.max_kmh * 1000 * Math.max(seconds, 0);
