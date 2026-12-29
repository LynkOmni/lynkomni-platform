import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MapFuel, mfPrice } from "../src/mapfuel.js";
import type { MfHost, MfTold } from "../src/mapfuel.js";

test("the page and the cloud show the same price of a litre", () => {
  const v = JSON.parse(readFileSync(new URL("../../../contract/vectors/map-fuel.v1.json", import.meta.url), "utf8")) as { now: number; cases: { told: MfTold[]; price: unknown }[] };
  for (const c of v.cases) assert.deepEqual(mfPrice(c.told, "petrol", "KES", v.now), c.price); assert.ok(v.cases.some((c) => c.price) && v.cases.some((c) => !c.price));
});
test("the cheapest first, telling a price, using it, and nothing shown without internet", async () => {
  let typed: number | null = null, used = 0, told = 0, fail = false; const prices = new Map([["1,1", 900], ["2,2", 800]]), wait = (): Promise<void> => new Promise((r) => { setTimeout(r, 5); });
  const h: MfHost = { t: (k, v) => (v ? `${k}(${Object.values(v).join()})` : k), esc: (s) => s, num: (n) => `${n}`, long: (s) => `${s}s`, now: () => 1000, amount: (n, c) => `${c} ${n}`, btn: (a, x) => `[${a}|${x}]`, field: (i) => `<${i}>`, money: (p) => (p[0] === 9 ? "" : "KES"), fuel: () => "petrol", typed: () => typed, clear: () => { typed = null; }, use: (n) => { used = n; }, again: () => undefined,
    ask: (at) => (fail ? Promise.reject(new Error("x")) : Promise.resolve(at.map((p) => (prices.has(p.join()) ? { minor: prices.get(p.join())!, people: 3, t: 400 } : null)))), tell: (_a, _f, n) => { told = n; return Promise.resolve(true); } }, F = new MapFuel(h);
  F.look([[1, 1], [2, 2], [3, 3], [9, 9]]); await wait(); assert.deepEqual(F.sorted([{ at: [1, 1] as const }, { at: [3, 3] as const }, { at: [2, 2] as const }]).map((x) => x.at[0]), [2, 1, 3]);
  assert.match(F.html([1, 1], "a"), /mp_fp_is\(KES 900,mp_co_petrol\)[\s\S]*mp_fp_who\(3,600s\)/); assert.match(F.html([3, 3], "c"), /mp_fp_none\(3\)/); assert.equal(F.html([9, 9], "d"), "", "no money known, nothing asked");
  F.act("use", "2/2"); assert.equal(used, 800); F.act("open", "c"); assert.match(F.html([3, 3], "c"), /<fuel-told>/); F.act("send", "3/3"); assert.match(F.html([3, 3], "c"), /mp_fp_bad/); typed = 850; F.act("send", "3/3"); await wait(); assert.equal(told, 850); assert.match(F.html([3, 3], "c"), /mp_fp_thanks/);
  fail = true; const G = new MapFuel(h); G.look([[1, 1]]); await wait(); assert.match(G.html([1, 1], "a"), /mp_fp_none/);
});
