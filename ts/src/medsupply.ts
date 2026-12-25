/** The medicine supplier's desk and the clinic's side of an order (MED, section 121.12, "Supply"), on LiveSupply (ts/src/medlink.ts).
 *  LynkOmni never sells, stores or moves a medicine: it carries the order, the supplier's own answer and what was counted on arrival.
 *  A supplier sees items, amounts and a place, never a patient, a prescriber or a reason. A place whose licence has ended is never sent
 *  anything; a controlled medicine needs that licence too and a second person. The pack that ends first leaves first, and one that would
 *  end too soon for the place never leaves. What arrives is counted: short, damaged, warm or wrong is said at once and answered by a
 *  named person. A recall holds the batch here and stays open until every place has said how much it kept back.
 *  Rules in catalog/health.v1.json "supply_desk". Days are whole days, amounts whole packs, money whole cents. */
import { HEALTH_REG } from "./health.generated.js";
import type { MedR } from "./medcare.js";
import { LiveSupply } from "./medlink.js";
import type { MedSupplyOrder } from "./medlink.js";

const SD = HEALTH_REG.supply_desk, syNo = (why: string): { ok: false; why: string } => ({ ok: false, why });
export type MedSupplyRole = keyof typeof SD.roles;
export type MedSupplyRight = "accept" | "answer" | "pack" | "stock" | "recall";
export type MedSupplyFlag = (typeof SD.flags)[number];
export type MedArrivalKind = (typeof SD.problems)[number];
export type MedArrivalAnswer = (typeof SD.answers)[number];
export interface MedSupplyPerson { id: string; supplier: string; role: MedSupplyRole }
/** Handed in by the supplier: nothing about a medicine is ever written in code. */
export interface MedSupplyItem { item: string; cents: number; cold: boolean; controlled: boolean }
/** A place, as the authority's licence says. `min_days` is the place's own wish: how long a pack must still be good when it arrives. */
export interface MedSupplyPlace { place: string; licence_to: number; controlled_to: number | null; min_days: number }
export interface MedSupplyBatch { batch: string; item: string; qty: number; expiry: number; hold: string | null }
export interface MedSupplyLine { item: string; qty: number }
export interface MedSupplySent { item: string; batch: string; qty: number; expiry: number }
/** What the desk adds to an order: who said what, when it was promised, what was packed and what the place counted. */
export interface MedSupplyWork { id: string; day: number; agreed: MedSupplyLine[]; promised: number | null; why: string | null; by: string | null; packed: MedSupplySent[]; packed_by: string | null; second: string | null; parcel: string | null; sent_day: number | null; arrived_day: number | null; instead_of: string | null }
export interface MedArrivalProblem { id: string; order: string; batch: string; item: string; kind: MedArrivalKind; qty: number; day: number; answer: { by: string; what: MedArrivalAnswer; why: string | null; day: number; order: string | null } | null }
export interface MedArrivalCount { counted: number; damaged?: number; too_warm?: boolean }
export interface MedRecallNotice { batch: string; item: string; place: string; sent: number; why: string; day: number; kept: number | null; answered: number | null }

const syMerge = (lines: readonly MedSupplyLine[]): MedSupplyLine[] => { const m = new Map<string, number>(); for (const l of lines) m.set(l.item, (m.get(l.item) ?? 0) + l.qty); return [...m].map(([item, qty]) => ({ item, qty })); };
const syWhole = (n: number): boolean => Number.isSafeInteger(n) && n > 0;

export class LiveSupplyDesk {
  readonly L: LiveSupply;
  readonly work = new Map<string, MedSupplyWork>();
  readonly shelf = new Map<string, MedSupplyBatch>();
  readonly problems = new Map<string, MedArrivalProblem>();
  readonly notices: MedRecallNotice[] = [];
  readonly log: { n: number; kind: string; ref: string; by: string; day: number }[] = [];
  constructor(readonly supplier: string, private readonly team: readonly MedSupplyPerson[], readonly items: ReadonlyMap<string, MedSupplyItem>, readonly places: ReadonlyMap<string, MedSupplyPlace>, readonly today: () => number, licensed = true) { this.L = new LiveSupply(new Set(licensed ? [supplier] : [])); }
  private note(kind: string, ref: string, by: string): void { this.log.push({ n: this.log.length + 1, kind, ref, by, day: this.today() }); }
  can(by: string, r: MedSupplyRight): boolean { const p = this.team.find((x) => x.id === by); return !!p && p.supplier === this.supplier && (SD.roles[p.role] as readonly string[]).includes(r); }

