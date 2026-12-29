/** LynkAssist in LynkJobs (build section 8B): drafts only from what was filled in, the same questions for everybody, never an opinion. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { jaBetter, jaDraft, jaQuestions, jaShort } from "../src/jobsassist.js";
import { jnDraft } from "../src/jobsnote.js";
import { JB_ME, jobSample } from "../src/jobsample.js";
import type { JbDraft } from "../src/jobslive.js";
import type { JuLook } from "../src/jobsui.js";

const EN = JSON.parse(readFileSync(`${existsSync("web") ? "." : ".."}/web/jobhelp/strings.en.json`, "utf8")) as Record<string, string>;
const L: JuLook = { t: (k, v = {}) => EN[k]!.replace(/\{(\w+)\}/g, (m, x: string) => String(v[x] ?? m)), esc: (s) => s, lang: "en", online: false, money: (m, c) => `${m} ${c}`, date: (d) => d, when: String, num: String, country: (c) => c, language: (c) => c };
const X = () => jobSample({ now: () => 1_798_545_600, country: "RW", other: "KE", currency: "USD", lang: "en", amt: (c) => c, shareBp: 500, spot: { lat: 1_000_000, lon: 1_000_000 } });
const empty: JbDraft = { title: "", words: "", kind: "full_time", where: "on_site", country: "RW", town: "", spot: null, pay: { min: 0, max: 0, currency: "USD", per: "month" }, must: [], nice: [], langs: [], hours: null, start: null, asks: [], criteria: [], blind: false, free: false, places: 1, last: "", staffFirst: null, client: null, abroad: null, permit: false, access: [] };

test("a draft says only what was filled in, and nothing at all without a name", () => {
  assert.equal(jaDraft(L, "Umber Bakery", empty), ""); assert.equal(jaDraft(L, "Umber Bakery", { ...empty, title: "Baker" }), "Umber Bakery is looking for: Baker.");
  assert.equal(jaDraft(L, "Umber Bakery", { ...empty, title: "Baker", town: "Riverside", hours: 36, start: "2027-02-01", must: ["Baking", "Food safety"], nice: ["Till"], free: true }), "Umber Bakery is looking for: Baker.\nThe work is here: Riverside, RW.\nHours a week: 36.\nThe work starts on 2027-02-01.\nYou need these skills: Baking, Food safety.\nThese skills are good to have: Till.\nYou never pay anything to get this job.");
  assert.match(jaDraft(L, "Agency", { ...empty, title: "Cook", client: "Halden", where: "remote", start: "soon" }), /^Halden is looking for: Cook\.\nYou work from home\.$/);
});
test("what would make it better is only about the job: six skills are many, 1,000 to 2,001 is wide and 1,000 to 2,000 is not", () => {
  const of = (d: Partial<JbDraft>) => jaBetter({ ...empty, hours: 40, start: "2027-02-01", words: "x".repeat(200), ...d }).map((x) => x.key); assert.deepEqual(of({}), []); assert.deepEqual(of({ must: ["a", "b", "c", "d", "e"] }), []); assert.deepEqual(of({ must: ["a", "b", "c", "d", "e", "f"] }), ["jh_t_many"]);
  assert.deepEqual(of({ pay: { min: 1000, max: 2000, currency: "USD", per: "month" } }), []); assert.deepEqual(of({ pay: { min: 1000, max: 2001, currency: "USD", per: "month" } }), ["jh_t_wide"]); assert.deepEqual(of({ hours: null, start: null, words: "Short." }), ["jh_t_hours", "jh_t_start", "jh_t_short"]); assert.deepEqual(of({ words: "x".repeat(1501) }), ["jh_t_long"]);
});
test("everybody gets the same questions, and an application in short says where it comes from and judges nobody", () => {
  const { H } = X(), j = H.jobs.find((y) => y.title.startsWith("Baker"))!, a = H.apps.find((y) => y.person === JB_ME)!; assert.equal(jaQuestions(L, { criteria: ["Baking test", "Clean work"] }).length, 5); assert.deepEqual(jaQuestions(L, { criteria: [] }), []); assert.deepEqual(jaQuestions(L, j), jaQuestions(L, structuredClone(j)));
  const s = jaShort(L, H, "rui", a.id); assert.match(s[0]!, /^Skills they named: \d of the \d you need\.$/); assert.match(s.at(-1)!, /^From the application of /); assert.doesNotMatch(s.join(" "), /best|good|better|score|rank|%/i); assert.deepEqual(jaShort(L, H, "ida", a.id), []);
});
test("a person's first words come only from their profile and what an employer confirmed", () => {
  const { H, S } = X(), p = S.profile(JB_ME)!; assert.equal(jnDraft(L, H, S, JB_ME, p), "I can do this: Baking, Till, Cleaning.\nI have worked here: Umber Bakery, as: Kitchen helper.\nLanguages I speak: en, fr."); assert.equal(jnDraft(L, H, S, JB_ME, { skills: [], langs: ["en"] }), "");
  assert.equal(jnDraft(L, H, S, "nobody", { skills: ["Baking"], langs: [] }), "I can do this: Baking.");
});
