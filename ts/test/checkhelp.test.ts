import test from "node:test";
import assert from "node:assert/strict";
import { LiveSupport } from "../src/supportlive.js";
import { LiveCheckHelp } from "../src/checkhelp.js";
import { callerHtml, checkHelpAct, checkHelpHtml, newSckState } from "../src/checkhelpview.js";
import type { SupLook } from "../src/supportview.js";
import { stWorks } from "../src/statuslive.js";

const MON = 4 * 1440 + 600;                                                             // Monday 5 January 1970, 10:00 UTC
const who = { account: "ama", side: "internal" as const, asks: "person" as const, service: "lynkpos", level: "help" as const, lang: "en", country: "" };
function make(): { H: LiveSupport; K: LiveCheckHelp; id: string } {
  const H = new LiveSupport([{ id: "ana", desk: "technical", langs: ["en"], lead: false, online: true, last: 0 }]); let n = 10;
  const K = new LiveCheckHelp(H, ["sam", "lea", "eda"], () => (n += 7)), id = H.open({ ...who, topic: "technical", text: "Printer", at: MON }).id!;
  H.person(id, MON); H.assign(MON); return { H, K, id };
}
const L = { t: (k: string, v?: Record<string, string | number>) => (v ? `${k}(${Object.values(v).join(",")})` : k), esc: (s: string) => s, lang: "en", when: String, first: (s: string) => s } as unknown as SupLook;

