import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rydIdea, RydView, type RydHost, type RydMade } from "../src/riandraw.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/rian-draw.v1.json", import.meta.url) as unknown as string, "utf8"));
const host = (o: Partial<RydHost> = {}): RydHost => ({ t: (k) => k, icon: () => "", change: () => undefined, flags: () => [], help: () => undefined, may: () => null, ...o });
const wait = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
test("the first look at the words agrees with the reference", () => { for (const [text, style, shape, flags, want] of V.ideas) assert.deepEqual(rydIdea(text, style, shape, flags), want, text.slice(0, 30)); });
test("a picture is shown with the line that AI made it, and leaving takes it away", async () => {
  const steps: string[] = [], v = new RydView(host({ make: async (idea, style, shape, stage) => { steps.push(idea, style, shape); stage("making"); return { ok: true, src: "data:image/png;base64,AA", ratio: "1 / 1" }; }, keep: () => undefined }));
  v.idea = " A desk "; v.act("style:clay"); v.act("shape:wide"); v.act("go"); await wait(); assert.deepEqual(steps, ["A desk", "clay", "wide"]); assert.match(v.html(), /rn_dr_ai/); assert.match(v.html(), /rn:dr:keep/); v.leave(); assert.doesNotMatch(v.html(), /rn_dr_ai/); assert.equal(v.idea, "");
});
test("what stands against it is said, and a stopped one never comes back", async () => {
  const said = async (o: Partial<RydHost>, idea = "A desk"): Promise<string> => { const v = new RydView(host(o)); v.idea = idea; v.act("go"); await wait(); return v.html(); }, no = (why: string) => async (): Promise<RydMade> => ({ ok: false, why } as RydMade);
  assert.match(await said({}), /rn_dr_none/); assert.match(await said({}, " "), /rn_why_empty/); assert.match(await said({ may: () => "day_used" }), /rn_why_day_used/); assert.match(await said({ make: no("not_shown") }), /rn_dr_not_shown/); assert.match(await said({ make: no("unclear") }), /rn_dr_not_made/); assert.match(await said({ make: no("busy") }), /rn_why_busy/); assert.match(await said({}, "I want to kill myself"), /rn:help/);
  let done: (r: RydMade) => void = () => undefined; const v = new RydView(host({ make: () => new Promise((r) => { done = r; }) })); v.idea = "A desk"; v.act("go"); assert.match(v.html(), /rn:dr:stop/); v.act("stop"); done({ ok: true, src: "x", ratio: "1 / 1" }); await wait(); assert.doesNotMatch(v.html(), /rn_dr_ai/);
});
