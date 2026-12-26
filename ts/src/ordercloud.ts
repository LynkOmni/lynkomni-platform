/** One order with several sellers, against the cloud (LL; section 8; blueprint 64.12.12): the page's side of the order calls of services/layout_door.py, used by ts/src/planget.ts
 *  on a real page. Who can do it, each price, each state and each plan of paying come from the cloud; nothing here is decided on the device, nothing waits here for later, and a
 *  payment or a refund is only ever the partner's own answer that the cloud wrote. Without a connection nothing is sent, and the page says so. */
import type { LcAnswer, LcCall } from "./layoutcloud.js";
import type { LmTerms } from "./layoutmoney.js";
import type { LoOrder, LoPart, LoState } from "./layoutorder.js";
import type { LwSetting, LwTake } from "./layoutways.js";
import type { PcNeed } from "./plancount.js";
import type { PtTalk } from "./plantalk.js";

export type OcGroup = "hall" | "hire" | "planner" | "crew";
export interface OcOffer { id: string; seller: string; name: string; price: number; free_days: number; keep_bp: number; parts: boolean; metres: number; stars: number; most?: number; has?: number[]; part: Record<string, unknown> }
export interface OcAsk { day: number; need: { people: number; w: number; h: number }; needs: readonly PcNeed[]; people: Record<string, number>; quarters: number }
/** What came to this business as a seller: counts, date and area, and nobody's name. */
export interface OcIn { ref: string; earning: string; day: number; area: string; people: number; things: PcNeed[]; state: LoState; terms: LmTerms; talk: PtTalk | null }
export interface OcTakes { takes: (LwTake & { state?: string })[]; stopped: boolean; /** How both countries together let it be paid, as far as somebody checked it. */ setting?: LwSetting }
export interface OcHost { cur: () => string; after: () => void; refused: (why: string) => void; key?: () => string }

