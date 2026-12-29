/** The pharmacy (MED, section 121.12, tasks MED-08, 09 and 10 on the screen): questions to the prescriber, packing with the right pack in
 *  hand, handing over, the door, the book of controlled medicines, counting, holding, throwing away, recalls with everyone who must be told,
 *  what runs low and what to order. Rules in catalog/health.v1.json "pharmacy". It writes through LiveMed, so every device that joins agrees.
 *  LynkOmni sells no medicine and never says one is safe: the licensed list warns and a named person decides. */
import { HEALTH_REG } from "./health.generated.js";
import type { LiveMed, MedBatch, MedOp, MedR, MedRx } from "./medcare.js";

const PH = HEALTH_REG.pharmacy, phNo = (why: string): { ok: false; why: string } => ({ ok: false, why }), phDAY = 1440;
export type MedRxState = (typeof PH.states)[number];
export type MedHoldWhy = (typeof PH.hold_whys)[number];
export type MedCountWhy = (typeof PH.count_whys)[number];
export interface MedBookLine { at: number; kind: "in" | "out" | "counted" | "thrown"; batch: string; qty: number; by: string; second: string | null; p: string; balance: number }
export interface MedLow { item: string; usable: number; min: number; coming: number; order: number }
/** What a parcel for the door carries: a reference, never what is inside or why. */
export type MedParcel = { ref: string };

export class LivePharmacy {
  constructor(readonly M: LiveMed, private readonly door: ((x: MedParcel) => boolean) | null = null, private readonly supplier: ((o: { ref: string; lines: { item: string; qty: number }[] }) => boolean) | null = null) {}

  // ---- prescriptions
  static state(r: MedRx): MedRxState { return r.stopped ? "stopped" : r.asked ? "asked" : !r.given.length ? "to_do" : r.handed !== null ? (r.left ? "part" : "handed") : r.door !== null ? "on_the_way" : "ready"; }
  /** What waits: an unanswered question last, since nobody here can move it; otherwise the oldest first. */
  waiting(): MedRx[] { return this.M.rx().filter((r) => !r.stopped && r.left > 0 && !(r.given.length && r.handed === null)).sort((a, b) => Number(!!a.asked) - Number(!!b.asked) || a.at - b.at); }
  packed(): MedRx[] { return this.M.rx().filter((r) => r.given.length > 0 && r.handed === null); }
  /** The pharmacist asks before giving; nothing of it leaves until the prescriber answers. */
  ask(by: string, rx: string, why: string): MedR { const r = this.rx(rx); if (!this.M.can(by, "question")) return phNo("role"); if (!r || r.stopped || r.asked || r.left < 1) return phNo("unknown"); if (!why.trim()) return phNo("reason"); this.M.put(by, r.p, "rx_asked", { rx, why: why.trim() }); return { ok: true }; }
  /** Only a prescriber answers: go on, with a reason that is kept beside what was warned, or stop. */
  answer(by: string, rx: string, go: boolean, why: string): MedR {
    const r = this.rx(rx); if (!this.M.can(by, "answer")) return phNo("role"); if (!r || !r.asked) return phNo("unknown"); if (!why.trim()) return phNo("reason");
    this.M.put(by, r.p, "rx_answer", { rx, go, why: why.trim(), warned: go ? this.M.news(r) : [] }); return { ok: true };
  }
  questions(): MedRx[] { return this.M.rx().filter((r) => r.asked && !r.stopped).sort((a, b) => a.asked!.at - b.asked!.at); }
  /** Which packs to take. `n` is all that is still owed, or what there is. */
  take(rx: string): { from: { batch: string; qty: number }[]; short: number } { const r = this.rx(rx); if (!r) return { from: [], short: 0 }; const have = Math.min(r.left, this.usable(r.item)); return { from: have ? this.M.pick(r.item, have)! : [], short: r.left - have }; }
  /** Packs a prescription: the code read from every pack must be the pack the shelf asked for, or nothing leaves. */
  pack(by: string, rx: string, read: readonly string[], second?: string): MedR<{ from: { batch: string; qty: number }[]; short: number }> {
    const r = this.rx(rx); if (!r) return phNo("unknown"); const { from, short } = this.take(rx); if (!from.length) return phNo("not_enough");
    if ([...new Set(read)].sort().join("\n") !== from.map((x) => x.batch).sort().join("\n")) return phNo("wrong_pack");
    const d = this.M.dispense(by, rx, second, r.left - short); return d.ok ? { ok: true, from: d.from, short } : d;
  }
  /** Given into the hands of the person or of somebody they sent, after asking the name. */
  handOver(by: string, rx: string, asked: boolean): MedR { const r = this.rx(rx); if (!this.M.can(by, "dispense")) return phNo("role"); if (!r || !r.given.length || r.handed !== null || r.door !== null) return phNo("unknown"); if (this.bad(r)) return phNo("held"); if (!asked) return phNo("ask_the_name"); this.M.put(by, r.p, "handed", { rx }); return { ok: true }; }
  /** To the door only when the person said yes. The courier gets a reference and nothing else. */
  toDoor(by: string, rx: string, yes: boolean): MedR<{ ref: string }> { const r = this.rx(rx); if (!this.M.can(by, "dispense")) return phNo("role"); if (!r || !r.given.length || r.handed !== null || r.door !== null) return phNo("unknown"); if (this.bad(r)) return phNo("held"); if (!this.M.allows("medicine_delivery")) return phNo("not_here_yet"); if (!yes) return phNo("needs_a_yes"); if (!this.door) return phNo("no_door"); const ref = `D${r.ready}-${r.id.split(":")[1]}`; if (!this.door({ ref })) return phNo("not_sent"); this.M.put(by, r.p, "to_door", { rx, ref }); return { ok: true, ref }; }
  /** The courier's own answer, with the person's hand-over code already checked by the delivery service. */
  delivered(ref: string): MedR { const o = this.M.kinds("to_door").find((x) => x.d.ref === ref); if (!o) return phNo("unknown"); const r = this.rx(String(o.d.rx))!; if (r.handed === null) this.M.put("door", r.p, "handed", { rx: r.id }); return { ok: true }; }
  /** Packed, and since then held, recalled, stopped or out of date: it does not leave. */
  bad(r: MedRx): boolean { const now = this.M.clock(); return !!r.stopped || r.given.some((g) => { const b = g.at === r.ready ? this.batch(g.batch) : undefined; return !!b && (!!b.hold || b.expiry <= now); }); }
  /** Back out of the bag before anybody took it. What was handed over never comes back to the shelf. */
  unpack(by: string, rx: string): MedR { const r = this.rx(rx); if (!this.M.can(by, "dispense")) return phNo("role"); if (!r || !r.given.length || r.handed !== null || r.door !== null) return phNo("unknown"); for (const g of r.given.filter((x) => x.at === r.ready)) this.M.put(by, r.p, "unpacked", { rx, batch: g.batch, qty: g.qty }); return { ok: true }; }
  /** What a person is told when a medicine is ready: that something waits, never what. */
  static message(place: string): { key: "ready"; place: string } { return { key: "ready", place }; }

