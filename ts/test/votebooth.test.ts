/** LynkKiosk's voting booth and LynkDScreen's vote screens (build section 13, row 68.14; ts/src/votebooth.ts, votewall.ts). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { VoteBooth } from "../src/votebooth.js";
import { VoteWall } from "../src/votewall.js";
import type { VsLook } from "../src/votestationview.js";
import type { VtLook } from "../src/voteview.js";

const t = (k: string, v: Record<string, string | number> = {}): string => [k, ...Object.values(v)].join(" "), esc = (s: string): string => s;
const L: VsLook = { t, esc, icon: () => "", num: String, pct: (n) => `${n / 100}%`, time: String, clock: String };
const V: VtLook = { t, esc, icon: () => "", num: String, online: true, when: String, pct: String };
const wait = (ms: number): Promise<void> => new Promise((r) => { setTimeout(r, ms); });
const booth = (): { B: VoteBooth; sent: string[] } => { const sent: string[] = []; return { sent, B: new VoteBooth({ now: () => 1_000_000, pick: (n) => Math.floor(Math.random() * n), draw: () => undefined, emit: (x) => { sent.push(x); } }, "Hall") }; };

test("a voter casts one ballot with one pass, and nothing of them stays", async () => {
  const { B, sent } = booth(); assert.ok(B.helperAct("vs:admit:1")); const pass = B.fresh!.pass; assert.match(pass, /^\d{6}$/); assert.match(B.helper(L), /vs_inside/);
  B.act("vt:pick:1"); assert.equal(B.picked.length, 0, "no ballot before the pass"); B.input("vs:pass", pass); B.act("vs:enter"); assert.equal(B.view, "ballot");
  B.act("vt:go:review"); assert.equal(B.tried, true); B.act("vt:pick:1"); B.act("vt:go:review"); assert.equal(B.view, "review"); B.act("vt:cast"); B.act("vt:cast"); await wait(400);
  assert.equal(B.view, "done"); assert.deepEqual(sent, ["BallotCast"]); assert.equal(B.P.cast, 1); assert.equal(B.picked.length, 0); assert.match(B.receipt, /^[0-9a-f]{40,}$/); assert.ok(!B.slip(t)!.join(" ").match(/Lee|Mora|Okoro|Ana/), "the paper never says who or what");
  B.clear(); assert.equal(B.receipt, ""); B.input("vs:pass", pass); B.act("vs:enter"); assert.equal(B.view, "pass"); assert.match(B.html(L, V, "x"), /vs_bad/);
});
test("a tested ballot is read back and never counts; a visit that ends mid-way casts nothing", async () => {
  const { B, sent } = booth(); B.sample("booth-review"); B.act("vt:test"); await wait(400); assert.equal(B.view, "read"); assert.match(B.html(L, V, "x"), /Mora/); assert.equal(B.P.aside, 1); assert.equal(B.P.cast, 0); B.act("vt:fresh"); assert.equal(B.view, "ballot");
  B.act("vt:pick:0"); B.act("vt:go:review"); B.act("vt:cast"); B.clear(); await wait(400); assert.equal(B.P.cast, 0); assert.deepEqual(sent, ["BallotChallenged"]);
});
test("the sheet: a refusal needs its reason and never stops it", () => {
  const { B } = booth(); B.sample("sheet-no"); B.sheetAct("vs:refuse:gold"); assert.equal(B.sign.bad, true); assert.match(B.sheetHtml(L), /vs_reason/); B.input("vs:why", "Two boxes had no seal"); B.sheetAct("vs:refuse:gold"); assert.match(B.sheetHtml(L), /vs_not_signed Two boxes had no seal/);
  B.sheetAct("vs:finish"); const h = B.sheetHtml(L); assert.match(h, /vs_final/); assert.match(h, /vs_no_answer/); assert.ok(!h.includes('data-act="vs:'));
});
test("the wall: a secret chamber vote shows no names; results night is never final; no key part is shown", () => {
  let now = 0; const W = new VoteWall(() => now); W.sample("chamber", "Roof"); let h = W.html("chamber", "", L); assert.match(h, /vs_voted 5 8/); assert.ok(!h.includes("vs_yes"), "nothing of the result before the end"); now = 60_000; h = W.html("chamber", "", L); assert.match(h, /vs_passed/); assert.ok(!h.includes("Ana"));
  const N = new VoteWall(() => now); N.sample("chamber-names", "Roof"); assert.match(N.html("chamber", "", L), /Ana/); N.sample("night-all", ""); h = N.html("night", "Night", L); assert.match(h, /vs_not_final/); assert.match(h, /vs_all_in/); assert.ok(!/P\d/.test(h));
  // 5 places: Lee 187 × 5 + 13 × (0+1+3+4+5) = 1,104, and 1 of the small place = 1,105
  assert.match(h, /1105/); const E = new VoteWall(() => now); E.sample("night", ""); assert.match(E.html("night", "Night", L), /vs_small/); N.sample("keys", ""); assert.ok(!N.html("keys", "", L).includes("vs_ready")); N.sample("keys-ready", ""); assert.match(N.html("keys", "", L), /vs_ready 3 5/);
});
