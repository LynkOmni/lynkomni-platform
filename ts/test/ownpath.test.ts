import test from "node:test";
import assert from "node:assert/strict";
import { OwnHelpDesk } from "../src/ownhelp.js";
import type { OhStepBy } from "../src/ownhelp.js";
import { opKeep, ownPathSvg } from "../src/ownpath.js";

const MON = 29985660, S = (en: string, ask: boolean, x: { no?: number; next?: number } = {}): OhStepBy => ({ text: { en }, ask, ...x });
const desk = (steps: OhStepBy[]): { D: OwnHelpDesk; r: { ok: boolean; why?: string } } => { const D = new OwnHelpDesk("pro", { id: "ama", name: "Ama", langs: ["en"] }, { team: "Help", hours: "Day", offset: 0 }); return { D, r: D.setGuide("ama", "", { name: "Card", kind: "", words: ["card"], steps }, MON) }; };
test("a path with branches: a no leads to its own step, the ways meet again, and the end comes from anywhere", () => {
  const { D, r } = desk([S("Is the light on?", true, { no: 2 }), S("Press print.", false, { next: 4 }), S("Plug it in.", false), S("Is it on now?", true)]); assert.ok(r.ok);
  const go = (who: string, answers: boolean[]): string => { const id = D.open({ customer: who, name: "Jean", way: "help_page", text: "my card does not print", lang: "en", at: MON }).id!; answers.forEach((y, i) => { assert.ok(D.guideAnswer(who, id, y, i, MON + i).ok); assert.equal(D.guideAnswer(who, id, y, i, MON + i).ok, false); }); return id; };
  const a = go("jean", [true, true]); assert.equal(D.forCustomer("jean", a)!.guide!.step, ""); assert.ok(D.guideAnswer("jean", a, true, 2, MON + 5).ok); assert.equal(D.find(a)!.step, "solved"); assert.equal(D.guides[0]!.solved, 1);
  const b = go("mia", [false]), G = D.forCustomer("mia", b)!.guide!; assert.equal(G.step, "Plug it in."); assert.deepEqual([G.on, G.noes, G.did], [2, [0], ["Is the light on?"]]); D.guideAnswer("mia", b, true, 1, MON); assert.equal(D.forCustomer("mia", b)!.guide!.step, "Is it on now?");
  D.guideAnswer("mia", b, false, 2, MON); assert.equal(D.find(b)!.guide!.why, "said_no"); assert.deepEqual(D.guides[0]!.stops, [0, 0, 0, 1]); assert.ok(D.forCustomer("mia", b)!.handed);
});
test("a way never leads back, to itself or past the end, and only a question has a no", () => {
  for (const bad of [[S("A?", true, { no: 0 }), S("B", false)], [S("A?", true, { no: 2 }), S("B", false)], [S("A", false, { no: 1 }), S("B", false)], [S("A", false, { next: 3 }), S("B", false)], [S("A", false), S("B", false, { next: 1 })]]) assert.equal(desk(bad).r.why, "step");
  const k = opKeep([{ text: "A?", ask: true }, { text: "B", ask: false }], (i) => ["9", ""][i]!, (i) => ["1", "0"][i]!); assert.deepEqual(k, [{ text: "A?", ask: true }, { text: "B", ask: false }]);
  const svg = ownPathSvg({ t: (x) => x, esc: (x) => x, num: String }, [{ text: "A?", ask: true, no: 2 }, { text: "B", ask: false, next: 3 }, { text: "C", ask: false }]); assert.ok(!/NaN|undefined/.test(svg)); assert.match(svg, /1: owp_yes – 2, owp_no – 3/);
});
