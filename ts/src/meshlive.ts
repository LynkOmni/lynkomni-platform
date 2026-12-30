/** One device in LynkMesh (section 14, lane M4; rules in catalog/mesh.v1.json through mesh.ts). It shares records with devices of the
 *  same business and place, carries sealed packets for others to the cloud, and brings the cloud's signed answers back. Keys and
 *  signatures are a door handed in (MeKeys): the phone apps and the device core give the real ones, a page gives a labelled sample.
 *  Nothing here can mark anything accepted by itself: only an answer the cloud signed does that. */
import { MESH } from "./mesh.generated.js";
import { meFits, meGuard, meLive, meMakeRoom, meMissing, meNear, mePassOk, mePassOn, mePieces, meRecordOk, meUploadOk, meView, meOrder } from "./mesh.js";
import type { MeArea, MeKind, MePacket, MePass, MeRecord, MeRecordKind, MeRow, MeValue, MeWay } from "./mesh.js";

export interface MeSigned { text: string; sig: string }
export interface MeKeys {
  /** Whether the cloud signed exactly this text. */
  signed(s: MeSigned): boolean;
  /** Seals for an area of one key set, or for the cloud ("cloud"), which nobody here can open. */
  seal(to: string, set: number, text: string): string;
  open(to: string, set: number, sealed: string): string | null;
  /** Takes the new keys from the box the cloud sealed for this device; false when there is none for it. */
  learn(box: string): boolean;
  print(text: string): string;
}
export interface MeShare { dev: string; n: number; area: MeArea; set: number; sealed: string }
export interface MeCarried extends MePacket { own: boolean; from: string; body: string; tokens: number }
/** The cloud's word that the devices of a place have new keys. Each device that stays finds its new pass and keys in its own box. */
export interface MeNotice { business: string; place: string; key_set: number; made: number; boxes: Record<string, string>; passes: Record<string, MeSigned> }
/** A file the devices of a place share: cut in pieces, each sealed for one area and checked by its own fingerprint. */
export interface MeSharedFile { id: string; name: string; area: MeArea; set: number; size: number; by: string; at: number; prints: string[] }
export interface MeFileGive { meta: MeSharedFile; pieces: [number, string][] }
export interface MeSeen { id: string; name: string; way: MeWay }
export interface MeGive { shares: readonly MeShare[]; packets: readonly MeCarried[]; files?: readonly MeFileGive[]; sees?: readonly MeSeen[] }
export interface MeAnswer { id: string; ok: boolean; at: number }
export interface MeHeard { id: string; name: string; way: MeWay; at: number; same: boolean }
export interface MeResult { ok: boolean; why?: string; records: number; packets: number; bytes: number }
type MePassText = MePass & { dev: string };

const meRead = <T>(text: string): T | null => { try { return JSON.parse(text) as T; } catch { return null; } };
/** A card number typed into a shared note never leaves the device. */
const meCard = (v: MeValue): boolean => (String(v).match(/(?:\d[ -]?){13,19}/g) ?? []).some((x) => { const d = x.replace(/\D/g, ""); let s = 0; for (let i = 0; i < d.length; i++) { let n = Number(d[d.length - 1 - i]); if (i % 2) { n *= 2; if (n > 9) n -= 9; } s += n; } return s % 10 === 0; });

export class LiveMesh {
  readonly recs = new Map<string, MeShare>(); have: Record<string, number> = {}; readonly held = new Map<string, MeCarried>(); readonly answers = new Map<string, MeAnswer & { signed: MeSigned }>();
  notice: MeSigned | null = null; keySet: number; out = false; heard = new Map<string, MeHeard>(); private at = 0; private n = 0;
  /** Ways the owner switched off on this device. */
  readonly wayOff = new Set<MeWay>(); readonly files = new Map<string, { meta: MeSharedFile; got: MeFile }>(); private dropped = new Set<string>(); private sees = new Map<string, readonly MeSeen[]>();
  private sent = new Map<string, number[]>(); private wrong = new Map<string, number>(); private left = new Map<string, number>(); private day = ""; mobileUsed = 0; private steps = new Map<string, { n: number; at: number }>();
  /** Whether this device reaches the internet now: a packet on its last copy still goes to one that does. */
  online = false; battery = 100; charging = false; carry = true; readonly own = new Set<string>(); told: { what: "left_out" | "removed"; id: string }[] = [];
  constructor(readonly o: { id: string; name: string; business: string; place: string; ways: readonly MeWay[] }, public pass: MeSigned, private k: MeKeys, private now: () => number) { this.keySet = this.passText(pass)?.key_set ?? 0; }

