/** LynkSafety's emergency numbers and LynkStatus's notices (build section 6). Every expected figure is worked by hand beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveStatus } from "../src/statuslive.js";
import { statusAct, statusPageHtml } from "../src/statusview.js";
import type { StuLook, StuState } from "../src/statusview.js";
import { newSfForm, reportFormHtml } from "../src/safetyview.js";
import type { SfLook } from "../src/safetyview.js";

const T0 = 29_000_000, D = 1440, esc = (s: string): string => s;
const make = (): LiveStatus => new LiveStatus({ lead: "status_lead", eng: "engineer_on_call", probe: "signal" }, T0 - 100 * D);

test("danger shows the country's number at once and one tap calls it; no confirmed number means no number", () => {
  const t = (k: string, v?: Record<string, string | number>): string => (v ? `${k}(${Object.values(v).join()})` : k), L = (numbers: string[]): SfLook => ({ t, esc, lang: "en", when: String, emergency: { country: "Rwanda", numbers } });
  const f = newSfForm(), o = { now: T0, account: "" }; f.reason = "danger";
  const html = reportFormHtml(L(["112"]), f, o); assert.ok(html.includes('href="tel:112"') && html.includes("sfr_call(112)") && html.includes("sfr_call_in(Rwanda)") && html.includes("sfr_danger"));
  assert.ok(html.indexOf("sfr_danger") < html.indexOf("tel:112"), "the words come first: LynkOmni is not an emergency service");
  const none = reportFormHtml(L([]), f, o); assert.ok(!none.includes("tel:") && none.includes("sfr_danger"));
  for (const r of ["child", "threat"] as const) { f.reason = r; assert.ok(reportFormHtml(L(["999", "112"]), f, o).split("tel:").length === 3); }
  for (const r of ["scam", "spam", "other"] as const) { f.reason = r; assert.ok(!reportFormHtml(L(["112"]), f, o).includes("tel:")); }
  f.reason = "danger"; for (const sent of ["queued", "LORPT-SAMPLE-1"]) { f.sent = sent; assert.ok(reportFormHtml(L(["112"]), f, o).includes("tel:112"), "still there after sending, and offline"); }
});

test("followers get each step once, from the moment they followed, and never twice", () => {
  const S = make(); S.follow("ana", "service", "pos", "push", T0 - 10); S.follow("ana", "country", "RW", "bell", T0 - 10); S.follow("ben", "country", "KE", "email", T0 - 10);
  const id = S.suggest("probe", { kind: "sign_in", services: ["pos"], countries: ["RW"], partner: "", state: "down", at: T0 }).id!;
  assert.deepEqual(S.notices(T0 + 1), [], "a suggestion tells nobody");
  S.confirm("eng", id, T0 + 5); S.follow("chi", "incident", id, "bell", T0 + 20); S.update("eng", id, "identified", T0 + 30);
  // Ana follows it twice and is told once per step, by her first choice: investigating and identified. Chi followed later: identified only. Ben follows Kenya.
  assert.deepEqual(S.notices(T0 + 31).map((n) => [n.account, n.channel, n.what]), [["ana", "push", "investigating"], ["ana", "push", "identified"], ["chi", "bell", "identified"]]);
  assert.deepEqual(S.notices(T0 + 32), []);
  S.update("eng", id, "identified", T0 + 50); assert.equal(S.notices(T0 + 51).length, 2, "a second update of the same step is news too");
  S.unfollow("chi", "incident", id); S.update("eng", id, "resolved", T0 + 90); S.review("lead", id, { cause: "a", effect: "b", done: "c", changes: "d" }, T0 + 200);
  assert.deepEqual(S.notices(T0 + 201).map((n) => [n.account, n.what, n.message]), [["ana", "resolved", "incident_notice"], ["ana", "what_happened", "incident_notice"]]);
});

test("planned work: announced, a reminder a day ahead, begun and ended; urgent work has no reminder of its own", () => {
  const S = make(); S.follow("ana", "service", "chat", "email", T0 - 1);
  const id = S.plan("lead", { services: ["chat"], countries: [], from: T0 + 3 * D, to: T0 + 3 * D + 120 }, T0).id!, what = (at: number): string[] => S.notices(at).map((n) => n.what);
  assert.deepEqual(what(T0 + 1), ["announced"]); assert.deepEqual(what(T0 + 2 * D - 1), []); assert.deepEqual(what(T0 + 2 * D), ["reminder"]); // 24 hours before the start
  S.begin("eng", id, T0 + 3 * D); assert.deepEqual(what(T0 + 3 * D), ["begun"]); S.finish("eng", id, T0 + 3 * D + 90); assert.deepEqual(what(T0 + 4 * D), ["ended"]);
  S.plan("lead", { services: ["chat"], countries: [], from: T0 + 4 * D + 300, to: T0 + 4 * D + 360, urgent: "A security fix" }, T0 + 4 * D); assert.deepEqual(what(T0 + 4 * D + 10), ["announced"]);
});

test("the page lists what the reader follows and one tap stops it", () => {
  const S = make(), L: StuLook = { t: (k) => k, esc, icon: () => "", time: String, date: String, lang: "en", country: "RW", countryName: "Rwanda", countryOf: (c) => `country ${c}`, ms: String };
  const st: StuState = { account: "ana", open: "", asking: "", online: true, at: T0, figures: [] };
  assert.ok(!statusPageHtml(S, L, st).includes("stu_mine")); statusAct(S, st, "stu:by:push:service:pos"); statusAct(S, st, "stu:by:bell:country:RW");
  assert.equal(S.follows[0]!.since, T0); const html = statusPageHtml(S, L, st); assert.ok(html.includes("stu_mine") && html.includes("country RW") && html.includes('data-act="stu:stop:service:pos"'));
  statusAct(S, st, "stu:stop:service:pos"); statusAct(S, st, "stu:stop:country:RW"); assert.ok(!statusPageHtml(S, L, st).includes("stu_mine"));
});
