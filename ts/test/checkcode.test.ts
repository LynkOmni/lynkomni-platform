/** LynkCheck's check codes on a device agree with the Python reference (contract/vectors/checkcodes.v1.json) and work with no internet. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CcKeeper, ccAltered, ccFirstUse, ccHolder, ccRead, ccState, ccTidy, ccTooOften, ccUnknownKey } from "../src/checkcode.js";
import type { CcNews, CcPayload, CcSeen, CcUse } from "../src/checkcode.js";

interface V { roots: string[]; read: { token: string; expect: CcPayload | null; unknown_key: boolean }[]; tidy: [string, string | null][]; holder: [string, string, string | null][]; states: { payload: CcPayload; news: CcNews; now?: number; seen?: CcSeen; here?: string; today?: string; altered: string[]; expect: string }[]; first_use: [CcUse[], CcUse | null][]; too_often: [number, number, boolean][] }
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/checkcodes.v1.json", import.meta.url), "utf-8")) as V, T = 1_800_000_000, TICKET = V.read.find((x) => x.expect?.what === "ticket")!.token;

test("every token is read as the reference reads it, forged ones never", async () => { assert.ok(V.read.length > 10); for (const x of V.read) { assert.deepEqual(await ccRead(x.token, V.roots), x.expect, x.token); assert.equal(ccUnknownKey(x.token, V.roots), x.unknown_key, x.token); } assert.equal(await ccRead(V.read[0]!.token, []), null); });
test("typed codes, names, states, first use and the copy sign agree", () => {
  for (const [a, b] of V.tidy) assert.equal(ccTidy(a), b, a); for (const [c, n, h] of V.holder) assert.equal(ccHolder(c, n), h, n);
  for (const s of V.states) { assert.equal(ccState(s.payload, s.news, { ...(s.now === undefined ? {} : { now: s.now }), ...(s.seen ? { seen: s.seen } : {}), ...(s.here ? { here: s.here } : {}), ...(s.today ? { today: s.today } : {}) }), s.expect); if (s.seen) assert.deepEqual(ccAltered(s.payload, s.seen), s.altered); }
  for (const [u, f] of V.first_use) assert.deepEqual(ccFirstUse(u), f); for (const [a, b, x] of V.too_often) assert.equal(ccTooOften(a, b), x);
});
test("offline a paper passes by its signature, says how old its news is, and a cancelled one is caught after the news", async () => {
  const k = new CcKeeper("kiosk-1", V.roots, T), tok = V.read[0]!.token; let a = await k.check(tok, T + 3 * 86400);
  assert.deepEqual([a.result, a.news_days, a.stale], ["passed", 3, false]); a = await k.check(tok, T + 7 * 86400); assert.ok(a.stale);
  assert.deepEqual((await k.check(tok, T, { seen: { facts: { total: 9 } } })).differs, ["total"]); assert.equal((await k.check("x.y", T)).native, "not_real"); const n = await new CcKeeper("old", [], T).check(tok, T); assert.deepEqual([n.native, n.result], ["needs_internet", "waiting"]);
  k.hear(1, [{ code: "AB23-CD45-EF67", news: { state: "cancelled", reason: "wrong" } }], T + 7 * 86400); a = await k.check(tok, T + 7 * 86400); assert.deepEqual([a.result, a.native, a.news.reason, a.news_days], ["not_passed", "cancelled", "wrong", 0]);
});
test("a gate lets a ticket in once with no internet, and hears about the other gate's use later", async () => {
  const p = V.read.find((x) => x.expect?.what === "receipt")!.token, k = new CcKeeper("gate-1", V.roots, T); assert.equal((await k.use(p, "g", T)).native, "real");      // a receipt is no ticket: nothing is used
  assert.equal(k.waiting().length, 0); const tk = TICKET, first = await k.use(tk, "gate-1", T + 10); assert.deepEqual([first.native, first.result], ["first_use", "passed"]); assert.equal((await k.use(tk, "gate-1", T + 11)).native, "first_use");
  const again = await k.use(tk, "gate-1", T + 60); assert.deepEqual([again.native, again.news.used?.at], ["used", T + 10]); assert.equal(k.waiting().length, 1); k.sent(1); assert.equal((await k.use(tk, "gate-1", T + 90)).native, "used");
  const other = new CcKeeper("gate-2", V.roots, T); other.hear(1, [{ code: again.code!.code, news: { used: { at: T + 10, device: "gate-1", where: "gate-1" } } }], T + 20); assert.equal((await other.use(tk, "gate-1", T + 30)).native, "used"); assert.equal((await other.use(tk, "gate-9", T + 30)).native, "wrong_place");
});
