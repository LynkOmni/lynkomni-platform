/** LynkTrace: what happens to the goods themselves (section 7B; TRACKING UPDATE 72.9; rules in catalog/shipping.v1.json care). Packing
 *  checked against the order, weights, labels, seals, goods that only move with two people (ballot papers, medicines, cash boxes),
 *  papers for a border, claims, and which boxes a recalled lot is in. On LynkTrace alone; it follows a box when it is split off or
 *  comes back. Whole numbers only: pieces of an item, grams, minor units. A code, a tariff number or a paper is only ever typed by the
 *  business, never guessed. The receiver sees none of it. */
import { SHIPPING } from "./shipping.generated.js";
import type { LiveTrace, TrHolder, TrMethod, TrRes, TrShipment } from "./tracelive.js";

const CARE = SHIPPING.care;
export type TkWhy = (typeof CARE.claims.whys)[number];
export type TkAnswer = (typeof CARE.claims.answers)[number];
export interface TkItem { code: string; name: string; qty: number; /** What one is worth, for papers and claims. */ each: number; origin: string; tariff: string }
export interface TkPacked { piece: number; code: string; lot: string; qty: number; by: string; t: number }
export interface TkPaper { leg: number; name: string; source: string; file: string | null; by: string | null; t: number | null }
export interface TkSealRead { hand: string; piece: number; put: string; read: string; differs: boolean }
export interface TkBox { shipment: string; items: TkItem[]; currency: string; packed: TkPacked[]; weighed: Map<number, number>; closed: { t: number; by: string; short: string | null } | null; seals: Map<number, string>; reads: TkSealRead[]; two: boolean; papers: TkPaper[]; without: { leg: number; why: string; by: string; t: number }[]; printed: { piece: number; t: number; by: string }[]; witnesses: { hand: string; who: string }[] }
export interface TkClaim { id: string; shipment: string; pieces: number[]; why: TkWhy; amount: number; currency: string; to: string; until: number; files: string[]; by: string; approved: string | null; state: (typeof CARE.claims.states)[number]; answer: { what: TkAnswer; amount: number; evidence: string; t: number } | null }
export interface TkHold { shipment: string; piece: number; code: string; lot: string; why: string; by: string; t: number; ended: { by: string; why: string; t: number } | null }
export interface TkReach { held: { shipment: string; piece: number; qty: number }[]; tell: { shipment: string; piece: number; qty: number }[]; back: { shipment: string; piece: number; qty: number }[]; qty: number }

const tkNo = (why: string): TrRes => ({ ok: false, why });
const tkCount = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n > 0;
const tkSame = (a: string, b: string): boolean => a.normalize("NFKC").trim().toUpperCase() === b.normalize("NFKC").trim().toUpperCase();

export class LiveTraceCare {
  boxes = new Map<string, TkBox>(); claims: TkClaim[] = []; holds: TkHold[] = [];
  private n = 0; private checked: string | null = null;
  constructor(public trace: LiveTrace) {
    trace.guards.push((x) => {
      if (x.what === "leave") return this.papersMissing(x.s.id, x.leg).length ? "paper_missing" : null;
      if (x.to === "receiver" && x.pieces.some((p) => this.heldNow(x.s.id, p))) return "held_back";
      const b = this.boxes.get(x.s.id);
      return b && this.checked !== x.s.id && (b.two || x.pieces.some((p) => b.seals.has(p))) ? "check_first" : null;
    });
  }
  private role(who: string): string { return this.trace.people.find((p) => p.id === who)?.role ?? ""; }
  private packs(who: string): boolean { return (CARE.pack as readonly string[]).includes(this.role(who)); }
  private decides(who: string): boolean { return (CARE.decide as readonly string[]).includes(this.role(who)); }
  private box(s: TrShipment): TkBox {
    let b = this.boxes.get(s.id);
    if (!b) { b = { shipment: s.id, items: [], currency: "", packed: [], weighed: new Map(), closed: null, seals: new Map(), reads: [], two: false, papers: [], without: [], printed: [], witnesses: [] }; this.boxes.set(s.id, b); }
    return b;
  }