  private passText(p: MeSigned): MePassText | null { return this.k.signed(p) ? meRead<MePassText>(p.text) : null; }
  /** Why this pass is not good here now, or null. */
  passBad(p: MeSigned, id: string): string | null { const t = this.passText(p); return !t || t.dev !== id ? "not_signed" : mePassOk(t, this.o.business, this.o.place, this.keySet, this.now()); }
  areas(): MeArea[] { const t = this.passText(this.pass); return t && !this.out && !this.passBad(this.pass, this.o.id) ? ([...t.areas] as MeArea[]) : []; }

  // ---- records the place shares ----
  write(kind: MeRecordKind, key: string, value: MeValue): { ok: boolean; why?: string } {
    const bad = meRecordOk({ kind, value }); if (bad) return { ok: false, why: bad }; const area = MESH.records[kind].area; if (!this.areas().includes(area)) return { ok: false, why: this.out ? "removed" : "area" };
    if (!key.trim() || String(value).length > 500) return { ok: false, why: "size" }; if (meCard(value) || meCard(key)) return { ok: false, why: "card" };
    const n = (this.have[this.o.id] ?? 0) + 1, r: MeRecord = { dev: this.o.id, n, at: ++this.at, kind, key, value, seen: { ...this.have } };
    this.keep({ dev: this.o.id, n, area, set: this.keySet, sealed: this.k.seal(area, this.keySet, JSON.stringify(r)) }); return { ok: true };
  }
  private keep(s: MeShare): void { this.recs.set(`${s.dev}|${s.n}`, s); this.have[s.dev] = s.n; }
  private openOne(s: MeShare): MeRecord | null { const t = this.k.open(s.area, s.set, s.sealed), r = t === null ? null : meRead<MeRecord>(t); return r && r.dev === s.dev && r.n === s.n && !meRecordOk(r) && MESH.records[r.kind].area === s.area ? r : null; }
  /** What this device may see of what the place shares. */
  records(): MeRecord[] { const a = this.areas(); return [...this.recs.values()].filter((s) => a.includes(s.area)).map((s) => this.openOne(s)).filter((r): r is MeRecord => r !== null); }
  view(): MeRow[] { return meView(this.records()); }

  ways(): MeWay[] { return this.o.ways.filter((w) => !this.wayOff.has(w)); }
  /** Of two values written without knowing of each other, the one a person chose. Written after both, so every device stops asking. */
  settle(kind: MeRecordKind, key: string, value: MeValue): { ok: boolean; why?: string } { const r = this.view().find((x) => x.kind === kind && x.key === key); return !r?.check ? { ok: false, why: "nothing" } : r.value !== value && !r.check.includes(JSON.stringify(value)) ? { ok: false, why: "value" } : this.write(kind, key, value); }

