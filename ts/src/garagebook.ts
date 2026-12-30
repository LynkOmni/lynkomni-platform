/** What a business keeps for its own repairs (section 7B; catalog/motion.v1.json book): the garages it uses, its parts with how many are
 *  left, work made ready to use again, a service put off with its reason, and the receipts of fills. On ts/src/fleetmore.ts. Whole
 *  numbers and whole minor units only. */
import type { FmoLine, LiveFleetMore } from "./fleetmore.js";
import type { MoRes } from "./motionlive.js";
import { MOTION } from "./motion.generated.js";
import { dwkType } from "./paperkind.js";

const GBK = MOTION.book, gbNo = (why: string): MoRes => ({ ok: false, why }), gbInt = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
export interface GbGarage { id: string; name: string; does: string }
export interface GbPart { id: string; name: string; number: string; price: number; currency: string; left: number }
export interface GbTask { id: string; name: string; currency: string; lines: FmoLine[] }
export interface GbOff { plan: string; until: string; why: string; by: string; day: string }
export interface GbReceipt { id: string; fill: string; name: string; type: string; data: Uint8Array; by: string; t: number }

export class LiveGarageBook {
  garages: GbGarage[] = []; parts: GbPart[] = []; tasks: GbTask[] = []; offs: GbOff[] = []; receipts: GbReceipt[] = []; private n = 0;
  constructor(readonly E: LiveFleetMore, private today: () => string) {}
  private role(who: string): string { return this.E.M.people.find((p) => p.id === who)?.role ?? ""; }
  private boss(who: string): boolean { return (MOTION.roles.manage as readonly string[]).includes(this.role(who)); }
  private id(p: string): string { return `${p}${++this.n}`; }

  addGarage(by: string, name: string, does = ""): MoRes { const x = name.trim(); if (!this.boss(by)) return gbNo("not_allowed"); if (!x) return gbNo("name_missing"); if (this.garages.some((g) => g.name.toLowerCase() === x.toLowerCase())) return gbNo("name_taken"); if (this.garages.length >= GBK.garages_most) return gbNo("too_many"); const id = this.id("g"); this.garages.push({ id, name: x, does: does.trim() }); return { ok: true, id }; }
  dropGarage(by: string, id: string): MoRes { if (!this.boss(by)) return gbNo("not_allowed"); this.garages = this.garages.filter((g) => g.id !== id); return { ok: true }; }

  /** The same name again corrects its number, price and how many are left. */
  setPart(by: string, d: { name: string; number: string; price: number; currency: string; left: number }): MoRes {
    const name = d.name.trim(); if (!this.boss(by)) return gbNo("not_allowed"); if (!name) return gbNo("name_missing"); if (!gbInt(d.price)) return gbNo("amount"); if (!gbInt(d.left)) return gbNo("not_whole"); if (!/^[A-Z]{3}$/.test(d.currency)) return gbNo("currency");
    const old = this.parts.find((p) => p.name.toLowerCase() === name.toLowerCase()); if (old) { Object.assign(old, { number: d.number.trim(), price: d.price, currency: d.currency, left: d.left }); return { ok: true, id: old.id }; } if (this.parts.length >= GBK.parts_most) return gbNo("too_many"); const id = this.id("p"); this.parts.push({ id, name, number: d.number.trim(), price: d.price, currency: d.currency, left: d.left }); return { ok: true, id };
  }
  dropPart(by: string, id: string): MoRes { if (!this.boss(by)) return gbNo("not_allowed"); this.parts = this.parts.filter((p) => p.id !== id); return { ok: true }; }
  /** Pieces go on an open work order at today's price; never more than there are, and never in another currency. */
  usePart(by: string, work: string, part: string, pieces: number): MoRes {
    const p = this.parts.find((x) => x.id === part), w = this.E.work.find((x) => x.id === work); if (!this.boss(by)) return gbNo("not_allowed"); if (!p || !w || w.done) return gbNo("state"); if (!gbInt(pieces) || pieces < 1) return gbNo("not_whole"); if (pieces > p.left) return gbNo("too_few"); if (p.currency !== w.currency) return gbNo("currency");
    const r = this.E.addLine(by, work, { kind: "part", name: `${p.name}${p.number ? ` (${p.number})` : ""} × ${pieces}`, amount: p.price * pieces }); if (r.ok) p.left -= pieces; return r;
  }

