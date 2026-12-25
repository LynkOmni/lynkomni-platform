import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kwBadCompany, kwFigures, kwInControl, kwShare, kwTogether, type KwHoldings, type KwRow } from "../src/checkinsight.js";
import { KwDesk } from "../src/checkinsightview.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/checks.v1.json", import.meta.url), "utf8")).insight as { owners: { top: string; holdings: KwHoldings; expect: unknown }[]; together: { marks: Record<string, Record<string, string>>; expect: unknown }; figures: { rows: KwRow[]; expect: unknown }[] };
const W = Object.assign({}, ...["check", "office", "work", "fields", "wait", "shell"].map((p) => JSON.parse(readFileSync(new URL(`../../../web/${p}/strings.en.json`, import.meta.url), "utf-8")))) as Record<string, string>;
const t = (k: string, v: Record<string, string | number> = {}): string => (W[k] ?? `MISSING:${k}`).replace(/\{(\w+)\}/g, (_m, x: string) => String(v[x] ?? ""));

test("the device and the reference find the same people in control, groups and figures", () => {
  for (const c of V.owners) if (c.expect === null) assert.notEqual(kwBadCompany(c.holdings), null); else assert.deepEqual(kwInControl(c.top, c.holdings), c.expect);
  assert.deepEqual(kwTogether(V.together.marks), V.together.expect); for (const c of V.figures) assert.deepEqual(kwFigures(c.rows), c.expect);
});
test("a share is read in any digits and never guessed", () => {
  assert.deepEqual(["25", "12.5", "12,5", "١٢٫٥", "33.33 %", "100"].map(kwShare), [2500, 1250, 1250, 1250, 3333, 10_000]); assert.deepEqual(["", "0", "101", "x", "1.234", "-5"].map(kwShare), [null, null, null, null, null, null]);
});
test("the owners page: rows typed, a plain reason beside a bad row, the tree, and one ask for each person in control", () => {
  const asked: string[] = [], D = new KwDesk({ t, icon: () => "", lang: () => "en" }, (p, b) => { asked.push(`${p}/${b}`); return { ok: true, word: "kd_asked" }; }), clean = (): string => { const h = D.owners(); assert.ok(!/MISSING:/.test(h), h.match(/MISSING:\w+/)?.[0]); return h; };
  D.act("show"); assert.match(clean(), /Fill in the company/); D.input("kwg:0:company", "Top <b>"); D.input("kwg:0:holder", "Mid"); D.input("kwg:0:share", "60"); D.input("kwg:1:company", "Mid"); D.input("kwg:1:holder", "Ben"); D.input("kwg:1:share", "x"); D.act("show"); assert.match(clean(), /dg-bad/);
  D.input("kwg:1:share", "70"); D.act("show"); const h = clean(); assert.match(h, /42%/); assert.ok(!h.includes("<b>")); D.act("askeach"); assert.deepEqual(asked, ["Ben/Top <b>"]);
  D.act("kwg:add"); D.input("kwg:2:company", "Mid"); D.input("kwg:2:holder", "Cat"); D.input("kwg:2:share", "31"); D.act("show"); assert.match(clean(), /The shares of Mid are more than 100%/);
});