  // ---- files of the place ----
  /** Shares a file with the devices that may see one area. It goes over Wi-Fi only, never Bluetooth, and never to the cloud from here. */
  shareFile(id: string, name: string, area: MeArea, body: string): { ok: boolean; why?: string } {
    const a = this.areas(); if (!a.includes(area)) return { ok: false, why: this.out ? "removed" : "area" }; if (!name.trim() || name.length > 120 || meCard(name)) return { ok: false, why: "name" }; if (!body.length || mePieces(body.length) === null) return { ok: false, why: "size" };
    const cut = Array.from({ length: mePieces(body.length)! }, (_, i) => this.k.seal(area, this.keySet, body.slice(i * MESH.file.piece, (i + 1) * MESH.file.piece))), prints = cut.map((x) => this.k.print(x));
    const got = new MeFile(body.length, prints, (x) => this.k.print(x)); cut.forEach((x, i) => got.take(i, x)); this.files.set(id, { meta: { id, name: name.trim(), area, set: this.keySet, size: body.length, by: this.o.name, at: this.now(), prints }, got }); return { ok: true };
  }
  /** The files this device may see, newest first, with how much of each is here. */
  fileList(): { id: string; name: string; by: string; at: number; size: number; area: MeArea; percent: number }[] { const a = this.areas(); return [...this.files.values()].filter((f) => a.includes(f.meta.area)).map(({ meta: m, got }) => ({ id: m.id, name: m.name, by: m.by, at: m.at, size: m.size, area: m.area, percent: Math.floor((got.got.size * 100) / m.prints.length) })).sort((x, y) => y.at - x.at || (x.id < y.id ? -1 : 1)); }
  /** The whole file, or null while a piece is missing or this device may not see it. */
  openFile(id: string): string | null { const f = this.files.get(id); if (!f || f.got.whole() === null || !this.areas().includes(f.meta.area)) return null; const l = f.got.held().map((i) => this.k.open(f.meta.area, f.meta.set, f.got.got.get(i)!)); return l.includes(null) ? null : l.join(""); }
  /** Takes a file off this device. The others keep their copy, and it does not come back by itself. */
  dropFile(id: string): void { this.files.delete(id); this.dropped.add(id); }
  private takeFiles(l: readonly MeFileGive[], areas: readonly MeArea[]): number {
    let bad = 0; for (const g of l) {
      const m = g.meta; if (this.dropped.has(m.id) || !areas.includes(m.area)) continue; let f = this.files.get(m.id);
      if (!f) { if (mePieces(m.size) !== m.prints.length || !m.name.trim() || m.name.length > 120) { bad++; continue; } f = { meta: { ...m, prints: [...m.prints] }, got: new MeFile(m.size, m.prints, (x) => this.k.print(x)) }; this.files.set(m.id, f); }
      for (const [i, x] of g.pieces) if (!f.got.take(i, x)) { bad++; break; }
    } return bad;
  }

  // ---- packets for the cloud ----
  /** Seals the device's own records for the cloud. It stays queued here until somebody takes it, then sent, and accepted only on the cloud's answer. */
  batch(id: string, text: string, kind: Extract<MeKind, "batch" | "sos" | "alert"> = "batch"): void {
    const body = this.k.seal("cloud", 0, text); this.own.add(id); this.held.set(id, { id, kind, made: this.now(), hops: 0, size: body.length, business: this.o.business, wire: MESH.wire, own: true, from: this.o.id, body, tokens: MESH.packet.copies });
  }
  /** The word a screen shows for one of this device's own batches. */
  state(id: string): "queued" | "sent" | "accepted" | "failed" | null { const a = this.answers.get(id); if (a) return a.ok ? "accepted" : "failed"; const p = this.held.get(id); return p && this.own.has(id) ? (p.tokens < MESH.packet.copies || this.given.has(id) ? "sent" : "queued") : null; }
  private given = new Set<string>();
  private usedByOthers(): number { let n = 0; for (const p of this.held.values()) if (!p.own) n += p.size; return n; }
  private takeAnswer(s: MeSigned): boolean { if (!this.k.signed(s)) return false; const a = meRead<MeAnswer>(s.text); if (!a || typeof a.ok !== "boolean") return false; if (!this.answers.has(a.id)) { this.answers.set(a.id, { ...a, signed: s }); this.held.delete(a.id); } return true; }
  private takeNotice(s: MeSigned): boolean {
    if (!this.k.signed(s)) return false; const x = meRead<MeNotice>(s.text); if (!x) return false; if (x.business !== this.o.business || x.place !== this.o.place || x.key_set <= this.keySet) return true;
    this.notice = s; this.keySet = x.key_set; const p = x.passes[this.o.id]; if (p && this.k.learn(x.boxes[this.o.id] ?? "") && !this.passBad(p, this.o.id)) this.pass = p; else { this.out = true; this.told.push({ what: "removed", id: this.o.id }); } return true;
  }
  /** News of new keys comes before anything else in a meeting. */
  hear(s: MeSigned | null, from: string): void { if (s && !this.takeNotice(s)) this.bad(from); }
  /** Old packets of others go; the device's own stay until the cloud answers, however long that takes. */
  tidy(): void { const t = this.now(); for (const [id, p] of this.held) if (!p.own && t - p.made >= meLive(p.kind)) this.held.delete(id); for (const [id, f] of this.files) if (t - f.meta.at >= MESH.packet.live_s) this.files.delete(id); for (const [id, a] of this.answers) if (!this.own.has(id) && t - a.at >= MESH.packet.live_s) this.answers.delete(id); }

