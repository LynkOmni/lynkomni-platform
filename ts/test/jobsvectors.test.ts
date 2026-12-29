/** LynkJobs' engine on the device and in the cloud give the same answers (contract/vectors/jobs.v1.json, tools/jobs_vectors.py). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { jbContact, jbKey, LiveJobs } from "../src/jobslive.js";
import type { JbStaff } from "../src/jobslive.js";

interface Walk { seed: number; steps: { at: number; do: string; with: unknown[]; is: unknown }[]; told: string[][]; end: Record<string, unknown> }
const V = JSON.parse(readFileSync(`${existsSync("contract") ? "." : ".."}/contract/vectors/jobs.v1.json`, "utf8")) as { staff: JbStaff[]; contact: [string, string | null][]; keys: [string, string][]; walks: Walk[] };
const flat = (x: unknown): unknown => (x === undefined ? null : JSON.parse(JSON.stringify(x)));
const NAMED: Record<string, string> = { add_org: "addOrg", set_checked: "setChecked", not_chosen: "notChosen", ask_second: "askSecond", second_look: "secondLook", keep_me: "keepMe", approve_offer: "approveOffer", answer_offer: "answerOffer", ask_times: "askTimes", ask_offer: "askOffer", keep_offer: "keepOffer", answer_rate: "answerRate", pay_guide: "payGuide" };

test("contact details and skills are read alike", () => { for (const [x, is] of V.contact) assert.equal(jbContact(x), is, x); for (const [x, is] of V.keys) assert.equal(jbKey(x), is, x); });
for (const w of V.walks) test(`walk ${w.seed}: every step has the same answer and the records end the same`, () => {
  let now = 0; const told: string[][] = [], E = new LiveJobs(structuredClone(V.staff), () => now, (o) => ({ openJobs: o === "duo" ? 3 : null, contacts: null }), (...a) => { told.push(a); });
  w.steps.forEach((s, i) => {
    now = s.at; let a = structuredClone(s.with); if (s.do === "apply") { const [person, id, gave, answers, way, agency, staffOf, readAbroad] = a; a = [person || null, id, gave, answers, { way, agency, staffOf, readAbroad }]; }
    const f = (E as unknown as Record<string, (...x: unknown[]) => unknown>)[NAMED[s.do] ?? s.do]!; assert.deepEqual(flat(f.apply(E, a)), s.is, `step ${i} ${s.do} ${JSON.stringify(s.with).slice(0, 200)}`);
  });
  assert.deepEqual(told, w.told); for (const k of Object.keys(w.end)) assert.deepEqual(flat((E as unknown as Record<string, unknown>)[k]), w.end[k], k);
});