  // ---- the supplier's own shelf
  receive(by: string, b: { batch: string; item: string; qty: number; expiry: number }): MedR { if (!this.can(by, "stock")) return syNo("role"); if (!this.items.has(b.item)) return syNo("item"); if (!syWhole(b.qty)) return syNo("whole_number"); if (b.expiry <= this.today()) return syNo("out_of_date"); if (!b.batch.trim()) return syNo("batch"); const old = this.shelf.get(b.batch); if (old && (old.item !== b.item || old.expiry !== b.expiry)) return syNo("other_pack"); if (old) old.qty += b.qty; else this.shelf.set(b.batch, { ...b, hold: this.notices.some((n) => n.batch === b.batch) ? "recall" : null }); this.note("stock_in", b.batch, by); return { ok: true }; }
  /** What may leave to a place: not held, and still good for as long as that place asks. */
  private good(item: string, min_days: number): MedSupplyBatch[] { return [...this.shelf.values()].filter((b) => b.item === item && b.qty > 0 && !b.hold && b.expiry - this.today() > min_days).sort((a, b) => a.expiry - b.expiry || (a.batch < b.batch ? -1 : 1)); }
  /** Already promised to other orders and not packed yet. */
  private promisedTo(item: string, but: string): number { let n = 0; for (const w of this.work.values()) if (w.id !== but && this.L.orders.get(w.id)?.state === "accepted" && !w.packed.length) for (const l of w.agreed) if (l.item === item) n += l.qty; return n; }
  free(item: string, place: string, but = ""): number { return Math.max(0, this.good(item, this.places.get(place)?.min_days ?? 0).reduce((n, b) => n + b.qty, 0) - this.promisedTo(item, but)); }
  soon(): MedSupplyBatch[] { return [...this.shelf.values()].filter((b) => b.qty > 0 && b.expiry - this.today() <= SD.soon_days).sort((a, b) => a.expiry - b.expiry); }