  // ---- again: a medicine about to run out is drafted, and a doctor decides
  /** When a medicine given for a number of days ends. */
  static ends(r: MedRx): number | null { return r.days === null || r.left > 0 || !r.given.length ? null : r.given.at(-1)!.at + r.days * phDAY; }
  endingSoon(within: number): MedRx[] { const all = this.M.rx(), now = this.M.clock(); return all.filter((r) => { const e = LivePharmacy.ends(r); return e !== null && e - now <= within * phDAY && !r.stopped && !this.again(r.id) && !all.some((x) => x.p === r.p && x.item === r.item && x.at > r.at); }).sort((a, b) => LivePharmacy.ends(a)! - LivePharmacy.ends(b)!); }
  private again(rx: string): MedOp | undefined { return this.M.kinds("again").find((o) => o.d.rx === rx); }
  askAgain(by: string, rx: string): MedR { const r = this.rx(rx); if (!this.M.can(by, "question")) return phNo("role"); if (!r || r.stopped || r.left > 0) return phNo("unknown"); if (this.again(rx)) return phNo("already_asked"); this.M.put(by, r.p, "again", { rx }); return { ok: true }; }
  refills(): MedRx[] { const done = new Set(this.M.kinds("again_answer").map((o) => String(o.d.rx))); return this.M.kinds("again").filter((o) => !done.has(String(o.d.rx))).map((o) => this.rx(String(o.d.rx))).filter((r): r is MedRx => !!r); }
  /** Yes writes a new prescription, checked as new today; a warning stops it until the doctor writes why. */
  answerAgain(by: string, rx: string, yes: boolean, why?: string): MedR | { ok: false; why: "warning"; warnings: string[] } {
    if (!this.M.can(by, "answer")) return phNo("role"); const r = this.refills().find((x) => x.id === rx); if (!r) return phNo("unknown");
    if (!yes && !why?.trim()) return phNo("reason");
    if (yes) { const n = this.M.prescribe(by, r.p, r.item, r.qty, why, r.how ?? undefined, r.days ?? undefined); if (!n.ok) return "warnings" in n ? { ok: false, why: "warning", warnings: n.warnings } : n; }
    this.M.put(by, r.p, "again_answer", { rx, yes, why: why?.trim() ?? null }); return { ok: true };
  }

