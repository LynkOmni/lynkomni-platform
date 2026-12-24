import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CheckFlows, kfPractice, kfProblem, kfStepsFor, type KfFlow, type KfPerson } from "../src/checkflows.js";
import { KfDesk } from "../src/checkflowview.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/checks.v1.json", import.meta.url), "utf8")).flows as { flow: KfFlow; problems: { flow: KfFlow; expect: string | null }[]; practice: { country: string; signs: string[]; person: KfPerson; expect: unknown }[] };
const W = Object.assign({}, ...["check", "office", "fields"].map((p) => JSON.parse(readFileSync(new URL(`../../../web/${p}/strings.en.json`, import.meta.url), "utf-8")))) as Record<string, string>;
const t = (k: string, v: Record<string, string | number> = {}): string => (W[k] ?? `MISSING:${k}`).replace(/\{(\w+)\}/g, (_m, x: string) => String(v[x] ?? ""));
const base: KfFlow = { name: "Staff", steps: ["identity"], keep_months: 12, payer: "business" };

test("the device and the reference agree on what is wrong with a flow and on what practice shows", () => {
  for (const c of V.problems) assert.equal(kfProblem(c.flow), c.expect, JSON.stringify(c.flow)); assert.equal(V.practice.length, 18);
  for (const c of V.practice) assert.deepEqual(kfPractice(V.flow, c.country, c.signs, c.person), c.expect);
});
test("a plan has its own number of flows, a change is the next version, and only an owner or a manager sets one", () => {
  let plan = "free"; const F = new CheckFlows(() => plan); assert.deepEqual(F.save("staff", base), { ok: false, why: "ki_err_role" });
  const r = F.save("owner", base); assert.ok(r.ok); assert.deepEqual(F.save("owner", { ...base, name: "Two" }), { ok: false, why: "kf_err_plan" });
  assert.ok(F.save("manager", { ...base, steps: ["identity", "address"] }, "f1").ok); assert.equal(F.get("f1")!.version, 2); assert.equal(F.list.length, 1);
  assert.deepEqual(F.save("owner", { ...base, more: { high: ["address"] } }, "f1"), { ok: false, why: "kf_err_levels" }); plan = "pro"; assert.ok(F.save("owner", { ...base, more: { high: ["address"] } }, "f1").ok);
  assert.equal(F.drop("staff", "f1").ok, false); assert.ok(F.drop("owner", "f1").ok); assert.equal(F.list.length, 0);
});
test("the builder: a template, steps moved, added and removed, a country of its own, a plain reason when something is missing", () => {
  const D = new KfDesk({ t, icon: () => "", lang: () => "en" }, new CheckFlows(() => "pro")), a = (x: string): void => D.act("owner", x), clean = (): void => { const h = D.html(); assert.ok(!/MISSING:/.test(h), h.match(/MISSING:\w+/)?.[0]); };
  clean(); D.input("from", ""); a("new"); clean(); a("save"); assert.equal(D.note?.ok, false); assert.match(D.html(), /Give the flow a name/); D.input("name", "Riders <b>"); a("save"); assert.match(D.html(), /at least one step/);
  a("in:all"); D.input("add_all", "address"); a("in:all"); a("up:all:address"); D.input("country", "KE"); a("addcountry"); a("out:KE:email_code"); D.input("add_high", "background"); a("in:high"); clean();
  D.input("keep", "x"); a("save"); assert.match(D.html(), /whole number/); D.input("keep", "٢٤"); D.input("quiet", "6"); a("save"); assert.match(D.html(), /from 7 to 180/); D.input("quiet", "14"); a("save"); assert.equal(D.note?.ok, true);
  const f = D.F.list[0]!; assert.deepEqual([f.steps, f.countries, f.more, f.keep_months, f.quiet_days], [["address", "email_code"], { KE: ["address"] }, { high: ["background"] }, 24, 14]); assert.ok(!D.html().includes("<b>")); clean();
  assert.deepEqual(kfStepsFor(f, "KE", "high"), ["address", "background"]); D.input("p_person", "wrong"); assert.match(D.html(), /Not passed/); D.input("p_level", "high"); assert.match(D.html(), /Past record/);
  a("change:f1"); a("out:KE:address"); a("save"); assert.equal(D.F.get("f1")!.countries!["KE"], undefined); assert.equal(D.F.get("f1")!.version, 2);
  a("drop:f1"); assert.equal(D.F.list.length, 1); clean(); a("keep"); a("drop:f1"); a("drop:f1"); assert.equal(D.F.list.length, 0);
});
