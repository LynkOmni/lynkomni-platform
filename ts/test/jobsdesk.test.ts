/** LynkJobs for a hiring team (build section 8B): what the pages show and do, on the engines' own sample. Figures are worked by hand beside each check. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { JvRoom } from "../src/jobsvideo.js";
import { JT_AGENCY, JT_ORG, JT_TEAM, jobsTeam } from "../src/jobsteam.js";
import type { JtSample } from "../src/jobsteam.js";
import { JD_TABS, jdPerson, jobsDeskAct, jobsDeskDoc, jobsDeskHtml, jobsDeskInput, newJdState } from "../src/jobsdesk.js";
import type { JdLook, JdState } from "../src/jobsdesk.js";

const ROOT = existsSync("web") ? "." : "..", EN: Record<string, string> = Object.assign({}, ...["jobs", "jobsdesk", "jobhelp", "fields", "office", "shell"].map((n) => JSON.parse(readFileSync(`${ROOT}/web/${n}/strings.en.json`, "utf8")) as Record<string, string>));
const t = (k: string, v: Record<string, string | number> = {}): string => { const w = EN[k]; if (w === undefined) throw new Error(`no word ${k}`); return w.replace(/\{(\w+)\}/g, (m, x: string) => String(v[x] ?? m)); };
const NOW = 1_798_545_600;   // 29 December 2026, 12:00 UTC
const look = (online = true): JdLook => ({ share: 500, jobAddress: (j, c) => `lynkomni.com/jobs?step=${j}&from=${c}`, t, esc: (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"), lang: "en", dir: "ltr", online, currency: "USD", money: (m, c) => `${m} ${c}`, date: (d) => d, when: (s) => new Date(s * 1000).toISOString().slice(0, 16), num: String, country: (c) => c, language: (c) => c, langs: [{ id: "en", label: "English" }],
  amount: (s) => (/^\d+$/.test(s) ? Number(s) * 100 : null), whole: (s) => (/^\d+$/.test(s) ? Number(s) : null), typed: (m) => String(m / 100), sec: (d, h) => { const x = Date.parse(`${d}T${h}:00Z`) / 1000 - 7200; return Number.isNaN(x) ? null : x; }, hm: (s) => new Date((s + 7200) * 1000).toISOString().slice(11, 16) });
const make = (who: keyof typeof JT_TEAM, plan = { openJobs: 10 as number | null, contacts: null as number | null }, checked = true): { X: JtSample; st: JdState } => ({ X: jobsTeam({ now: () => NOW, country: "RW", other: "KE", currency: "USD", lang: "en", amt: (c) => c, shareBp: 500, plan, checked }), st: newJdState(JT_TEAM[who], JT_ORG) });
const id = (X: JtSample, who: string, job = X.baker): string => X.H.apps.find((a) => a.person === who && (a.job === job || !job))!.id;
const type = (st: JdState, l: Record<string, string>): void => { for (const [k, v] of Object.entries(l)) jobsDeskInput(st, `jd:${k}`, v, true, false); };

test("every part, job and application draws for every role, with and without internet, and the sample stands at any hour of the day", () => {
  for (const who of Object.keys(JT_TEAM) as (keyof typeof JT_TEAM)[]) for (const on of [true, false]) { const { X, st } = make(who); for (const tab of JD_TABS) { st.tab = tab; assert.ok(jobsDeskHtml(look(on), X, st).length > 200, tab); } for (const j of X.H.jobs) { st.open = j.id; jobsDeskHtml(look(on), X, st); } for (const a of X.H.apps) { st.app = a.id; jobsDeskHtml(look(on), X, st); } }
  for (let h = 0; h < 24; h++) jobsTeam({ now: () => NOW + h * 3600, country: "RW", other: "KE", currency: "USD", lang: "en", amt: (c) => c, shareBp: 500, plan: { openJobs: 10, contacts: null } });
});
test("an interviewer sees only interviews they are part of, and no marks before everybody has marked", () => {
  const { X, st } = make("interviewer"); let h = jobsDeskHtml(look(), X, st); assert.ok(!h.includes("jd:tab:jobs") && h.includes("Nadia O.") && h.includes("Lena W.") && !h.includes("Omar S."));
  const m = X.H.meets.find((y) => y.app === id(X, "Nadia O."))!; type(st, { [`k:${m.id}:0`]: "5", [`k:${m.id}:1`]: "4" }); jobsDeskAct(look(), X, st, `jd:mark:${m.id}`); assert.equal(st.note!.key, "jd_marked"); h = jobsDeskHtml(look(), X, st); assert.ok(h.includes("Marks given: 1 of 2") && !h.includes("Together:"));
  X.H.mark("eve", m.app, [3, 3]); assert.ok(jobsDeskHtml(look(), X, st).includes("Together: 3.75 of 5"));   // (5 + 4 + 3 + 3) / 4
});
test("with hidden names a person is only a number, on the page and in the file, until somebody chooses them", () => {
  const { X, st } = make("recruiter"); st.open = X.shop; const h = jobsDeskHtml(look(), X, st), d = JSON.stringify(jobsDeskDoc(look(), X, st)); assert.ok(h.includes("Person 1") && !h.includes("Hana V.") && d.includes("Person 3") && !d.includes("Zuri"));
  const a = id(X, "Hana V.", X.shop); jobsDeskAct(look(), X, st, `jd:move:${a}:shortlisted`); assert.equal(jdPerson(look(), X, st, X.H.app(a)!), "Hana V.");
});
test("copied words are a sign to check, for both, and nothing moves by itself", () => {
  const { X } = make("recruiter"); assert.deepEqual(X.H.signs(id(X, "Tomas R.")), ["same_words"]); assert.deepEqual(X.H.signs(id(X, "Sana Y.")), ["same_words"]); assert.deepEqual(X.H.signs(id(X, "Ivo P.")), []); assert.equal(X.H.app(id(X, "Tomas R."))!.stage, "sent");
});
test("a job is written with everything wrong named at once, then saved, and only somebody else opens it", () => {
  const { X, st } = make("recruiter"), L = look(); jobsDeskAct(L, X, st, "jd:new"); jobsDeskAct(L, X, st, "jd:ask_in"); type(st, { title: "Pastry cook", words_job: "Call 0788 000 000", kind: "full_time", where: "on_site", per: "month", min: "900", max: "100" }); jobsDeskAct(L, X, st, "jd:save");
  for (const b of ["place", "pay", "free", "places", "last", "questions", "contact"]) assert.ok(st.bad.includes(b), b); assert.ok(jobsDeskHtml(L, X, st).includes("the highest pay cannot be below the lowest"));
  type(st, { words_job: "You make cakes.", town: "Riverside", max: "1100", places: "1", last: "2027-01-20", free: "1", must: "Baking, Cake design", "q:0:text": "Can you work on Sundays?", "q:0:must": "yes" }); jobsDeskAct(L, X, st, "jd:save"); assert.equal(st.note!.key, "jd_saved"); const j = X.H.job(st.open)!; assert.deepEqual([j.pay.min, j.pay.max, j.must.length, j.asks[0]!.must, j.state], [90_000, 110_000, 2, "yes", "draft"]);
  assert.ok(!jobsDeskHtml(L, X, st).includes(`jd:open:${j.id}`)); st.who = JT_TEAM.manager; assert.ok(jobsDeskHtml(L, X, st).includes(`jd:open:${j.id}`)); jobsDeskAct(L, X, st, `jd:open:${j.id}`); assert.equal(j.state, "open");
});
test("a draft comes back into the form as it was, and saves the same", () => {
  const { X, st } = make("recruiter"), was = JSON.stringify(X.H.job(X.draft)); jobsDeskAct(look(), X, st, `jd:edit:${X.draft}`); jobsDeskAct(look(), X, st, "jd:save"); assert.equal(st.note!.key, "jd_saved"); assert.equal(JSON.stringify(X.H.job(X.draft)), was);
});
test("a job with people waiting does not close, and says how many", () => {
  const { X, st } = make("owner"); st.open = X.baker; jobsDeskAct(look(), X, st, `jd:close:${X.baker}`); assert.ok(jobsDeskHtml(look(), X, st).includes("Still waiting for an answer: 11. Answer them first."));   // twelve applied, one was answered
});
test("many are answered in one step; the one the reason is not true for stays ticked", () => {
  const { X, st } = make("recruiter"); st.open = X.baker; for (const n of ["Tomas R.", "Sana Y.", "Ivo P."]) jobsDeskInput(st, `jd:tick:${id(X, n)}`, "", true, true); type(st, { reason: "must_have_missing" }); jobsDeskAct(look(), X, st, "jd:many");
  assert.deepEqual([st.note!.key, st.note!.n, st.pick], ["jd_answered_some", 2, [id(X, "Ivo P.")]]);   // Ivo has both skills
});
test("the offer waits for somebody who did not make it; the recruiter never approves", () => {
  const { X, st } = make("owner"), a = id(X, "Omar S."), o = X.H.offers.find((y) => y.app === a)!; assert.ok(jobsDeskHtml(look(), X, st).includes("The offer to Omar S. needs your yes")); st.app = a; assert.ok(jobsDeskHtml(look(), X, st).includes(`jd:approve:${o.id}`)); st.who = JT_TEAM.recruiter; assert.ok(!jobsDeskHtml(look(), X, st).includes(`jd:approve:${o.id}`)); st.who = JT_TEAM.owner; jobsDeskAct(look(), X, st, `jd:approve:${o.id}`); assert.equal(o.state, "approved");
});
test("the second look is not offered to who decided, and puts the person back in", () => {
  const { X, st } = make("recruiter"), a = id(X, "Kofi B."); st.app = a; assert.ok(!jobsDeskHtml(look(), X, st).includes(`jd:second:${a}`)); st.who = JT_TEAM.manager; type(st, { why: "He can learn it here." }); jobsDeskAct(look(), X, st, `jd:second:${a}:back`); assert.equal(X.H.app(a)!.end, null); assert.ok(jobsDeskHtml(look(), X, st).includes("The person is back in."));
});
test("interview times are typed in the place's own clock", () => {
  const { X, st } = make("recruiter"), a = id(X, "Lena W."); st.app = a; st.more = "times"; type(st, { "s:0:d": "2027-01-04", "s:0:t": "10:00", mins: "45", how: "in_person" }); jobsDeskAct(look(), X, st, `jd:meet:${a}`); assert.notEqual(st.note!.key, "jd_times_sent"); type(st, { place: "The shop at Riverside" }); jobsDeskInput(st, "jd:p:eve", "", true, true); jobsDeskAct(look(), X, st, `jd:meet:${a}`); assert.equal(st.note!.key, "jd_times_sent"); const m = X.H.meets.at(-1)!; assert.deepEqual([new Date(m.times[0]!.from * 1000).toISOString(), m.times[0]!.to - m.times[0]!.from, m.panel], ["2027-01-04T08:00:00.000Z", 2700, ["eve"]]);   // two hours ahead of UTC
});
test("hours: the same on both sides settles them; a difference is settled only by the owner; cash waits for the worker", () => {
  const { X, st } = make("manager"), s = X.W.shifts.find((y) => y.what === "Market stall")!, o = X.W.shifts.find((y) => y.what.startsWith("Extra"))!, k = X.W.takes.find((y) => y.shift === s.id && y.person === "Dina F.")!; st.tab = "work"; jobsDeskAct(look(), X, st, `jd:hours:${s.id}:Dina F.`); assert.deepEqual([k.state, k.due], ["worked", 1750]);   // 5 hours at 350
  jobsDeskAct(look(), X, st, `jd:pay:${s.id}:Dina F.`); assert.equal(k.paid, "sent"); assert.ok(!jobsDeskHtml(look(), X, st).includes(`jd:settle:${o.id}`)); st.who = JT_TEAM.owner; type(st, { [`mins:${o.id}:Rosa L.`]: "390", [`why:${o.id}:Rosa L.`]: "She stayed to clean." }); jobsDeskAct(look(), X, st, `jd:settle:${o.id}:Rosa L.`); assert.equal(X.W.takes.find((y) => y.shift === o.id)!.due, 2600);   // 390 minutes at 400 an hour
});
test("freelance: accepting hands the money step to the partner, and the share is on top", () => {
  const { X, st } = make("owner"); st.tab = "work"; const w = X.W.works[0]!; assert.ok(jobsDeskHtml(look(), X, st).includes("You pay 15750 USD. 750 USD of it is the LynkOmni share."));   // 5% of 15,000
  jobsDeskAct(look(), X, st, `fr:accept:${w.id}:0`); assert.deepEqual([w.miles[0]!.state, w.miles[0]!.asked], ["accepted", "release"]); const b = X.W.bids.find((q) => q.worker === "Noor H.")!; jobsDeskAct(look(), X, st, `jd:bid:${b.id}`); assert.equal(b.state, "taken");
});
test("looking for people shows no name; a letter goes once", () => {
  const { X, st } = make("recruiter"); st.tab = "search"; const h = jobsDeskHtml(look(), X, st); assert.ok(!h.includes("Vera B.") && h.includes("Yuki A."));   // Yuki said yes
  st.f["find"] = "photos"; const p = X.S.people("rui", JT_ORG, { skills: ["photos"] }); assert.equal(p.length, 2); type(st, { letter: "We need pictures." }); jobsDeskAct(look(), X, st, `jd:write:${p[0]!.key}`); assert.equal(st.note!.key, "jd_written"); type(st, { letter: "Again." }); jobsDeskAct(look(), X, st, `jd:write:${p[0]!.key}`); assert.equal(st.note!.ok, false);
});
test("figures hide small groups on the page and in the file, and a rating can be answered, not changed", () => {
  const { X, st } = make("manager"); st.tab = "figures"; const h = jobsDeskHtml(look(), X, st), d = jobsDeskDoc(look(), X, st)!; assert.ok(h.includes("hidden") && JSON.stringify(d).includes("hidden") && h.includes("4.2 of 5 stars from 5 people"));   // (5+4+4+3+5) / 5
  const i = X.S.rating(JT_ORG)!.words.findIndex((w) => w.words === "Hot in summer."); type(st, { answer: "We bought two fans." }); jobsDeskAct(look(), X, st, `jd:reply:${i}`); assert.equal(X.S.rating(JT_ORG)!.words[i]!.answer, "We bought two fans."); assert.equal(X.S.rating(JT_ORG)!.all, 420); assert.equal(X.S.reply("rui", JT_ORG, "Hot in summer.", "x").why, "not_allowed");
});
test("without internet nothing changes and the page says so; an unchecked business and a full plan are told why", () => {
  const { X, st } = make("owner"), o = X.H.offers.at(-1)!; jobsDeskAct(look(false), X, st, `jd:approve:${o.id}`); assert.equal(o.state, "made"); assert.equal(st.note!.key, "jo_x_offline");
  const u = make("owner", { openJobs: 10, contacts: null }, false); assert.ok(jobsDeskHtml(look(), u.X, u.st).includes("has not checked this business")); const f = make("owner"); f.X.H.plan = () => ({ openJobs: 2, contacts: 0 }); jobsDeskAct(look(), f.X, f.st, `jd:open:${f.X.draft}`); assert.equal(f.st.note!.key, "jd_x_plan"); f.st.tab = "search"; f.st.open = ""; assert.ok(jobsDeskHtml(look(), f.X, f.st).includes("Your plan does not hold this"));
});
const pick = (st: JdState, l: Record<string, string>): void => { for (const [k, v] of Object.entries(l)) jobsDeskInput(st, k, v, true, false); };
test("notes: a colleague is named, only the writer takes a note back, and an interviewer outside the panel is not offered", () => {
  const { X, st } = make("recruiter"), a = id(X, "Grace M."), L = look(); st.app = a; jobsDeskAct(L, X, st, "fr:open:note"); let h = jobsDeskHtml(L, X, st); assert.ok(h.includes("ht:nw_eve") && !h.includes("ht:nw_pia")); pick(st, { "fr:n_words": "Bakes at home every day." }); jobsDeskInput(st, "ht:nw_eve", "", true, true); jobsDeskAct(L, X, st, `ht:note:${a}`); assert.equal(st.note!.key, "jd_saved");
  const n = X.T.notes.at(-1)!; assert.deepEqual([n.app, n.names], [a, ["eve"]]); assert.ok(jobsDeskHtml(L, X, st).includes(`ht:unnote:${n.id}`)); st.who = JT_TEAM.manager; h = jobsDeskHtml(L, X, st); assert.ok(h.includes("Bakes at home every day.") && !h.includes(`ht:unnote:${n.id}`));
});
test("labels: added by typing or from those in use, found again, and nobody is moved", () => {
  const { X, st } = make("recruiter"), a = id(X, "Grace M."), L = look(); st.app = a; jobsDeskAct(L, X, st, "fr:open:lab"); pick(st, { "fr:l_new": "Weekends: yes" }); jobsDeskAct(L, X, st, `ht:label:${a}:1:`); jobsDeskAct(L, X, st, `ht:label:${a}:1:${encodeURIComponent("Second shop")}`); assert.deepEqual(X.T.labels.filter((x) => x.app === a).map((x) => x.text), ["Weekends: yes", "Second shop"]);
  jobsDeskAct(L, X, st, `ht:label:${a}:0:${encodeURIComponent("Weekends: yes")}`); st.app = ""; st.tab = "people"; pick(st, { "hz:label": "Second shop" }); const d = jobsDeskDoc(L, X, st)!; assert.deepEqual(d.sections[0]!.table!.rows.map((r) => r[0]).sort(), ["Grace M.", "Nadia O."]); assert.equal(X.H.app(a)!.stage, "sent");
});
test("a ready message writes the words and they can still be changed", () => {
  const { X, st } = make("recruiter"), a = id(X, "Grace M."), L = look(), m = X.T.readies.find((x) => x.use === "not_chosen")!; st.app = a; jobsDeskAct(L, X, st, "jd:more:no"); assert.ok(jobsDeskHtml(L, X, st).includes(`ht:use:${m.id}:words`)); type(st, { reason: "not_reached" }); jobsDeskAct(L, X, st, `ht:use:${m.id}:words`); assert.equal(st.f["words"], m.words); assert.equal(st.f["reason"], "not_reached"); type(st, { words: `${m.words} Rui` }); jobsDeskAct(L, X, st, `jd:no:${a}`); assert.equal(X.H.app(a)!.words, `${m.words} Rui`);
  st.app = ""; st.tab = "team"; jobsDeskAct(L, X, st, "fr:open:msg:"); pick(st, { "fr:g_name": "Call us", "fr:g_words": "Call 0788 000 000" }); jobsDeskAct(L, X, st, "ht:ready:"); assert.equal(st.note!.key, "jo_x_contact");
});
test("a job from an earlier one comes back with its words and new days", () => {
  const { X, st } = make("recruiter"), L = look(); jobsDeskAct(L, X, st, `ht:from:j:${X.baker}`); assert.deepEqual([st.form, st.edit, st.f["title"], st.f["last"], st.asks.length], ["job", "", "Baker, early shift", "2027-01-28", 2]);   // thirty days after 29 December
  jobsDeskAct(L, X, st, "jd:save"); assert.equal(st.note!.key, "jd_saved"); assert.equal(X.H.job(st.open)!.state, "draft"); assert.equal(X.H.job(X.baker)!.state, "open");
});
test("jobs are found and sorted, and the file holds what the page shows", () => {
  const { X, st } = make("owner"), L = look(); pick(st, { "hz:jobs": "baker" }); assert.deepEqual(jobsDeskDoc(L, X, st)!.sections[0]!.table!.rows.map((r) => r[0]).sort(), ["Baker, early shift", "Night baker"]); pick(st, { "hz:jobs": "", "hz:sort": "people" }); assert.equal(jobsDeskDoc(L, X, st)!.sections[0]!.table!.rows[0]![0], "Baker, early shift"); pick(st, { "hz:jobs": "zzz", "hz:sort": "" }); assert.ok(jobsDeskHtml(L, X, st).includes("Nothing fits what you chose."));
});
test("somebody from the counter needs their yes and every answer, and the team tells them", () => {
  const { X, st } = make("recruiter"), L = look(); st.open = X.baker; const go = (): void => { jobsDeskAct(L, X, st, `ht:hand:${X.baker}`); }; pick(st, { "fr:h_name": "Olu P.", "fr:h_skills": "Baking, Food safety" }); go(); assert.equal(st.note!.key, "jd_x_yes"); jobsDeskInput(st, "ht:h_yes", "", true, true); go(); assert.equal(st.note!.key, "jd_x_question"); pick(st, { "ht:ha_early": "yes", "fr:ha_years": "3" }); go(); assert.equal(st.note!.key, "jd_hand_ok");
  const a = X.H.apps.at(-1)!; assert.deepEqual([a.gave.name, a.way, X.T.tellThem(a.id)], ["Olu P.", "walk_in", true]); st.app = a.id; assert.ok(jobsDeskHtml(L, X, st).includes("LynkOmni cannot write to this person."));
});
test("the questions of an interview: each interviewer reads their own, and they stand once somebody was marked", () => {
  const { X, st } = make("recruiter"), L = look(); st.open = X.shop; jobsDeskAct(L, X, st, "fr:open:iq"); jobsDeskAct(L, X, st, "ht:iqmore:3"); pick(st, { "fr:iq_t2": "When can you start?", "ht:iq_w2": "pia" }); jobsDeskAct(L, X, st, `ht:asks:${X.shop}`); assert.equal(st.note!.key, "jd_saved"); assert.deepEqual(X.T.asksFor("pia", X.shop).map((q) => q.text), ["What do you do when the money does not add up?", "When can you start?"]);
  st.open = X.baker; assert.ok(!jobsDeskHtml(L, X, st).includes("fr:open:iq")); jobsDeskAct(L, X, st, `ht:asks:${X.baker}`); assert.equal(st.note!.ok, X.H.scored.length === 0);   // somebody was marked in the baker's job
});
test("people kept for later are asked once about a job; a kept search says who is new", () => {
  const { X, st } = make("recruiter"), L = look(), kept = X.H.pool("rui", JT_ORG).find((a) => a.person === "Kofi B.")!; st.tab = "people"; assert.ok(jobsDeskHtml(L, X, st).includes(`fr:open:kept:${kept.id}`)); pick(st, { "ht:k_job": X.shop }); jobsDeskAct(L, X, st, `ht:ask:${kept.id}`); assert.equal(st.note!.key, "jd_kept_ok"); assert.ok(jobsDeskHtml(L, X, st).includes("Already asked about:")); pick(st, { "ht:k_job": X.shop }); jobsDeskAct(L, X, st, `ht:ask:${kept.id}`); assert.equal(st.note!.key, "jd_x_twice");
  st.tab = "search"; X.S.keep({ ...X.S.profile("Rosa L.")!, person: "new", name: "New B." }); assert.ok(jobsDeskHtml(L, X, st).includes("New people since you last looked: 1")); jobsDeskAct(L, X, st, `ht:search:${X.T.searches[0]!.id}`); assert.equal(st.f["find"], "Baking"); assert.ok(!jobsDeskHtml(L, X, st).includes("New people since you last looked"));
});
test("parts: a manager gives one at once, never their own; a recruiter gives none; without internet nothing changes", () => {
  const { X, st } = make("manager"), on = { E: X, online: true }; st.tab = "team"; const h = jobsDeskHtml(look(), X, st); assert.ok(h.includes("ht:part:una") && h.includes("ht:part:rui") && !h.includes("ht:part:eve") && !h.includes("ht:part:bo")); jobsDeskInput(st, "ht:part:una", "interviewer", false, false, on); assert.equal(X.H.staff.find((s) => s.id === "una")!.role, "interviewer"); jobsDeskInput(st, "ht:part:pia", "", false, false, on); assert.equal(st.note!.key, "jd_x_meets");   // Pia has Lena's interview ahead
  jobsDeskInput(st, "ht:part:una", "recruiter", false, false, { E: X, online: false }); assert.deepEqual([st.note!.key, X.H.staff.find((s) => s.id === "una")!.role], ["jo_x_offline", "interviewer"]); st.who = JT_TEAM.recruiter; assert.ok(!jobsDeskHtml(look(), X, st).includes("ht:part:"));
});
test("a friend's link names who sent somebody, who then never judges them; an agency needs the person's yes", () => {
  const { X, st } = make("recruiter"), L = look(); st.open = X.shop; jobsDeskAct(L, X, st, "fr:open:fr"); jobsDeskAct(L, X, st, `ht:friend:${X.shop}`); assert.ok(jobsDeskHtml(L, X, st).includes(`lynkomni.com/jobs?step=${X.shop}&amp;from=${X.T.friends.at(-1)!.code}`)); const v = X.T.friends.find((f) => f.app)!; st.app = v.app!; assert.ok(jobsDeskHtml(L, X, st).includes("Eve Moreau sent this person")); assert.ok(X.H.tied(v.app!, "eve"));
  st.app = st.open = ""; st.who = JT_TEAM.agent; st.org = JT_AGENCY; st.tab = "agency"; const h = jobsDeskHtml(L, X, st); assert.ok(h.includes("Sam D.") && !h.includes("Rosa L.")); pick(st, { "ht:ga_sat": "yes" }); jobsDeskAct(L, X, st, "ht:put:0"); assert.equal(st.note!.key, "jd_ag_ok"); assert.deepEqual([X.H.apps.at(-1)!.agency, X.H.apps.at(-1)!.person], [JT_AGENCY, "Sam D."]); st.who = JT_TEAM.recruiter; st.org = JT_ORG; assert.ok(!jobsDeskHtml(L, X, st).includes("jd:tab:agency"));
});
test("the interview by video: the same cases as the cloud, and only who was invited sees the room", () => {
  const v = JSON.parse(readFileSync(`${ROOT}/contract/vectors/jobvideo.v1.json`, "utf8")) as { steps: [string, unknown[], unknown][] }, r = new JvRoom("ama", ["bo", "eve"], 10_000, 12_700); for (const [k, a, is] of v.steps) assert.deepEqual((r as unknown as Record<string, (...x: unknown[]) => unknown>)[k]!(...a), is, `${k} ${a}`);
  const { X, st } = make("manager"), m = X.H.meets.find((y) => y.how === "video")!, L = look(); st.app = m.app; assert.ok(jobsDeskHtml(L, X, st).includes(`jv:in:${m.id}`)); jobsDeskAct(L, X, st, `jv:in:${m.id}`); assert.ok(jobsDeskHtml(L, X, st).includes("Waiting for the others to join.")); X.V.room(m.id)!.enter("Dina F.", "phone", NOW); assert.ok(jobsDeskHtml(L, X, st).includes("The video is open.")); st.who = JT_TEAM.owner; assert.ok(!jobsDeskHtml(L, X, st).includes("jv:"));
  jobsDeskAct(L, X, st, `jv:end:${m.id}`); assert.equal(X.V.room(m.id)!.over, false); st.who = JT_TEAM.manager; jobsDeskAct(L, X, st, `jv:end:${m.id}`); assert.equal(X.V.room(m.id)!.over, true);
});
test("easy access is ticked in the job and comes back in the form", () => {
  const { X, st } = make("recruiter"), L = look(); jobsDeskAct(L, X, st, `jd:edit:${X.draft}`); jobsDeskInput(st, "jd:ac:ramp", "", true, true); jobsDeskAct(L, X, st, "jd:save"); assert.deepEqual(X.H.job(X.draft)!.access, ["ramp"]); assert.ok(jobsDeskHtml(L, X, st).includes("No steps at the door")); jobsDeskAct(L, X, st, `jd:edit:${X.draft}`); assert.equal(st.f["ac:ramp"], "1");
});