  // ---- the shelf
  usable(item: string): number { return this.M.stock().filter((b) => b.item === item && !b.hold && b.expiry > this.M.clock()).reduce((n, b) => n + Math.max(0, b.left), 0); }
  soon(days: number = PH.soon_days): MedBatch[] { const now = this.M.clock(); return this.M.stock().filter((b) => b.left > 0 && b.expiry > now && b.expiry - now <= days * phDAY).sort((a, b) => a.expiry - b.expiry); }
  ended(): MedBatch[] { return this.M.stock().filter((b) => b.left > 0 && b.expiry <= this.M.clock()); }
  /** Held by one person, let go by another; a recall is never let go here. */
  letGo(by: string, batch: string, why: string): MedR {
    const h = this.M.kinds("hold").filter((o) => o.d.batch === batch).at(-1), b = this.batch(batch); if (!this.M.can(by, "stock") && this.M.roleOf(by) !== "clinical_lead") return phNo("role");
    if (!b || !b.hold || !h) return phNo("unknown"); if (h.d.recall === true) return phNo("recall"); if (h.by === by) return phNo("second_person"); if (!why.trim()) return phNo("reason");
    this.M.put(by, "", "let_go", { batch, why }); return { ok: true };
  }
  private two(by: string, item: string, second?: string): boolean { return !!second && second !== by && this.M.can(second, "dispense") && !!item; }
  /** Counted by hand. Any difference needs its reason and a second person who counted too; the old number stays in the book. */
  count(by: string, batch: string, counted: number, second?: string, why?: string): MedR<{ diff: number }> {
    const b = this.batch(batch); if (!this.M.can(by, "stock")) return phNo("role"); if (!b) return phNo("unknown"); if (!Number.isSafeInteger(counted) || counted < 0) return phNo("whole_number");
    const diff = counted - b.left; if (diff && !why?.trim()) return phNo("reason"); if ((diff || this.M.needsTwo(b.item)) && !this.two(by, b.item, second)) return phNo("second_person");
    this.M.put(by, "", "counted", { batch, counted, diff, second: second ?? null, why: why?.trim() ?? null }); return { ok: true, diff };
  }
  /** Out of date, damaged or recalled: all that is left goes, with a reason, and a controlled medicine with a second person. */
  throwAway(by: string, batch: string, why: string, second?: string): MedR<{ qty: number }> {
    const b = this.batch(batch); if (!this.M.can(by, "stock")) return phNo("role"); if (!b || b.left < 1) return phNo("unknown"); if (!why.trim()) return phNo("reason"); if (this.M.needsTwo(b.item) && !this.two(by, b.item, second)) return phNo("second_person");
    this.M.put(by, "", "written_off", { batch, qty: b.left, second: second ?? null, why: why.trim() }); return { ok: true, qty: b.left };
  }
  /** The book of one medicine: every unit in and out, both names, and what is left after each line. */
  book(item: string): MedBookLine[] {
    const mine = new Set(this.M.stock().filter((b) => b.item === item).map((b) => b.batch)), out: MedBookLine[] = []; let balance = 0;
    for (const o of this.M.all()) {
      if (!mine.has(String(o.d.batch))) continue; const q = Number(o.d.qty);
      const [kind, qty] = o.kind === "batch" ? ["in" as const, q] : o.kind === "dispensed" || o.kind === "vaccine" ? ["out" as const, -q] : o.kind === "unpacked" ? ["in" as const, q] : o.kind === "written_off" ? ["thrown" as const, -q] : o.kind === "counted" ? ["counted" as const, Number(o.d.diff)] : [null, 0]; if (!kind) continue;
      balance += qty; out.push({ at: o.at, kind, batch: String(o.d.batch), qty, by: o.by, second: (o.d.second as string | null | undefined) ?? null, p: o.p, balance });
    }
    return out;
  }

