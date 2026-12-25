/** How a phone or tracker gets its record to the cloud when there is no network (blueprint section 49; rules in
 *  catalog/location-sending.v1.json). The port of core/location_send.py; contract/vectors/location-sending.v1.json proves they agree to
 *  the byte. LsOutbox is the queue on the device: everything is kept first, uploaded in order, and let go only when the cloud has
 *  settled it. Sealing is done by the device's offline core. */
import { LOCATION_SENDING as LS } from "./locsend.generated.js";
import { sha256, shaUtf8 } from "./sha256.js";

export type LsWay = (typeof LS.ways)[number]["id"];
export type LsKind = (typeof LS.kinds)[number];
export interface LsRecord { seq: number; t: number; lat?: number | null; lon?: number | null; acc_m?: number; speed_mms?: number | null; kind?: LsKind; clock?: "satellite" | "device" }
export interface LsMessage { tag: Uint8Array; kind: LsKind; battery: number | null; points: LsRecord[] }
const NONE = 65_535;

const lsJoin = (...p: Uint8Array[]): Uint8Array => { const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of p) { o.set(x, i); i += x.length; } return o; };
export const lsTag = (device: string): Uint8Array => sha256(shaUtf8(`lynk-loc|${device}`)).slice(0, 8);
/** HMAC-SHA256, cut to the size of the check mark. */
export function lsCheck(key: Uint8Array, body: Uint8Array, size = 8): Uint8Array {
  const k = new Uint8Array(64); k.set(key.length > 64 ? sha256(key) : key);
  return sha256(lsJoin(k.map((b) => b ^ 0x5c), sha256(lsJoin(k.map((b) => b ^ 0x36), body)))).slice(0, size);
}

/** The ways to use now for this kind of message, among those within reach and allowed by the plan and the partner. */
export function lsWays(kind: string, within: readonly string[]): LsWay[] {
  if (!(LS.kinds as readonly string[]).includes(kind)) throw new Error("this never travels without a network");
  const can = LS.ways.filter((w) => within.includes(w.id) && (w.kinds as readonly string[]).includes(kind)).map((w) => w.id);
  return kind === "sos" ? can : can.slice(0, 1);
}

export function lsLetGo<T extends { kind?: LsKind }>(waiting: readonly T[], limit: number = LS.queue.waiting_max): { stay: T[]; gone: number } {
  let out = [...waiting], gone = 0;
  while (out.length > limit) {
    const half = Math.floor(out.length / 2), stay = out.filter((x, i) => i === 0 || i >= half || i % 2 === 0 || (x.kind ?? "position") !== "position");
    if (stay.length === out.length) break;                 // nothing but calls for help and alerts is left: they all stay
    gone += out.length - stay.length; out = stay;
  }
  return { stay: out, gone };
}
export const lsBatch = <T extends { seq: number }>(waiting: readonly T[]): T[] => [...waiting].sort((a, b) => a.seq - b.seq).slice(0, LS.queue.batch);
export function lsRightTime(t: number, clock: string | undefined, sent: number, got: number, way: string): number {
  const off = got - sent;
  return clock !== "satellite" && way === "network" && Math.abs(off) > LS.clock.device_off_s ? t + off : t;
}

