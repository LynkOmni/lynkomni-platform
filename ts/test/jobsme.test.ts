/** LynkJobs on a person's own phone (build section 8B): what the page shows and does, on the engines' own sample. Figures are worked by hand beside each check. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { jobSample, jobSampleOffer, JB_ME } from "../src/jobsample.js";
import type { JbSample } from "../src/jobsample.js";
import { JM_TABS, jobsMeAct, jobsMeHtml, jobsMeInput, jobsMeOnline, newJmState } from "../src/jobsme.js";
import type { JmLook, JmState } from "../src/jobsme.js";

const ROOT = existsSync("web") ? "." : "..", EN = JSON.parse(readFileSync(`${ROOT}/web/jobs/strings.en.json`, "utf8")) as Record<string, string>, MORE = JSON.parse(readFileSync(`${ROOT}/web/fields/strings.en.json`, "utf8")) as Record<string, string>, HELP = JSON.parse(readFileSync(`${ROOT}/web/jobhelp/strings.en.json`, "utf8")) as Record<string, string>;
const t = (k: string, v: Record<string, string | number> = {}): string => { const w = EN[k] ?? MORE[k] ?? HELP[k]; if (w === undefined) throw new Error(`no word ${k}`); return w.replace(/\{(\w+)\}/g, (m, x: string) => String(v[x] ?? m)); };
const NOW = 1_798_545_600;   // 29 December 2026, 12:00 UTC
const look = (online = true): JmLook => ({ t, esc: (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"), lang: "en", online, money: (m, c) => `${m} ${c}`, date: (d) => d, when: (s) => new Date(s * 1000).toISOString().slice(0, 16), km: (m) => `${m} m`, num: String, chip: (s) => `[${s}]`, country: (c) => c, language: (c) => c, ahead: 7200, here: "RW" });
const make = (): { X: JbSample; st: JmState } => ({ X: jobSample({ now: () => NOW, country: "RW", other: "KE", currency: "USD", lang: "en", amt: (c) => c, shareBp: 500, spot: { lat: 1_000_000, lon: 1_000_000 } }), st: newJmState(JB_ME) });
const jobId = (X: JbSample, title: string): string => X.H.jobs.find((j) => j.title.startsWith(title))!.id;

test("every part of the page draws, with a profile and without one, with the internet and without it", () => {
  for (const none of [false, true]) for (const on of [true, false]) { const { X, st } = make(); if (none) X.S.forget(JB_ME); for (const tab of JM_TABS) { st.tab = tab; assert.ok(jobsMeHtml(look(on), X, st).length > 200, tab); } for (const j of X.H.jobs) { st.open = j.id; assert.ok(jobsMeHtml(look(on), X, st).includes(j.title)); } }
});
test("a match is said in words: one of two skills for the baker, never a number about the person", () => {
  const { X, st } = make(); st.open = jobId(X, "Baker"); const h = jobsMeHtml(look(), X, st);
  assert.match(h, /You have<\/h3><ul[^>]*><li><bdi>Baking · confirmed/); assert.match(h, /They also ask for<\/h3><ul[^>]*><li><bdi>Food safety/); assert.doesNotMatch(h, /\d+ ?%|score/i);
});
test("nothing is sent while a question is open; then it is sent once and followed", () => {
  const { X, st } = make(), L = look(), n = X.H.apps.length; st.open = jobId(X, "Baker"); jobsMeAct(L, X, st, "jo:apply"); assert.deepEqual(st.missing, ["early", "years"]); assert.equal(X.H.apps.length, n);
  jobsMeInput(st, "jo:a:early", "yes", false); jobsMeInput(st, "jo:a:years", "three", false); jobsMeAct(L, X, st, "jo:apply"); assert.deepEqual(st.missing, ["years"], "a number is asked for, a word is no number");
  jobsMeInput(st, "jo:a:years", "3", false); jobsMeAct(L, X, st, "jo:apply"); assert.equal(X.H.apps.length, n + 1); assert.deepEqual(X.H.apps.at(-1)!.answers, { early: "yes", years: "3" });
  const h = jobsMeHtml(L, X, st); assert.ok(h.includes("Your application is sent.")); assert.ok(h.includes("You hear back by 2027-01-05."), "the bakery answers within 7 days of 29 December");
});
test("work abroad: the contract, the costs and the papers are read before anything can be sent", () => {
  const { X, st } = make(), L = look(); st.open = jobId(X, "Hotel cook"); assert.ok(jobsMeHtml(L, X, st).includes("You keep your passport")); jobsMeAct(L, X, st, "jo:apply"); assert.deepEqual(st.missing, ["read"]); jobsMeInput(st, "jo:read", "", true); jobsMeAct(L, X, st, "jo:apply"); assert.equal(X.H.apps.at(-1)!.job, st.open);
});
test("without the internet an application waits on the phone as queued, never shown as sent, and goes once when it is back", () => {
  const { X, st } = make(), n = X.H.apps.length; st.open = jobId(X, "Baker"); st.answers = { early: "yes", years: "3" }; jobsMeAct(look(false), X, st, "jo:apply"); assert.equal(X.H.apps.length, n); const h = jobsMeHtml(look(false), X, st); assert.ok(h.includes("[queued]")); assert.ok(!h.includes("Your application is sent."));
  assert.equal(jobsMeOnline(X, st), true); assert.equal(X.H.apps.length, n + 1); assert.equal(jobsMeOnline(X, st), false); assert.equal(X.H.apps.length, n + 1); jobsMeAct(look(false), X, st, "jo:alert"); assert.equal(X.S.alerts.length, 0);
});
test("an offer is accepted or declined by the person alone, and their details go only with a tick", () => {
  const { X, st } = make(), L = look(); jobSampleOffer(X, 380); st.open = jobId(X, "Shop"); const h = jobsMeHtml(L, X, st); assert.ok(h.includes("They offer you the job") && h.includes("380 USD an hour")); assert.ok(!h.includes('data-act="jo:drop'), "yes or no is enough"); const o = X.H.offers[0]!;
  jobsMeAct(L, X, st, `jo:yes:${o.id}`); assert.equal(o.state, "accepted"); assert.equal(o.share, false); assert.equal(X.H.apps.find((a) => a.id === o.app)!.stage, "hired");
});
test("hours are typed in the place's own time; the same hours on both sides give the pay", () => {
  const { X, st } = make(), L = look(), k = X.W.takes[0]!, s = X.W.shifts.find((x) => x.id === k.shift)!; st.tab = "work"; const h = jobsMeHtml(L, X, st); assert.ok(h.includes('value="04:00"') && h.includes('value="10:00"'), "02:00 to 08:00 UTC is 04:00 to 10:00 two hours ahead");
  jobsMeInput(st, "jo:ht", "09:30", false); jobsMeAct(L, X, st, `jo:hours:${s.id}`); assert.deepEqual(k.mine, { from: s.from, to: s.to - 1800 }); X.W.worked("eve", s.id, JB_ME, s.from, s.to - 1800); assert.equal(k.minutes, 330); assert.equal(k.due, 1925, "5.5 hours at 3.50 are 19.25");
  X.W.pay("eve", s.id, JB_ME); assert.ok(jobsMeHtml(L, X, st).includes("I got the money")); jobsMeAct(L, X, st, `jo:came:${s.id}`); assert.equal(k.paid, "confirmed");
});
test("a freelance part is handed over only with words and only when its money is held", () => {
  const { X, st } = make(), L = look(), w = X.W.works[0]!; st.tab = "work"; jobsMeAct(L, X, st, `jo:deliver:${w.id}:0`); assert.equal(w.miles[0]!.state, "held"); assert.ok(jobsMeHtml(L, X, st).includes("Write a few words first.")); jobsMeInput(st, `jo:note:${w.id}:0`, "Ten cards are ready", false); jobsMeAct(L, X, st, `jo:deliver:${w.id}:0`); assert.equal(w.miles[0]!.state, "delivered"); assert.ok(!jobsMeHtml(L, X, st).includes(`jo:deliver:${w.id}:1`));
});
test("the passport is shared line by line with one receiver until a day, and a line is never edited", () => {
  const { X, st } = make(), L = look(), [a, b] = X.S.passport(JB_ME); st.tab = "passport"; jobsMeAct(L, X, st, "jo:pass"); assert.equal(X.S.shares.length, 0); jobsMeInput(st, `jo:line:${a!.id}`, "", true); jobsMeInput(st, "jo:to", "Halden", false); jobsMeInput(st, "jo:days", "14", false); jobsMeAct(L, X, st, "jo:pass");
  const s = X.S.shares[0]!; assert.deepEqual([s.lines, s.to, s.until], [[a!.id], "Halden", "2027-01-12"]); jobsMeAct(L, X, st, `jo:unshare:${s.id}`); assert.equal(X.S.shared(s.id, "Halden"), null); jobsMeAct(L, X, st, `jo:more:${b!.id}`); jobsMeInput(st, "jo:words", "I started earlier", false); jobsMeAct(L, X, st, `jo:wrong:${b!.id}`); const l = X.S.lines.find((x) => x.id === b!.id)!; assert.equal(l.says, "I started earlier"); assert.equal(l.what, b!.what);
});
test("a profile is made from nothing, kept with its skills apart, and deleted only after a second yes", () => {
  const { X, st } = make(), L = look(); st.tab = "me"; assert.ok(!jobsMeHtml(L, X, st).includes('data-act="jo:forget"')); jobsMeAct(L, X, st, "jo:more:forget"); assert.ok(jobsMeHtml(L, X, st).includes('data-act="jo:forget"')); jobsMeAct(L, X, st, "jo:forget"); assert.equal(X.S.profile(JB_ME), undefined);
  jobsMeAct(L, X, st, "jo:keepme"); assert.equal(X.S.profile(JB_ME), undefined, "a name first"); jobsMeInput(st, "jo:me:name", "Amina", false); jobsMeInput(st, "jo:me:skills", "Baking، Till, ", false); jobsMeAct(L, X, st, "jo:keepme"); assert.deepEqual(X.S.profile(JB_ME)!.skills, ["Baking", "Till"]); assert.equal(X.S.profile(JB_ME)!.open, "nobody");
});