  // ---- a recall: stopped at once, and everyone who received it is told, one by one
  recall(by: string, batch: string, notice: string): MedR<{ people: number }> { const b = this.batch(batch); if (!this.M.can(by, "stock")) return phNo("role"); if (!b) return phNo("unknown"); if (!notice.trim()) return phNo("reason"); if (!this.recalls().includes(batch)) this.M.put(by, "", "hold", { batch, why: "recall", recall: true, notice: notice.trim() }); return { ok: true, people: this.M.received(batch).length }; }
  recalls(): string[] { return [...new Set(this.M.kinds("hold").filter((o) => o.d.recall === true).map((o) => String(o.d.batch)))]; }
  /** Packed and not yet handed over counts too: it is still here and must not leave. */
  toTell(batch: string): { p: string; here: boolean; told: { by: string; at: number } | null }[] {
    const told = new Map(this.M.kinds("told").filter((o) => o.d.batch === batch).map((o) => [this.M.id(o.p), { by: o.by, at: o.at }])), waiting = new Set(this.packed().filter((r) => r.door === null && r.given.some((g) => g.at === r.ready && g.batch === batch)).map((r) => this.M.id(r.p)));
    return this.M.received(batch).map((p) => ({ p, here: waiting.has(p), told: told.get(p) ?? null })).sort((a, b) => Number(!!a.told) - Number(!!b.told));
  }
  told(by: string, batch: string, p: string): MedR { if (!this.M.can(by, "dispense")) return phNo("role"); if (!this.recalls().includes(batch) || !this.M.received(batch).includes(this.M.id(p))) return phNo("unknown"); if (this.toTell(batch).find((x) => x.p === this.M.id(p))?.told) return { ok: true }; this.M.put(by, p, "told", { batch }); return { ok: true }; }

  // ---- what runs low
  level(by: string, item: string, min: number, up_to: number): MedR { if (!this.M.can(by, "stock")) return phNo("role"); if (![min, up_to].every((n) => Number.isSafeInteger(n) && n >= 0) || up_to <= min) return phNo("whole_number"); this.M.put(by, "", "level", { item, min, up_to }); return { ok: true }; }
  /** What the supplier said it really sends of an order, nothing when it refused; null while it has not answered. A refused order is never waited for. */
  agreed: ((ref: string) => readonly { item: string; qty: number }[] | null) | null = null;
  coming(item: string): number { const here = new Set(this.M.kinds("order_here").map((o) => String(o.d.ref))); return this.M.kinds("stock_order").filter((o) => !here.has(String(o.d.ref))).flatMap((o) => this.agreed?.(String(o.d.ref)) ?? (o.d.lines as { item: string; qty: number }[])).filter((l) => l.item === item).reduce((n, l) => n + l.qty, 0); }
  low(): MedLow[] { const L = new Map(this.M.kinds("level").map((o) => [String(o.d.item), o.d as { min: number; up_to: number }])); return [...L].map(([item, l]) => { const usable = this.usable(item), coming = this.coming(item); return { item, usable, min: l.min, coming, order: usable + coming < l.min ? l.up_to - usable - coming : 0 }; }).filter((x) => x.usable < x.min).sort((a, b) => (a.item < b.item ? -1 : 1)); }
  /** Two tablets of one place never give two orders the same number. `again`: the number of an order that follows a delivery with too few.
   *  A draft becomes an order when a person sends it. The supplier sees items and amounts, never a patient. */
  order(by: string, lines: readonly { item: string; qty: number }[], again?: string): MedR<{ ref: string; sent: boolean }> { if (!this.M.can(by, "stock")) return phNo("role"); if (!lines.length || lines.some((l) => !Number.isSafeInteger(l.qty) || l.qty < 1)) return phNo("whole_number"); const pre = `O-${this.M.log.dev.toUpperCase()}-`, ref = again ?? `${pre}${this.M.kinds("stock_order").filter((o) => String(o.d.ref).startsWith(pre) && !String(o.d.ref).endsWith("-R")).length + 1}`, l = lines.map((x) => ({ item: x.item, qty: x.qty })); const sent = (this.M.allows("supplier_link") && this.supplier?.({ ref, lines: l })) || false;   // without the country's yes the list is for the place itself
    this.M.put(by, "", "stock_order", { ref, lines: l }); return { ok: true, ref, sent }; }
  orders(): { ref: string; lines: { item: string; qty: number }[]; here: boolean }[] { const h = new Set(this.M.kinds("order_here").map((o) => String(o.d.ref))); return this.M.kinds("stock_order").map((o) => ({ ref: String(o.d.ref), lines: o.d.lines as { item: string; qty: number }[], here: h.has(String(o.d.ref)) })); }
  /** The delivery is here and counted into its batches (receive); the order is no longer on its way. */
  here(by: string, ref: string): MedR { if (!this.M.can(by, "stock")) return phNo("role"); const o = this.orders().find((x) => x.ref === ref); if (!o) return phNo("unknown"); if (!o.here) this.M.put(by, "", "order_here", { ref }); return { ok: true }; }

  private rx(id: string): MedRx | undefined { return this.M.rx().find((r) => r.id === id); }
  private batch(b: string): MedBatch | undefined { return this.M.stock().find((x) => x.batch === b); }
}
