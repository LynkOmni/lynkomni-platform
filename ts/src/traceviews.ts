/** Views somebody saves of LynkTrace's list, and boards made of them (build section 7B; catalog/shipping.v1.json views). A view is a way
 *  of looking, never a copy; a board is worked out again each time. On ts/src/tracelive.ts and ts/src/traceplus.ts. Whole numbers only. */
import { SHIPPING } from "./shipping.generated.js";
import type { LiveTrace, TrRes, TrShipment } from "./tracelive.js";
import type { LiveTracePlus } from "./traceplus.js";

const TWV = SHIPPING.views, twvNo = (why: string): TrRes => ({ ok: false, why });
export type TwvState = (typeof TWV.states)[number];
export type TwvFigure = (typeof TWV.figures)[number];
/** `text` is looked for in the reference and the places; `days`: expected within so many days from now. */
export interface TwvAsk { state: TwvState | ""; carrier: string; text: string; days: number | null }
export interface TwvView { id: string; name: string; by: string; shared: boolean; ask: TwvAsk }
export interface TwvBoard { id: string; name: string; by: string; shared: boolean; tiles: { view: string; figure: TwvFigure }[] }
/** `value` null: too few to say, or nothing known. `money`: one amount for each currency, never added together. `part`: something is missing in it. */
export interface TwvTile { view: string; figure: TwvFigure; value: number | null; money: { amount: number; currency: string }[]; part: boolean }

