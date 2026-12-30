/** LynkProj's everyday pages (ts/src/taskview.ts): every page draws empty, started by the business itself and with the sample, for every
 *  person, with no missing word; a team member sees no money; the buttons go through the engine. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PortView } from "../src/portview.js";
import { PROJECT } from "../src/project.generated.js";
import { TaskView, TASK_PAGES, tkvTask, tkvTpl } from "../src/taskview.js";

const read = (f: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../web/${f}/strings.en.json`, import.meta.url), "utf-8")) as Record<string, string>;
const ALL = { ...read("shell"), ...read("fields"), ...read("alerts"), ...read("office"), ...read("work") };
const missing = new Set<string>();
const t = (k: string, v?: Record<string, string | number>): string => { let s = ALL[k]; if (s === undefined) { missing.add(k); s = `!!${k}`; } for (const [a, b] of Object.entries(v ?? {})) s = s.split(`{${a}}`).join(String(b)); return s; };
const mk = (): { v: TaskView; port: PortView } => { const c = { t, money: (n: number) => `$${(n / 100).toFixed(2)}`, icon: () => "", today: "2027-03-01" }; const port = new PortView(c); return { port, v: new TaskView({ ...c, port: () => port, now: () => 1000 }) }; };
const clean = (h: string, w: string): void => assert.ok(!/undefined|NaN|\[object/.test(h), `${w}: ${h.match(/.{30}(undefined|NaN|\[object).{30}/)?.[0]}`);

test("every page draws for everybody with no missing word", () => {
  const { v } = mk(); for (const p of TASK_PAGES) clean(v.draw(p), p); v.act("wk:tv:sample");
  for (const who of ["po-own", "po-pfm", "po-pm", "po-pm2", "po-fin", "po-res", "po-ana", "po-ben"]) {
    v.input("wk:tv:who", who);
    for (const p of TASK_PAGES) clean(v.draw(p), `${p} ${who}`);
    for (const c of v.T.cards.filter((x) => v.T.sees(x.project, who)).slice(0, 12)) { v.act(`wk:tv:open:${c.id}`); for (const tab of ["about", "steps", "notes", "time", "past"]) { v.act(`wk:tv:tab:${tab}`); clean(v.draw("pj_tasks"), `${tab} ${who}`); } v.act("wk:tv:shut"); }
    for (const g of ["state", "owner", "priority", "project"]) { v.input("wk:tv:f:fgroup", g); v.input("wk:tv:f:fall", "all"); clean(v.draw("pj_tasks"), g); } v.act("wk:tv:clear"); v.input("wk:tv:f:fgroup", "");
  }
  const src = readFileSync(new URL("../../src/taskview.ts", import.meta.url), "utf-8") + readFileSync(new URL("../../src/tasklive.ts", import.meta.url), "utf-8");
  for (const k of Object.keys(PROJECT.work.template_tasks)) t(tkvTpl(k)); for (const l of Object.values(PROJECT.work.template_tasks)) for (const x of l) t(tkvTask(x[0]));
  for (const m of src.matchAll(/"(tv_[a-z_]+)"/g)) t(m[1]!); for (const m of src.matchAll(/why: "([a-z_]+)"/g)) t(m[1]!.includes("_why_") || m[1]!.startsWith("prp_") ? m[1]! : `po_why_${m[1]}`);
  assert.deepEqual([...missing].sort(), []);
});

test("a business starts with its own project, people and tasks", () => {
  const { v, port } = mk(); v.act("wk:tv:begin"); assert.equal(v.note?.ok, false); v.input("wk:tv:f:pn", "New shop"); v.act("wk:tv:begin"); assert.equal(v.note?.ok, true); assert.equal(port.P.projects.length, 1); assert.ok(!port.sampleOn);
  v.input("wk:tv:f:fn", "Grace"); v.act("wk:tv:person"); assert.equal(port.folk().length, 2); v.input("wk:tv:f:fn", "grace"); v.act("wk:tv:person"); assert.equal(v.note?.ok, false);
  v.draw("pj_tasks"); v.input("wk:tv:grid:tvg:0:title", "Paint"); v.input("wk:tv:grid:tvg:0:owner", "po-u2"); v.act("wk:tv:add"); assert.equal(v.T.cards.length, 1); assert.equal(v.T.cards[0]!.owner, "po-u2");
  v.input("wk:tv:who", "po-u2"); assert.match(v.draw("pj_mywork"), /Paint/); assert.ok(!/\$/.test(v.draw("pj_projects"))); v.act(`wk:tv:go:${v.T.cards[0]!.id}:doing`); assert.equal(v.T.cards[0]!.state, "doing");
});

test("opening, saving, choosing many and refusing time", () => {
  const { v, port } = mk(); v.act("wk:tv:sample"); v.input("wk:tv:who", "po-pm2"); v.input("wk:tv:pick", port.P.project("P-05")!.id);
  const c = v.T.cards.find((x) => x.project === port.P.project("P-05")!.id && !x.plan && x.state === "todo")!; v.act(`wk:tv:open:${c.id}`); v.draw("pj_tasks"); v.input("wk:tv:f:ct", "Fit all shelves"); v.input("wk:tv:f:ca", "wood, van"); v.act("wk:tv:save"); assert.equal(v.note?.text, t("wf_ok_saved")); assert.equal(c.title, "Fit all shelves"); assert.deepEqual(c.tags, ["wood", "van"]); assert.deepEqual(c.helpers, ["po-ana"]);
  v.act("wk:tv:shut"); v.act("wk:tv:tickall"); v.input("wk:tv:f:bp", "urgent"); v.act("wk:tv:bulk"); assert.equal(c.priority, "urgent"); assert.equal(v.picks.size, 0);
  v.input("wk:tv:who", "po-pm"); v.input("wk:tv:pick", port.P.project("P-01")!.id); const w = port.P.waiting(port.P.project("P-01")!.id).find((a) => a.source === "time")!; v.act(`wk:tv:no:${w.id}`); assert.match(v.draw("pj_time"), /tvNo/); v.act(`wk:tv:noyes:${w.id}`); assert.equal(v.note?.ok, false); v.input("wk:tv:f:no", "Wrong day"); v.act(`wk:tv:noyes:${w.id}`); assert.ok(w.refusedBy);
  const a = v.T.asks[0]!; v.act(`wk:tv:cyes:${a.id}`); assert.equal(a.state, "accepted"); assert.equal(port.P.versions(a.project).length, 2);
});