  // ---- meeting another device ----
  private bad(from: string): void { const n = (this.wrong.get(from) ?? 0) + 1; this.wrong.set(from, n); if (meGuard(0, n, null, this.now()) === "leave_out") { this.left.set(from, this.now()); this.wrong.set(from, 0); this.told.push({ what: "left_out", id: from }); } }
  private may(from: string): string { const t = this.now(), last = (this.sent.get(from) ?? []).filter((x) => t - x < 60); this.sent.set(from, last); return meGuard(last.length, this.wrong.get(from) ?? 0, this.left.get(from) ?? null, t); }
  /** How many steps away the internet is, from what neighbours said in the last minutes: 0 for a device that has it, null when nobody near knows a way. */
  toInternet(): number | null { if (this.online) return 0; const t = this.now(), l = [...this.steps.values()].filter((x) => t - x.at < MESH.near.gone_s).map((x) => x.n + 1).filter((n) => n <= MESH.packet.hops); return l.length ? Math.min(...l) : null; }
  /** Everything a neighbour is told first. Nobody's name but the device's own, and never a place. */
  hello(way: MeWay): { id: string; name: string; way: MeWay; business: string; place: string; pass: MeSigned; have: Record<string, number>; had: string[]; answers: MeSigned[]; notice: MeSigned | null; online: boolean; to_internet: number | null; files: Record<string, number[]>; no_files: string[] } {
    return { id: this.o.id, name: this.o.name, way, business: this.o.business, place: this.o.place, pass: this.pass, have: { ...this.have }, had: [...this.held.keys()], answers: [...this.answers.values()].map((a) => a.signed), notice: this.notice, online: this.online, to_internet: this.toInternet(), files: Object.fromEntries([...this.files].map(([id, f]) => [id, f.got.held()])), no_files: [...this.dropped] };
  }
  /** What this device gives to a neighbour now, within the bytes there is time for. */
  offer(h: ReturnType<LiveMesh["hello"]>, budget: number): { shares: MeShare[]; packets: MeCarried[]; files?: MeFileGive[]; sees?: MeSeen[] } {
    const same = h.business === this.o.business && h.place === this.o.place && !this.out && !this.passBad(h.pass, h.id), shares: MeShare[] = [], had = new Set(h.had), here = this.toInternet(), nearer = h.to_internet !== null && (here === null || h.to_internet < here);
    const ask = [...this.held.values()].filter((p) => !had.has(p.id) && p.from !== h.id && (p.kind === "sos" || p.tokens > 1 || h.online || nearer)), urgent = ask.filter((p) => MESH.first[p.kind] < MESH.first.record), later = ask.filter((p) => !urgent.includes(p));
    const picked = new Set(meFits(urgent, h.way, budget)); for (const p of urgent) if (picked.has(p.id)) budget -= p.size;
    if (same) for (const [dev, from, to] of meMissing(h.have, this.have)) for (let n = from; n <= to; n++) { const s = this.recs.get(`${dev}|${n}`); if (!s || s.sealed.length > budget) break; shares.push(s); budget -= s.sealed.length; }
    for (const id of meFits(later, h.way, budget)) picked.add(id);
    const packets = meOrder(ask.filter((p) => picked.has(p.id))).map((p) => ({ ...p, own: false, from: this.o.id, hops: p.hops + 1, tokens: p.kind === "sos" ? p.tokens : Math.max(1, Math.floor(p.tokens / 2)) })); if (!same) return { shares, packets };
    for (const p of later) if (picked.has(p.id)) budget -= p.size; const files: MeFileGive[] = [], may = this.passText(h.pass)?.areas ?? [];   // files go last, and only to a device that may see their area
    if (MESH.ways.find((w) => w.id === h.way)?.files) for (const f of this.files.values()) { if (!may.includes(f.meta.area) || h.no_files.includes(f.meta.id)) continue; const has = new Set(h.files[f.meta.id] ?? []), pieces: [number, string][] = []; for (const i of f.got.held()) { const x = f.got.got.get(i)!; if (has.has(i) || x.length > budget) continue; pieces.push([i, x]); budget -= x.length; } if (pieces.length) files.push({ meta: f.meta, pieces }); }
    return { shares, packets, files, sees: this.nearNow().filter((x) => x.id !== h.id) };
  }
  /** Takes what a neighbour gives. Answers which packets it took, so the giver counts exactly those. */
  take(h: ReturnType<LiveMesh["hello"]>, g: MeGive): { ok: boolean; why?: string; took: string[]; records: number } {
    const t = this.now(), w = this.may(h.id), out = { ok: true, took: [] as string[], records: 0 }; if (w !== "ok") return { ...out, ok: false, why: w };
    this.sent.get(h.id)!.push(...Array<number>(Math.max(1, g.packets.length)).fill(t)); let bad = 0; if (h.notice && h.notice.sig !== this.notice?.sig && this.k.signed(h.notice)) this.takeNotice(h.notice); for (const a of h.answers) if (!this.takeAnswer(a)) bad++;
    const same = h.business === this.o.business && h.place === this.o.place && !this.out && !this.passBad(h.pass, h.id); this.heard.set(h.id, { id: h.id, name: h.name, way: h.way, at: t, same }); if (h.to_internet === null) this.steps.delete(h.id); else this.steps.set(h.id, { n: h.to_internet, at: t });
    if (same) for (const s of g.shares) { if (s.n !== (this.have[s.dev] ?? 0) + 1) continue; if (this.areas().includes(s.area) && !this.openOne(s)) { bad++; break; } this.keep(s); out.records++; const r = this.areas().includes(s.area) ? this.openOne(s) : null; if (r && r.at > this.at) this.at = r.at; }
    if (same) { bad += this.takeFiles(g.files ?? [], this.areas()); this.sees.set(h.id, g.sees ?? []); }
    for (const p of g.packets) {
      if (p.size !== p.body.length || !(p.kind in MESH.first)) { bad++; continue; } if (this.answers.has(p.id)) continue;
      let why = mePassOn(p, { business: this.o.business, carry: this.carry, battery: this.battery, charging: this.charging, used: this.usedByOthers(), held: this.held }, t);
      if (why === "full") { const drop = meMakeRoom([...this.held.values()].filter((x) => !x.own), p.size); if (drop && MESH.first[p.kind] < Math.min(...drop.map((id) => MESH.first[this.held.get(id)!.kind]))) { for (const id of drop) this.held.delete(id); why = null; } }
      if (why === null) { this.held.set(p.id, { ...p, own: false }); out.took.push(p.id); }
    }
    for (let i = 0; i < bad; i++) this.bad(h.id); return out;
  }
  /** The giver counts what was really taken. */
  gave(took: readonly string[]): void { for (const id of took) { const p = this.held.get(id); if (!p) continue; this.given.add(id); if (p.kind !== "sos") p.tokens = Math.max(1, p.tokens - Math.floor(p.tokens / 2)); } }