  // ---- orders
  order(o: { id: string; place: string; lines: readonly MedSupplyLine[] } & Record<string, unknown>): MedR<{ again: boolean }> {
    if (!this.places.has(o.place)) return syNo("place"); if (o.lines.some((l) => !this.items.has(l.item))) return syNo("item");
    const r = this.L.order({ ...o, lines: o.lines, supplier: this.supplier }); if (!r.ok || r.again) return r;
    this.L.orders.get(o.id)!.lines = syMerge(o.lines); this.open(o.id, null); this.note("ordered", o.id, o.place); return r;
  }
  private open(id: string, instead_of: string | null): void { this.work.set(id, { id, day: this.today(), agreed: [], promised: null, why: null, by: null, packed: [], packed_by: null, second: null, parcel: null, sent_day: null, arrived_day: null, instead_of }); }
  private licence(o: MedSupplyOrder): "place_licence" | "controlled_licence" | null { const p = this.places.get(o.place), t = this.today(); if (!p || p.licence_to < t) return "place_licence"; return o.lines.some((l) => this.items.get(l.item)?.controlled) && (p.controlled_to === null || p.controlled_to < t) ? "controlled_licence" : null; }
  /** What a person should look at before answering. A mark is a question and never an accusation; only a licence that has ended stops. */
  flags(id: string): MedSupplyFlag[] {
    const o = this.L.orders.get(id), w = this.work.get(id), out: MedSupplyFlag[] = []; if (!o || !w) return out; const lic = this.licence(o); if (lic) out.push(lic);
    const before = [...this.L.orders.values()].filter((x) => x.place === o.place && x.id !== id && x.state !== "refused" && (this.work.get(x.id)?.day ?? 0) <= w.day && this.work.get(x.id)?.instead_of === null);
    const key = (x: MedSupplyOrder): string => x.lines.map((l) => `${l.item}:${l.qty}`).sort().join("|");
    if (w.instead_of === null && before.some((x) => key(x) === key(o) && w.day - this.work.get(x.id)!.day <= SD.double_days)) out.push("likely_double");
    if (o.lines.some((l) => { const past = before.flatMap((x) => x.lines).filter((y) => y.item === l.item).map((y) => y.qty); return past.length >= SD.usual_after && l.qty > SD.usual_times * Math.max(...past); })) out.push("more_than_usual");
    if (o.lines.some((l) => this.free(l.item, o.place, id) < l.qty)) out.push("not_enough"); return out;
  }
  todo(): { order: MedSupplyOrder; work: MedSupplyWork; flags: MedSupplyFlag[]; days: number }[] { return this.by("ordered").map((order) => ({ order, work: this.work.get(order.id)!, flags: this.flags(order.id), days: this.today() - this.work.get(order.id)!.day })).sort((a, b) => b.days - a.days || (a.order.id < b.order.id ? -1 : 1)); }
  by(state: MedSupplyOrder["state"]): MedSupplyOrder[] { return [...this.L.orders.values()].filter((o) => o.state === state && this.work.has(o.id)); }
  toPack(): MedSupplyOrder[] { return this.by("accepted").sort((a, b) => (this.work.get(a.id)!.promised ?? 0) - (this.work.get(b.id)!.promised ?? 0) || (a.id < b.id ? -1 : 1)); }
  late(): MedSupplyOrder[] { return [...this.by("accepted"), ...this.by("sent")].filter((o) => (this.work.get(o.id)!.promised ?? Number.MAX_SAFE_INTEGER) < this.today()); }
  cents(id: string): number { const o = this.L.orders.get(id), w = this.work.get(id); return (w?.agreed.length ? w.agreed : o?.lines ?? []).reduce((n, l) => n + l.qty * (this.items.get(l.item)?.cents ?? 0), 0); }

  /** Yes, all of it or part of it, with the day it arrives. Less than was asked always says why. */
  accept(by: string, id: string, promised: number, o: { lines?: readonly MedSupplyLine[]; why?: string } = {}): MedR {
    const x = this.L.orders.get(id), w = this.work.get(id); if (!x || !w || x.state !== "ordered") return syNo("unknown"); if (!this.can(by, "accept")) return syNo("role");
    const lic = this.licence(x); if (lic) return syNo(lic); if (!Number.isSafeInteger(promised) || promised < this.today()) return syNo("day");
    const give = syMerge(o.lines ?? x.lines).filter((l) => l.qty !== 0); if (!give.length || give.some((l) => !syWhole(l.qty))) return syNo("whole_number");
    if (give.some((l) => l.qty > (x.lines.find((y) => y.item === l.item)?.qty ?? 0))) return syNo("more_than_asked");
    if (give.some((l) => l.qty > this.free(l.item, x.place, id))) return syNo("not_enough");
    if (x.lines.some((l) => (give.find((y) => y.item === l.item)?.qty ?? 0) < l.qty) && !o.why?.trim()) return syNo("reason");
    w.agreed = give; w.promised = promised; w.why = o.why?.trim() || null; w.by = by; x.state = "accepted"; this.note("accepted", id, by); return { ok: true };
  }
  refuse(by: string, id: string, why: string): MedR { const x = this.L.orders.get(id), w = this.work.get(id); if (!x || !w || x.state !== "ordered") return syNo("unknown"); if (!this.can(by, "accept")) return syNo("role"); if (!why.trim()) return syNo("reason"); x.state = "refused"; w.why = why.trim(); w.by = by; this.note("refused", id, by); return { ok: true }; }

