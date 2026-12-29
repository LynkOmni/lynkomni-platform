/** The open job page and the list (build section 8B, ts/src/jobspage.ts): drawn on the engines' own sample, without an account. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { jobSample } from "../src/jobsample.js";
import { jobsPageAct, jobsPageHtml, jobsPageInput, newJpState } from "../src/jobspage.js";
import type { JpLook } from "../src/jobspage.js";

const ROOT = existsSync("web") ? "." : "..", EN = Object.assign({}, ...["jobs", "jobopen", "fields"].map((f) => JSON.parse(readFileSync(`${ROOT}/web/${f}/strings.en.json`, "utf8")))) as Record<string, string>;
const t = (k: string, v: Record<string, string | number> = {}): string => { const w = EN[k]; if (w === undefined) throw new Error(`no word ${k}`); return w.replace(/\{(\w+)\}/g, (m, x: string) => String(v[x] ?? m)); };
const NOW = 1_798_545_600;   // 29 December 2026, 12:00 UTC
const L = (online = true): JpLook => ({ t, esc: (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"), lang: "en", online, money: (m, c) => `${m} ${c}`, date: (d) => d, when: String, num: String, country: (c) => c, language: (c) => c, report: () => "", address: "lynkomni.com/jobs?step=j1" });
const make = () => { const X = jobSample({ now: () => NOW, country: "RW", other: "KE", currency: "USD", lang: "en", amt: (c) => c, shareBp: 500, spot: { lat: 1_000_000, lon: 1_000_000 } }); return { X, st: newJpState(), id: (s: string) => X.H.jobs.find((j) => j.title.startsWith(s))!.id }; };

test("the list shows the five open jobs, a paid place says so, and a search that finds nothing offers the way back", () => {
  const { X, st } = make(), h = jobsPageHtml(L(), X, st); assert.match(h, /Jobs: 5/); assert.equal((h.match(/jp:job:/g) ?? []).length, 5); assert.equal((h.match(/Paid place/g) ?? []).length, 1);
  jobsPageInput(st, "jp:q", "astronaut", false); assert.match(jobsPageHtml(L(), X, st), /Jobs: 0[\s\S]*jp:clear/); jobsPageAct(X, st, "jp:clear"); jobsPageInput(st, "jp:remote", "", true); assert.match(jobsPageHtml(L(), X, st), /Jobs: 1/);
});
test("a job page says the pay, what is asked and that it is free, and never who applied or who wrote it", () => {
  const { X, st, id } = make(); jobsPageAct(X, st, `jp:job:${id("Baker")}`); const h = jobsPageHtml(L(), X, st);
  for (const s of ["Baker, early shift", "42000 USD – 56000 USD a month", "Food safety", "How many years have you baked?", "Nobody may ask you to pay", "jp:apply", "lynkomni.com/jobs?step=j1", "jp:report:"]) assert.ok(h.includes(s), s);
  assert.doesNotMatch(h, /Rui|Amina|Bo Lind|undefined|null/); jobsPageAct(X, st, "jp:apply"); assert.equal(st.went, true); assert.match(jobsPageHtml(L(), X, st), /go on in your account/);
});
test("without internet the page is read and nobody can apply; a job that ended offers the others; a wrong address says so", () => {
  const { X, st, id } = make(); st.open = id("Baker"); assert.doesNotMatch(jobsPageHtml(L(false), X, st), /jp:apply/); X.H.job(st.open)!.state = "filled"; const h = jobsPageHtml(L(), X, st); assert.match(h, /This job is over/); assert.match(h, /Shop assistant/); jobsPageAct(X, st, "jp:apply"); assert.equal(st.went, false);
  st.open = "j0"; assert.match(jobsPageHtml(L(), X, st), /There is no job here/);
});
test("words typed by a business are shown as words, never as a page", () => {
  const { X, st, id } = make(); st.open = id("Baker"); const j = X.H.job(st.open)!; j.title = "<img src=x>"; j.words = "<b>x</b>"; j.must = ["<i>"]; j.client = "<u>"; const h = jobsPageHtml(L(), X, st) + jobsPageHtml(L(), X, newJpState()); assert.doesNotMatch(h, /<img|<b>|<i>|<u>/); assert.match(h, /The job is with &lt;u>/);
});