  // ---- the cloud ----
  /** With internet of its own: hands packets over, most urgent first, and takes the signed answers. */
  upload(net: "wifi" | "mobile" | "none", cloud: (p: MeCarried) => MeSigned | null): number {
    const d = new Date(this.now() * 1000).toISOString().slice(0, 10); if (d !== this.day) { this.day = d; this.mobileUsed = 0; } let n = 0;
    for (const p of meOrder([...this.held.values()])) { if (!meUploadOk(net, p.size, p.own || p.kind === "sos", this.mobileUsed)) continue; const a = cloud(p); if (net === "mobile" && !p.own) this.mobileUsed += p.size; if (p.own) this.given.add(p.id); if (a && this.takeAnswer(a)) n++; else if (!a && !p.own) this.held.delete(p.id);   // a copy the cloud cannot read helps nobody; the device that made it still has the good one
    } return n;
  }
  /** The list of nearby devices, by the name the owner gave each. */
  near(): { name: string; way: MeWay; word: "here" | "quiet" | "gone"; same: boolean }[] { const t = this.now(); return [...this.heard.values()].filter((x) => meNear(x.at, t) !== "gone").sort((a, b) => (a.name < b.name ? -1 : 1)).map((x) => ({ name: x.name, way: x.way, word: meNear(x.at, t), same: x.same })); }
  private nearNow(): MeSeen[] { const t = this.now(); return [...this.heard.values()].filter((x) => x.same && meNear(x.at, t) !== "gone").map((x) => ({ id: x.id, name: x.name, way: x.way })); }
  /** Who is joined to whom, as far as this device and its own place's devices say. A neighbour's device is one line to us, nothing more. */
  picture(): { nodes: { id: string; name: string; me: boolean; same: boolean }[]; lines: { a: string; b: string; way: MeWay }[] } {
    const t = this.now(), near = [...this.heard.values()].filter((x) => meNear(x.at, t) !== "gone"), nodes = new Map([[this.o.id, { id: this.o.id, name: this.o.name, me: true, same: true }]]), lines = new Map<string, { a: string; b: string; way: MeWay }>();
    const line = (a: string, b: string, way: MeWay): void => { const k = a < b ? `${a}|${b}` : `${b}|${a}`; if (!lines.has(k)) lines.set(k, a < b ? { a, b, way } : { a: b, b: a, way }); };
    for (const x of near) { nodes.set(x.id, { id: x.id, name: x.name, me: false, same: x.same }); line(this.o.id, x.id, x.way); }
    for (const x of near) if (x.same) for (const y of this.sees.get(x.id) ?? []) { if (!nodes.has(y.id)) nodes.set(y.id, { id: y.id, name: y.name, me: false, same: true }); line(x.id, y.id, y.way); }
    return { nodes: [...nodes.values()].sort((a, b) => Number(b.me) - Number(a.me) || (a.name < b.name ? -1 : 1)), lines: [...lines.values()].sort((a, b) => (`${a.a}|${a.b}` < `${b.a}|${b.b}` ? -1 : 1)) };
  }
  /** What is still waiting, for the owner's health view. */
  health(): { waiting: number; oldest_s: number; carried: number; carried_bytes: number } { const t = this.now(), mine = [...this.held.values()].filter((p) => this.own.has(p.id)); return { waiting: mine.length, oldest_s: mine.length ? t - Math.min(...mine.map((p) => p.made)) : 0, carried: this.held.size - mine.length, carried_bytes: this.usedByOthers() }; }
}

