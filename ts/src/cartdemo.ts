/** The Business app's place for LynkCart on sample data: the seller's side (ts/src/cartdesk.ts) with a sandbox that answers as the cloud
 *  would (services/cart.py). A page's later part: the first screen never waits for it. */
import { parseAmount } from "./enterprise.js";
import { CartDesk } from "./cartdesk.js";
import type { CdAsk, CdData, CdLook } from "./cartdesk.js";

export type CpLook = Omit<CdLook, "parse"> & { decimals: number };
const cpLook = (o: CpLook): CdLook => ({ ...o, parse: (x) => parseAmount(x, o.decimals) });
const CP_LINK = "https://pay.lynkomni.com/link#SAMPLE", CP_TOKEN = "3f9a1c7e5b2d48069ac1f0e7d6b35a92";
const cpDay = (days: number): string => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

export function cpSample(goods: readonly { name: string; price: number }[], ways: readonly string[], has: CdData["has"]): CdData {
  const g = (i: number): { name: string; price: number } => goods[i % goods.length]!;
  return { has, links: [{ id: "l1", kind: "pay_link", what: g(3).name, total: 12 * g(3).price, paid: 0, state: "open", url: CP_LINK }, { id: "l2", kind: "pay_link", what: g(5).name, total: 20 * g(5).price, paid: 5 * g(5).price, state: "part_paid", url: CP_LINK }, { id: "l3", kind: "pay_link", what: g(1).name, total: 6 * g(1).price, paid: 6 * g(1).price, state: "paid", url: CP_LINK }],
    codes: [{ text: "SAVE10", off_bp: 1000, off: null, least: 0, lastDay: cpDay(20), most_uses: 200, each_once: true, uses: 37, ended: false }, { text: "OPENING", off_bp: null, off: g(0).price, least: 10 * g(0).price, lastDay: "", most_uses: null, each_once: false, uses: 112, ended: true }],
    plans: [{ id: "s1", what: g(4).name, amount: 8 * g(4).price, every: "month", trial: 14, most: 10 * g(4).price, buyers: 23, next: cpDay(3), over: 0, open: true, url: CP_LINK }],
    page: { key: "all", opened: 412, went_on: 301, asked: 268, paid: 241 }, ways: ways.slice(0, 4).map((key, i) => { const asked = [140, 92, 33, 3][i]!; return { key, opened: asked, went_on: asked, asked, paid: [129, 81, 29, 2][i]! }; }), test: null, domain: null };
}
export class CartDemo {
  readonly desk: CartDesk; private n = 0;
  constructor(goods: readonly { name: string; price: number }[], ways: readonly string[], has: CdData["has"]) { this.desk = new CartDesk(cpSample(goods, ways, has)); }
  html(o: CpLook): string { return this.desk.html(cpLook(o)); }
  input(k: string, v: string): void { this.desk.input(k, v); }
  /** What to copy, or nothing. */
  act(a: string, look: CpLook): string | null {
    if (a === "copy") return this.desk.made; if (a === "value") return this.desk.d.domain?.token ?? null;
    const ask = this.desk.act(a, cpLook(look)); if (ask) this.answer(ask); return null;
  }
  /** The sandbox's answer, as the cloud gives it. */
  answer(a: CdAsk): void {
    const d = this.desk.d, id = `n${++this.n}`, done = (): void => { const made = a.what === "link" || a.what === "plan" ? CP_LINK : ""; this.desk.show(this.desk.tab); this.desk.made = made; };
    if (a.what === "link") { d.links.unshift({ id, kind: a.kind, what: a.about, total: a.amount, paid: 0, state: "open", url: CP_LINK }); done(); }
    if (a.what === "stop") d.links.find((x) => x.id === a.id)!.state = "stopped";
    if (a.what === "code") { d.codes.unshift({ ...a.rule, uses: 0, ended: false }); done(); }
    if (a.what === "end_code") d.codes.find((c) => c.text === a.text && !c.ended)!.ended = true;
    if (a.what === "plan") { d.plans.unshift({ id, what: a.about, amount: a.amount, every: a.every, trial: a.trial, most: a.most, buyers: 0, next: "", over: 0, open: true, url: CP_LINK }); done(); }
    if (a.what === "close_plan") d.plans.find((p) => p.id === a.id)!.open = false;
    if (a.what === "test") d.test = { a: { n: 0, paid: 0 }, b: { n: 0, paid: 0 } };
    if (a.what === "domain") d.domain = { host: a.host, token: CP_TOKEN, on: false, asked: false };
    if (a.what === "check" && d.domain) { if (d.domain.asked) d.domain.on = true; else d.domain.asked = true; }      // the record is found the second time, as when it takes a while
  }
}
