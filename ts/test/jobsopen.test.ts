/** LynkJobs in the open (build section 8B): what anybody may read and what search engines read. Every figure is worked by hand beside its check. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { jobSample } from "../src/jobsample.js";
import type { JbSample } from "../src/jobsample.js";
import { joMore, joPage, joPosting, joScript, joWritten } from "../src/jobsopen.js";

const NOW = 1_798_545_600;   // 29 December 2026, 12:00 UTC
const make = (): { X: JbSample; at: { now: number } } => { const at = { now: NOW }; return { at, X: jobSample({ now: () => at.now, country: "RW", other: "KE", currency: "USD", lang: "en", amt: (c) => c, shareBp: 500, spot: { lat: 1_000_000, lon: 1_000_000 } }) }; };
const by = (X: JbSample, title: string) => X.H.jobs.find((j) => j.title.startsWith(title))!;
const two = (): number => 2;

test("an open job is read without an account, and never says who wrote it, who applied or the answer hoped for", () => {
  const { X } = make(), j = by(X, "Baker"); j.asks[0]!.must = "yes"; const p = joPage(X.H, X.S, j.id); assert.equal(p.state, "open");
  const all = JSON.stringify(p); assert.doesNotMatch(all, /"by"|"ok"|"must":"yes"|"apps"|"criteria"|"spot"|amina|rui/i); if (p.state === "open") { assert.equal(p.job.org, "Umber Bakery"); assert.equal(p.job.asks[0], j.asks[0]!.text); assert.deepEqual(p.job.must, ["Baking", "Food safety"]); p.job.must.push("x"); assert.equal(j.must.length, 2); }
});
test("staff first, a draft, a job nobody at LynkOmni looked at and a removed job show nothing at all", () => {
  const { X, at } = make(), j = by(X, "Baker"), none = (): void => assert.deepEqual(joPage(X.H, X.S, j.id), { state: "none" });
  j.staffFirst = "2026-12-30"; none(); at.now += 2 * 86_400; assert.equal(joPage(X.H, X.S, j.id).state, "open"); j.staffFirst = null;
  j.opened = null; for (const s of ["draft", "waiting"] as const) { j.state = s; none(); } j.opened = "2026-12-29"; j.state = "removed"; none(); assert.deepEqual(joPage(X.H, X.S, "j999"), { state: "none" });
});
test("a paused job and an ended job say so and leave the search engines at once", () => {
  const { X, at } = make(), j = by(X, "Baker"), st = (): string => { const p = joPage(X.H, X.S, j.id); assert.equal(joPosting(p, two) === null, p.state !== "open"); return p.state; };
  assert.equal(st(), "open"); j.state = "paused"; assert.equal(st(), "paused"); j.state = "open"; at.now = Date.parse(`${j.last}T23:59:00Z`) / 1000; assert.equal(st(), "open"); at.now += 60; assert.equal(st(), "ended"); j.state = "paused"; assert.equal(st(), "ended"); j.state = "filled"; assert.equal(st(), "ended");
});
test("the pay for search engines is exact: 42,000 to 56,000 cents a month are 420.00 to 560.00", () => {
  const { X } = make(), x = joPosting(joPage(X.H, X.S, by(X, "Baker").id), two)!; assert.deepEqual(x["baseSalary"], { "@type": "MonetaryAmount", currency: "USD", value: { "@type": "QuantitativeValue", unitText: "MONTH", minValue: "420.00", maxValue: "560.00" } });
  assert.deepEqual([joWritten(5, 2), joWritten(1250, 2), joWritten(42_000, 0), joWritten(7, 3), joWritten(9_007_199_254_740_991, 2)], ["0.05", "12.50", "42000", "0.007", "90071992547409.91"]);
  assert.equal(x["employmentType"], "FULL_TIME"); assert.equal(x["totalJobOpenings"], 2); assert.equal("identifier" in x, false); assert.equal(x["jobStartDate"], "2027-01-12");
});
test("work from home has a country and no street; pay by the piece and unpaid work give no salary; an agency's client is the one hiring", () => {
  const { X } = make(), home = joPosting(joPage(X.H, X.S, by(X, "Customer").id), two)!; assert.equal(home["jobLocationType"], "TELECOMMUTE"); assert.equal("jobLocation" in home, false);
  const j = by(X, "Baker"); j.pay.per = "piece"; assert.equal("baseSalary" in joPosting(joPage(X.H, X.S, j.id), two)!, false); j.client = "Halden Clinic Supplies"; assert.deepEqual(joPosting(joPage(X.H, X.S, j.id), two)!["hiringOrganization"], { "@type": "Organization", name: "Halden Clinic Supplies" });
});
test("words typed by a business can never end the script they stand in", () => {
  const { X } = make(), j = by(X, "Baker"); j.words = "</script><script>alert(1)</script> & \u2028"; const s = joScript(joPosting(joPage(X.H, X.S, j.id), two)!); assert.doesNotMatch(s, /[<>&\u2028]/); assert.equal((JSON.parse(s) as { description: string }).description, j.words);
});
test("the other jobs of the business are only its open ones, never this one and never a hidden one", () => {
  const { X } = make(), j = by(X, "Baker"), l = joMore(X.H, X.S, j.id); assert.ok(l.some((x) => x.title === "Shop assistant")); assert.ok(l.every((x) => X.H.job(x.id)!.org === "umu" && x.id !== j.id)); by(X, "Shop").staffFirst = "2027-01-01"; assert.equal(joMore(X.H, X.S, j.id).some((x) => x.title === "Shop assistant"), false);
});