  // ---- packing: the pack that ends first leaves first
  take(id: string): { from: MedSupplySent[]; short: MedSupplyLine[] } {
    const x = this.L.orders.get(id), w = this.work.get(id), from: MedSupplySent[] = [], short: MedSupplyLine[] = []; if (!x || !w) return { from, short }; const min = this.places.get(x.place)?.min_days ?? 0;
    for (const l of w.agreed) { let left = l.qty; for (const b of this.good(l.item, min)) { if (!left) break; const n = Math.min(left, b.qty); from.push({ item: l.item, batch: b.batch, qty: n, expiry: b.expiry }); left -= n; } if (left) short.push({ item: l.item, qty: left }); }
    return { from, short };
  }
  needsTwo(id: string): boolean { return (this.L.orders.get(id)?.lines ?? []).some((l) => this.items.get(l.item)?.controlled); }
  cold(id: string): boolean { return (this.work.get(id)?.agreed ?? []).some((l) => this.items.get(l.item)?.cold); }
  /** Packed only when the code of every batch was read, and by two people when a controlled medicine is inside. */
  pack(by: string, id: string, read: readonly string[], second?: string): MedR {
    const x = this.L.orders.get(id), w = this.work.get(id); if (!x || !w || x.state !== "accepted" || w.packed.length) return syNo("unknown"); if (!this.can(by, "pack")) return syNo("role"); const lic = this.licence(x); if (lic) return syNo(lic);
    const { from, short } = this.take(id); if (short.length) return syNo("not_enough"); if (from.some((f) => !read.includes(f.batch))) return syNo("not_read");
    if (this.needsTwo(id) && (!second || second === by || !this.can(second, "pack"))) return syNo("second_person");
    for (const f of from) this.shelf.get(f.batch)!.qty -= f.qty; w.packed = from; w.packed_by = by; w.second = this.needsTwo(id) ? second! : null; this.note("packed", id, by); return { ok: true };
  }
  /** Handed to the courier. The courier gets a parcel number and the place, never what is inside; a cold parcel carries a recorder. */
  send(by: string, id: string, o: { recorder?: string } = {}): MedR<{ parcel: string }> {
    const x = this.L.orders.get(id), w = this.work.get(id); if (!x || !w || x.state !== "accepted" || !w.packed.length) return syNo("unknown"); if (!this.can(by, "pack")) return syNo("role"); if (this.cold(id) && !o.recorder?.trim()) return syNo("recorder");
    if (w.packed.some((p) => this.shelf.get(p.batch)?.hold)) return syNo("held"); w.parcel = `P-${id}`; w.sent_day = this.today(); this.L.dispatch(this.supplier, id, w.packed); this.note("sent", id, by); return { ok: true, parcel: w.parcel };
  }
  /** Not left yet: back on the shelf it came from. */
  unpack(by: string, id: string): MedR { const x = this.L.orders.get(id), w = this.work.get(id); if (!x || !w || x.state !== "accepted" || !w.packed.length) return syNo("unknown"); if (!this.can(by, "pack")) return syNo("role"); for (const p of w.packed) { const b = this.shelf.get(p.batch); if (b) b.qty += p.qty; } w.packed = []; w.packed_by = null; w.second = null; this.note("unpacked", id, by); return { ok: true }; }

