import test from "node:test";
import assert from "node:assert/strict";
import { LiveEssential, esSample } from "../src/essentiallive.js";
import type { EsAnswer, EsAsk, EsQuote } from "../src/essentiallive.js";

const T0 = 1_800_000_000, D = 86400, DAY0 = Math.floor(T0 / D);
function make(may = true): { k: LiveEssential; say: EsAnswer["state"][]; go: (s: number) => void; get: (a?: Partial<EsAsk>) => EsQuote; done: (a?: Partial<EsAsk>) => string } {
  const say: EsAnswer["state"][] = []; let t = T0, n = 0;
  const k = new LiveEssential(esSample("RW", "USD", 100, DAY0, () => say.shift() ?? "delivered"), "me", () => t, (_a, _b, at) => ({ num: 13, den: 1, source: "Sample", at }), { may: () => may });
  const get = (a: Partial<EsAsk> = {}): EsQuote => { const q = k.quote({ provider: "sp", service: "power_token", country: "RW", detail: "79927398713", amount: 5000, ...a }); if ("refused" in q) throw new Error(q.refused); return q; };
  const done = (a: Partial<EsAsk> = {}): string => { const q = get(a), r = k.buy(q.id, `k${++n}`, { confirmed: q.must }); if (!("purchase" in r)) throw new Error(JSON.stringify(r)); k.paid(r.purchase, true); return r.purchase; };
  return { k, say, go: (s) => { t += s; }, get, done };
}
test("from the price to the token, once", () => {
  const { k, get } = make(), q = get(); assert.deepEqual([q.pay, q.fee, q.total, q.holder, q.signs], [5000, 25, 5025, "A•• S•••", ["new_detail"]]);
  const r = k.buy(q.id, "a"), id = (r as { purchase: string }).purchase; assert.equal(k.buys.get(id)!.state, "waiting_payment"); assert.equal(k.paid(id, true), "delivered"); assert.deepEqual(k.buy(q.id, "a"), r); assert.equal(k.paid(id, false), "delivered"); assert.equal(k.buys.get(id)!.result!.kind, "token");
});
test("the best value across providers, and what is refused with its reason", () => {
  const { k } = make(); assert.deepEqual(k.compare("data", "RW").map((x) => x.id), ["sa/d10", "sb/b2", "sb/b5", "sa/d3", "sa/d1"]);      // for 1,000 MB: 1.80, 2.00, 2.00, 2.33, 3.00
  assert.deepEqual(k.compare("data", "RW", 4000).map((x) => x.id), ["sb/b5", "sa/d10"]);
  const ask = (a: Partial<EsAsk>): unknown => k.quote({ provider: "sp", service: "power_token", country: "RW", detail: "79927398713", amount: 5000, ...a });
  for (const [a, why] of [[{ detail: "79927398714" }, "check_digit"], [{ detail: "123" }, "length"], [{ detail: "" }, "missing"], [{ amount: 99 }, "amount"], [{ country: "KE" }, "coming_soon"], [{ service: "loan", provider: "sp" }, "partner_decides"], [{ provider: "sa", service: "data", detail: "0780" }, "offer"]] as [Partial<EsAsk>, string][]) assert.deepEqual(ask(a), { refused: why });
});
test("not clear is asked about, not delivered goes back, a rate is held ten minutes", () => {
  const { k, say, go, done, get } = make(); say.push("unknown", "failed"); const a = done(); assert.equal(k.buys.get(a)!.state, "asking"); go(29); k.tick(); assert.equal(k.buys.get(a)!.asked, 0); go(1); k.tick(); assert.equal(k.buys.get(a)!.state, "delivered");
  const b = done({ amount: 6000 }); assert.equal(k.buys.get(b)!.state, "refund_asked"); assert.equal(k.waits().length, 1); k.refunded(b); assert.equal(k.waits().length, 0);
  const q = get({ mine: "RWF", amount: 1000 }); assert.deepEqual([q.pay, q.total], [13000, 13025]); go(600); assert.deepEqual(k.buy(q.id, "z"), { refused: "rate_ended" });
});
test("favourites, reminders, problems and splitting", () => {
  const { k, done, go } = make(); const f = k.save("Home", { service: "power_bill", provider: "sp", country: "RW", detail: "20260101" }, true); assert.deepEqual(k.billsDue().map((x) => [x.saved.id, x.day, x.total]), [[f, DAY0 + 2, 4200]]);
  const p = done(); assert.deepEqual(k.split(p, ["b", "a"]), { me: 1675, a: 1675, b: 1675 }); go(3600); k.report(p, "does_not_work"); k.reportAnswer(p, true); assert.equal(k.buys.get(p)!.state, "refund_asked"); k.forget(f); assert.equal(k.saved.length, 0);
});
test("regular purchases and a household", () => {
  const { k, get, go, done } = make(), q = get(); k.startRegular(q.id, "week", DAY0 + 7, 5025); assert.deepEqual(k.regularDay(), []); go(4 * D); assert.deepEqual(k.regularDay().map((x) => [x.what, x.total]), [["tell", 5025]]); assert.deepEqual(k.regularDay(), []);
  go(3 * D); assert.deepEqual(k.regularDay().map((x) => x.what), ["go"]); assert.equal(k.buys.size, 1); go(8 * D); assert.deepEqual(k.regularDay().map((x) => x.what), ["missed"]); assert.equal(k.buys.size, 1);
  k.setHome({ son: 5000 }); const s = get({ amount: 6000 }), r = k.buy(s.id, "s", { by: "son", confirmed: s.must }) as { purchase: string }; assert.equal(k.buys.get(r.purchase)!.state, "approval"); k.homeAnswer(r.purchase, true); assert.equal(k.paid(r.purchase, true), "delivered"); done({ amount: 7000 });
  assert.throws(() => make(false).k.setHome({ son: 1 }), /plan/);
});
test("offers kept for reading without internet, for a week", () => {
  const { k, go } = make(); k.offers("sa", "data"); go(7 * D); assert.equal(k.offers("sa", "data", false).offers.length, 3); go(D); assert.equal(k.offers("sa", "data", false).offers.length, 0);
});