/** The newest position first; an older one rides along when it fits. A message without a position still goes: an SOS never waits. */
export function lsPack(key: Uint8Array, device: string, kind: LsKind, points: readonly LsRecord[], battery: number | null = null): Uint8Array {
  const a = points[0], k = LS.kinds.indexOf(kind);
  if (!a || k < 0) throw new Error("nothing to send");
  const v = new DataView(new ArrayBuffer(45)); let i = 0;
  const place = (x: LsRecord): boolean => x.lat !== undefined && x.lat !== null;
  const put = (x: LsRecord): void => { v.setInt32(i, x.lat ?? 0); v.setInt32(i + 4, x.lon ?? 0); v.setUint16(i + 8, place(x) ? Math.min(NONE - 1, x.acc_m ?? 0) : NONE); v.setUint16(i + 10, x.speed_mms === undefined || x.speed_mms === null ? NONE : Math.min(NONE - 1, Math.floor(x.speed_mms / 100))); i += 12; };
  v.setUint8(i, 16 + k); v.setUint8(i + 1, battery ?? 255); i += 2;
  v.setUint32(i, a.seq); v.setUint32(i + 4, a.t); i += 8; put(a);
  for (const b of points.slice(1, LS.text.points)) {
    const n = a.seq - b.seq, s = a.t - b.t;
    if (place(b) && n > 0 && n < 256 && s >= 0 && s < 65_536) { v.setUint8(i, n); v.setUint16(i + 1, s); i += 3; put(b); }
  }
  const body = lsJoin(lsTag(device), new Uint8Array(v.buffer, 0, i));
  return lsJoin(body, lsCheck(key, body));
}
/** A wrong check mark, size or version is refused as a whole. */
export function lsUnpack(blob: Uint8Array, keyOf: (tag: Uint8Array) => Uint8Array | null): LsMessage {
  if (blob.length !== 38 && blob.length !== 53) throw new Error("not a location message");
  const body = blob.slice(0, -8), tag = body.slice(0, 8), key = keyOf(tag), mark = key && lsCheck(key, body);
  if (!mark || mark.reduce((d, b, i) => d | (b ^ blob[body.length + i]!), 0) !== 0) throw new Error("not from this device");
  const v = new DataView(body.buffer, body.byteOffset, body.length), head = v.getUint8(8), kind = LS.kinds[head & 15], battery = v.getUint8(9);
  if (head >> 4 !== 1 || !kind) throw new Error("unknown version");
  const get = (i: number, seq: number, t: number): LsRecord => { const acc = v.getUint16(i + 8), sp = v.getUint16(i + 10); return acc === NONE ? { seq, t } : { seq, t, lat: v.getInt32(i), lon: v.getInt32(i + 4), acc_m: acc, ...(sp === NONE ? {} : { speed_mms: sp * 100 }) }; };
  const seq = v.getUint32(10), t = v.getUint32(14), points = [get(18, seq, t)];
  if (body.length > 30) points.push(get(33, seq - v.getUint8(30), t - v.getUint16(31)));
  return { tag, kind, battery: battery === 255 ? null : battery, points };
}
const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
export function lsToText(sealed: Uint8Array): string {
  let out = ""; for (let i = 0; i < sealed.length; i += 3) { const [a, b, c] = [sealed[i]!, sealed[i + 1], sealed[i + 2]]; out += ABC[a >> 2]! + ABC[((a & 3) << 4) | ((b ?? 0) >> 4)]! + (b === undefined ? "" : ABC[((b & 15) << 2) | ((c ?? 0) >> 6)]!) + (c === undefined ? "" : ABC[c & 63]!); }
  if (LS.text.prefix.length + out.length > LS.text.max_chars) throw new Error("too long for one text message");
  return LS.text.prefix + out;
}

/** The queue on the device. `let_go` is shown to the person when it is above nothing. */
export class LsOutbox {
  waiting: LsRecord[] = [];
  let_go = 0;
  constructor(public next = 1, private limit: number = LS.queue.waiting_max) {}
  add(x: Omit<LsRecord, "seq">): LsRecord {
    const r = { ...x, seq: this.next++ }, o = lsLetGo([...this.waiting, r], this.limit);
    this.waiting = o.stay; this.let_go += o.gone;
    return r;
  }
  batch(): LsRecord[] { return lsBatch(this.waiting); }
  /** Only what the cloud settled leaves the device; a lost answer means the same records go again and count once. */
  settled(seqs: readonly number[]): void { const s = new Set(seqs); this.waiting = this.waiting.filter((x) => !s.has(x.seq)); }
  /** What fits one small message: the newest record, with an older position beside it. */
  small(kind: LsKind): LsRecord[] { const all = [...this.waiting].sort((a, b) => b.seq - a.seq), a = kind === "position" ? all.find((x) => typeof x.lat === "number") : all.find((x) => x.kind === kind) ?? all[0]; return a ? [a, ...all.filter((x) => x.seq < a.seq && typeof x.lat === "number").slice(0, 1)] : []; }
}
