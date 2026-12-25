// Own apps on a device and in the cloud: the stories of contract/vectors/studio.v1.json (tools/studio_vectors.py) give the same answers here.
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { LiveStudio, stNames, stProblems, stValueBad, type StDef, type StField, type StPerson, type StVal } from "../src/studiolive.js";

const D = JSON.parse(readFileSync(new URL("../../../contract/vectors/studio.v1.json", import.meta.url), "utf8")) as { people: StPerson[]; sums: [string, string[] | null][]; plans: [StDef, object[]][]; values: [StField, string[]][]; tried_values: StVal[]; stories: { digits: number; steps: [string, unknown[], unknown][]; heard: object[] }[] };
const NAME: Record<string, string> = { try_out: "tryOut", add_many: "addMany", save_space: "saveSpace", drop_space: "dropSpace", my_spaces: "mySpaces" };
// what was tried is each side's own fingerprint; it never travels
const flat = (x: unknown): unknown => JSON.parse(JSON.stringify(x, (k, v: unknown) => (k === "tried" ? !!v : v)));

test("sums, plans and values are read the same", () => {
  for (const [x, n] of D.sums) assert.deepEqual(stNames(x), n, x); for (const [p, bad] of D.plans) assert.deepEqual(stProblems(p), bad); for (const [f, l] of D.values) assert.deepEqual(D.tried_values.map((v) => stValueBad(f, v)), l, f.id);
});
D.stories.forEach((s, i) => test(`story ${i + 1}: every step answers the same`, () => {
  const X = new LiveStudio({ list: (k, who) => (k === "customer" ? [{ id: "c1", name: "Ama" }, ...(who === "lin" ? [] : [{ id: "c2", name: "Bo" }])] : []) }); let clock = 0; X.now = () => ++clock; X.people = D.people; X.digits = s.digits; X.may = (role, x) => role !== "staff" || x !== "lynkacc"; const heard: object[] = []; X.on = (e) => { heard.push(e); };
  s.steps.forEach(([name, a, want], n) => { const got = (X as unknown as Record<string, (...x: unknown[]) => unknown>)[NAME[name] ?? name]!(...a); assert.deepEqual(flat(got), flat(want), `step ${n}: ${name}(${JSON.stringify(a)})`); }); assert.deepEqual(heard, s.heard);
}));