  // ---- packing
  /** What the order says goes into this shipment. It is set before anything is packed. */
  expect(shipment: string, items: readonly TkItem[], currency: string, by: string): TrRes {
    const s = this.trace.get(shipment);
    if (!s) return tkNo("no_shipment");
    if (!this.packs(by)) return tkNo("not_allowed");
    const b = this.box(s);
    if (b.packed.length || b.closed) return tkNo("already_packing");
    if (!items.length || items.some((i) => !i.code.trim() || !i.name.trim() || !tkCount(i.qty) || !Number.isSafeInteger(i.each) || i.each < 0)) return tkNo("items");
    if (items.some((i, n) => items.findIndex((j) => tkSame(i.code, j.code)) !== n)) return tkNo("twice");
    if (items.some((i) => (i.origin && !/^[A-Z]{2}$/.test(i.origin)) || (i.tariff && !new RegExp(`^\\d{${CARE.hs_digits[0]},${CARE.hs_digits[1]}}$`).test(i.tariff)))) return tkNo("tariff");
    if (!/^[A-Z]{3}$/.test(currency)) return tkNo("currency");
    b.items = items.map((i) => ({ ...i, code: i.code.trim(), name: i.name.trim() })); b.currency = currency;
    return { ok: true };
  }
  /** Something goes into a box, by its scanned or typed code. What nobody ordered, or too many of one, does not go in. */
  pack(shipment: string, x: { piece: number; code: string; qty: number; lot?: string; by: string }): TrRes {
    const s = this.trace.get(shipment), b = s && this.boxes.get(s.id);
    if (!s || !b?.items.length) return tkNo("no_list");
    if (!this.packs(x.by)) return tkNo("not_allowed");
    if (b.closed) return tkNo("closed");
    if (!Number.isSafeInteger(x.piece) || !s.weights[x.piece - 1]) return tkNo("no_piece");
    if (!tkCount(x.qty)) return tkNo("qty");
    const item = b.items.find((i) => tkSame(i.code, x.code));
    if (!item) return tkNo("not_ordered");
    if (this.packedOf(b, item.code) + x.qty > item.qty) return tkNo("too_many");
    b.packed.push({ piece: x.piece, code: item.code, lot: (x.lot ?? "").trim(), qty: x.qty, by: x.by, t: this.trace.now() });
    return { ok: true };
  }
  private packedOf(b: TkBox, code: string): number { return b.packed.reduce((n, p) => n + (p.code === code ? p.qty : 0), 0); }
  /** The scale's reading of a box. Off by more than the register allows, it says Please check. */
  weigh(shipment: string, piece: number, grams: number, by: string): TrRes & { off?: number; check?: boolean } {
    const s = this.trace.get(shipment);
    if (!s?.weights[piece - 1]) return tkNo("no_piece");
    if (!this.packs(by)) return tkNo("not_allowed");
    if (!tkCount(grams)) return tkNo("grams");
    this.box(s).weighed.set(piece, grams);
    return { ok: true, off: grams - s.weights[piece - 1]!, check: this.off(s, piece) };
  }
  private off(s: TrShipment, piece: number): boolean {
    const read = this.boxes.get(s.id)?.weighed.get(piece), said = s.weights[piece - 1]!;
    return read !== undefined && Math.abs(read - said) > Math.max(CARE.weight.off_min_g, Math.floor((said * CARE.weight.off_bp) / 10_000));
  }
  packing(shipment: string): { lines: { code: string; name: string; want: number; have: number }[]; ready: boolean; closed: boolean; short: string | null; check: number[]; empty: number[] } {
    const s = this.trace.get(shipment), b = s && this.boxes.get(s.id), lines = (b?.items ?? []).map((i) => ({ code: i.code, name: i.name, want: i.qty, have: this.packedOf(b!, i.code) }));
    return { lines, ready: lines.length > 0 && lines.every((l) => l.have === l.want), closed: !!b?.closed, short: b?.closed?.short ?? null, check: s ? s.weights.map((_, i) => i + 1).filter((p) => this.off(s, p)) : [], empty: s && lines.length ? s.weights.map((_, i) => i + 1).filter((p) => !b!.packed.some((x) => x.piece === p)) : [] };
  }
  /** The boxes are shut, each with its seal's number where it has one. Going short needs a manager's reason. */
  close(shipment: string, x: { seals?: Readonly<Record<number, string>>; short?: string; two?: boolean; by: string }): TrRes {
    const s = this.trace.get(shipment);
    if (!s) return tkNo("no_shipment");
    if (!this.packs(x.by)) return tkNo("not_allowed");
    const b = this.box(s), p = this.packing(shipment), short = (x.short ?? "").trim();
    if (b.closed) return tkNo("closed");
    if (s.hands.length) return tkNo("already_gone");
    if (p.lines.length && p.empty.length) return tkNo("empty_box");
    if (p.lines.length && !p.ready && !(short && this.decides(x.by))) return tkNo(short ? "not_allowed" : "short");
    const seals = Object.entries(x.seals ?? {}).map(([k, v]) => [Number(k), v.trim()] as const).filter(([, v]) => v);
    if (seals.some(([k]) => !s.weights[k - 1])) return tkNo("no_piece");
    if (seals.some(([, v], i) => seals.findIndex(([, w]) => tkSame(v, w)) !== i) || seals.some(([, v]) => [...this.boxes.values()].some((o) => o !== b && [...o.seals.values()].some((w) => tkSame(v, w))))) return tkNo("seal_twice");
    b.closed = { t: this.trace.now(), by: x.by, short: p.lines.length && !p.ready ? short : null }; b.seals = new Map(seals); b.two = !!x.two;
    return { ok: true };
  }
  /** What the label of each box says: the reference and which box of how many. Never the receiver's name, address or phone. */
  labels(shipment: string): { piece: number; text: string; printed: number }[] {
    const s = this.trace.get(shipment), b = s && this.boxes.get(s.id);
    if (!s || (b?.items.length && !b.closed)) return [];
    return s.weights.map((_, i) => ({ piece: i + 1, text: `${s.ref} ${i + 1}/${s.weights.length}`, printed: b?.printed.filter((p) => p.piece === i + 1).length ?? 0 }));
  }
  printed(shipment: string, piece: number, by: string): TrRes {
    const s = this.trace.get(shipment);
    if (!s || !this.labels(shipment).some((l) => l.piece === piece)) return tkNo("no_piece");
    if (!this.packs(by)) return tkNo("not_allowed");
    this.box(s).printed.push({ piece, t: this.trace.now(), by }); return { ok: true };
  }
  /** A scanned label back to its box, or null. */
  read(text: string): { shipment: string; piece: number } | null {
    const m = /^(.+) (\d{1,3})\/(\d{1,3})$/.exec(text.trim()), s = m && this.trace.shipments.find((x) => x.ref === m[1]);
    return s && Number(m[3]) === s.weights.length && s.weights[Number(m[2]) - 1] ? { shipment: s.id, piece: Number(m[2]) } : null;
  }

