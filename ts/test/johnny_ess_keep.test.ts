/** Johnny's tasks for LynkEssential's keeping track (every option on screen, piece 2). LynkEssential alone; each figure worked by hand beside it. */
import test from "node:test";
import assert from "node:assert/strict";
import { EssentialKeep } from "../src/essentialkeep.js";
import { LiveEssential, esSample } from "../src/essentiallive.js";
import type { EsQuote } from "../src/essentiallive.js";
import { EssentialView } from "../src/essentialview.js";
import type { EsLook } from "../src/essentialview.js";
import type { OutDoc } from "../src/outputs.js";

const D = 86400, T0 = Date.parse("2027-01-15T08:00:00Z") / 1000, DAY = Math.floor(T0 / D);
const make = (): { k: LiveEssential; K: EssentialKeep; go: (s: number) => void; buy: (detail: string, amount: number, ok?: boolean) => string; get: (detail: string, amount?: number) => EsQuote } => {
  let t = T0, n = 0; const say: ("delivered" | "failed")[] = [], k = new LiveEssential(esSample("RW", "USD", 100, DAY, () => say.shift() ?? "delivered"), "me", () => t), get = (detail: string, amount = 0): EsQuote => k.quote(detail === "20260101" ? { provider: "sp", service: "power_bill", country: "RW", detail } : { provider: "sp", service: "power_token", country: "RW", detail, amount }) as EsQuote;
  return { k, K: new EssentialKeep(k, () => t), go: (s) => { t += s; }, get, buy: (detail, amount, ok = true) => { if (!ok) say.push("failed"); const q = get(detail, amount), r = k.buy(q.id, `k${++n}`, { confirmed: q.must }) as { purchase: string }; k.paid(r.purchase, true); return r.purchase; } };
};
const view = (): { V: EssentialView; press: (a: string) => void; page: () => string; kept: OutDoc[] } => {
  const kept: OutDoc[] = [], k = new LiveEssential(esSample("RW", "USD", 100, DAY), "me", () => T0); let c = 0;
  const V = new EssentialView(k, { t: (w, v) => `${w}${v ? JSON.stringify(v) : ""}`, icon: () => "", lang: () => "en", prefix: "es:", online: () => true, country: () => "RW", now: () => T0, money: (n, cur) => `${cur} ${(n / 100).toFixed(2)}`, decimals: () => 2, phone: (id) => `<input id="${id}">`, number: () => null, chip: (s) => s, pay: (_b, answer) => answer(true), stepUp: (f) => f(), draw: () => undefined, own: { code: () => `c${++c}`, share: null, contact: () => null, keep: (d) => void kept.push(d), rtl: () => false, scan: null } } as EsLook);
  return { V, press: (a) => { assert.ok(V.doAct(`es:${a}`)); }, page: () => V.html().replaceAll("&quot;", '"'), kept };
};

