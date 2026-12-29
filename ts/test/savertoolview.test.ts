import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
import { SaverTool, type SxLook } from "../src/savertoolview.js";
const words = JSON.parse(readFileSync(new URL("../../../web/saver/strings.en.json", import.meta.url).pathname, "utf8")) as Record<string, string>;
const t = (k: string, v: Record<string, string | number> = {}): string => (words[k] ?? k).replace(/\{(\w+)\}/g, (_, x: string) => String(v[x]));
const L = (x: Partial<SxLook> = {}): SxLook => ({ t, money: (n) => (n / 100).toFixed(2), locale: "en", today: "2027-01-01", may: true, label: (f) => f, esc: (s) => s, per: 100, ...x });
const G = [["a", 2000, 1000], ["b", 2000, 1000], ["c", 2000, 1000]].map(([id, price, cost]) => ({ id: id as string, name: id as string, price: price as number, cost: cost as number }));
const make = (cur = "USD"): SaverTool => new SaverTool(G, ["lynkpos.sale"], "pro", [["a", "b", "c"], ["a"]], cur);
const add = (x: SaverTool): void => { x.act("sx:new", L()); x.input("sx:name", "Set of three"); x.input("sx:step:0:0", "2"); x.input("sx:step:0:1", "5"); x.input("sx:step:1:0", "3"); x.input("sx:step:1:1", "10"); };
test("a discount is typed, saved, seen and only then switched on", () => {
  const x = make(); add(x); x.act("sx:save", L()); const r = x.E.rules[0]!; assert.deepEqual(r.steps, [[2, 500], [3, 1000]]); assert.equal(r.on, false);
  x.act(`sx:yes:${r.id}`, L()); assert.equal(x.E.rules[0]!.on, false);                                     // no yes before the effect was seen
  x.act(`sx:effect:${r.id}`, L()); const h = x.page(L());                                                 // 60.00 at 10% off = 54.00; 6.00 given; 1% of the 36.00 beyond the dearest = 0.36
  for (const s of ["6.00", "0.36", "40.00", "33.64"]) assert.ok(h.includes(s), s);                        // profit 30.00 + 10.00 = 40.00, then 40.00 - 6.00 - 0.36 = 33.64
  x.act(`sx:yes:${r.id}`, L()); assert.equal(x.E.rules[0]!.on, true); assert.match(x.page(L()), /On since January 1, 2027/);
});
test("what cannot be read or used is said with its fix, and nothing is saved", () => {
  for (const [k, v, w] of [["sx:name", "", "sx_p_name"], ["sx:step:0:1", "five", "sx_p_whole"], ["sx:step:1:0", "2", "sx_p_steps"], ["sx:least", "10", "sx_p_least"], ["sx:least", "95", "sx_p_sum"]] as const) { const x = make(); add(x); x.input(k, v); x.act("sx:save", L()); assert.equal(x.E.rules.length, 0, w); assert.ok(x.page(L()).includes(words[w]!), w); }
});
test("typing stays, staff only look, and a currency without a known rate has no share", () => {
  const x = make(); add(x); assert.equal(x.input("sx:name", "Kept"), false); assert.ok(x.page(L()).includes('value="Kept"')); x.act("sx:save", L({ may: false })); assert.equal(x.E.rules.length, 0);
  assert.doesNotMatch(make().sample("2026-12-01", "S").page(L({ may: false })), /sx:(off|change|remove|new)/); assert.equal(make("XXX").E.o.ceiling, null); assert.equal(make("USD").E.o.ceiling, 2500);
});