  // ---- hand-overs with seals and two people
  /** Hands sealed or guarded boxes over. Every seal is read; one that differs is kept and shown. Two people means two different ones. */
  handOver(shipment: string, x: { pieces: readonly number[]; from: TrHolder; to: TrHolder; method: TrMethod; proof_ok: boolean; t: number; by: string; witness?: string; seals?: Readonly<Record<number, string>> }): TrRes & { gap?: boolean; differs?: number[] } {
    const s = this.trace.get(shipment);
    if (!s) return tkNo("no_shipment");
    const b = this.box(s), sealed = [...new Set(x.pieces)].filter((p) => b.seals.has(p));
    if (sealed.some((p) => !(x.seals?.[p] ?? "").trim())) return tkNo("seal_unread");
    if (b.two && (!x.witness || x.witness === x.by || !this.role(x.witness))) return tkNo("second_person");
    this.checked = s.id;
    const r = this.trace.handOver(shipment, x);
    this.checked = null;
    if (!r.ok) return r;
    const reads = sealed.map((p): TkSealRead => ({ hand: r.id!, piece: p, put: b.seals.get(p)!, read: x.seals![p]!.trim(), differs: !tkSame(b.seals.get(p)!, x.seals![p]!) }));
    b.reads.push(...reads); if (b.two) b.witnesses.push({ hand: r.id!, who: x.witness! });
    return { ...r, differs: reads.filter((y) => y.differs).map((y) => y.piece) };
  }