/** Two devices in reach of each other for a moment: each says hello, then gives what the other lacks. */
export function meMeet(a: LiveMesh, b: LiveMesh, way: MeWay, budget = 1_048_576): { a: MeResult; b: MeResult } {
  if (!a.ways().includes(way) || !b.ways().includes(way)) { const no = { ok: false, why: "way", records: 0, packets: 0, bytes: 0 }; return { a: no, b: no }; }
  a.hear(b.notice, b.o.id); b.hear(a.notice, a.o.id);
  const one = (from: LiveMesh, to: LiveMesh): MeResult => { const h = from.hello(way), g = from.offer(to.hello(way), budget), r = to.take(h, g); from.gave(r.took); return { ok: r.ok, ...(r.why ? { why: r.why } : {}), records: r.records, packets: r.took.length, bytes: g.shares.reduce((n, s) => n + s.sealed.length, 0) + g.packets.filter((p) => r.took.includes(p.id)).reduce((n, p) => n + p.size, 0) }; };
  const x = one(a, b), y = one(b, a); return { a: y, b: x };
}

/** A file on its way between devices, in pieces that are each checked. */
export class MeFile {
  readonly got = new Map<number, string>();
  constructor(readonly size: number, readonly prints: readonly string[], private print: (piece: string) => string) { if (mePieces(size) !== prints.length) throw new Error("size"); }
  take(i: number, piece: string): boolean { if (i < 0 || i >= this.prints.length || this.print(piece) !== this.prints[i]) return false; this.got.set(i, piece); return true; }
  held(): number[] { return [...this.got.keys()].sort((a, b) => a - b); }
  whole(): string | null { return this.got.size === this.prints.length ? this.held().map((i) => this.got.get(i)!).join("") : null; }
}
