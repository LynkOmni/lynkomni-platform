/** A software helper's proof (build section 11): ts/src/helperproof.ts against core/helper_proof.py. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hpCheck, hpKeys, hpMake, hpNonce, hpRead, hpShow } from "../src/helperproof.js";
import type { HpAsked, HpNews } from "../src/helperproof.js";
import { checkOutcome } from "../src/checks.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/helper-proof.v1.json", import.meta.url), "utf8")) as { roots: string[]; shown: Record<string, string>; cases: { shown: string; asked: HpAsked; now: number; news: HpNews | null; heard: number | null; expect: string }[] };
test("the same answers as the cloud, with signatures made there", async () => { for (const c of V.cases) assert.equal((await hpCheck(V.shown[c.shown]!, V.roots, c.asked, c.now, c.news, c.heard)).word, c.expect, JSON.stringify(c)); });
test("a helper shows its proof; the same shown proof for another checker proves nothing", async () => {
  const root = await hpKeys(), me = await hpKeys(), now = 1_800_000_000, p = await hpMake(root.key, { v: 1, id: "abcdefabcdef", for: "lena.shop", does: ["ask", "book"], most: { minor: 1000, currency: "EUR" }, a_day: 2, since: now, until: now + 86400, pub: me.pub });
  const q = { nonce: hpNonce(), to: "hotel.sol", act: "book", minor: 900, currency: "EUR" }, shown = await hpShow(p, me.key, q, now + 5), on = { stopped: false, today: 0 };
  assert.equal((await hpCheck(shown, [root.pub], q, now + 9, on)).word, "acts_for"); assert.equal((await hpCheck(shown, [root.pub], { ...q, nonce: hpNonce() }, now + 9, on)).word, "not_the_holder"); assert.equal((await hpCheck(shown, [root.pub], { ...q, to: "hotel.mar" }, now + 9, on)).word, "not_the_holder");
  assert.equal((await hpCheck(shown, [me.pub], q, now + 9, on)).word, "unknown"); assert.equal((await hpRead(p, [root.pub])).use, null); assert.ok(!shown.includes(JSON.stringify(me.key)));
});
test("offline is never a plain yes", () => { assert.equal(checkOutcome("helper.proof", "not_heard").result, "please_check"); assert.equal(checkOutcome("helper.proof", "acts_for").result, "passed"); });