  // ---- papers for a border
  /** A paper the business says this part of the trip needs, and who told them (the customs office, the carrier, their agent). */
  needPaper(shipment: string, leg: number, name: string, source: string, by: string): TrRes {
    const s = this.trace.get(shipment);
    if (!s?.legs[leg]) return tkNo("no_leg");
    if (!this.packs(by)) return tkNo("not_allowed");
    if (!name.trim() || !source.trim()) return tkNo("paper_name");
    if (s.legs[leg]!.left !== null) return tkNo("already_gone");
    const b = this.box(s);
    if (b.papers.some((p) => p.leg === leg && tkSame(p.name, name))) return tkNo("twice");
    b.papers.push({ leg, name: name.trim(), source: source.trim(), file: null, by: null, t: null });
    return { ok: true };
  }
  /** The paper is there: its file in LynkFiles or the business's own folder. */
  paper(shipment: string, leg: number, name: string, file: string, by: string): TrRes {
    const p = this.boxes.get(shipment)?.papers.find((y) => y.leg === leg && tkSame(y.name, name));
    if (!p) return tkNo("no_paper");
    if (!this.packs(by)) return tkNo("not_allowed");
    if (!file.trim()) return tkNo("file");
    p.file = file.trim(); p.by = by; p.t = this.trace.now(); return { ok: true };
  }
  papersMissing(shipment: string, leg: number): string[] {
    const b = this.boxes.get(shipment);
    return !b || b.without.some((w) => w.leg === leg) ? [] : b.papers.filter((p) => p.leg === leg && !p.file).map((p) => p.name);
  }
  goWithout(shipment: string, leg: number, why: string, by: string): TrRes {
    const b = this.boxes.get(shipment);
    if (!b || !this.papersMissing(shipment, leg).length) return tkNo("no_paper");
    if (!this.decides(by)) return tkNo("not_allowed");
    if (!why.trim()) return tkNo("reason");
    b.without.push({ leg, why: why.trim(), by, t: this.trace.now() }); return { ok: true };
  }
  /** What the goods are worth for a border paper: line by line, and the total that adds up to them. */
  goods(shipment: string): { lines: { code: string; name: string; qty: number; origin: string; tariff: string; worth: number }[]; total: number; currency: string } | null {
    const b = this.boxes.get(shipment); if (!b?.items.length) return null;
    const lines = b.items.map((i) => { const qty = b.closed ? this.packedOf(b, i.code) : i.qty; return { code: i.code, name: i.name, qty, origin: i.origin, tariff: i.tariff, worth: qty * i.each }; }).filter((l) => l.qty);
    return { lines, total: lines.reduce((n, l) => n + l.worth, 0), currency: b.currency };
  }

  // ---- claims
  /** What was in these boxes is worth this much. */
  worth(shipment: string, pieces: readonly number[]): number { const b = this.boxes.get(shipment); return b ? b.packed.filter((p) => pieces.includes(p.piece)).reduce((n, p) => n + p.qty * b.items.find((i) => i.code === p.code)!.each, 0) : 0; }
  claim(shipment: string, x: { pieces: readonly number[]; why: TkWhy; amount: number; to: string; until: number; files?: readonly string[]; by: string }): TrRes {
    const s = this.trace.get(shipment), b = s && this.boxes.get(s.id), pieces = [...new Set(x.pieces)].sort((a, c) => a - c);
    if (!s || !b?.packed.length) return tkNo("no_list");
    if (!this.packs(x.by)) return tkNo("not_allowed");
    if (!pieces.length || pieces.some((p) => !s.weights[p - 1])) return tkNo("no_piece");
    if (!(CARE.claims.whys as readonly string[]).includes(x.why)) return tkNo("reason");
    if (!x.to.trim()) return tkNo("to_whom");
    if (this.trace.now() > x.until) return tkNo("too_late");
    if (this.claims.some((c) => c.shipment === shipment && c.pieces.some((p) => pieces.includes(p)))) return tkNo("claimed");
    if (x.why === "lost" && pieces.some((p) => this.where(shipment, p).delivered)) return tkNo("delivered");
    if (!tkCount(x.amount) || x.amount > this.worth(shipment, pieces)) return tkNo("too_much");
    const id = `cl${++this.n}`;
    this.claims.push({ id, shipment, pieces, why: x.why, amount: x.amount, currency: b.currency, to: x.to.trim(), until: x.until, files: [...(x.files ?? [])], by: x.by, approved: null, state: "draft", answer: null });
    return { ok: true, id };
  }
  approve(claim: string, by: string): TrRes {
    const c = this.claims.find((x) => x.id === claim);
    if (!c || c.state !== "draft") return tkNo("no_claim");
    if (!this.decides(by) || c.by === by) return tkNo(c.by === by ? "own" : "not_allowed");
    c.state = "approved"; c.approved = by; return { ok: true };
  }
  /** It went to the insurer or the carrier, while there was still time. */
  sent(claim: string, by: string): TrRes {
    const c = this.claims.find((x) => x.id === claim);
    if (!c || c.state !== "approved") return tkNo("not_approved");
    if (!this.packs(by)) return tkNo("not_allowed");
    if (this.trace.now() > c.until) return tkNo("too_late");
    c.state = "sent"; return { ok: true };
  }
  /** Their own answer, with the letter or message that says it. */
  answer(claim: string, x: { what: TkAnswer; amount: number; evidence: string; by: string }): TrRes {
    const c = this.claims.find((y) => y.id === claim);
    if (!c || c.state !== "sent") return tkNo("not_sent");
    if (!this.decides(x.by)) return tkNo("not_allowed");
    if (!x.evidence.trim()) return tkNo("file");
    if (!Number.isSafeInteger(x.amount) || (x.what === "paid" ? x.amount !== c.amount : x.what === "refused" ? x.amount !== 0 : x.amount <= 0 || x.amount >= c.amount)) return tkNo("answer_amount");
    c.state = "answered"; c.answer = { what: x.what, amount: x.amount, evidence: x.evidence.trim(), t: this.trace.now() }; return { ok: true };
  }
  /** Everything LynkTrace knows about the claimed boxes, for whoever decides: nothing left out, good or bad. */
  file(claim: string): { chain_whole: boolean; gaps: number; seals_differ: number[]; weight_check: number[]; cold: string | null; problems: string[]; files: string[] } | null {
    const c = this.claims.find((x) => x.id === claim), s = c && this.trace.get(c.shipment), b = c && this.boxes.get(c.shipment);
    if (!c || !s || !b) return null;
    const ch = this.trace.chain(s.id);
    return { chain_whole: ch.whole, gaps: ch.gaps.filter((g) => s.hands[g]!.pieces.some((p) => c.pieces.includes(p))).length, seals_differ: [...new Set(b.reads.filter((r) => r.differs && c.pieces.includes(r.piece)).map((r) => r.piece))], weight_check: c.pieces.filter((p) => this.off(s, p)), cold: this.trace.coldReport(s.id)?.verdict ?? null, problems: s.issues.map((i) => i.problem), files: [...c.files] };
  }

