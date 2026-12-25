import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { KD_OPEN, kdLooser, kdMayDispute, kdRefused, kdTripProblem } from "../src/cardside.js";
import type { KdRules } from "../src/cardside.js";
import { MyCards, kdSample } from "../src/mycards.js";
import { rwAddDays } from "../src/rewardslive.js";

type V = { looser: { old: KdRules; new: KdRules; is: boolean }[]; refused: { rules: KdRules; amount: number; spent: number; how: string | null; abroad: boolean; is: string | null }[]; trips: { countries: string[]; start: string; end: string; today: string; known: string[]; is: string | null }[]; disputes: [string, string, boolean][] };
const v = JSON.parse(readFileSync(new URL("../../../contract/vectors/card-side.v1.json", import.meta.url), "utf8")) as V;
test("a cardholder's rules agree with the reference", () => {
  for (const c of v.looser) assert.equal(kdLooser(c.old, c.new), c.is); for (const c of v.refused) assert.equal(kdRefused(c.rules, c.amount, c.spent, c.how, c.abroad), c.is);
  for (const c of v.trips) assert.equal(kdTripProblem(c.countries, c.start, c.end, c.today, c.known), c.is); for (const [s, d, ok] of v.disputes) assert.equal(kdMayDispute(s, d, "2027-01-10"), ok);
});
const D = "2027-01-10", page = (online = true) => { const asked: string[] = [], m = new MyCards({ t: (k, x) => k + (x ? JSON.stringify(x) : ""), icon: () => "", today: () => D, lang: () => "en", prefix: "kd:", online: () => online, money: (n) => `$${n}`, chip: (s) => `[${s}]`, country: (c) => c, countries: () => ["KE", "UG"], dec: () => 2, later: (f) => f(), stepUp: (a) => asked.push(a) }, kdSample(D, 100, (n) => rwAddDays(D, -n)), (n, l) => `${n} ${l}`); return { m, asked }; };
test("my cards: stricter at once, looser after proving it is me", () => {
  const { m, asked } = page(); m.html(); m.act("kd:way:online"); m.input("kd:each", "150"); m.act("kd:save"); assert.deepEqual([asked, m.cards[0]!.rules.online, m.cards[0]!.rules.each], [[], false, 15000]);
  m.html(); m.input("kd:month", ""); m.act("kd:save"); assert.deepEqual([asked, m.cards[0]!.rules.month], [["kd:sure"], 100000]); m.act("kd:sure"); assert.equal(m.cards[0]!.rules.month, null);
  m.html(); m.input("kd:each", "abc"); m.act("kd:save"); assert.match(m.html(), /kd_why_amount/); assert.deepEqual({ ...KD_OPEN, online: false, each: 15000 }, m.cards[0]!.rules);
});
test("my cards: subscriptions, a trip and a dispute", () => {
  const { m } = page(); m.act("kd:stop:0"); assert.match(m.html(), /kd_stop_done/); assert.match(m.html(), /kd:allow:0/); m.act("kd:trip"); assert.match(m.html(), /kd_why_countries/);
  assert.ok(m.input("kd:country", "KE")); m.input("kd:from", "2027-01-20"); m.input("kd:to", "2027-01-31"); m.act("kd:trip"); assert.match(m.html(), /\[confirmed\]/); m.act("kd:endtrip:n1"); assert.equal(m.cards[0]!.trips.length, 0);
  assert.doesNotMatch(m.html(), /kd:wrong:p4/); m.act("kd:wrong:p2"); m.act("kd:send"); assert.match(m.html(), /kd_why_reason/); m.input("kd:reason", "not_me"); assert.match(m.html(), /kd_not_me/); m.act("kd:send"); assert.match(m.html(), /\[accepted\]/); assert.doesNotMatch(m.html(), /kd:wrong:p2/);
  const off = page(false).m; off.act("kd:stop:0"); assert.match(off.html(), /kd_why_offline/); assert.equal(off.cards[0]!.regular[0]!.stopped, false);
});