  /** Keeps the lines of a work order to use again. */
  saveTask(by: string, name: string, work: string): MoRes { const w = this.E.work.find((x) => x.id === work), x = name.trim(); if (!this.boss(by)) return gbNo("not_allowed"); if (!x) return gbNo("name_missing"); if (!w?.lines.length) return gbNo("no_lines"); if (this.tasks.some((t) => t.name.toLowerCase() === x.toLowerCase())) return gbNo("name_taken"); if (this.tasks.length >= GBK.tasks_most) return gbNo("too_many"); const id = this.id("t"); this.tasks.push({ id, name: x, currency: w.currency, lines: w.lines.map((l) => ({ ...l })) }); return { ok: true, id }; }
  dropTask(by: string, id: string): MoRes { if (!this.boss(by)) return gbNo("not_allowed"); this.tasks = this.tasks.filter((t) => t.id !== id); return { ok: true }; }
  /** All its lines or none. */
  useTask(by: string, work: string, task: string): MoRes { const t = this.tasks.find((x) => x.id === task), w = this.E.work.find((x) => x.id === work); if (!this.boss(by)) return gbNo("not_allowed"); if (!t || !w || w.done) return gbNo("state"); if (t.currency !== w.currency) return gbNo("currency"); if (w.lines.length + t.lines.length > MOTION.desk.work.lines_most) return gbNo("too_many"); for (const l of t.lines) this.E.addLine(by, work, { ...l }); return { ok: true }; }

  // ---- a service put off ----
  /** Only a service that is soon or due, for a few days, with the reason. It stays on the list as due; nothing is hidden. */
  putOff(by: string, plan: string, days: number, why: string): MoRes {
    const s = this.E.M.due().find((x) => x.plan === plan); if (!this.boss(by)) return gbNo("not_allowed"); if (!s || s.state === "ok") return gbNo("state"); if (!gbInt(days) || days < 1 || days > GBK.off_days) return gbNo("day"); if (!why.trim()) return gbNo("reason_missing"); const day = this.today(), until = new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
    this.offs = this.offs.filter((o) => o.plan !== plan); this.offs.push({ plan, until, why: why.trim(), by, day }); return { ok: true };
  }
  /** Gone once its day came, or once the service was done. */
  off(plan: string): GbOff | null { const o = this.offs.find((x) => x.plan === plan), s = this.E.M.due().find((x) => x.plan === plan); return o && s && s.state !== "ok" && this.today() < o.until ? o : null; }

  // ---- receipts of fills ----
  /** One receipt for a fill, by whoever wrote the fill down. Its kind comes from its bytes. */
  receipt(by: string, fill: string, f: { name: string; data: Uint8Array }): MoRes { const x = this.E.M.fills.find((y) => y.id === fill), type = dwkType(f.data); if (!x || x.by !== by) return gbNo("not_allowed"); if (this.receipts.some((r) => r.fill === fill)) return gbNo("already_there"); if (!type || !(MOTION.week.paper_types as readonly string[]).includes(type)) return gbNo("type"); if (f.data.length > MOTION.week.paper_bytes) return gbNo("too_big"); const id = this.id("r"); this.receipts.push({ id, fill, name: f.name.trim().slice(0, 120), type, data: f.data, by, t: this.E.M.now() }); return { ok: true, id }; }
  receiptOf(who: string, fill: string): GbReceipt | null { const r = this.receipts.find((x) => x.fill === fill); return r && ((MOTION.roles.read_costs as readonly string[]).includes(this.role(who)) || r.by === who) ? r : null; }
  tidy(): number { const n = this.receipts.length, now = this.E.M.now(); this.receipts = this.receipts.filter((r) => now - r.t <= MOTION.week.keep_days * 86_400); return n - this.receipts.length; }
}