const ocKey = (): string => [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(16).padStart(2, "0")).join("");
export class OrderCloud {
  draw(): void { this.h.after(); }
  /** A word of this page for something new, so that the same press twice counts once. */
  key(): string { return (this.h.key ?? ocKey)(); }
  offers: Partial<Record<OcGroup, OcOffer[]>> = {}; /** Asked, and not yet answered. */ busy = false; order: LoOrder | null = null; talks: Record<string, PtTalk> = {}; plans: Record<string, OcTakes> = {}; private asked = ""; private sending = "";
  constructor(private call: LcCall, private h: OcHost) {}
  /** The cloud's answer, or null after it was said why not. */
  private async ask(op: string, a: Record<string, unknown>): Promise<LcAnswer | null> {
    this.busy = true; try { const r = await this.call(op, a); if (r.ok) return r; this.h.refused(r.why ?? ""); if (r.why === "changed") setTimeout(() => void this.see(), 0); return null; } catch { this.h.refused("offline"); return null; } finally { this.busy = false; }
  }
  /** Any other question of a page about this layout; null after it was said why not. */
  async say(op: string, a: Record<string, unknown> = {}): Promise<LcAnswer | null> { const r = await this.ask(op, a); this.h.after(); return r; }
  /** Who can do it for this layout on this day: asked once for each layout and day, and again when either changed. */
  look(a: OcAsk): void {
    const k = JSON.stringify(a); if (k === this.asked) return; this.asked = k; this.offers = {};
    void this.ask("offers", { day: a.day, need: a.need, needs: a.needs.map(({ item, size, n }) => ({ item, size, n })), people: a.people, quarters: a.quarters, cur: this.h.cur() }).then((r) => { if (this.asked !== k) return; if (r) this.offers = r["offers"] as typeof this.offers; else this.asked = ""; this.h.after(); });
  }
  get waiting(): boolean { return this.busy && !Object.keys(this.offers).length; }
  private took(r: LcAnswer | null): boolean {
    if (!r) { this.h.after(); return false; } const o = r["order"] as (Omit<LoOrder, "answers"> & { answers?: LoOrder["answers"] }) | undefined; if (o) this.order = { ...o, answers: o.answers ?? {} }; if (r["talks"]) this.talks = r["talks"] as typeof this.talks; if (r["takes"]) this.plans = r["takes"] as typeof this.plans; this.h.after(); return true;
  }
  /** Send: the order is made and goes out in one press; pressed twice after a bad connection it is still one order. */
  async send(a: OcAsk & { area: string; layout?: string }, l: readonly { id: string; offer: OcOffer; pay: LoPart["pay"] }[]): Promise<boolean> {
    if (this.busy) return false; this.sending ||= (this.h.key ?? ocKey)(); const parts = Object.fromEntries(l.map((x) => [x.id, { ...x.offer.part, pay: x.pay }]));
    const r = await this.ask("make", { key: this.sending, day: a.day, need: a.need, area: a.area, cur: this.h.cur(), parts, ...(a.layout ? { layout: a.layout } : {}) }); if (!this.took(r)) return false; const ok = this.took(await this.ask("send", { ref: this.order!.ref })); if (ok) this.sending = ""; else this.order = null; return ok;
  }
  /** What is said about the order as it stands: again after a while, as long as somebody still has to answer. */
  async see(): Promise<void> { const o = this.order; if (o && !this.busy) this.took(await this.ask("see", { ref: o.ref })); }
  private mine(op: string, a: Record<string, unknown> = {}): Promise<boolean> { const o = this.order; return !o || this.busy ? Promise.resolve(false) : this.ask(op, { ref: o.ref, ...a }).then((r) => this.took(r)); }
  /** Another seller for a part that fell away: it goes out when Send is pressed once more. */
  async other(part: string, offer: OcOffer): Promise<string> { const o = this.order; if (!o || this.busy) return ""; const r = await this.ask("replace", { ref: o.ref, part, new: offer.part }); return this.took(r) ? String(r!["id"]) : ""; }
  again(): Promise<boolean> { return this.mine("send"); }
  /** What is taken on which day, by the ways of both countries. */
  async plan(parts: Record<string, number>): Promise<void> { const o = this.order; if (!o || this.busy) return; const r = await this.ask("plans", { ref: o.ref, parts }); if (r) this.plans = Object.fromEntries(Object.entries(r["plans"] as Record<string, { takes: LwTake[]; setting: LwSetting }>).map(([i, x]) => [i, { takes: x.takes, stopped: false, setting: x.setting }])); this.h.after(); }
  /** seen: the total that stood on the screen; notice: the country's own words were read. */
  private planned = "";
  /** The plans of what is agreed, asked once for each order as it stands. */
  ready(): void { const o = this.order, k = o ? `${o.ref}|${o.parts.map((p) => `${p.id}${p.state}`).join()}` : ""; if (!o || this.busy || this.planned === k || !o.parts.some((p) => p.state === "agreed" && p.pay === "online")) return; this.planned = k; void this.plan({}); }
  pay(seen: number, parts: Record<string, number>, notice: boolean): Promise<boolean> { return this.mine("pay", { seen, parts, notice }); }
  cancel(part: string): Promise<boolean> { return this.mine("cancel", { part }); }
  good(part: string): Promise<boolean> { return this.mine("good", { part }); }
  async byHand(part: string): Promise<void> { if (await this.mine("by_hand", { part })) await this.see(); }
  async claim(part: string, asks: number, why: string): Promise<void> { if (await this.mine("dispute", { part, asks, why })) await this.see(); }
  async take(part: string): Promise<void> { if (await this.mine("take", { part })) await this.see(); }
  outside(part: string): Promise<boolean> { return this.mine("outside", { part }); }
  // ---- the other side: this business is the seller
  inbox: OcIn[] = []; private had = false;
  async asks(): Promise<void> { if (this.busy) return; this.had = true; const r = await this.ask("asked", {}); if (r) this.inbox = r["asked"] as OcIn[]; this.h.after(); }
  /** Once when the page opens; later by asks(). */
  first(): void { if (!this.had) void this.asks(); }
  /** Yes to exactly the share that stands there, or no. */
  async reply(ref: string, yes: boolean): Promise<void> { const x = this.inbox.find((y) => y.ref === ref); if (x && !this.busy && (await this.ask("reply", { ref, share: x.terms.share, yes }))) await this.asks(); else this.h.after(); }
  /** All that was asked back, or an offer of less. */
  async answer(ref: string, amount: number): Promise<void> { const i = ref.lastIndexOf("|"); if (!this.busy && (await this.ask("answer", { ref: ref.slice(0, i), part: ref.slice(i + 1), amount }))) await this.asks(); else this.h.after(); }
  clean(): void { this.order = null; this.talks = {}; this.plans = {}; this.asked = ""; this.offers = {}; this.sending = ""; }
}