  // ---- arrival, counted by the place
  /** Once per order. What is good goes on the place's shelf; what was warm goes there held; the rest is a problem with an answer to come. */
  arrive(place: string, id: string, count: Record<string, MedArrivalCount>): MedR<{ good: (MedSupplySent & { held: boolean })[]; problems: MedArrivalProblem[]; first: boolean }> {
    const x = this.L.orders.get(id), w = this.work.get(id); if (!x || !w || x.place !== place || !x.sent.length) return syNo("unknown");
    if (x.sent.some((s) => { const c = count[s.batch]; return !c || !Number.isSafeInteger(c.counted) || c.counted < 0 || !Number.isSafeInteger(c.damaged ?? 0) || (c.damaged ?? 0) < 0 || (c.damaged ?? 0) > c.counted; })) return syNo("count_all");
    if (x.state !== "sent") return { ok: true, good: [], problems: this.problemsOf(id), first: false };
    this.L.arrive(place, id, Object.fromEntries(x.sent.map((s) => [s.batch, count[s.batch]!.counted]))); w.arrived_day = this.today();
    const good: (MedSupplySent & { held: boolean })[] = [];
    for (const s of x.sent) {
      const c = count[s.batch]!, add = (kind: MedArrivalKind, qty: number): void => { const p = `${id}/${s.batch}/${kind}`; this.problems.set(p, { id: p, order: id, batch: s.batch, item: s.item, kind, qty, day: this.today(), answer: null }); };
      if (c.counted < s.qty) add("short", s.qty - c.counted); if (c.counted > s.qty) add("too_many", c.counted - s.qty); if (c.damaged) add("damaged", c.damaged); const ok = c.counted - (c.damaged ?? 0); if (c.too_warm && ok) add("too_warm", ok);
      if (ok) good.push({ item: s.item, batch: s.batch, qty: ok, expiry: s.expiry, held: !!c.too_warm || this.notices.some((n) => n.batch === s.batch) });
    }
    this.note("arrived", id, place); return { ok: true, good, problems: this.problemsOf(id), first: true };
  }
  problemsOf(id: string): MedArrivalProblem[] { return [...this.problems.values()].filter((p) => p.order === id); }
  openProblems(): MedArrivalProblem[] { return [...this.problems.values()].filter((p) => !p.answer).sort((a, b) => a.day - b.day || (a.id < b.id ? -1 : 1)); }
  /** A named person answers. Sending again makes one new order for the same place, already agreed as far as the shelf allows. */
  answer(by: string, id: string, what: MedArrivalAnswer, o: { why?: string; promised?: number } = {}): MedR<{ order: string | null }> {
    const p = this.problems.get(id); if (!p || p.answer) return syNo("unknown"); if (!this.can(by, "answer")) return syNo("role"); if (what === "no" && !o.why?.trim()) return syNo("reason"); const x = this.L.orders.get(p.order)!; let order: string | null = null;
    if (what === "send_again") {
      if (p.kind === "too_many") return syNo("nothing_missing"); if (this.free(p.item, x.place) < p.qty) return syNo("not_enough"); order = `${p.order}-R${[...this.work.values()].filter((w) => w.id.startsWith(`${p.order}-R`)).length + 1}`;
      const r = this.L.order({ id: order, place: x.place, supplier: this.supplier, lines: [{ item: p.item, qty: p.qty }] }); if (!r.ok) return r; this.open(order, p.order); const a = this.accept(this.team.find((y) => this.can(y.id, "accept") && y.id === by)?.id ?? by, order, o.promised ?? this.today() + 1); if (!a.ok) { this.L.orders.delete(order); this.work.delete(order); return a; }
    }
    p.answer = { by, what, why: o.why?.trim() || null, day: this.today(), order }; this.note(`problem_${what}`, id, by); return { ok: true, order };
  }

