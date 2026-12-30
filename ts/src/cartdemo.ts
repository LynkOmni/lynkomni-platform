/** The Business app's place for LynkCart on sample data: the seller's side (ts/src/cartdesk.ts) with a sandbox that answers as the cloud
 *  would (services/cart.py). A page's later part: the first screen never waits for it. */
import { parseAmount } from "./enterprise.js";
import { CHECKOUT } from "./checkout.generated.js";
import { CartDesk } from "./cartdesk.js";
import type { CdAsk, CdData, CdLook } from "./cartdesk.js";

export type CpLook = Omit<CdLook, "parse" | "typed">;
const cpLook = (o: CpLook): CdLook => ({ ...o, parse: (x, cur) => parseAmount(x, cur ? cpDigits(cur) : o.decimals), typed: (n, cur) => { const d = cur ? cpDigits(cur) : o.decimals, s = String(n).padStart(d + 1, "0"); return d ? `${s.slice(0, -d)}.${s.slice(-d)}` : s; } });
const CP_LINK = "https://pay.lynkomni.com/link#SAMPLE", CP_TOKEN = "3f9a1c7e5b2d48069ac1f0e7d6b35a92";
const cpDay = (days: number): string => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

/** The decimals of a currency, as the device knows them. */
const cpDigits = (cur: string): number => new Intl.NumberFormat("en", { style: "currency", currency: cur }).resolvedOptions().maximumFractionDigits ?? 2;
export function cpSample(goods: readonly { name: string; price: number }[], ways: readonly string[], has: CdData["has"]): CdData {
  const g = (i: number): { name: string; price: number } => goods[i % goods.length]!;
  const pays: CdData["pays"] = {}, paid = (id: string, amount: number, day: number, o: Partial<CdData["pays"][string][number]> = {}): CdData["pays"][string][number] => ({ id, amount, state: "confirmed", day: cpDay(-day), lines: [], told: false, terms: false, ...o });
  pays["l0"] = [paid("p1", 2 * g(2).price + g(4).price, 0, { lines: [{ name: g(2).name, n: 2 }, { name: g(4).name, n: 1 }], told: true, terms: true, copy: "Market Street", bill: "INV-000031" }), paid("p2", g(2).price, 1, { lines: [{ name: g(2).name, n: 1 }], told: true, terms: true, noBill: true }), paid("p3", 3 * g(4).price, 1, { state: "failed", lines: [{ name: g(4).name, n: 3 }] })]; pays["l2"] = [paid("p4", 5 * g(5).price, 3)]; pays["l3"] = [paid("p5", 6 * g(1).price, 6)];
  return { has, goods: goods.slice(0, 6).map((x, i) => ({ ref: `g${i}`, ...x })), rules: { terms: "", returns: "", reach: "" }, pays, payWays: ways.slice(0, 6), links: [{ id: "l0", kind: "sale", what: `${g(2).name}, ${g(4).name}`, total: null, paid: 3 * g(2).price + g(4).price, state: "open", url: CP_LINK, ends: cpDay(20), times: { n: 2, most: 40 }, setup: { goods: [2, 4].map((i) => ({ ref: `g${i}`, name: g(i).name, price: g(i).price, least: 0, most: 10 })), asks: { name: "must", phone: "must", address: "must" }, code: "SAVE10", times: 40, bill: true }, copies: [{ name: "Market Street" }], history: [{ day: cpDay(-2), what: ["times", "code"] }] }, { id: "l1", kind: "pay_link", what: g(3).name, total: 12 * g(3).price, paid: 0, state: "open", url: CP_LINK }, { id: "l2", kind: "pay_link", what: g(5).name, total: 20 * g(5).price, paid: 5 * g(5).price, state: "part_paid", url: CP_LINK }, { id: "l3", kind: "pay_link", what: g(1).name, total: 6 * g(1).price, paid: 6 * g(1).price, state: "paid", url: CP_LINK }],
    codes: [{ text: "SAVE10", off_bp: 1000, off: null, least: 0, lastDay: cpDay(20), most_uses: 200, each_once: true, uses: 37, ended: false }, { text: "OPENING", off_bp: null, off: g(0).price, least: 10 * g(0).price, lastDay: "", most_uses: null, each_once: false, uses: 112, ended: true }],
    plans: [{ id: "s1", what: g(4).name, amount: 8 * g(4).price, every: "month", trial: 14, most: 10 * g(4).price, other: { every: "year", amount: 80 * g(4).price, most: 80 * g(4).price }, noWay: true, free: 4, buyers: 23, next: cpDay(3), over: 0, open: true, url: CP_LINK }],
    page: { key: "all", opened: 412, went_on: 301, asked: 268, paid: 241 }, ways: ways.slice(0, 4).map((key, i) => { const asked = [140, 92, 33, 3][i]!; return { key, opened: asked, went_on: asked, asked, paid: [129, 81, 29, 2][i]! }; }), test: null, domain: null };
}
export class CartDemo {
  readonly desk: CartDesk; private n = 0; private saved = ""; private changed = ""; private sample = ["", ""];
  constructor(goods: readonly { name: string; price: number }[], ways: readonly string[], has: CdData["has"]) { this.desk = new CartDesk(cpSample(goods, ways, has)); }
  html(o: CpLook): string { return this.desk.html(cpLook(o)); }
  input(k: string, v: string): void { this.desk.input(k, v); }
  /** What to copy, or nothing. */
  act(a: string, look: CpLook): string | null {
    this.saved = look.t("ckd_l_saved"); this.changed = look.t("ckd_l_changed"); this.sample = [look.t("ck_l_name_hint"), look.t("ck_l_address_hint")]; const ask = this.desk.act(a, cpLook(look)); if (ask) this.answer(ask); return null;
  }
  /** The sandbox's answer, as the cloud gives it. */
  answer(a: CdAsk): void {
    const d = this.desk.d, id = `n${++this.n}`, done = (): void => { const made = a.what === "link" || a.what === "plan" ? CP_LINK : ""; this.desk.show(this.desk.tab); this.desk.made = made; };
    if (a.what === "link") { d.links.unshift({ id, kind: a.kind, what: a.about, total: a.amount, paid: 0, state: "open", url: CP_LINK, ends: cpDay(a.setup.days ?? CHECKOUT.link.default_days), times: a.setup.times ? { n: 0, most: a.setup.times } : null, setup: a.setup }); done(); }
    if (a.what === "change") { const x = d.links.find((y) => y.id === a.id)!, had = (x.setup ?? {}) as Record<string, unknown>, now = a.setup as Record<string, unknown>, same = (v: unknown): string => v === undefined || v === null || v === false || v === "" || (Array.isArray(v) && !v.length) ? "" : Array.isArray(v) || typeof v !== "object" ? JSON.stringify(v) : JSON.stringify(Object.entries(v as object).filter(([, y]) => y && y !== "off").sort(([p], [q]) => (p < q ? -1 : 1))).replace(/^\[\]$/, ""), what = [...(a.about !== x.what ? ["about"] : []), ...(a.amount !== x.total ? ["amount"] : []), ...Object.keys(now).filter((k) => same(now[k]) !== same(had[k]))]; Object.assign(x, { what: a.about, total: a.amount, setup: a.setup, times: a.setup.times ? { n: x.times?.n ?? 0, most: a.setup.times } : null, ...(a.setup.days ? { ends: cpDay(a.setup.days) } : {}), ...(what.length ? { history: [{ day: cpDay(0), what }, ...(x.history ?? [])] } : {}) }); this.desk.show("links"); this.desk.open = a.id; this.desk.told = { level: "success", text: this.changed }; }
    if (a.what === "restart") { const x = d.links.find((y) => y.id === a.id)!; x.state = x.paid && x.total !== null ? "part_paid" : "open"; x.ends = cpDay(CHECKOUT.link.default_days); x.history = [{ day: cpDay(0), what: ["on"] }, ...(x.history ?? [])]; }
    if (a.what === "copy") { const x = d.links.find((y) => y.id === a.id)!; x.copies = [...(x.copies ?? []), { name: a.name }]; this.desk.f["copy"] = ""; this.desk.made = CP_LINK; }
    if (a.what === "again") this.desk.made = CP_LINK;
    if (a.what === "told") this.desk.answers = { id: a.id, told: { name: this.sample[0]!, phone: "+1 555 0100", address: this.sample[1]!, answers: [] } };
    if (a.what === "rules") { d.rules = a.rules; this.desk.told = { level: "success", text: this.saved }; }
    if (a.what === "stop") d.links.find((x) => x.id === a.id)!.state = "stopped";
    if (a.what === "code") { d.codes.unshift({ ...a.rule, uses: 0, ended: false }); done(); }
    if (a.what === "end_code") d.codes.find((c) => c.text === a.text && !c.ended)!.ended = true;
    if (a.what === "plan") { d.plans.unshift({ id, what: a.about, amount: a.amount, every: a.every, trial: a.trial, most: a.most, other: a.other, noWay: a.noWay, once: a.once, buyers: 0, next: "", over: 0, open: true, url: CP_LINK }); done(); }
    if (a.what === "close_plan") d.plans.find((p) => p.id === a.id)!.open = false;
    if (a.what === "test") d.test = { a: { n: 0, paid: 0 }, b: { n: 0, paid: 0 } };
    if (a.what === "domain") d.domain = { host: a.host, token: CP_TOKEN, on: false, asked: false };
    if (a.what === "check" && d.domain) { if (d.domain.asked) d.domain.on = true; else d.domain.asked = true; }      // the record is found the second time, as when it takes a while
  }
}
