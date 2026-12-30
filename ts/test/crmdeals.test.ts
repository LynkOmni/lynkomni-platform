/** Deals, piece 3 of LynkCRM's options (ts/src/deallive.ts): own step names and reasons, goods, quiet deals, copying, and the figures.
 *  Every expected figure is worked by hand beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveCRM } from "../src/crmlive.js";
import { LiveDeals, dealLine } from "../src/deallive.js";

function make() {
  let day = "2026-11-01"; const people = [{ id: "o", role: "owner", team: "t" }, { id: "s", role: "staff", team: "t" }, { id: "z", role: "staff", team: "u" }], C = new LiveCRM(people, () => day), a = C.addAccount({ name: "Halden" }, "o").id!, D = new LiveDeals(C, people);
  D.savePipeline({ id: "p", name: "Shop", chances: {}, exit: {}, playbook: {}, names: { qualified: " Tasted " }, quiet: 14 }, "o");
  const open = (name: string, source: string, amount = 1000, currency = "USD"): number => Number(D.open({ name, account: a, pipeline: "p", amount, currency, close: "2027-01-31", source }, "s").id);
  return { D, a, open, at: (d: string) => { day = d; } };
}
test("own names for the steps and own reasons, set by the owner or a manager", () => {
  const { D, open } = make(); assert.equal(D.stepName("p", "qualified"), "Tasted"); assert.equal(D.stepName("p", "new"), "");
  assert.equal(D.savePipeline({ id: "q", name: "Q", chances: {}, exit: {}, playbook: {}, names: { nowhere: "x" } }, "o").why, "dl_why_names"); assert.equal(D.savePipeline({ id: "q", name: "Q", chances: {}, exit: {}, playbook: {}, quiet: 0 }, "o").why, "dl_why_quiet");
  assert.equal(D.setReasons({ won: ["Taste"], lost: [] }, "s").why, "dl_why_access"); assert.ok(D.setReasons({ won: ["Taste", "price", "Taste "], lost: ["Moved away"] }, "o").ok); assert.deepEqual(D.ownReasons, { won: ["Taste"], lost: ["Moved away"] });
  const n = open("A", ""); assert.equal(D.move(n, "lost", "s", { reason: "Taste" }).why, "dl_why_reason", "a reason for winning does not explain a loss"); assert.ok(D.move(n, "won", "s", { reason: "Taste" }).ok);
});
test("goods add up, each line rounded once, and the amount follows them", () => {
  assert.equal(dealLine({ text: "a", qty: 2500, price: 333, off: 0 }), 833, "2.5 x 3.33 = 8.325, up to 8.33"); assert.equal(dealLine({ text: "a", qty: 3000, price: 1999, off: 1000 }), 5397, "59.97 less a tenth is 53.973");
  const { D, open } = make(), n = open("A", ""); assert.ok(D.setGoods(n, [{ text: " Oven ", qty: 2500, price: 333, off: 0 }, { text: "Fit", qty: 3000, price: 1999, off: 1000 }], "s").ok); assert.equal(D.deal(n)!.amount, 6230, "833 + 5397"); assert.equal(D.deal(n)!.goods![0]!.text, "Oven");
  assert.equal(D.setGoods(n, [{ text: "x", qty: 0, price: 1, off: 0 }], "s").why, "dl_why_goods"); assert.equal(D.setGoods(n, [], "z").why, "dl_why_access"); D.setGoods(n, [], "s"); assert.equal(D.deal(n)!.amount, 6230, "taking the goods off leaves the amount");
  D.setGoods(n, [{ text: "Oven", qty: 1000, price: 500, off: 0 }], "s"); D.move(n, "won", "s", { reason: "price" }); assert.equal(D.setGoods(n, [], "s").why, "dl_why_won");
  const c = Number(D.copy(n, "A again", "2027-06-30", "s").id); assert.deepEqual([D.deal(c)!.amount, D.deal(c)!.stage, D.deal(c)!.goods!.length], [500, "new", 1]); D.setGoods(c, [], "s"); assert.equal(D.deal(n)!.goods!.length, 1, "the first keeps its own");
});
test("a deal is quiet after more than the pipeline's days without a word", () => {
  const { D, open, at } = make(), n = open("A", ""), d = D.deal(n)!; at("2026-11-15"); assert.equal(D.quietDays(d), null, "14 days is still fine"); at("2026-11-16"); assert.equal(D.quietDays(d), 15); assert.equal(D.quietDays(d, "2026-11-10"), null, "a call was written down on the 10th"); D.move(n, "lost", "s", { reason: "price" }); at("2027-02-01"); assert.equal(D.quietDays(d), null, "a closed deal is never quiet");
});
test("the figures: steps, won against lost, days and where deals came from", () => {
  const { D, open, at } = make(), a = open("A", "form", 1000), b = open("B", "form", 2000), c = open("C", "event", 3000, "EUR"), d = open("D", "");
  at("2026-11-05"); D.move(a, "qualified", "s"); D.move(b, "qualified", "s");              // 4 days in new, twice
  at("2026-11-09"); D.move(c, "lost", "s", { reason: "price" });                            // 8 days in new, lost there
  at("2026-11-11"); D.move(a, "won", "s", { reason: "price" });                             // 6 days in qualified; 10 days in all
  at("2026-11-13"); D.move(b, "new", "s");                                                  // back: 8 days in qualified, not on
  const f = D.figures("s"), step = (x: string) => f.steps.find((s) => s.stage === x)!;
  assert.deepEqual([f.deals, f.won, f.lost, f.open, f.daysWon, f.daysLost, f.winBp], [4, 1, 1, 2, 10, 8, 5000]);
  assert.deepEqual(step("new"), { stage: "new", reached: 4, on: 2, lost: 1, waiting: 2, days: 5 }, "(4 + 4 + 8) / 3 = 5.3; B is back and D never moved");
  assert.deepEqual(step("qualified"), { stage: "qualified", reached: 2, on: 1, lost: 0, waiting: 0, days: 7 }, "(6 + 8) / 2"); assert.equal(step("proposal").days, null);
  assert.deepEqual(f.sources, [{ source: "form", deals: 2, won: 1, amounts: { USD: 1000 } }, { source: "", deals: 1, won: 0, amounts: {} }, { source: "event", deals: 1, won: 0, amounts: {} }]);
  assert.equal(D.figures("z").deals, 0, "only deals the person may see"); assert.equal(D.figures("s", { from: "2026-11-02" }).deals, 0); assert.equal(D.figures("s", { pipeline: "x" }).winBp, null);
});