  // ---- recall
  /** Holds the batch here at once, stops what is packed, and tells every place it went to. Said twice, it is one recall. */
  recall(by: string, batch: string, why: string): MedR<{ places: number }> {
    if (!this.can(by, "recall")) return syNo("role"); if (!why.trim()) return syNo("reason"); const b = this.shelf.get(batch); if (!b) return syNo("unknown"); if (b.hold === "recall") return { ok: true, places: this.notices.filter((n) => n.batch === batch).length };
    const r = this.L.recall(this.supplier, batch, why.trim()); if (!r.ok) return r; b.hold = "recall"; for (const w of this.work.values()) if (this.L.orders.get(w.id)?.state === "accepted" && w.packed.some((p) => p.batch === batch)) { for (const p of w.packed) this.shelf.get(p.batch)!.qty += p.qty; w.packed = []; w.packed_by = null; w.second = null; }
    for (const p of r.places) this.notices.push({ batch, item: b.item, place: p.place, sent: p.qty, why: why.trim(), day: this.today(), kept: null, answered: null }); this.note("recall", batch, by); return { ok: true, places: r.places.length };
  }
  noticesFor(place: string): MedRecallNotice[] { return this.notices.filter((n) => n.place === place && n.answered === null); }
  /** The place says how much it still had and kept back. What was already given to people is that place's own list to call. */
  kept(place: string, batch: string, qty: number): MedR { const n = this.notices.find((x) => x.place === place && x.batch === batch); if (!n) return syNo("unknown"); if (!Number.isSafeInteger(qty) || qty < 0) return syNo("whole_number"); if (n.answered !== null) return { ok: true }; n.kept = qty; n.answered = this.today(); this.note("recall_answered", batch, place); return { ok: true }; }
  /** One line for each recalled batch: how many places have answered, and who has not. */
  recalls(): { batch: string; item: string; why: string; day: number; here: number; answered: number; waiting: string[]; places: MedRecallNotice[] }[] { return [...this.shelf.values()].filter((b) => b.hold === "recall").map((b) => { const n = this.notices.filter((x) => x.batch === b.batch), r = this.L.recalls.find((x) => x.batch === b.batch)!; return { batch: b.batch, item: b.item, why: r?.why ?? "", day: n[0]?.day ?? this.today(), here: b.qty, answered: n.filter((x) => x.answered !== null).length, waiting: n.filter((x) => x.answered === null).map((x) => x.place), places: n }; }); }

  report(from: number): { orders: number; waiting: number; refused: number; arrived: number; on_time: number; whole: number; cents: number } {
    const w = [...this.work.values()].filter((x) => x.day >= from && x.instead_of === null), got = w.filter((x) => x.arrived_day !== null);
    return { orders: w.length, waiting: this.by("ordered").length, refused: w.filter((x) => this.L.orders.get(x.id)?.state === "refused").length, arrived: got.length, on_time: got.filter((x) => x.arrived_day! <= x.promised!).length, whole: got.filter((x) => !this.problemsOf(x.id).length && x.agreed.reduce((n, l) => n + l.qty, 0) === this.L.orders.get(x.id)!.lines.reduce((n, l) => n + l.qty, 0)).length, cents: got.reduce((n, x) => n + this.cents(x.id), 0) };
  }
}

/** The clinic's or pharmacy's side. With no internet an order, a count or a recall answer waits on the device and goes once. */
export class LiveSupplyPlace {
  private readonly out: { id: string; go: () => boolean }[] = [];
  private readonly kept = new Map<string, { state: MedSupplyOrder["state"]; day: number }>();
  constructor(readonly D: LiveSupplyDesk, readonly place: string, private readonly online: () => boolean) {}
  private put(id: string, go: () => boolean): "sent" | "queued" | "refused" { if (this.online()) return go() ? "sent" : "refused"; if (!this.out.some((x) => x.id === id)) this.out.push({ id, go }); return "queued"; }
  order(id: string, lines: readonly MedSupplyLine[]): "sent" | "queued" | "refused" { return this.put(`o:${id}`, () => this.D.order({ id, place: this.place, lines }).ok); }
  /** The last thing the supplier said, with its day when there is no internet. */
  state(id: string): { state: MedSupplyOrder["state"]; day: number; fresh: boolean } | null { const o = this.online() ? this.D.L.orders.get(id) : undefined; if (o) this.kept.set(id, { state: o.state, day: this.D.today() }); const k = this.kept.get(id); return k ? { ...k, fresh: this.online() } : null; }
  waiting(id: string): boolean { return this.out.some((x) => x.id === id); }
  flush(): number { if (!this.online()) return 0; const l = this.out.splice(0); for (const x of l) x.go(); return l.length; }
  arrive(id: string, count: Record<string, MedArrivalCount>): "sent" | "queued" | "refused" { return this.put(`a:${id}`, () => this.D.arrive(this.place, id, count).ok); }
  answerRecall(batch: string, qty: number): "sent" | "queued" | "refused" { return this.put(`r:${batch}`, () => this.D.kept(this.place, batch, qty).ok); }
}