test("ESS-27: looking back by month, and what came back is not counted", () => {
  const { K, go, buy, k } = make(); buy("79927398713", 1000); buy("79927398713", 2000); buy("79927398713", 3000, false); go(20 * D); buy("79927398713", 4000); assert.deepEqual(K.months(), ["2027-02", "2027-01"]); assert.deepEqual(K.back("2027-01", null).sums, [["USD", 3050]], "10.25 and 20.25; the 30.25 came back"); assert.equal(K.back("2027-01", null).rows.length, 3, "all three are seen"); assert.deepEqual(K.back(null, "water").rows, []);
  const f = k.save("Home", { service: "power_token", provider: "sp", country: "RW", detail: "79927398713" }); assert.deepEqual(K.cost(f)!.months, [["2026-09", 0], ["2026-10", 0], ["2026-11", 0], ["2026-12", 0], ["2027-01", 3050], ["2027-02", 4025]]);
});
test("ESS-28: one regular purchase left out, and another rhythm that never goes below today's cost", () => {
  const { k, K, get } = make(), id = k.startRegular(get("79927398713", 1000).id, "week", DAY + 7, 1025); assert.equal(K.leaveOut(id), DAY + 14, "the 22nd is left out, the 29th stays"); assert.equal(K.change(id, "month", 1024), false, "it costs 10.25"); assert.equal(K.change(id, "month", 2000), true); const r = k.regular[0]!; assert.deepEqual([r.first, r.n, r.every, r.most], [DAY + 14, 0, "month", 2000]); assert.equal(K.next(r), DAY + 14); assert.equal(K.leaveOut("none"), null);
});
test("ESS-29: reminders of one's own, and days that were missed do not come back one by one", () => {
  const { K, go } = make(); assert.equal(K.remind(" ", "week", DAY), "name"); assert.equal(K.remind("Rent", "week", DAY - 1), "day"); assert.equal(K.remind("Rent", "week", null), "day"); assert.equal(K.remind("Rent", "week", DAY), "ok"); assert.equal(K.remind("Passport", "once", DAY + 3), "ok"); assert.deepEqual(K.due().map((r) => r.name), ["Rent"]);
  go(24 * D); const rent = K.reminders[0]!; K.done(rent.id); assert.equal(K.day(rent), DAY + 28, "24 days later: the 7th, 14th and 21st day are over, the next is the 28th"); assert.deepEqual(K.due().map((r) => r.name), ["Passport"]); K.done(K.due()[0]!.id); assert.equal(K.reminders.length, 1, "a single one is gone once done");
});
test("ESS-30: a plan's end is worked out from the person's own purchase", () => {
  const { k, K, go } = make(), q = k.quote({ provider: "sa", service: "data", country: "RW", detail: "0780000004", offer: "d1" }) as EsQuote, b = k.buy(q.id, "d", { confirmed: q.must }) as { purchase: string }; k.paid(b.purchase, true); go(3 * D); assert.deepEqual(K.ends(), []); go(D); assert.deepEqual(K.ends().map((x) => [x.purchase.id, x.day]), [[b.purchase, DAY + 7]], "7 days, told from 3 days before"); go(4 * D); assert.deepEqual(K.ends(), []);
});
test("ESS-31: bills together are separate payments, and one paid elsewhere is not asked again", () => {
  const { k, K, get } = make(), a = get("20260101"), b = get("79927398713", 1000), must = [...new Set([...a.must, ...b.must])]; assert.deepEqual(K.together([a, a], "m", must), { refused: "ask_again" }); const r = K.together([a, b], "m", must) as { purchase: string }[]; k.paid(r[0]!.purchase, true); k.paid(r[1]!.purchase, false); assert.deepEqual(r.map((x) => k.buys.get(x.purchase)!.state), ["delivered", "payment_failed"]);
  const f = k.save("Home", { service: "power_bill", provider: "sp", country: "RW", detail: "20260101" }, true); assert.equal(K.bills().length, 1); K.paidElsewhere(f, DAY + 2); assert.equal(K.bills().length, 0); assert.equal(k.billsDue().length, 1, "the provider still shows it until it knows");
});
test("ESS-32: the code on a paper bill, and the whole of keeping track on screen", () => {
  const { V, press, page, kept } = view(); assert.equal(V.readBill("hello"), false); assert.equal(V.readBill("SAMPLE-BILL:20260101"), true); assert.match(page(), /es_s_power_bill/); assert.match(page(), /20260101/); press("check"); for (const s of V.quote!.must) press(`agree:${s}`); press("pay"); assert.match(page(), /es_t_delivered/);
  press("mine"); assert.match(page(), /es_spent\{"amount":"USD 42.00"\}/); press("k:out:csv"); assert.deepEqual(kept[0]!.sections[0]!.table!.rows[0]!.slice(1), ["es_s_power_bill", "Sample Power", { text: "USD 42.00", minor: 4200, decimals: 2 }, "st_confirmed"]); V.input("es:k-month", "2026-12"); assert.match(page(), /es_spent\{"amount":"0"\}/);
  press("home"); press("k:rem"); V.input("es:k-name", "Rent"); V.input("es:k-first", "2027-02-30"); press("k:dorem"); assert.match(page(), /es_e_day/, "30 February does not exist"); V.input("es:k-first", "2027-01-15"); press("k:dorem"); assert.match(page(), /es_rem_today/); press(`k:remdone:${V.keep.reminders[0]!.id}`); assert.doesNotMatch(page(), /es_rem_today/);
  V.k.save("Home", { service: "power_bill", provider: "sp", country: "RW", detail: "20260101" }, true); V.k.save("Lender", { service: "loan_bill", provider: "sl", country: "RW", detail: "L-7" }, true); assert.match(page(), /es_elsewhere/); assert.doesNotMatch(page(), /es_pay_chosen/, "the lender's bill is due in five days, so one bill only"); press(`k:else:${V.k.saved[0]!.id}:${DAY + 2}`); assert.doesNotMatch(page(), /es_elsewhere/);
});