test("a helper changes nothing about an account until the person confirms on their own device; never a sign-in detail or a payout", () => {
  const { K, id } = make(); assert.equal(K.mayChange("ana", id, "change_plan", MON).why, "caller");
  assert.equal(K.askCaller("bob", id, MON).why, "role"); const q = K.askCaller("ana", id, MON).id!; assert.equal(K.askCaller("ana", id, MON + 1).why, "asked");
  assert.deepEqual(K.callers[0]!.choices, [17, 24, 31]); assert.equal(K.callerResult(q), "waiting"); assert.equal(K.answerCaller("eve", q, 17, MON + 1).why, "unknown");
  assert.ok(K.answerCaller("ama", q, 17, MON + 2).ok); assert.equal(K.callerResult(q), "passed");
  assert.ok(K.mayChange("ana", id, "change_plan", MON + 31).ok); assert.equal(K.mayChange("ana", id, "change_plan", MON + 32).why, "caller", "30 minutes from the answer");
  for (const a of ["change_payout", "reset_credentials", "disable_2fa"]) assert.equal(K.mayChange("ana", id, a, MON + 3).why, "never");
  assert.equal(K.mayChange("bob", id, "change_plan", MON + 3).why, "role");
});
test("a wrong number changes nothing and is asked at most twice; no answer in ten minutes ends it", () => {
  const { K, id } = make(), a = K.askCaller("ana", id, MON).id!; K.answerCaller("ama", a, 24, MON + 1); assert.equal(K.callerResult(a), "not_passed"); assert.equal(K.mayChange("ana", id, "change_plan", MON + 1).ok, false);
  const b = K.askCaller("ana", id, MON + 2).id!; assert.equal(K.answerCaller("ama", b, 17, MON + 12).why, "ended"); assert.equal(K.callerResult(b), "not_passed"); assert.equal(K.askCaller("ana", id, MON + 13).why, "too_many");
});
test("I did not ask for help: nothing changes, a security request opens on the fast lane, and it is never asked again", () => {
  const { H, K, id } = make(), a = K.askCaller("ana", id, MON).id!, r = K.answerCaller("ama", a, null, MON + 1);
  assert.equal(K.callerResult(a), "please_check"); assert.equal(H.find(r.id!)!.topic, "security"); assert.equal(H.find(r.id!)!.fast, true); assert.equal(K.askCaller("ana", id, MON + 2).why, "not_me");
});
test("the page shows the numbers and never says which one is right", () => {
  const { K, id } = make(), st = newSckState("ama", MON); K.askCaller("ana", id, MON); const html = callerHtml(K, L, st);
  for (const n of [17, 24, 31]) assert.ok(html.includes(`:${n}"`)); assert.ok(!/data-(right|ok)|aria-current/.test(html)); st.online = false; assert.equal(checkHelpAct(K, st, who, "x", "sck:number:cl1:17"), false);
});
test("a result that did not pass is looked at again: once, in 90 days, with a reason, within 72 hours, never by who decided it", () => {
  const { K } = make(), ok = K.record({ account: "ama", kind: "queue.ticket", native: "valid", at: 0, by: "lea" }), c = K.record({ account: "ama", kind: "queue.ticket", native: "not_valid", at: 0, by: "lea" });
  assert.equal(K.dispute("ama", ok, "x", 1).why, "result"); assert.equal(K.dispute("eve", c, "x", 1).why, "unknown"); assert.equal(K.dispute("ama", c, " ", 1).why, "reason"); assert.equal(K.dispute("ama", c, "x", 90 * 1440 + 1).why, "late");
  const d = K.dispute("ama", c, "x", 90 * 1440).id!; assert.equal(K.waiting()[0]!.due, 90 * 1440 + 4320); assert.equal(K.dispute("ama", c, "x", 90 * 1440).why, "twice");
  assert.equal(K.decide("lea", d, "changed", "valid", "y", 1).why, "own"); assert.equal(K.decide("bob", d, "changed", "valid", "y", 1).why, "role"); assert.equal(K.decide("sam", d, "changed", "not_valid", "y", 1).why, "result");
  assert.deepEqual(K.decide("sam", d, "changed", "valid", "y", 1), { ok: true, id: d }); assert.equal(K.mine("ama")[0]!.result, "passed");
});
test("an identity result needs two different people, and only the partner's own new answer changes it", () => {
  const { K } = make(), c = K.record({ account: "ama", kind: "account.identity", native: "failed", at: 0, by: "partner" }), d = K.dispute("ama", c, "x", 1).id!;
  assert.equal(K.decide("sam", d, "changed", "confirmed", "y", 2).why, "partner"); assert.equal(K.partnerAgain(d, "sent").why, "waiting"); assert.ok(K.partnerAgain(d, "confirmed").ok);
  assert.equal(K.decide("sam", d, "changed", "confirmed", "y", 3).why, "second"); assert.equal(K.decide("sam", d, "changed", "confirmed", "y", 3).why, "second"); assert.equal(K.mine("ama")[0]!.result, "not_passed");
  assert.equal(K.decide("lea", d, "stays", "", "n", 4).why, "differ"); assert.ok(K.decide("eda", d, "stays", "", "n", 5).ok); assert.equal(K.mine("ama")[0]!.result, "not_passed"); assert.equal(K.mine("ama")[0]!.dispute!.outcome, "stays");
});
test("someone uses my identity: no new check starts, one fraud request, and only the person allows checks again after a fresh check", () => {
  const { H, K } = make(), n = H.cases.length, st = newSckState("ama", MON); assert.ok(K.mayStart("ama")); checkHelpAct(K, st, who, "stolen", "sck:stolen"); K.stolen({ ...who, text: "again", at: MON });
  assert.equal(H.cases.length, n + 1); assert.equal(H.cases.at(-1)!.topic, "fraud"); assert.equal(K.mayStart("ama"), false); assert.ok(K.mayStart("eve")); assert.ok(checkHelpHtml(K, L, st).includes("sck_frozen"));
  assert.equal(K.allowAgain("ama", false).why, "fresh"); assert.ok(K.allowAgain("ama", true).ok); assert.ok(K.mayStart("ama"));
});
test("an identity partner that does not answer leaves signed-in devices working and checks waiting, never other ways to pay", () => {
  assert.deepEqual(stWorks("partner_down", "identity"), ["offline", "cash", "signed_in", "queued"]); assert.ok(stWorks("partner_down", "payments").includes("other_ways")); assert.deepEqual(stWorks("sign_in", "identity"), ["offline", "cash", "signed_in"]);
});