export class LiveTraceViews {
  views: TwvView[] = []; boards: TwvBoard[] = []; private n = 0;
  constructor(readonly L: LiveTrace, private X: LiveTracePlus) {}
  private may(who: string, what: "manage" | "read_costs"): boolean { return (SHIPPING.roles[what] as readonly string[]).includes(this.L.people.find((p) => p.id === who)?.role ?? ""); }
  late(s: TrShipment): boolean { const a = this.L.arrival(s.id); return !!a && (s.promised === null ? a.arrive > s.legs.at(-1)!.arrive : a.arrive > s.promised); }
  /** Every state that fits: a shipment on its way may be late and have a problem too. */
  states(s: TrShipment): TwvState[] { const step = this.L.receiverView(s.id)!.step, done = step === "delivered"; return [...(done ? ["delivered" as const] : step === "waiting" ? ["waiting" as const] : ["on_way" as const]), ...(!done && this.late(s) ? ["late" as const] : []), ...(s.issues.some((i) => i.ended === null) ? ["problem" as const] : [])]; }
  find(q: TwvAsk): TrShipment[] {
    const text = q.text.trim().toLowerCase(), now = this.L.now(); return this.L.shipments.filter((s) => (!q.state || this.states(s).includes(q.state)) && (!q.carrier || s.legs.some((l) => l.carrier === q.carrier)) && (!text || [s.ref, ...s.legs.flatMap((l) => [l.from, l.to])].some((x) => x.toLowerCase().includes(text)))
      && (q.days === null || (!this.states(s).includes("delivered") && (this.L.arrival(s.id)?.arrive ?? Infinity) <= now + q.days * 86_400)));
  }
  carriers(): string[] { return [...new Set(this.L.shipments.flatMap((s) => s.legs.map((l) => l.carrier)))].sort((a, b) => (a < b ? -1 : 1)); }
  viewsFor(who: string): TwvView[] { return this.views.filter((v) => v.by === who || v.shared); }
  boardsFor(who: string): TwvBoard[] { return this.boards.filter((b) => b.by === who || b.shared); }
  save(by: string, d: { name: string; shared: boolean; ask: TwvAsk }): TrRes {
    const name = d.name.trim(), q = d.ask; if (!this.L.people.some((p) => p.id === by) || (d.shared && !this.may(by, "manage"))) return twvNo("not_allowed"); if (!name || this.viewsFor(by).some((v) => v.name.toLowerCase() === name.toLowerCase())) return twvNo("view_name");
    if (!q.state && !q.carrier && !q.text.trim() && q.days === null) return twvNo("view_all"); if (q.days !== null && (!Number.isSafeInteger(q.days) || q.days < 0 || q.days > TWV.days_most)) return twvNo("view_days"); if (this.views.filter((v) => v.by === by).length >= TWV.views_most) return twvNo("view_many"); const id = `v${++this.n}`; this.views.push({ id, name, by, shared: d.shared, ask: { ...q, text: q.text.trim() } }); return { ok: true, id };
  }
  /** Taken away by whoever made it. Boards lose the figures that stood on it. */
  drop(by: string, id: string): TrRes { const v = this.views.find((x) => x.id === id); if (!v || v.by !== by) return twvNo("not_allowed"); this.views = this.views.filter((x) => x !== v); for (const b of this.boards) b.tiles = b.tiles.filter((t) => t.view !== id); return { ok: true }; }
  addBoard(by: string, name: string, shared: boolean): TrRes { const n = name.trim(); if (!this.L.people.some((p) => p.id === by) || (shared && !this.may(by, "manage"))) return twvNo("not_allowed"); if (!n || this.boardsFor(by).some((b) => b.name.toLowerCase() === n.toLowerCase())) return twvNo("view_name"); if (this.boards.filter((b) => b.by === by).length >= TWV.boards_most) return twvNo("view_many"); const id = `b${++this.n}`; this.boards.push({ id, name: n, by, shared, tiles: [] }); return { ok: true, id }; }
  dropBoard(by: string, id: string): TrRes { const b = this.boards.find((x) => x.id === id); if (!b || b.by !== by) return twvNo("not_allowed"); this.boards = this.boards.filter((x) => x !== b); return { ok: true }; }
  /** The figures somebody may put on a board: costs only for those who may read costs. */
  figures(who: string): TwvFigure[] { return TWV.figures.filter((f) => !(TWV.money as readonly string[]).includes(f) || this.may(who, "read_costs")); }
  /** A shared board stands only on shared views, or the others would see a figure they cannot open. */
  tile(by: string, board: string, view: string, figure: TwvFigure): TrRes { const b = this.boards.find((x) => x.id === board), v = this.viewsFor(by).find((x) => x.id === view); if (!b || b.by !== by || !this.figures(by).includes(figure)) return twvNo("not_allowed"); if (!v || (b.shared && !v.shared)) return twvNo("view_shared"); if (b.tiles.length >= TWV.tiles_most || b.tiles.some((t) => t.view === view && t.figure === figure)) return twvNo("view_many"); b.tiles.push({ view, figure }); return { ok: true }; }
  untile(by: string, board: string, i: number): TrRes { const b = this.boards.find((x) => x.id === board); if (!b || b.by !== by) return twvNo("not_allowed"); if (!b.tiles[i]) return twvNo("state"); b.tiles.splice(i, 1); return { ok: true }; }
  /** The board now, as this person may see it. */
  show(who: string, board: string): TwvTile[] | null {
    const b = this.boardsFor(who).find((x) => x.id === board); if (!b) return null; const may = this.figures(who);
    return b.tiles.filter((t) => may.includes(t.figure)).flatMap((t): TwvTile[] => {
      const v = this.views.find((x) => x.id === t.view); if (!v) return []; const l = this.find(v.ask), out = (value: number | null, money: TwvTile["money"] = [], part = false): TwvTile[] => [{ view: t.view, figure: t.figure, value, money, part }];
      if (t.figure === "count") return out(l.length); if (t.figure === "pieces") return out(l.reduce((n, s) => n + s.weights.length, 0)); if (t.figure === "late") return out(l.filter((s) => this.states(s).includes("late")).length); if (t.figure === "problems") return out(l.filter((s) => this.states(s).includes("problem")).length);
      if (t.figure === "on_time") { const legs = l.flatMap((s) => s.legs).filter((x) => x.came !== null), ok = legs.filter((x) => x.came! <= x.arrive).length; return out(legs.length < SHIPPING.plus.min_group ? null : Math.floor((ok * 10_000) / legs.length)); }
      if (t.figure === "co2") { const e = l.map((s) => this.X.emissions(s.id)!), known = e.filter((x) => x.legs.some((y) => y.grams !== null)); return out(known.length ? known.reduce((n, x) => n + x.grams, 0) : null, [], e.some((x) => !x.whole)); }
      const sum = new Map<string, number>(); for (const w of this.X.waits()) if (w.cost && l.some((s) => s.id === w.shipment)) sum.set(w.currency, (sum.get(w.currency) ?? 0) + w.cost); return out(sum.size ? null : 0, [...sum].map(([currency, amount]) => ({ amount, currency })).sort((a, c) => (a.currency < c.currency ? -1 : 1)));
    });
  }
}