  // ---- recalls
  /** Where a box is now, followed through splitting and coming back. */
  where(shipment: string, piece: number): { shipment: string; piece: number; delivered: boolean; back: boolean } {
    const s = this.trace.get(shipment)!, on = (why: "split" | "return"): TrShipment | undefined => this.trace.shipments.find((x) => x.of?.shipment === shipment && x.of.why === why && x.of.pieces.includes(piece));
    const split = on("split"); if (split) return this.where(split.id, split.of!.pieces.indexOf(piece) + 1);
    const delivered = this.trace.holder(s, piece) === "receiver";
    return { shipment, piece, delivered, back: delivered && !!on("return") };
  }
  /** Every box that holds this lot. Nothing changes yet. An empty lot means every lot of the item. */
  reach(code: string, lot = ""): TkReach {
    const out: TkReach = { held: [], tell: [], back: [], qty: 0 };
    for (const b of this.boxes.values()) for (const p of new Set(b.packed.map((x) => x.piece))) {
      const qty = b.packed.filter((x) => x.piece === p && tkSame(x.code, code) && (!lot.trim() || tkSame(x.lot, lot))).reduce((n, x) => n + x.qty, 0);
      if (!qty) continue;
      const w = this.where(b.shipment, p); out.qty += qty;
      (w.back ? out.back : w.delivered ? out.tell : out.held).push({ shipment: w.shipment, piece: w.piece, qty });
    }
    return out;
  }
  recall(code: string, lot: string, why: string, by: string): TrRes & { reach?: TkReach } {
    if (!this.decides(by)) return tkNo("not_allowed");
    if (!why.trim()) return tkNo("reason");
    const reach = this.reach(code, lot);
    if (!reach.qty) return tkNo("not_found");
    for (const h of reach.held) if (!this.heldNow(h.shipment, h.piece)) this.holds.push({ shipment: h.shipment, piece: h.piece, code, lot, why: why.trim(), by, t: this.trace.now(), ended: null });
    return { ok: true, reach };
  }
  heldNow(shipment: string, piece: number): boolean { const w = this.where(shipment, piece); return this.holds.some((h) => { if (h.ended) return false; const at = this.where(h.shipment, h.piece); return at.shipment === w.shipment && at.piece === w.piece; }); }
  letGo(shipment: string, piece: number, why: string, by: string): TrRes {
    const h = this.holds.find((x) => !x.ended && x.shipment === shipment && x.piece === piece);
    if (!h) return tkNo("not_held");
    if (!this.decides(by) || h.by === by) return tkNo(h.by === by ? "own" : "not_allowed");
    if (!why.trim()) return tkNo("reason");
    h.ended = { by, why: why.trim(), t: this.trace.now() }; return { ok: true };
  }
}
