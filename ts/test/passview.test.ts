/** Passes and certificates on the pages: what is told is only what was agreed, a pass is real only when the cloud says so, and other people's words are text. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PS_KINDS, passAskHtml, passDeskHtml, passWalletHtml, psDesk, psFacts, psWallet } from "../src/passview.js";
import type { PsLook } from "../src/passview.js";

const EN = Object.assign({}, ...["web/shell", "web/fields", "web/passes"].map((d) => JSON.parse(readFileSync(new URL(`../../../${d}/strings.en.json`, import.meta.url), "utf8")))) as Record<string, string>;
const t = (k: string, v: Record<string, string | number> = {}): string => { assert.ok(EN[k], k); return EN[k]!.replace(/\{(\w+)\}/g, (m, x: string) => String(v[x] ?? m)); };
const L: PsLook = { t, esc: (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"), num: String, date: (s) => `day ${s}`, btn: { primary: "p", secondary: "s" } };
const boss = { name: "Ama", leads: true };

test("a pass goes on a phone, is shown with only what was agreed, and comes off", () => {
  const w = psWallet(); assert.equal(w.act("yes", t, "1 Jan", true), ""); assert.equal(w.act("add:tk1", t, "1 Jan", true), ""); let h = passWalletHtml(w, L); assert.ok(h.includes("482 615") && h.includes("<svg") && h.includes("5 minutes"));
  assert.equal(w.act("added:tk1", t, "1 Jan", true), "pass.added"); w.act("asked", t, "", true); h = passAskHtml(w, L); assert.ok(h.includes("C14") && h.includes("Lake Hall asks") && !h.includes(" checked") && h.includes('data-act="ps:no"') && h.includes(EN["ps_never"]!)); assert.deepEqual(w.tells(), ["event", "seat"]);
  w.act("pick:starts", t, "", true); assert.deepEqual(w.tells(), ["event", "starts", "seat"]); w.act("pick:place", t, "", true); assert.ok(!w.tells().includes("place"));      // never what nobody asked for
  assert.equal(w.act("yes", t, "", true), "pass.shown"); assert.equal(w.ask, null); assert.equal(w.act("off:tk1:0", t, "", true), "pass.taken_off"); assert.deepEqual(w.one("tk1")!.on, []);
});
test("without the pass on a phone, or with a cancelled one, there is nothing to show", () => {
  const w = psWallet(); w.act("asked", t, "", true); const h = passAskHtml(w, L); assert.ok(h.includes(EN["ps_missing"]!) && !h.includes("ps:yes")); assert.equal(w.act("yes", t, "", true), ""); assert.equal(w.act("add:tk0", t, "", true), ""); assert.equal(w.offer, ""); assert.ok(passWalletHtml(w, L).includes(EN["ps_ended"]!));
  assert.equal(w.act("add:tk1", t, "", false), ""); assert.equal(w.told?.level, "error"); assert.equal(w.offer, ""); w.passes = []; assert.ok(passWalletHtml(w, L).includes(EN["ps_empty"]!)); assert.equal(w.act("other", t, "", true), null);
});
test("the business switches a kind on, cancels only with a reason, and staff can only check", () => {
  const d = psDesk(); assert.ok(!d.gives.has("certificate")); assert.equal(d.act("give:certificate", t, boss, "1 Jan", true), "pass.kind_on"); assert.equal(d.act("cancel:tk1", t, boss, "", true), ""); assert.equal(d.told?.level, "error"); assert.equal(d.out.length, 3);
  d.input("why", "The date moved"); assert.equal(d.act("cancel:tk1", t, boss, "1 Jan", true), "pass.cancelled"); assert.equal(d.out.length, 2); assert.ok(passDeskHtml(d, L, true).includes("Ama cancelled: Lake Concert C14")); d.input("why", "x"); assert.equal(d.act("cancel:tk2", t, { name: "Sam", leads: false }, "", true), ""); assert.equal(d.out.length, 2);
  const h = passDeskHtml(d, L, false); assert.ok(h.includes(EN["ps_b_lead"]!) && !h.includes("ps:open") && h.includes('data-act="ps:ask"'));
});
test("a check waits for the cloud, shows only what was asked, and says no plainly", () => {
  const d = psDesk(); assert.equal(d.act("real", t, boss, "", true), ""); assert.equal(d.step, "choose"); d.act("ask", t, boss, "", true); let h = passDeskHtml(d, L, true); assert.ok(h.includes(EN["ps_b_wait"]!) && !h.includes(EN["ps_b_real"]!)); d.act("real", t, boss, "", true); h = passDeskHtml(d, L, true); assert.ok(h.includes(EN["ps_b_real"]!) && h.includes("C14") && !h.includes("Lake Hall"));
  d.act("again", t, boss, "", true); d.act("ask", t, boss, "", true); d.act("no", t, boss, "", true); h = passDeskHtml(d, L, true); assert.ok(h.includes(EN["ps_b_no"]!) && h.includes(EN["ps_b_no_why"]!) && !h.includes("<bdi>C14")); d.act("again", t, boss, "", true); assert.equal(d.input("kind", "membership"), true); d.act("need:member_of", t, boss, "", true); assert.equal(d.act("ask", t, boss, "", true), ""); assert.equal(d.told?.level, "error");
});
test("what a business typed is only text, and every kind has its facts", () => {
  const w = psWallet(); w.passes[0]!.title = "<img src=x>"; w.passes[0]!.facts = { ...w.passes[0]!.facts, seat: "<b>" }; assert.ok(!/<img|<b>/.test(passWalletHtml(w, L))); assert.equal(PS_KINDS.length, 3); for (const k of PS_KINDS) assert.ok(psFacts(k).every((f) => EN[`ps_f_${f}`]), k);
});
