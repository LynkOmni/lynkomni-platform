/** Leftovers fixed on 18 December 2026 (v0.209.2): the services whose working engine was built without the work-faster basics get
 *  them through the shared parts. Each new table adds several rows at once with one Save, keeps a problem row with its reason, and
 *  every page of these services that shows a result table offers the shared outputs row. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { OfficeView } from "../src/officeview.js";
import { NAV } from "../src/navigation.generated.js";
import { ACC_KEEP } from "../src/accview.js";
import { keepValue } from "../src/storage.js";

const root = new URL("../../..", import.meta.url).pathname;
const EN: Record<string, string> = JSON.parse(readFileSync(`${root}/web/office/strings.en.json`, "utf8"));
const t = (k: string, v?: Record<string, string | number>): string => Object.entries(v ?? {}).reduce((s, [a, b]) => s.replace(`{${a}}`, String(b)), EN[k] ?? k);
const office = (): OfficeView => {
  for (const k of [ACC_KEEP, `${ACC_KEEP}.sample`, `${ACC_KEEP}.group`]) keepValue(k, null);
  return new OfficeView({ t, money: (n) => String(n), icon: () => "", chip: (s) => `[${s}]`, nav: NAV, role: "owner", user: "u-owner", today: "2026-11-20", taxBp: () => 1925 });
};

test("LynkChat saves several saved replies at once and keeps the row it cannot save", () => {
  const v = office(); v.draw("lynkchat" as never, "cht_inbox"); v.cc.act("of:cc:sample"); v.draw("lynkchat" as never, "cht_inbox");
  v.cc.input("of:cc:grid:sr:0:title", "Refund sent"); v.cc.input("of:cc:grid:sr:0:text", "Your refund is on its way.");
  v.cc.input("of:cc:grid:sr:1:title", "No text");
  v.cc.act("of:cc:addsaved");
  assert.equal(v.cc.X.saved.filter((s) => s.title === "Refund sent").length, 1, "the good row is saved");
  assert.equal(v.cc.note?.ok, false, "the row without text stays with its reason");
  assert.match(v.draw("lynkchat" as never, "cht_inbox"), /class="dg-bad"/);
});

test("LynkAssist sets up several agents at once", () => {
  const v = office(); v.draw("lynkassist" as never, "ag_agents");
  v.ag.input("of:ag:grid:mk:0:name", "Quote helper"); v.ag.input("of:ag:grid:mk:1:name", "Notes helper"); v.ag.input("of:ag:grid:mk:1:kit", "notes");
  v.ag.act("of:ag:create");
  assert.equal(v.ag.X.agents.length, 2);
  assert.equal(v.ag.note?.ok, true);
});

test("LynkGrow keeps the whole test list from one table, and refuses a row with a broken email", () => {
  const v = office(); v.draw("lynkgrow" as never, "gr_email");
  v.gr.input("of:gr:grid:tl:0:name", "Amina"); v.gr.input("of:gr:grid:tl:0:email", "amina@shop.example");
  v.gr.input("of:gr:grid:tl:1:name", "Jean"); v.gr.input("of:gr:grid:tl:1:email", "jean@");
  v.gr.act("of:gr:testlist");
  assert.equal(v.gr.X.seeds.length, 0, "nothing is kept while a row needs a fix");
  v.gr.input("of:gr:grid:tl:1:email", "jean@shop.example"); v.gr.act("of:gr:testlist");
  assert.deepEqual(v.gr.X.seeds.map((s) => s.email), ["amina@shop.example", "jean@shop.example"]);
});

test("LynkSurvey writes several languages' wording from one table", () => {
  const v = office(); v.draw("lynksurvey" as never, "fb_surveys");
  const r = v.fb.X.build(v.fb.who, { name: "Store visits", kind: "relationship" as never, metric: "csat", languages: ["en", "fr"], anonymous: false, day: "2026-11-20" });
  assert.ok(r.ok, String(r.why));
  v.fb.input("of:fb:f:wsurvey", r.id!);
  const html = v.draw("lynksurvey" as never, "fb_surveys");
  assert.match(html, /class="of-table dg/, "the wording table is shown for the draft survey");
  const key = v.fb.X.keysOf(v.fb.X.survey(r.id!)!)[0]!;
  v.fb.input("of:fb:grid:wr:0:lang", "en"); v.fb.input("of:fb:grid:wr:0:key", key); v.fb.input("of:fb:grid:wr:0:text", "How was your visit?");
  v.fb.input("of:fb:grid:wr:1:lang", "fr"); v.fb.input("of:fb:grid:wr:1:key", key); v.fb.input("of:fb:grid:wr:1:text", "Comment s'est passée votre visite ?");
  v.fb.act("of:fb:write");
  assert.equal(v.fb.note?.ok, true, `${v.fb.note?.text} ${JSON.stringify(v.fb.wrWhy)}`);
});

test("pages with result tables offer the shared outputs row; pages without a table do not", () => {
  const v = office();
  v.draw("lynkchat" as never, "cht_inbox"); v.cc.act("of:cc:sample");
  assert.match(v.draw("lynkchat" as never, "cht_inbox"), /data-act="of:out:cht_inbox:csv"/);
  assert.doesNotMatch(v.draw("lynkgrow" as never, "gr_journey"), /data-act="of:out:/, "an empty page has nothing to export");
});
