import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { khDraft, khExplain, khNeedsFor } from "../src/checkhelper.js";
import { CheckFlows } from "../src/checkflows.js";
import { KfDesk } from "../src/checkflowview.js";
import { KdView } from "../src/checkview.js";

type Tell = { steps: [string, string][]; signs: string[]; disputed: boolean; have: number; expect: unknown }; type Draft = { template: string; needs: string[]; levels: boolean; expect: unknown };
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/checks.v1.json", import.meta.url), "utf8")).helper as { explain: Tell[]; drafts: Draft[] };
const W = Object.assign({}, ...["check", "office", "fields"].map((p) => JSON.parse(readFileSync(new URL(`../../../web/${p}/strings.en.json`, import.meta.url), "utf-8")))) as Record<string, string>;
const t = (k: string, v: Record<string, string | number> = {}): string => (W[k] ?? `MISSING:${k}`).replace(/\{(\w+)\}/g, (_m, x: string) => String(v[x] ?? ""));
const plain = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ");

test("the device tells and drafts exactly what the reference does", () => {
  assert.equal(V.explain.length, 6); assert.equal(V.drafts.length, 28);
  for (const c of V.explain) assert.deepEqual(khExplain(c.steps, c.signs, c.disputed, c.have), c.expect);
  for (const c of V.drafts) assert.deepEqual(khDraft(c.template, c.needs, c.levels), c.expect);
  assert.throws(() => khExplain([["face", "passed"]], [])); assert.throws(() => khDraft("new_tenant", ["money"])); assert.equal(khNeedsFor("new_tenant"), false);
});
test("a reviewer reads an explanation that never says yes or no, and it closes with the case", () => {
  const V1 = new KdView({ t, icon: () => "", now: () => 1_800_000_000, day: () => "today", online: () => true, lang: () => "en", redraw: () => {}, tier: () => "pro" });
  V1.act("of:kd:sample"); V1.act("of:kd:open:k2"); assert.ok(!V1.draw("ck_desk").includes("kh-told")); const before = JSON.stringify(V1.X.cases);
  V1.act("of:kd:explain:k2"); const h = plain(V1.draw("ck_desk"));
  assert.match(h, /LynkAssist explains\. A person decides\./); assert.match(h, /A family or a workplace can share one device/); assert.match(h, /People who must still agree: 1\./); assert.ok(!h.includes("MISSING:"));
  assert.equal(JSON.stringify(V1.X.cases), before, "an explanation changes nothing");
  V1.act("of:kd:open:k3"); assert.ok(!V1.draw("ck_desk").includes("kh-told")); V1.act("of:kd:explain:k3"); assert.match(plain(V1.draw("ck_desk")), /Read their words first/);
  V1.act("of:kd:explain:k1"); assert.ok(!V1.draw("ck_desk").includes("kh-told"), "only the open case is explained");
});
test("a drafted flow says why each step is there and is kept only when a person saves it", () => {
  const D = new KfDesk({ t, icon: () => "", lang: () => "en" }, new CheckFlows(() => "pro")); assert.match(plain(D.html()), /What will this person do\?/);
  D.act("owner", "need:money"); D.act("owner", "need:children"); D.act("owner", "need:children"); D.act("owner", "need:rocket"); D.act("staff", "helped"); assert.equal(D.note?.ok, false);
  D.act("owner", "helped"); const h = plain(D.html()); assert.match(h, /LynkAssist drafted this/); assert.match(h, /Handle money/); assert.ok(!h.includes("MISSING:")); assert.equal(D.F.list.length, 0);
  D.act("owner", "out:all:reference"); D.act("owner", "save"); assert.deepEqual([D.F.list[0]!.steps, D.F.list[0]!.more], [["identity", "right_to_work"], { high: ["background"] }]); assert.ok(!D.html().includes("LynkAssist drafted this"));
  D.input("from", "new_supplier"); assert.ok(!D.html().includes("kh-needs")); D.input("from", "new_staff"); D.act("owner", "new"); assert.ok(!D.html().includes("LynkAssist drafted this"));
});
