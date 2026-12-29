import { test } from "node:test";
import assert from "node:assert/strict";
import { cpAct, cpPeriod, cpSaverAct, cpSaverHtml } from "../src/controlview.js";
import type { CpData, CpLook, CpSaver } from "../src/controlview.js";

const L: CpLook = { t: (k, v) => (v ? `${k}(${Object.values(v).join(",")})` : k), esc: (s) => s, lang: "en", name: (id) => `N:${id}`, plain: () => "", language: (c) => c };
const row = (period: string, group: string, own: number | null, earned: number | null, received: number | null): CpSaver => ({ period, group, own, earned, received, apart: [] });
const data = (rows: CpSaver[]): CpData => ({ names: [], finds: [], rows: [], min: 5, saver: () => rows });

test("LynkSaver's line adds the share only, and our own plans stay beside it", () => {
  // 3.60 earned in LynkPOS and 1.40 in LynkMarket are 5.00; the 41.65 of our own plans are never added
  const h = cpSaverHtml(L, data([row("2026-12", "pos", 0, 360, 100), row("2026-12", "market", 0, 140, 140), row("2026-12", "plans", 4165, 0, 0)]), { view: "month", by: "service" });
  assert.match(h, /cp-total"><span>cp_sv_share<\/span><strong>\$5\.00/); assert.match(h, /cp_sv_own<\/dt><dd>\$41\.65/); assert.match(h, /December 2026/); assert.doesNotMatch(h, /\$0\.00/); assert.doesNotMatch(h, /46\.65/);
});
test("too few sellers hide the figures and the total with them", () => {
  const h = cpSaverHtml(L, data([row("2026", "KE", 0, 900, 900), row("2026", "GH", null, null, null)]), { view: "year", by: "country" });
  assert.match(h, /cp_few/); assert.doesNotMatch(h, /cp-total/); assert.match(h, /Kenya/);
  assert.match(cpSaverHtml(L, data([]), { view: "day", by: "service" }), /cc_none/);
});
test("a week is named by its Monday and Sunday, over the new year too", () => {
  assert.equal(cpPeriod("en", "week", "2026-W53"), "Dec 28, 2026 – Jan 3, 2027"); assert.equal(cpPeriod("en", "week", "2027-W01"), "Jan 4, 2027 – Jan 10, 2027");
});
test("only the owner opens it, and only known choices change it", () => {
  assert.equal(cpAct("owner", "cp:part:saver"), "saver"); assert.equal(cpAct("feedback_lead", "cp:part:saver"), null); const at = { view: "month", by: "service" } as const;
  assert.deepEqual(cpSaverAct(at, "cp:view:week"), { view: "week", by: "service" }); assert.equal(cpSaverAct(at, "cp:view:hour"), null); assert.equal(cpSaverAct(at, "cp:part:saver"), null);
});
