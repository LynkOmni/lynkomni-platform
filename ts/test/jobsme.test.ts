/** LynkJobs on a person's own phone (build section 8B): what the page shows and does, on the engines' own sample. Figures are worked by hand beside each check. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { frBillDoc } from "../src/jobsfree.js";
import { jcChoose, jcDoc } from "../src/jobscv.js";
import { jobSample, jobSampleMore, jobSampleOffer, JB_ME } from "../src/jobsample.js";
import type { JbSample } from "../src/jobsample.js";
import { JvRooms } from "../src/jobsvideo.js";
import { JM_TABS, jobsMeAct, jobsMeHtml, jobsMeInput, jobsMeOnline, newJmState } from "../src/jobsme.js";
import type { JmLook, JmState } from "../src/jobsme.js";

const ROOT = existsSync("web") ? "." : "..", SHELL = JSON.parse(readFileSync(`${ROOT}/web/shell/strings.en.json`, "utf8")) as Record<string, string>, EN = JSON.parse(readFileSync(`${ROOT}/web/jobs/strings.en.json`, "utf8")) as Record<string, string>, MORE = JSON.parse(readFileSync(`${ROOT}/web/fields/strings.en.json`, "utf8")) as Record<string, string>, HELP = JSON.parse(readFileSync(`${ROOT}/web/jobhelp/strings.en.json`, "utf8")) as Record<string, string>;
const t = (k: string, v: Record<string, string | number> = {}): string => { const w = EN[k] ?? MORE[k] ?? HELP[k] ?? SHELL[k]; if (w === undefined) throw new Error(`no word ${k}`); return w.replace(/\{(\w+)\}/g, (m, x: string) => String(v[x] ?? m)); };
const NOW = 1_798_545_600;   // 29 December 2026, 12:00 UTC
const look = (online = true): JmLook => ({ share: 500, t, esc: (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"), lang: "en", online, money: (m, c) => `${m} ${c}`, date: (d) => d, when: (s) => new Date(s * 1000).toISOString().slice(0, 16), km: (m) => `${m} m`, num: String, chip: (s) => `[${s}]`, country: (c) => c, language: (c) => c, ahead: 7200, dir: "ltr", countries: ["KE", "RW"], place: (t) => (t === "Kisumu" ? { lat: 1, lon: 2 } : null), learn: (s) => (s === "Food safety" ? [{ id: "c1", kind: "course", title: "Food safety", by: "School", price: { minor: 500, currency: "USD" }, hours: 6 }] : []), who: (h) => (h === "bo" ? { id: "bo", name: "Bo" } : null), here: "RW", langs: ["en", "fr", "rw"], currency: "USD", amount: (s) => (/^\d+$/.test(s) ? Number(s) * 100 : null), whole: (s) => (/^\d+$/.test(s) ? Number(s) : null), typed: (m) => String(m / 100) });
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
  const { X, st } = make(), L = look(), w = X.W.works[0]!; st.tab = "work"; jobsMeAct(L, X, st, `fr:deliver:${w.id}:0`); assert.equal(w.miles[0]!.state, "held"); assert.ok(jobsMeHtml(L, X, st).includes("Write a few words first.")); jobsMeInput(st, `fr:note:${w.id}:0`, "Ten cards are ready", false); jobsMeAct(L, X, st, `fr:deliver:${w.id}:0`); assert.equal(w.miles[0]!.state, "delivered"); assert.ok(!jobsMeHtml(L, X, st).includes(`fr:deliver:${w.id}:1`));
});
test("the passport is shared line by line with one receiver until a day, and a line is never edited", () => {
  const { X, st } = make(), L = look(), [a, b] = X.S.passport(JB_ME); st.tab = "passport"; jobsMeAct(L, X, st, "jo:pass"); assert.equal(X.S.shares.length, 0); jobsMeInput(st, `jo:line:${a!.id}`, "", true); jobsMeInput(st, "jo:to", "Halden", false); jobsMeInput(st, "jo:days", "14", false); jobsMeAct(L, X, st, "jo:pass");
  const s = X.S.shares[0]!; assert.deepEqual([s.lines, s.to, s.until], [[a!.id], "Halden", "2027-01-12"]); jobsMeAct(L, X, st, `jo:unshare:${s.id}`); assert.equal(X.S.shared(s.id, "Halden"), null); jobsMeAct(L, X, st, `jo:more:${b!.id}`); jobsMeInput(st, "jo:words", "I started earlier", false); jobsMeAct(L, X, st, `jo:wrong:${b!.id}`); const l = X.S.lines.find((x) => x.id === b!.id)!; assert.equal(l.says, "I started earlier"); assert.equal(l.what, b!.what);
});
test("a profile is made from nothing, kept with its skills apart, and deleted only after a second yes", () => {
  const { X, st } = make(), L = look(); st.tab = "me"; assert.ok(!jobsMeHtml(L, X, st).includes('data-act="jo:forget"')); jobsMeAct(L, X, st, "jo:more:forget"); assert.ok(jobsMeHtml(L, X, st).includes('data-act="jo:forget"')); jobsMeAct(L, X, st, "jo:forget"); assert.equal(X.S.profile(JB_ME), undefined);
  jobsMeAct(L, X, st, "jo:keepme"); assert.equal(X.S.profile(JB_ME), undefined, "a name first"); jobsMeInput(st, "jo:me:name", "Amina", false); jobsMeInput(st, "jo:me:skills", "Baking، Till, ", false); jobsMeAct(L, X, st, "jo:keepme"); assert.deepEqual(X.S.profile(JB_ME)!.skills, ["Baking", "Till"]); assert.equal(X.S.profile(JB_ME)!.open, "nobody");
});

// ---- finding work like the leaders do (claude/lynkomni-options-lynkjobs.md piece 1) ----
const cards = (h: string): string[] => [...h.matchAll(/data-act="jo:job:([^"]+)"/g)].map((m) => m[1]!);
test("a choice narrows the list, shows as a chip and is taken off again", () => {
  const { X, st } = make(), L = look(), all = X.S.find({ near: X.S.profile(JB_ME)!.spot }, JB_ME).jobs.length; jobsMeInput(st, "jo:f:where", "remote", false); let h = jobsMeHtml(L, X, st);
  assert.deepEqual(cards(h), [jobId(X, "Customer support")], "one job of the sample is done from home"); assert.match(h, /data-act="jo:off:where"/); jobsMeAct(L, X, st, "jo:off:where"); assert.equal(st.f["where"], ""); assert.ok(new Set(cards(jobsMeHtml(L, X, st))).size >= all - 1);
  jobsMeInput(st, "jo:f:least", "700", false); jobsMeInput(st, "jo:f:per", "month", false); h = jobsMeHtml(L, X, st); assert.deepEqual(new Set(cards(h)), new Set([jobId(X, "Customer support"), jobId(X, "Hotel cook")]), "at least 700 a month: 600 to 750 and 1,100 to 1,300 reach it, 420 to 560 does not");
  jobsMeInput(st, "jo:f:least", "seven", false); assert.ok(!jobsMeHtml(L, X, st).includes("jo:off:least"), "what is no number is never guessed"); jobsMeAct(L, X, st, "jo:clear"); assert.deepEqual(st.f, {});
});
test("not for me puts a job aside, and it comes back only when asked", () => {
  const { X, st } = make(), L = look(), id = jobId(X, "Baker"); st.open = id; jobsMeAct(L, X, st, `jo:hide:${id}`); assert.equal(st.open, ""); assert.ok(!cards(jobsMeHtml(L, X, st)).includes(id)); jobsMeAct(L, X, st, "jo:more:hidden"); assert.ok(jobsMeHtml(L, X, st).includes(`jo:unhide:${id}`)); jobsMeAct(L, X, st, `jo:unhide:${id}`); assert.ok(cards(jobsMeHtml(L, X, st)).includes(id));
});
test("the page of a business: its jobs, never seeing it again, and a rating only from who worked there", () => {
  const { X, st } = make(), L = look(); jobsMeAct(L, X, st, "jo:biz:umu"); let h = jobsMeHtml(L, X, st); assert.ok(h.includes("Umber Bakery") && h.includes("Baker, early shift") && !h.includes("Van driver")); assert.ok(h.includes("jo:rate:umu"), "the passport says she worked there");
  jobsMeAct(L, X, st, "jo:rate:umu"); assert.equal(st.note!.key, "jf_x_stars"); jobsMeAct(L, X, st, "jo:stars:4"); jobsMeAct(L, X, st, "jo:rate:umu"); assert.equal(st.note!.ok, true); assert.ok(!jobsMeHtml(L, X, st).includes("jo:rate:umu"), "once a year");
  jobsMeAct(L, X, st, "jo:biz:hal"); assert.ok(!jobsMeHtml(L, X, st).includes("jo:rate:hal")); jobsMeAct(L, X, st, "jo:never:umu:1"); jobsMeAct(L, X, st, "jo:tab:find"); h = jobsMeHtml(L, X, st); assert.ok(!cards(h).includes(jobId(X, "Baker"))); jobsMeAct(L, X, st, "jo:never:umu:0"); assert.ok(cards(jobsMeHtml(L, X, st)).includes(jobId(X, "Baker")));
});
test("what the person looks for is kept, and a wrong number keeps nothing", () => {
  const { X, st } = make(), L = look(); st.tab = "me"; jobsMeInput(st, "jo:me:far", "20", false); jobsMeInput(st, "jo:me:pay", "500", false); jobsMeInput(st, "jo:wish:langs:en,fr", "rw", false); jobsMeAct(L, X, st, "jo:unkind:seasonal"); jobsMeAct(L, X, st, "jo:unpermit:RW"); jobsMeAct(L, X, st, "jo:keepwish");
  const p = X.S.profile(JB_ME)!; assert.deepEqual([p.far, p.pay!.least, p.langs, p.kinds, p.permits], [20_000, 50_000, ["en", "fr", "rw"], ["full_time", "part_time"], []]); jobsMeInput(st, "jo:me:hours", "many", false); jobsMeAct(L, X, st, "jo:keepwish"); assert.equal(st.note!.key, "jf_x_amount"); assert.equal(X.S.profile(JB_ME)!.hours, 40);
});
test("an alert is the search on screen, told every day or once a week", () => {
  const { X, st } = make(), L = look(); jobsMeInput(st, "jo:f:where", "remote", false); jobsMeAct(L, X, st, "jo:alert"); const a = X.S.alerts.at(-1)!; assert.deepEqual(a.look.where, ["remote"]); assert.ok(jobsMeHtml(L, X, st).includes(`jo:often:${a.id}:week`)); jobsMeAct(L, X, st, `jo:often:${a.id}:week`); assert.equal(a.every, "week"); jobsMeAct(L, X, st, `jo:unalert:${a.id}`); assert.equal(X.S.alerts.length, 0);
});
test("work that clients ask for: one offer each, and a rating after the work ended", () => {
  const { X, st } = make(), L = look(); jobSampleMore(X, { amt: (c) => c, currency: "USD" }); st.tab = "work"; const b = X.W.briefs[0]!; jobsMeAct(L, X, st, `jo:tobid:${b.id}`); assert.ok(jobsMeHtml(L, X, st).includes("jfBid")); jobsMeAct(L, X, st, `jo:bid:${b.id}`); assert.equal(st.note!.key, "jf_x_amount"); st.bid = "150"; jobsMeAct(L, X, st, `jo:bid:${b.id}`); assert.equal(X.W.bids.at(-1)!.amount, 15_000); assert.ok(!jobsMeHtml(L, X, st).includes(`jo:bid:${b.id}`));
  const w = X.W.works.find((x) => x.state === "ended")!; jobsMeAct(L, X, st, `fr:stars:${w.id}:5`); jobsMeAct(L, X, st, `fr:rate:${w.id}`); assert.equal(w.ratings.length, 1); assert.ok(!jobsMeHtml(L, X, st).includes(`fr:rate:${w.id}`)); assert.equal(X.S.rating("umu")!.all, 420, "5+4+4+3+5 = 21 of 5 people is 4.2");
});

// ---- applying with more than a profile (piece 2) ----
test("words and a CV file go with one application only, and the file is read by its bytes", () => {
  const { X, st } = make(), L = look(); jobsMeAct(L, X, st, `jo:job:${jobId(X, "Baker")}`); assert.equal(jcChoose(st, { name: "cv.pdf", size: 900, ref: "f" }, new Uint8Array([0x4d, 0x5a, 0x90])), false, "a program called cv.pdf"); assert.equal(st.note!.key, "jc_x_file"); assert.equal(jcChoose(st, { name: "cv.pdf", size: 900, ref: "f" }, new Uint8Array([0x25, 0x50, 0x44, 0x46])), true); st.note = null;
  jobsMeInput(st, "jo:a:early", "yes", false); jobsMeInput(st, "jo:a:years", "3", false); jobsMeInput(st, "jo:a:~letter", "Write to me@bakery.example", false); jobsMeAct(L, X, st, "jo:apply"); assert.equal(st.note!.key, "jo_x_contact"); jobsMeInput(st, "jo:a:~letter", " I live close by. ", false); jobsMeAct(L, X, st, "jo:apply");
  const g = X.H.apps.at(-1)!.gave; assert.equal(g.letter, "I live close by."); assert.equal(g.file!.name, "cv.pdf"); jobsMeAct(L, X, st, `jo:job:${jobId(X, "Customer support")}`); assert.equal(st.cv, null, "not sent to the next job by itself"); assert.equal(st.answers["~letter"], undefined);
});
test("work the person wrote down is kept, goes with an application, and stands apart from what others confirmed in the CV", () => {
  const { X, st } = make(), L = look(); st.tab = "me"; for (const [k, v] of [["what", "Cook"], ["from", "2020-01-01"], ["to", "2019-01-01"]]) jobsMeInput(st, `jo:past:${k}`, v!, false); jobsMeAct(L, X, st, "jo:pastin"); assert.equal(st.note!.key, "jc_x_past"); jobsMeInput(st, "jo:past:to", "", false); jobsMeInput(st, "jo:past:reach", "amina@mail.example", false); jobsMeAct(L, X, st, "jo:pastin");
  assert.deepEqual(X.S.profile(JB_ME)!.past, [{ kind: "work", what: "Cook", where: "", from: "2020-01-01", to: null, words: "" }]); assert.equal(X.S.gives(JB_ME)!.past!.length, 1);
  const d = jcDoc(L, X, st)!, at = (h: string): readonly string[] => d.sections.find((s) => s.heading === h)?.lines ?? []; assert.deepEqual(at("Work"), ["Cook · Since 2020-01-01"]); assert.equal(at("Confirmed by others").length, 2, "one job and one certificate; the skill stands with the skills"); assert.ok(d.about.includes("amina@mail.example")); assert.ok(!JSON.stringify(X.S.profile(JB_ME)).includes("amina@mail"), "how to reach the person is only in the file");
  jobsMeAct(L, X, st, "jo:pastoff:0"); assert.deepEqual(X.S.profile(JB_ME)!.past, []);
});
test("other times are asked for once, and a change of the offer once, while the offer can still be accepted", () => {
  const { X, st } = make(), L = look(); st.open = jobId(X, "Shop"); const m = X.H.meets[0]!; jobsMeAct(L, X, st, `jo:askform:times:${m.id}`); st.words = "Mornings, please."; jobsMeAct(L, X, st, `jo:asktimes:${m.id}`); assert.equal(m.asked, "Mornings, please."); assert.ok(!jobsMeHtml(L, X, st).includes("jo:askform:times"));
  jobSampleOffer(X, 38_000 / 100); const o = X.H.offers.at(-1)!; jobsMeAct(L, X, st, `jo:askform:offer:${o.id}`); jobsMeInput(st, "jo:past:pay", "4", false); jobsMeAct(L, X, st, `jo:askoffer:${o.id}`); assert.deepEqual([o.asked!.amount, o.asked!.start], [400, null]); const h = jobsMeHtml(L, X, st); assert.ok(h.includes(`jo:yes:${o.id}`) && !h.includes("jo:askform:offer")); assert.equal(X.H.keepOffer("rui", o.id).ok, true); assert.ok(jobsMeHtml(L, X, st).includes("They keep the offer as it is.")); jobsMeAct(L, X, st, `jo:yes:${o.id}`); assert.equal(o.state, "accepted");
});

// ---- going further (piece 3) ----
test("a group is only choices that show and can be taken off, and an empty group is not shown", () => {
  const { X, st } = make(), L = look(); let h = jobsMeHtml(L, X, st); assert.ok(h.includes("jo:group:home") && !h.includes("jo:group:today"), "nothing in the first sample is for today"); jobSampleMore(X, { amt: (c) => c, currency: "USD" }); h = jobsMeHtml(L, X, st); assert.ok(h.includes("jo:group:today")); jobsMeAct(L, X, st, "jo:group:easy"); assert.deepEqual(cards(jobsMeHtml(L, X, st)), [jobId(X, "Market helper")]); jobsMeAct(L, X, st, "jo:off:easy"); assert.ok(cards(jobsMeHtml(L, X, st)).length > 1);
});
test("following a business is one alert for all its jobs", () => {
  const { X, st } = make(), L = look(); jobsMeAct(L, X, st, "jo:biz:hal"); jobsMeAct(L, X, st, "jo:follow:hal"); jobsMeAct(L, X, st, "jo:follow:hal"); assert.equal(X.S.alerts.length, 1); assert.deepEqual(X.S.alerts[0]!.look, { org: "hal" }); assert.ok(jobsMeHtml(L, X, st).includes(`jo:unalert:${X.S.alerts[0]!.id}`));
});
test("practising keeps nothing: the words go when it ends and never into an application", () => {
  const { X, st } = make(), L = look(); jobsMeAct(L, X, st, `jo:job:${jobId(X, "Baker")}`); jobsMeAct(L, X, st, "jo:more:practice"); assert.match(jobsMeHtml(L, X, st), /Question 1 of 5/, "two skills with two questions each, and one more"); jobsMeInput(st, "jo:a:~p0", "I baked at the hotel.", false); jobsMeAct(L, X, st, "jo:question:1"); jobsMeInput(st, "jo:a:early", "yes", false); jobsMeInput(st, "jo:a:years", "3", false); jobsMeAct(L, X, st, "jo:apply"); assert.ok(!JSON.stringify(X.H.apps.at(-1)).includes("hotel")); jobsMeAct(L, X, st, "jo:more:practice"); jobsMeAct(L, X, st, "jo:question:end"); assert.ok(!JSON.stringify(st.answers).includes("hotel"));
});
test("a missing skill shows a course, and how well a language is spoken goes along", () => {
  const { X, st } = make(), L = look(); st.open = jobId(X, "Baker"); assert.ok(jobsMeHtml(L, X, st).includes("jo:learn:c1")); st.open = ""; st.tab = "me"; jobsMeInput(st, "jo:me:lv-fr", "basic", false); jobsMeInput(st, "jo:me:town", "Kisumu", false); jobsMeInput(st, "jo:me:country", "KE", false); jobsMeInput(st, "jo:wish:permits:RW", "KE", false); jobsMeAct(L, X, st, "jo:keepwish");
  const p = X.S.profile(JB_ME)!; assert.deepEqual([p.speak, p.spot, p.country, p.permits], [{ fr: "basic" }, { lat: 1, lon: 2 }, "KE", ["RW", "KE"]]); assert.deepEqual(X.S.gives(JB_ME)!.speak, { fr: "basic" }); jobsMeInput(st, "jo:me:town", "Nowhere", false); jobsMeAct(L, X, st, "jo:keepwish"); assert.equal(X.S.profile(JB_ME)!.spot, null, "an unknown town gives no distance, never a guess");
});
test("a reference goes along only with the yes and the words of the person named", () => {
  const { X, st } = make(), L = look(); st.tab = "me"; jobsMeInput(st, "jo:a:~who", "nobody", false); st.words = "My first manager"; jobsMeAct(L, X, st, "jo:refask"); assert.equal(st.note!.key, "jf_x_nobody"); jobsMeInput(st, "jo:a:~who", "@bo", false); st.words = "My first manager"; jobsMeAct(L, X, st, "jo:refask"); const r = X.S.refs.at(-1)!; assert.equal(r.state, "asked"); assert.equal(X.S.gives(JB_ME)!.refs, undefined);
  const him = newJmState("bo", "me"); assert.ok(jobsMeHtml(L, X, him).includes(`jo:refsay:${r.id}:yes`)); jobsMeAct(L, X, him, `jo:refsay:${r.id}:yes`); assert.equal(him.note!.ok, false, "no words, no reference"); jobsMeInput(him, `jo:a:~r${r.id}`, "Always on time.", false); jobsMeAct(L, X, him, `jo:refsay:${r.id}:yes`); assert.deepEqual(X.S.gives(JB_ME)!.refs, [{ name: "Bo", how: "My first manager", words: "Always on time." }]); jobsMeAct(L, X, him, `jo:refend:${r.id}`); assert.equal(X.S.gives(JB_ME)!.refs, undefined);
});
const more = (): { X: JbSample; st: JmState } => { const r = make(); jobSampleMore(r.X, { amt: (c) => c, currency: "USD" }); return r; };
test("an own service is put up in sizes, and another person's is ordered at the price and share it shows", () => {
  const { X, st } = more(), L = look(), act = (a: string): void => { jobsMeAct(L, X, st, a); }, type = (k: string, v: string): void => { jobsMeInput(st, `fr:${k}`, v, false); }; st.tab = "work"; const n = X.W.services.length;
  act("fr:open:service:"); type("v_what", "Cakes for a party"); type("v_name0", "Small"); type("v_gets0", "One cake"); type("v_price0", "40"); type("v_days0", "3"); type("v_changes0", "0"); act("fr:size:2"); act("fr:service:"); assert.equal(X.W.services.length, n, "a second size with nothing in it"); type("v_name1", "Big"); type("v_gets1", "Three cakes"); type("v_price1", "100"); type("v_days1", "91"); type("v_changes1", "1"); act("fr:service:"); assert.ok(jobsMeHtml(L, X, st).includes("up to 90 days")); type("v_days1", "9"); act("fr:service:"); assert.deepEqual(X.W.services.at(-1)!.packs.map((p) => [p.price, p.days, p.changes]), [[4_000, 3, 0], [10_000, 9, 1]]);
  const s = X.W.services.find((x) => x.worker === "noor")!; act(`fr:open:order:${s.id}:0`); type("wish", "Six of our bread"); act(`fr:order:${s.id}:0`); const w = X.W.works.at(-1)!; assert.deepEqual([w.client, w.worker, w.state, w.terms.wish, w.miles[0]!.amount], [JB_ME, "noor", "agreed", "Six of our bread", s.packs[0]!.price]); act(`fr:hold:${w.id}:0`); assert.equal(w.miles[0]!.asked, "hold");
});
test("time is written day by day by the worker alone, only the time written is paid, and the bill says it", () => {
  // 3:30 on Sunday and 2:05 on Monday are 335 minutes; at 6.00 an hour that is 600 x 335 / 60 = 3,350, so 33.50 and a share of 1.68
  const { X, st } = more(), L = look(), w = X.W.works.find((x) => x.terms.hourly)!, k = `${w.id}:0`, m = w.miles[0]!; m.week!.rate = 600; m.week!.most = 12; m.amount = 7_200; const act = (a: string): void => { jobsMeAct(L, X, st, a); }, type = (n: string, v: string): void => { jobsMeInput(st, `fr:${n}`, v, false); };
  st.tab = "work"; type(`time:${k}`, "half a day"); type(`did:${k}`, "Cooked"); act(`fr:day:${k}`); assert.equal(m.week!.days.length, 1); assert.ok(jobsMeHtml(L, X, st).includes("Write hours and minutes")); type(`time:${k}`, "2:05"); act(`fr:day:${k}`); assert.deepEqual(m.week!.days.map((d) => d.minutes), [210, 125]); assert.equal(X.W.owed(m), 3_350);
  type(`note:${k}`, "Both days done"); act(`fr:deliver:${k}`); assert.equal(X.W.accept("ida", w.id, 0).ok, true); assert.equal(m.fee, 168); X.W.answer(w.id, 0, "release", true); assert.deepEqual([m.toWorker, w.state], [3_350, "agreed"]); const d = frBillDoc(L, X, JB_ME, w.id, 0)!; assert.equal(d.sections[0]!.table!.rows[0]![1], "5:35"); assert.equal((d.sections[0]!.table!.rows[0]![3] as { minor: number }).minor, 3_350); assert.equal(frBillDoc(L, X, "bo", w.id, 0), null); act(`fr:finish:${w.id}`); assert.equal(w.state, "ended");
});
test("extra money comes only from the client after something was paid, and goes on as soon as the partner has it", () => {
  const { X, st } = more(), L = look(), w = X.W.works.find((x) => x.terms.what.startsWith("Ten recipes"))!; assert.equal(X.W.extra(JB_ME, w.id, 500).why, "not_yours"); const paid = X.W.sums(w.id).paid; st.person = "bo"; st.tab = "work"; jobsMeAct(L, X, st, `fr:open:extra:${w.id}`); assert.ok(jobsMeHtml(L, X, st).includes("share of 5%")); jobsMeInput(st, "fr:e_pay", "10", false); jobsMeAct(L, X, st, `fr:extra:${w.id}`);
  const i = w.miles.length - 1; X.W.answer(w.id, i, "hold", true); assert.equal(w.miles[i]!.asked, "release"); X.W.answer(w.id, i, "release", true); assert.equal(X.W.sums(w.id).paid, paid + 1_000);
});
test("shown work goes with an application and stays hidden while names are hidden", () => {
  const { X, st } = more(), L = look(), n = X.S.shown.length; st.tab = "me"; jobsMeAct(L, X, st, "fr:open:show:"); jobsMeInput(st, "fr:s_what", "Cakes", false); jobsMeInput(st, "fr:s_link", "http://cakes.example", false); jobsMeAct(L, X, st, "fr:show:"); assert.equal(X.S.shown.length, n); assert.ok(jobsMeHtml(L, X, st).includes("https://")); jobsMeInput(st, "fr:s_link", "https://cakes.example/a", false); jobsMeAct(L, X, st, "fr:show:"); assert.equal(X.S.shown.length, n + 1);
  st.open = jobId(X, "Baker"); st.answers = { early: "yes", years: "3" }; jobsMeAct(L, X, st, "jo:apply"); const a = X.H.apps.at(-1)!; assert.equal(a.gave.shown!.length, 2); assert.equal("shown" in X.H.view("rui", a.id)!.gave, !!a.shown);
});
test("easy access: only jobs that say so are found, and the job names it", () => {
  const { X, st } = make(), L = look(); st.f["open"] = "1"; assert.ok(jobsMeHtml(L, X, st).includes("jo:f:ac-ramp")); jobsMeInput(st, "jo:f:ac-ramp", "", true); const h = jobsMeHtml(L, X, st), found = X.S.find({ access: ["ramp"] }, JB_ME).jobs.map((x) => X.H.job(x.id)!.title); assert.deepEqual(found, ["Shop assistant"]); assert.ok(h.includes("Jobs: 1")); st.open = jobId(X, "Shop"); assert.ok(jobsMeHtml(L, X, st).includes("No steps at the door"));
});
test("an agency: the yes is for this one job and is taken back in one tap", () => {
  const { X, st } = make(), L = look(); jobSampleMore(X, { amt: (c) => c, currency: "USD" }); st.open = jobId(X, "Baker"); assert.ok(jobsMeHtml(L, X, st).includes("jo:agyes:harbor")); jobsMeAct(L, X, st, "jo:agyes:harbor"); assert.deepEqual(X.W.yesses, [{ person: JB_ME, agency: "harbor", job: st.open }]); jobsMeAct(L, X, st, "jo:agno:harbor"); assert.deepEqual(X.W.yesses, []); jobsMeAct(look(false), X, st, "jo:agyes:harbor"); assert.equal(st.note!.key, "jo_x_offline");
});
test("the interview says how and where; by video the room opens ten minutes before and an interviewer cannot be a stranger", () => {
  const { X, st } = make(), L = look(); jobSampleMore(X, { amt: (c) => c, currency: "USD" }); const m = X.H.meets.find((y) => X.H.app(y.app)!.person === JB_ME)!; st.open = X.H.app(m.app)!.job; assert.ok(jobsMeHtml(L, X, st).includes("You meet in person") && jobsMeHtml(L, X, st).includes("ask for Eve"));
  const V = new JvRooms(X.H, () => true), E = { ...X, V }; X.H.pick(JB_ME, m.id, 0); m.how = "video"; m.place = ""; assert.ok(jobsMeHtml(L, E, st).includes("opens 10 minutes before")); m.times[0] = { from: NOW + 600, to: NOW + 3300 }; assert.ok(jobsMeHtml(L, E, st).includes(`jv:in:${m.id}`)); jobsMeAct(L, E, st, `jv:in:${m.id}`); assert.ok(jobsMeHtml(L, E, st).includes("Waiting for the others to join.") && !jobsMeHtml(L, E, st).includes("jv:end")); assert.ok(jobsMeHtml(L, { ...X, V: new JvRooms(X.H, () => false) }, st).includes("Coming to your country soon."));
});
