/** LynkCheck's fairness file, regulator's view and yearly report agree with core/check_trust.py on every step. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CheckReports, FairnessFile, RegulatorViews } from "../src/checktrust.js";
import type { CtReport } from "../src/checktrust.js";
import { checkReportHtml } from "../src/checkreport.js";
import { checkTrustAct, checkTrustHtml, checkTrustInput, newCtvView } from "../src/checktrustview.js";
import type { CtvData, CtvLook } from "../src/checktrustview.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/check-trust.v1.json", import.meta.url), "utf8"));
type Any = Record<string, (...a: unknown[]) => unknown>;
test("every file, view and report", () => {
  for (const r of V.files) { const f = new FairnessFile("2026-Q4", r.rows); assert.deepEqual(f.rows, r.judged); for (const s of r.steps) { assert.equal((f as unknown as Any)[s.do]!(...s.with), s.out); assert.deepEqual(f.open(), s.open); } assert.deepEqual(f.said, r.said); }
  for (const r of V.views) { const v = new RegulatorViews(); for (const s of r.steps) assert.deepEqual(s.do === "look" ? v.look(s.with[0], r.cases, s.with[1]) : (v as unknown as Any)[s.do]!(...s.with), s.out); assert.deepEqual(v.all, r.end); for (const [i, st] of Object.entries(r.states)) assert.equal(v.state(i, r.at), st); }
  for (const r of V.reports) { const d = new CheckReports(); for (const s of r.steps) { assert.equal((d as unknown as Any)[s.do]!(...s.with), s.out); assert.equal(d.due(s.day), s.due); } assert.deepEqual(d.drafts, r.drafts); assert.deepEqual(d.public, r.public); }
});

const T = (k: string, v?: Record<string, string | number>): string => (v && Object.keys(v).length ? `${k}(${Object.values(v).join(",")})` : k), E = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const L: CtvLook = { t: T, esc: E, lang: "en", country: (c) => c, countries: ["RW", "KE"], language: (c) => c, service: (s) => s, group: (k) => (k.startsWith("person") ? "people" : "things"), topic: (s) => s, reason: (s) => s };
const AT = 20_800 * 1440;
const data = (): CtvData => ({ file: new FairnessFile("2026-Q4", V.files.find((r: { judged: { state: string }[] }) => r.judged.some((j) => j.state === "look")).rows), views: new RegulatorViews(), reports: new CheckReports(), cases: [] });
test("only the reviewer from outside answers a group that stands out, and never without words", () => {
  const d = data(), v = newCtvView(), log: string[] = [], act = (role: string, a: string, on = true): boolean => checkTrustAct(d, v, T, { person: role, role }, on, AT, a, (x) => log.push(x));
  const i = d.file.rows.findIndex((r) => r.state === "look"), before = d.file.open().length;
  assert.match(checkTrustHtml(L, d, v, "legal_reviewer", AT), /ctv_outside/); assert.doesNotMatch(checkTrustHtml(L, d, v, "legal_reviewer", AT), /ctv:say/);
  assert.match(checkTrustHtml(L, d, v, "fairness_reviewer", AT), new RegExp(`ctv:say:${i}:mend`)); assert.doesNotMatch(checkTrustHtml(L, d, v, "fairness_reviewer", AT), /ctv_reg_lead/);
  act("fairness_reviewer", `ctv:say:${i}:mend`); assert.equal(v.msg?.text, "aw_need"); assert.equal(d.file.open().length, before);
  assert.ok(checkTrustInput(v, `ctv:words:${i}`, "The <b>basic phone</b> asks too much")); act("fairness_reviewer", `ctv:say:${i}:mend`, false); assert.equal(v.msg?.text, "state_offline_title"); assert.equal(log.length, 0);
  act("fairness_reviewer", `ctv:say:${i}:mend`); assert.deepEqual(log, ["check.fairness_answered"]); assert.doesNotMatch(checkTrustHtml(L, d, v, "fairness_reviewer", AT), /<b>basic/);
  assert.equal(checkTrustAct(d, v, T, { person: "a", role: "legal_reviewer" }, true, AT, "ck:other", () => {}), false);
});
test("a regulator's view opens only with a paper, days and a second person", () => {
  const d = data(), v = newCtvView(), log: string[] = [], act = (person: string, a: string): boolean => checkTrustAct(d, v, T, { person, role: "legal_reviewer" }, true, AT, a, (x) => log.push(x));
  act("a", "ctv:ask"); assert.equal(v.msg?.text, "ctv_err_body"); v.body = "The authority"; act("a", "ctv:ask"); assert.equal(v.msg?.text, "ctv_err_paper"); v.paper = "LODOC-4820-5137-3967"; v.days = "99"; act("a", "ctv:ask"); assert.match(v.msg!.text, /ctv_err_days/); v.days = "7";
  act("a", "ctv:ask"); const id = Object.keys(d.views.all)[0]!; act("a", `ctv:yes:${id}`); assert.equal(v.msg?.text, "ctv_second"); assert.equal(d.views.state(id, AT), "waiting");
  act("b", `ctv:yes:${id}`); assert.equal(d.views.state(id, AT), "open"); assert.match(checkTrustHtml(L, d, v, "legal_reviewer", AT), /ctv_until/); act("a", `ctv:stop:${id}`); assert.equal(d.views.state(id, AT), "stopped");
  assert.deepEqual(log, ["check.view_asked", "check.view_opened", "check.view_stopped"]);
});
test("the public report says a hidden number in words and shows a correction's reason", () => {
  const r: CtReport = { year: 2026, checks: { people: { passed: 1200, not_passed: null, look: 0 } }, wrong: { asked: 6, changed: null, in_time: 6 }, stolen: 0, authority: { total: { received: 0, answered: 0, refused: 0 }, countries: { RW: null } }, fairness: { looked: 0, mended: 0 } };
  const h = checkReportHtml(L, r, { edition: 2, reason: "A <late> file", day: 20_800 }); assert.match(h, /1,200/); assert.equal(h.split("ctr_few").length - 1, 3); assert.match(h, /ctr_edition\(2,A &lt;late&gt; file\)|ctr_edition\(2,A &lt;late> file\)/); assert.doesNotMatch(checkReportHtml(L, r), /ctr_public/);
});
