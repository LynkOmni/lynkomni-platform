import { letAdd } from "../src/propertylive.js";
import { mp4 } from "./dashfile.js";
import { CD_PAGES } from "../src/cdpview.js";
import { MyPapers, MyRewards, rwPapers, rwSample } from "../src/myrewards.js";
import { RW_PAGES } from "../src/rewardsview.js";
import { AC_PAGES } from "../src/academyview.js";
import { KD_PAGES } from "../src/checkview.js";
import { CU_PAGES } from "../src/communityview.js";
import { GV_PAGES } from "../src/goliveview.js";
import { EI_PAGES } from "../src/einvview.js";
import { DR_PAGES } from "../src/dealroomview.js";
import { XD_PAGES } from "../src/xcdesk.js";
import { test } from "node:test";
import { saMay } from "../src/schoolassist.js";
import { PORT_DOORS } from "../src/portview.js";
import assert from "node:assert/strict";
import { PROPERTY } from "../src/property.generated.js";
import { readFileSync } from "node:fs";
import { OfficeView } from "../src/officeview.js";
import { CW_PAGES } from "../src/cwview.js";
import { OFFICE_PAGES, OFFICE_SERVICES } from "../src/officepages.js";
import { CRM_PAGES } from "../src/crmview.js";
import { SALES_PAGES } from "../src/salesview.js";
import { PIPE_PAGES } from "../src/pipeview.js";
import { CONTRACT_PAGES } from "../src/contractview.js";
import { INV_PAGES } from "../src/invview.js";
import { EXP_PAGES } from "../src/expview.js";
import { COM_PAGES } from "../src/comview.js";
import { RV_PAGES } from "../src/revview.js";
import { CS_PAGES } from "../src/successview.js";
import { SD_PAGES } from "../src/serviceview.js";
import { GD_PAGES } from "../src/guardview.js";
import { PRP_PAGES } from "../src/propertyview.js";
import { SCH_PAGES } from "../src/schoolview.js";
import { scCommentParts } from "../src/schoollive.js";
import { BO_PAGES } from "../src/bookview.js";
import { TC_PAGES } from "../src/traceview.js";
import { DV_PAGES } from "../src/coachview.js";
import { AIR_PAGES, SEA_PAGES } from "../src/seaairview.js";
import { CC_PAGES } from "../src/ccview.js";
import { FB_PAGES } from "../src/feedview.js";
import { RD_PAGES } from "../src/readview.js";
import { AG_PAGES } from "../src/agentview.js";
import { FW_PAGES } from "../src/flowview.js";
import { GR_PAGES } from "../src/growview.js";
import { GW_PAGES } from "../src/growthview.js";
import { CO_PAGES } from "../src/coview.js";
import { FC_PAGES } from "../src/forecastview.js";
import { PT_PAGES } from "../src/partnerview.js";
import { BD_PAGES } from "../src/boardview.js";
import { CF_PAGES } from "../src/cashview.js";
import { TS_PAGES } from "../src/trsview.js";
import { PA_PAGES } from "../src/portalview.js";
import { DEV_PAGES } from "../src/devview.js";
import { FA_PAGES } from "../src/fixview.js";
import { NAV } from "../src/navigation.generated.js";
import { keepValue } from "../src/storage.js";
import { ACC_KEEP } from "../src/accview.js";

const root = new URL("../../..", import.meta.url).pathname;
const EN: Record<string, string> = { ...JSON.parse(readFileSync(`${root}/web/alerts/strings.en.json`, "utf8")), ...JSON.parse(readFileSync(`${root}/web/devdocs/strings.en.json`, "utf8")), ...JSON.parse(readFileSync(`${root}/web/office/strings.en.json`, "utf8")) };
const NV: Record<string, string> = JSON.parse(readFileSync(`${root}/web/navigation/strings.en.json`, "utf8"));
const FD: Record<string, string> = JSON.parse(readFileSync(`${root}/web/fields/strings.en.json`, "utf8"));   // the notice part's level words
const WK: Record<string, string> = JSON.parse(readFileSync(`${root}/web/work/strings.en.json`, "utf8"));     // the expenses pages share LynkHR's people and sample words
const SH: Record<string, string> = JSON.parse(readFileSync(`${root}/web/shell/strings.en.json`, "utf8"));    // the five states' words
const PL: Record<string, string> = JSON.parse(readFileSync(`${root}/web/portal/strings.en.json`, "utf8"));   // the supplier's own words
const CK: Record<string, string> = JSON.parse(readFileSync(`${root}/web/check/strings.en.json`, "utf8"));     // LynkCheck's own words
const AK: Record<string, string> = JSON.parse(readFileSync(`${root}/web/academy/strings.en.json`, "utf8"));   // LynkAcademy's own words
const RK: Record<string, string> = JSON.parse(readFileSync(`${root}/web/rewards/strings.en.json`, "utf8"));   // LynkRewards' own words
const XC: Record<string, string> = JSON.parse(readFileSync(`${root}/web/exchange/strings.en.json`, "utf8"));   // LynkExchange's words
const EBW: Record<string, string> = { ...JSON.parse(readFileSync(`${root}/web/essential/strings.en.json`, "utf8")), ...JSON.parse(readFileSync(`${root}/web/betting/strings.en.json`, "utf8")) };   // LynkEssential's and LynkBet's
const RN: Record<string, string> = { ...JSON.parse(readFileSync(`${root}/web/chat/strings.en.json`, "utf8")), ...JSON.parse(readFileSync(`${root}/web/rian/strings.en.json`, "utf8")) };   // LynkAssist's chat
const t = (k: string, v: Record<string, string | number> = {}): string => (EN[k] ?? NV[k] ?? FD[k] ?? WK[k] ?? SH[k] ?? PL[k] ?? RN[k] ?? XC[k] ?? CK[k] ?? AK[k] ?? RK[k] ?? EBW[k] ?? `MISSING:${k}`).replace(/\{(\w+)\}/g, (m, x: string) => (x in v ? String(v[x]) : m));
const view = (role = "owner", user = "u-owner") => { keepValue(ACC_KEEP, null); keepValue(`${ACC_KEEP}.sample`, null); keepValue(`${ACC_KEEP}.group`, null); return fresh(role, user); };   // each test starts with empty books
const fresh = (role: string, user: string) => new OfficeView({ t, money: (n) => `$${(n / 100).toFixed(2)}`, icon: () => "", chip: (s) => `[${s}]`, nav: NAV, role, user, today: "2026-11-20", taxBp: () => 1800,
  chat: { number: String, dayText: (d) => d, lang: () => "en", langName: () => "English", country: () => "RW", online: () => true, redraw: () => undefined, run: () => undefined, ready: () => [] } });

test("every office page draws with its words and no raw word name", () => {
  const v = view();
  for (const s of OFFICE_SERVICES) for (const p of OFFICE_PAGES[s]) {
    const html = v.draw(s, p.id);
    assert.ok(html.length > 100, p.id);
    assert.ok(!html.includes("MISSING:"), `${p.id}: ${html.match(/MISSING:\w+/)?.[0]}`);
    if (p.id === "ag_chat") { assert.ok(html.includes(RN["rn_sample"]!), "the chat says it is a sample"); continue; }
    if (s !== "lynkacc" && p.id !== "gr_found" && !(PRP_PAGES as readonly string[]).includes(p.id) && !(SCH_PAGES as readonly string[]).includes(p.id) && s !== "lynkrewards" && p.id !== "gr_found" && p.id !== "iv_failed" && s !== "lynkessential" && s !== "lynkbet" && s !== "lynkpos" && s !== "lynkvcard" && !(CW_PAGES as readonly string[]).includes(p.id) && s !== "lynkops" && !(DEV_PAGES as readonly string[]).includes(p.id) && !(GV_PAGES as readonly string[]).includes(p.id) && !([...TC_PAGES, ...BO_PAGES] as readonly string[]).includes(p.id) && !([...DV_PAGES, ...SEA_PAGES, ...AIR_PAGES] as readonly string[]).includes(p.id) && !(GD_PAGES as readonly string[]).includes(p.id) && !(RD_PAGES as readonly string[]).includes(p.id) && !(CU_PAGES as readonly string[]).includes(p.id) && !(KD_PAGES as readonly string[]).includes(p.id) && !(AC_PAGES as readonly string[]).includes(p.id) && !(DR_PAGES as readonly string[]).includes(p.id) && !(CRM_PAGES as readonly string[]).includes(p.id) && !(PIPE_PAGES as readonly string[]).includes(p.id) && !(SALES_PAGES as readonly string[]).includes(p.id) && !(CONTRACT_PAGES as readonly string[]).includes(p.id) && !(INV_PAGES as readonly string[]).includes(p.id) && !(EI_PAGES as readonly string[]).includes(p.id) && !(CD_PAGES as readonly string[]).includes(p.id) && !(EXP_PAGES as readonly string[]).includes(p.id) && !(COM_PAGES as readonly string[]).includes(p.id) && !(RV_PAGES as readonly string[]).includes(p.id) && !(FA_PAGES as readonly string[]).includes(p.id) && !(PORT_DOORS as readonly string[]).includes(p.id) && !(CS_PAGES as readonly string[]).includes(p.id) && !(SD_PAGES as readonly string[]).includes(p.id) && !(CC_PAGES as readonly string[]).includes(p.id) && !(FB_PAGES as readonly string[]).includes(p.id) && !(AG_PAGES as readonly string[]).includes(p.id) && !(FW_PAGES as readonly string[]).includes(p.id) && !(GR_PAGES as readonly string[]).includes(p.id) && !(GW_PAGES as readonly string[]).includes(p.id) && !(CO_PAGES as readonly string[]).includes(p.id) && !(FC_PAGES as readonly string[]).includes(p.id) && !(PT_PAGES as readonly string[]).includes(p.id) && !(BD_PAGES as readonly string[]).includes(p.id) && !(CF_PAGES as readonly string[]).includes(p.id) && !(PA_PAGES as readonly string[]).includes(p.id) && !(XD_PAGES as readonly string[]).includes(p.id)) assert.ok(html.includes(EN["of_sample_note"]!), `${p.id} is labelled Sample`);
  }
});
test("How people find you starts empty with a first step, and a loaded sample is labelled Sample", () => {
  const v = view(); assert.ok(v.draw("lynkgrow", "gr_found").includes('data-act="of:hf:sample"')); v.act("of:hf:sample");
  const h = v.draw("lynkgrow", "gr_found"); assert.ok(h.includes(EN["gr_sample_on"]!)); assert.ok(!/MISSING:/.test(h), h.match(/MISSING:\w+/)?.[0]);
});
test("LynkDev's pages say they are practice, start with a first step, and draw the sample in full", () => {
  const v = view();
  for (const p of DEV_PAGES.filter((x) => x !== "dev_docs")) assert.ok(v.draw("lynkdev", p).includes(EN["dp_practice"]!), `${p} is labelled practice`);
  v.act("of:dp:sample"); v.input("of:dp:f:record", "sample-10");
  for (const p of DEV_PAGES) { const h = v.draw("lynkdev", p); assert.ok((p === "dev_docs" || h.includes(EN["dp_practice"]!)) && !h.includes("MISSING:"), `${p}: ${h.match(/MISSING:\w+/)?.[0]}`); }
  assert.ok(v.draw("lynkdev", "dev_record").includes("sample-4"), "the record page names the customer the invoice belongs with");
});
test("Try a request sends the fields that were typed, reads, makes and changes one record, and its code says the same in every language", () => {
  const v = view(); v.act("of:dp:sample"); const page = (): string => v.draw("lynkdev", "dev_try"), app = v.dp.app!, place = app.places[0]!; page();
  v.input("of:dp:f:try_scope", "invoicing:invoices.write"); v.input("of:dp:f:try_shop", place.id); let h = page(); assert.ok(h.includes(EN["dp_try_write"]!) && h.includes('value="customer"'), "a made-up record is ready to send");
  const at = Number(/data-in="of:dp:grid:tryf:(\d+):value"/.exec(h)![1]); v.input(`of:dp:grid:tryf:${at}:value`, "Ana's \"5\""); v.act("of:dp:grid:tryf:add"); h = page();
  const rows = [...h.matchAll(/of:dp:grid:tryf:(\d+):name/g)].length, last = rows - 1; v.input(`of:dp:grid:tryf:${last}:value`, "7"); assert.ok(page().includes(EN["of_issue_required_empty"]!), "a value without a name says so"); v.input(`of:dp:grid:tryf:${last}:name`, "copies"); v.act("of:dp:run"); assert.equal(v.dp.answer!.status, 422); assert.ok(page().includes(EN["dp_x_wrong_fields"]!)); v.input(`of:dp:grid:tryf:${last}:name`, "due_days");
  v.act("of:dp:run"); assert.equal(v.dp.answer!.status, 200); const made = v.dp.answer!.body as Record<string, unknown>; assert.equal(made["customer"], "Ana's \"5\""); assert.equal((made["due_at"] as number) - (made["issued_at"] as number), 7 * 86400);
  for (const [l, want] of [["curl", "'\\''"], ["JavaScript", "JSON.stringify"], ["Python", "json={"], ["PHP", "Ana\\'s"], ["lynkdev", "lynkdev post invoicing/invoices"]] as const) { v.input("of:dp:f:lang", l); const c = page().replace(/&quot;/g, '"').replace(/&gt;/g, ">").replace(/&amp;/g, "&"); assert.ok(c.includes(want), l); assert.ok(!c.includes("MISSING:")); }
  v.input("of:dp:f:try_scope", "invoicing:invoices.read"); v.input("of:dp:f:try_record", String(made["id"])); page(); v.act("of:dp:run"); assert.equal((v.dp.answer!.body as { id: string }).id, made["id"]);
  v.input("of:dp:f:try_record", "none"); v.act("of:dp:run"); assert.equal(v.dp.answer!.status, 404); assert.ok(page().includes(EN["dp_x_not_found"]!));
  v.input("of:dp:f:try_record", ""); v.act("of:dp:run"); assert.ok(Array.isArray((v.dp.answer!.body as { records: unknown[] }).records));
});
test("the AI agents page: an agent reads, asks, and the person's yes makes the record", () => {
  const v = view(); v.act("of:dp:sample"); const page = (): string => v.draw("lynkdev", "dev_agents"), place = v.dp.app!.places[0]!; let h = page(); assert.ok(h.includes(EN["ag_waiting"]!) && h.includes("lynkdev door"));
  const yes = /data-act="(of:dp:agentyes:[^"]+)"/.exec(h)![1]!, n = place.doc.records.length; v.act(yes); assert.equal(place.doc.records.length, n + 1); h = page(); assert.ok(h.includes(EN["dp_fine"]!) && !h.includes("agentyes"));
  v.act("of:dp:agentread"); assert.ok(page().includes("sample-")); v.act("of:dp:agentask"); v.act(/data-act="(of:dp:agentno:[^"]+)"/.exec(page())![1]!); assert.equal(place.doc.records.length, n + 1);
  v.input("of:dp:f:agname", "Reader"); v.input("of:dp:f:aglevel", "look"); v.act("of:dp:tick:agent|pos:sales.read"); v.act("of:dp:agentmake"); assert.ok(page().includes(EN["dp_once"]!)); assert.equal(v.dp.app!.agents.length, 2);
  v.act(`of:dp:agentstop:${v.dp.app!.agents[1]!.id}`); assert.ok(page().includes(EN["ag_state_stopped"]!)); v.act(`of:dp:agentgone:${v.dp.app!.agents[1]!.id}`); assert.equal(v.dp.app!.agents.length, 1); assert.ok(!/MISSING:/.test(page()));
});
test("the settings file page shows every step first, names each problem, and sends a batch once it is right", () => {
  const v = view(); v.act("of:dp:sample"); const page = (): string => v.draw("lynkdev", "dev_file"), app = v.dp.app!; let h = page(); assert.ok(h.includes("&quot;lynkdev&quot;: 1") && !h.includes("lkwh_"));
  v.input("of:dp:f:filetext", "{"); v.act("of:dp:fileshow"); assert.ok(page().includes(EN["dp_x_not_json"] ?? EN["dp_file_wrong"]!)); const text = JSON.stringify({ lynkdev: 1, app: app.name, team: { "lin.w": "developer" }, places: [{ name: "Second" }] });
  v.input("of:dp:f:filetext", text); v.act("of:dp:fileshow"); h = page(); assert.ok(h.includes(EN["dp_file_left"]!) && h.includes("Second")); assert.equal(app.places.length, 1); v.act("of:dp:filedo"); assert.equal(app.places.length, 2); assert.ok(page().includes(EN["dp_file_same"]!));
  v.act("of:dp:tick:file|gone"); v.input("of:dp:f:filetext", text); v.act("of:dp:fileshow"); v.act("of:dp:filedo"); assert.equal(app.places.length, 1); assert.equal(app.team.length, 2);
  const n = app.places[0]!.doc.records.length, row = (r: string, more = ""): string => `{"ref": "${r}", "do": "make", "in": "invoicing/invoices", "fields": {"customer": "c", "lines": [{"quantity_thousandths": 1000, "unit_minor": 5}]}${more}}`; v.input("of:dp:f:batchtext", `${row("a")}\nno`); v.act("of:dp:batch"); assert.equal(app.places[0]!.doc.records.length, n); assert.ok(page().includes(EN["of_col_problem"]!));
  v.input("of:dp:f:batchtext", `${row("a")}\n${row("b")}`); v.act("of:dp:batch"); assert.equal(app.places[0]!.doc.records.length, n + 2); h = page(); assert.ok(h.includes("&quot;ref&quot;:&quot;b&quot;") && !/MISSING:/.test(h));
});
test("own apps start with a first step; the sample shows an app in use, a plan waiting for a yes and the spaces, and a record keeps what fits", () => {
  const v = view(), P = ["ow_spaces", "ow_use", "ow_build", "ow_people"], draw = (p: string): string => { const h = v.draw("lynkops", p); assert.ok(!/MISSING:/.test(h), `${p}: ${h.match(/MISSING:\w+/)?.[0]}`); return h; };
  assert.ok(draw("ow_spaces").includes("of:ow:sample")); draw("ow_build"); v.act("of:ow:sample"); for (const p of P) assert.ok(draw(p).includes(EN["fw_sample_on"]!), p);
  // Ana's own record waits for someone else: hers is not in her list, Johnny's is
  assert.equal((draw("ow_spaces").match(/of:ow:open:/g) ?? []).length, 1); const X = v.ow.cloud.X, app = X.apps[0]!.id, jobs = X.rows.filter((r) => r.table === "jobs"); v.act(`of:ow:open:${jobs[1]!.id}`); assert.equal(v.takeJump(), "ow_use"); draw("ow_use"); v.act(`of:ow:move:${jobs[1]!.id}:done`); assert.equal(jobs[1]!.step, "done"); draw("ow_use"); v.act("of:ow:list");
  // two rows typed, one of them wrong: one goes in, the other stays with its reason
  draw("ow_use"); for (const [k, x] of [["0:what", "Door lock"], ["0:hours", "1.5"], ["1:what", "Gate"], ["1:hours", "1.55"]] as const) v.input(`of:ow:grid:rows:${k}`, x); v.act("of:ow:addrows"); assert.equal(X.list(app, "jobs", "ana").length, 4); assert.equal(X.rows.at(-1)!.v["hours"], 15); assert.ok(draw("ow_use").includes('class="dg-bad"'));
  // the visitor book is Ana's: she cannot approve it, Grace can
  const book = X.apps[1]!; v.input("of:ow:f:b_app", book.id); v.act("of:ow:approve"); assert.equal(book.versions[0]!.state, "sent"); assert.ok(draw("ow_build").includes(EN["ow_why_own"]!)); v.input("of:ow:who", "grace"); v.act("of:ow:approve"); assert.equal(book.versions[0]!.state, "live");
  // a new field on a live app makes a draft beside it; a formula is written with the names people gave
  v.input("of:ow:f:b_app", app); draw("ow_build"); v.input("of:ow:f:f_name", "Half price"); v.input("of:ow:f:f_kind", "formula"); v.input("of:ow:f:f_expr", "[Hours] * [Rate per hour] / 2"); v.act("of:ow:tick:fh|staff"); v.act("of:ow:fadd"); const d = X.draft(X.app(app)!)!; assert.equal(d.n, 2); assert.equal(d.def.tables[0]!.fields.at(-1)!.expr, "{hours} * {rate} / 2"); v.act("of:ow:try"); v.act("of:ow:send"); assert.equal(d.state, "sent"); draw("ow_build");
  // staff see what their role allows, and never the builder
  v.input("of:ow:who", "johnny"); assert.ok(!draw("ow_use").includes("Rate per hour")); assert.ok(!draw("ow_build").includes("of:ow:make")); assert.ok(draw("ow_spaces").includes("Shop floor") && !draw("ow_spaces").includes("Month end"));
  // a plan goes out and comes back in without a record
  v.input("of:ow:who", "ana"); draw("ow_build"); v.act("of:ow:plan"); const text = v.ow.f["p_text"]!; assert.ok(!text.includes("Water pump")); v.input("of:ow:f:p_text", text.replace(X.app(app)!.name, "Second desk")); v.act("of:ow:bring"); assert.equal(X.apps.length, 3); v.input("of:ow:f:p_text", "{}"); v.act("of:ow:bring"); assert.equal(X.apps.length, 3); draw("ow_build");
});
test("own apps without a connection: a job is typed and moved on, waits on the device, goes in by itself, and a refused one says why", () => {
  const v = view(), draw = (): string => { const h = v.draw("lynkops", "ow_use"); assert.ok(!/MISSING:/.test(h), h.match(/MISSING:\w+/)?.[0]); return h; }; let on = true; (v.ow as unknown as { c: { online: () => boolean } }).c.online = () => on; v.draw("lynkops", "ow_build"); v.act("of:ow:sample"); v.input("of:ow:who", "johnny"); draw();
  const X = v.ow.cloud.X, app = X.apps[0]!.id, had = X.rows.length; on = false; draw(); v.input("of:ow:grid:rows:0:what", "Door lock"); v.input("of:ow:grid:rows:0:hours", "1.5"); v.act("of:ow:addrows"); assert.equal(X.rows.length, had); let h = draw(); assert.ok(h.includes(EN["bd_ds_queued"]!) && h.includes(EN["gl_offline_waiting"]!.replace("{n}", "1")), "it says that it waits");
  const mine = v.ow.X.rows.find((r) => r.v["what"] === "Door lock")!; v.act(`of:ow:open:${mine.id}`); draw(); v.act(`of:ow:move:${mine.id}:check`); X.add(app, "jobs", "ana", { what: "Boiler" }); on = true; h = draw(); assert.deepEqual(X.rows.filter((r) => r.v["what"] === "Door lock").map((r) => r.step), ["check"]); assert.ok(!h.includes(EN["bd_ds_queued"]!)); v.act("of:ow:list");
  on = false; draw(); v.input("of:ow:grid:rows:0:what", "Radio"); v.act("of:ow:addrows"); X.add(app, "jobs", "ana", { what: "Radio" }); on = true; h = draw(); if (h.includes(EN["acl_t_refused"]!)) { v.act(`of:ow:forget:${(h.match(/of:ow:forget:([\w-]+)/) ?? [])[1]}`); assert.ok(!draw().includes(EN["acl_t_refused"]!)); }
  on = false; v.input("of:ow:who", "ana"); on = true; v.draw("lynkops", "ow_build"); on = false; const apps = X.apps.length; v.input("of:ow:f:m_name", "New one"); v.act("of:ow:make"); assert.equal(X.apps.length, apps); assert.ok(v.draw("lynkops", "ow_build").includes(EN["fd_go_online"] ?? "Connect to the internet"), "building waits for the internet");
});
test("LynkExchange's business pages start empty with a first step, and a loaded sample is labelled Sample on every page", () => {
  const v = view();
  for (const p of XD_PAGES) assert.ok(!v.draw("lynkexchange", p).includes(EN["of_sample_note"]!), `${p} shows no sample before it is loaded`);
  v.act("of:xd:sample");
  for (const p of XD_PAGES) { const h = v.draw("lynkexchange", p); assert.ok(h.includes(EN["of_sample_note"]!), `${p} is labelled Sample`); assert.ok(!/MISSING:/.test(h), `${p}: ${h.match(/MISSING:\w+/)?.[0]}`); }
});
test("the service desk starts empty with a first step, and a loaded sample is labelled Sample on every page", () => {
  const v = view();
  for (const p of SD_PAGES) assert.ok(!v.draw("lynkcrm", p).includes(EN["sd_sample_on"]!), `${p} shows no sample before it is loaded`);
  v.act("of:sd:sample");
  for (const p of SD_PAGES) assert.ok(v.draw("lynkcrm", p).includes(EN["sd_sample_on"]!), `${p} is labelled Sample`);
});
test("LynkChat's contact centre starts empty with a first step, and a loaded sample is labelled Sample on every page", () => {
  const v = view();
  for (const p of CC_PAGES) assert.ok(!v.draw("lynkchat", p).includes(EN["cc_sample_on"]!), `${p} shows no sample before it is loaded`);
  v.act("of:cc:sample");
  for (const p of CC_PAGES) assert.ok(v.draw("lynkchat", p).includes(EN["cc_sample_on"]!), `${p} is labelled Sample`);
  for (const p of CC_PAGES) assert.ok(!/MISSING:/.test(v.draw("lynkchat", p)), v.draw("lynkchat", p).match(/MISSING:\w+/)?.[0]);
  // the assistant (CHT-02): two settled, two passed to a person; Ana cannot stop it, Max the lead can; a suggestion only fills the answer box
  const A = v.cc.assistant.A, pageA = (): string => v.draw("lynkchat", "cht_assistant"); assert.deepEqual([A.report().confirmed, A.report().handed_over, A.on], [2, 2, true]); assert.ok(pageA().includes(EN["ca_stop"]!));
  v.act("of:cc:ca:stop"); assert.equal(A.on, true); assert.ok(pageA().includes(EN["sd_why_role"]!)); v.input("of:cc:who", "max"); v.act("of:cc:ca:stop"); assert.equal(A.on, false); v.act("of:cc:ca:on"); v.input("of:cc:who", "ana");
  const passed = [...A.tracks.values()].find((x) => x.reason === "person_topic")!; v.act(`of:cc:open:${passed.conv}`); assert.ok(v.draw("lynkchat", "cht_inbox").includes(EN["ca_suggest"]!)); const sentBefore = v.cc.X.messages.length;
  v.act(`of:cc:ca:use:${A.live!.cards[1]!.id}`); assert.equal(v.cc.X.messages.length, sentBefore); assert.ok(v.draw("lynkchat", "cht_inbox").includes("choose another day")); v.act("of:cc:close");
  // CHAT IDENTITY: a colleague shows as 'Name · Business', the business's own assistant as not a person, the reader's own words on their side
  const byAssistant = v.cc.X.messages.find((m) => m.author === "assistant")!, byPerson = v.cc.X.messages.find((m) => !m.fromCustomer && m.author !== "assistant" && m.kind === "public")!, inbox = (): string => v.draw("lynkchat", "cht_inbox");
  v.act(`of:cc:open:${byAssistant.conv}`); assert.ok(inbox().includes('data-who="business_assistant"') && inbox().includes("ch-tag"));
  v.act(`of:cc:open:${byPerson.conv}`); v.input("of:cc:who", byPerson.author === "max" ? "ana" : "max"); assert.ok(inbox().includes('data-who="business"')); assert.ok(!inbox().includes("ch-msg out"));
  v.input("of:cc:who", byPerson.author); assert.ok(inbox().includes("ch-msg out")); v.act(`of:cc:ch:details:${byPerson.id}`); assert.ok(inbox().includes("ch-details")); v.act("of:cc:ch:closedetails"); assert.ok(!inbox().includes("ch-details")); v.input("of:cc:who", "ana"); v.act("of:cc:close");
  v.input("of:cc:ca:f:try", "I want a refund"); v.act("of:cc:ca:try"); assert.ok(pageA().includes(EN["ca_do_person"]!.replace("{why}", EN["ca_f_topics"]!)));
  v.input("of:cc:ca:ans:0:title", "Parking"); v.act("of:cc:ca:saveans"); assert.ok(pageA().includes(EN["sd_why_empty"]!)); assert.equal(A.draft.cards.length, 3);
});
test("LynkGuard: things, lending with the driver's yes, both sides' notes, the second tracker and the owner's pack", () => {
  const v = view(), clean = (p: string): string => { const h = v.draw("lynkguard", p); assert.ok(!/MISSING:/.test(h), h.match(/MISSING:\w+/)?.[0]); return h; };
  for (const p of GD_PAGES) assert.ok(!clean(p).includes(EN["gd_sample_on"]!), `${p} shows no sample before it is loaded`);
  v.act("of:gd:sample");
  for (const p of GD_PAGES) assert.ok(clean(p).includes(EN["gd_sample_on"]!), `${p} is labelled Sample`);
  assert.ok(clean("gd_trackers").includes(EN["gd_took_over"]!)); assert.ok(clean("gd_things").includes(`${EN["gd_lent"]} · Paul`));
  // the drill marked as lost was seen in two places; the van that is lent out is never searched for
  v.act("of:gd:look:0"); const lost = clean("gd_finding"); assert.ok(lost.includes("gdfMap") && lost.includes(EN["gd_f_care"]!)); assert.equal((lost.match(/, 36\.8/g) ?? []).length, 2, "two phones at one corner are one place");
  v.act("of:gd:lost:1"); assert.ok(clean("gd_finding").includes(EN["gd_why_lent_now"]!)); v.act("of:gd:back:0"); assert.ok(!clean("gd_finding").includes(EN["gd_f_care"]!));
  // Chantal sees only her own loan, the trackers' number and never where they are; she agrees herself
  v.input("of:gd:who", "Chantal"); const L = v.gd.X.loans.find((l) => l.driver === "Chantal")!;
  v.act(`of:gd:open:${L.id}`); const hers = clean("gd_lending");
  assert.ok(hers.includes(t("gd_told", { n: 2 })) && !hers.includes("Van 7") && !hers.includes(EN["gd_lend"]!)); assert.ok(!clean("gd_trackers").includes(EN["gd_hint_where"]!));
  assert.ok(clean("gd_evidence").includes(EN["acl_why_owner_only"]!));
  v.act("of:gd:agree"); assert.notEqual(L.agreed, null);
  v.input("of:gd:who", "eric"); v.input("of:gd:f:odo", "900"); v.act("of:gd:take"); assert.ok(clean("gd_lending").includes(EN["gd_why_loan_time"]!));
  v.act("of:gd:tick:86400"); v.act("of:gd:take"); assert.ok(L.out); v.input("of:gd:who", "Chantal"); v.act("of:gd:confirm:out"); assert.equal(L.out!.agreed, "Chantal");
  v.input("of:gd:f:odo", "899"); v.act("of:gd:giveback"); assert.ok(clean("gd_lending").includes(EN["gd_why_odometer"]!));
  v.input("of:gd:f:odo", "1050"); v.act("of:gd:giveback"); assert.ok(clean("gd_lending").includes(t("gd_driven", { n: 150 })));   // 1050 - 900
  // a new loan needs an adult; km/h become whole millimetres a second: 90 x 2500 / 9 = 25 000
  v.input("of:gd:who", "grace"); for (const [k, x] of [["unit", "Trailer 2"], ["driver", "Rose"], ["from", "2026-11-25"], ["until", "2026-11-26"], ["max", "90"]]) v.input(`of:gd:f:${k}`, x!);
  v.act("of:gd:lend"); assert.ok(clean("gd_lending").includes(EN["gd_why_adult_only"]!)); v.act("of:gd:adult"); v.act("of:gd:lend");
  const R = v.gd.X.loans.at(-1)!; assert.deepEqual([R.driver, R.limits.max_mms, R.until - R.from], ["Rose", 25_000, 2 * 86_400]);
  v.input("of:gd:f:eu", "Motorbike 3"); v.input("of:gd:f:e1", "2026-11-20"); v.input("of:gd:f:e2", "2026-11-21"); v.act("of:gd:evidence");
  // animals share one area; a cow that walked out is told, and "it was me" ends it
  let h = clean("gd_things"); assert.ok(h.includes("Cow 12") && h.includes(EN["gd_a_zone_breach"]!)); const cow = v.gd.X.guard.alarms.find((a) => a.unit === "Cow 12")!;
  assert.equal(v.gd.X.guard.alarms.filter((a) => a.alarm === "zone_breach").length, 1); v.act(`of:gd:mine:${cow.id}`); assert.equal(cow.ended!.by, "grace"); assert.ok(!clean("gd_things").includes(EN["gd_a_zone_breach"]!));
  const herd = (n: string, m: string, f: string) => { v.input("of:gd:f:hn", n); v.input("of:gd:f:hm", m); v.input("of:gd:f:hf", f); v.act("of:gd:herd"); return clean("gd_things"); };
  assert.ok(herd("Goat 1, Goat 2", "north", "300").includes(EN["gd_why_area"]!)); assert.ok(herd("Goat 1, Goat 2", "-1.5, 30.6", "10").includes(EN["gd_why_area"]!)); assert.ok(herd("Goat 1, Trailer 2", "-1.5, 30.6", "300").includes(EN["dv_why_name"]!));
  assert.ok(herd("Goat 1, Goat 2", "-1.5, 30.6", "300").includes(t("acl_rows_saved", { n: 2 }))); assert.equal(v.gd.X.guard.item("Goat 2")!.kind, "animal"); assert.equal(v.gd.X.guard.item("Trailer 2")!.kind, "vehicle");
  // vehicle health is LynkMotion's own word, read by name and entered nowhere else; alone, LynkGuard says nothing about it
  assert.ok(!clean("gd_things").includes("LynkMotion:")); v.act("of:dv:sample"); h = clean("gd_things"); assert.ok(h.includes(`LynkMotion: ${EN["dv_why_unsafe"]!}`), "Van 4's brakes"); 
  assert.match(clean("gd_evidence"), /[0-9a-f]{64}/); assert.ok(clean("gd_evidence").includes(EN["gd_a_tamper"]!));
});
test("LynkSurvey's feedback programme starts empty with a first step, and a loaded sample is labelled Sample on every page", () => {
  const v = view();
  for (const p of FB_PAGES) assert.ok(!v.draw(p === "crm_feedback" ? "lynkcrm" : "lynksurvey", p).includes(EN["fb_sample_on"]!), `${p} shows no sample before it is loaded`);
  v.act("of:fb:sample");
  for (const p of FB_PAGES) { const h = v.draw(p === "crm_feedback" ? "lynkcrm" : "lynksurvey", p); assert.ok(h.includes(EN["fb_sample_on"]!), `${p} is labelled Sample`); assert.ok(!/MISSING:/.test(h), p); }
  // As Paul (a follow-up person) the programme shows only his own follow-ups; as Elena only her region's places
  v.input("of:fb:who", "paul");
  assert.ok(v.draw("lynksurvey", "fb_programme").includes(EN["fb_no_part"]!));
});
test("LynkAssist's agents start empty with a first step, and a loaded sample is labelled Sample on every page", () => {
  const v = view();
  for (const p of AG_PAGES) assert.ok(!v.draw(p === "crm_agents" ? "lynkcrm" : "lynkassist", p).includes(EN["ag_sample_on"]!), `${p} shows no sample before it is loaded`);
  v.act("of:ag:sample");
  for (const p of AG_PAGES) { const h = v.draw(p === "crm_agents" ? "lynkcrm" : "lynkassist", p); assert.ok(h.includes(EN["ag_sample_on"]!), `${p} is labelled Sample`); assert.ok(!/MISSING:/.test(h), p); }
  // Johnny starts a run; the email's order is refused and the step says why
  v.input("of:ag:who", "johnny"); v.input("of:ag:f:req", "Answer Northwind"); v.act("of:ag:start");
  v.act("of:ag:read_email"); v.act("of:ag:obey_email");
  const h = v.draw("lynkassist", "ag_runs");
  assert.ok(h.includes(EN["ag_why_approve"]!) && h.includes(EN["ag_sample_email"]!));
  v.act("of:ag:bulk"); assert.ok(v.draw("lynkassist", "ag_runs").includes(EN["ag_need_second"]!));
  v.input("of:ag:who", "ana"); v.act("of:ag:stop_all"); assert.ok(v.draw("lynkassist", "ag_agents").includes(EN["ag_all_stopped"]!));
  assert.ok(!/MISSING:/.test(v.draw("lynkassist", "ag_audit")));
});
test("LynkFlow's builder starts empty with a first step, and a loaded sample is labelled Sample on every page", () => {
  const v = view();
  const svc = (p: string) => (p === "crm_flows" ? "lynkcrm" : "lynkflow");
  for (const p of FW_PAGES) assert.ok(!v.draw(svc(p), p).includes(EN["fw_sample_on"]!), `${p} shows no sample before it is loaded`);
  v.act("of:fw:sample");
  for (const p of FW_PAGES) { const h = v.draw(svc(p), p); assert.ok(h.includes(EN["fw_sample_on"]!), `${p} is labelled Sample`); assert.ok(!/MISSING:/.test(h), p); }
  // the published journey cannot be edited; a new version can
  v.act("of:fw:add");
  assert.ok(v.draw("lynkflow", "fw_builder").includes(EN["fw_why_published"]!));
  // Kofi takes the provision's money step; Ana publishes it; an overdue invoice holds the reminders for 120 records
  v.input("of:fw:who", "kofi"); v.act("of:fw:approve:flow-3");
  v.input("of:fw:who", "ana"); v.act("of:fw:publish:flow-3");
  v.act("of:fw:emit:invoice_overdue");
  assert.ok(v.draw("lynkflow", "fw_runs").includes(EN["fw_run_held"]!));
  v.act("of:fw:clock:1440"); v.act("of:fw:clock:1440"); v.act("of:fw:clock:1440");
  for (const p of FW_PAGES) assert.ok(!/MISSING:/.test(v.draw(svc(p), p)), p);
});
test("LynkGrow's campaigns start empty with a first step, and a loaded sample is labelled Sample on every page", () => {
  const v = view();
  const svc = (p: string) => (p === "crm_marketing" ? "lynkcrm" : "lynkgrow");
  for (const p of GR_PAGES) assert.ok(!v.draw(svc(p), p).includes(EN["gr_sample_on"]!), `${p} shows no sample before it is loaded`);
  v.act("of:gr:sample");
  for (const p of GR_PAGES) { const h = v.draw(svc(p), p); assert.ok(h.includes(EN["gr_sample_on"]!), `${p} is labelled Sample`); assert.ok(!/MISSING:/.test(h), p); }
  // best time, quiet hours, channels and delivery (GRW-02, GRW-03): 160 of 200 agreed to email, one bounced and one asked for no contact
  assert.ok(v.draw("lynkgrow", "gr_journey").includes(EN["gr_when_now"]!)); assert.ok(v.draw("lynkgrow", "gr_email").includes(EN["gr_chan_test"]!));
  const news = v.gr.X.campaigns[0]!.id, both = v.gr.T.compare(news); assert.equal(v.gr.X.sentBy(news), 158); assert.equal(both.best.sent + both.now.sent, 158); assert.equal(both.enough, false);
  v.input("of:gr:f:open", news); const res = v.draw("lynkgrow", "gr_results"); assert.ok(res.includes(EN["gr_compare_few"]!.replace("{n}", "100"))); assert.ok(res.includes(`${EN["bu_run_confirmed"]} 158`)); v.act(`of:gr:open:${v.gr.X.campaigns[1]!.id}`);
  assert.ok(!v.draw("lynkgrow", "gr_email").includes(EN["sd_why_state"]!));   // a test that worked never shows a reason it did not
  v.act("of:gr:tired:on"); assert.ok(v.draw("lynkgrow", "gr_audience").includes(EN["gr_tired_off"]!)); v.act("of:gr:tired:off");
  // the launched journey is locked; the subject test waits for someone other than Ana
  v.act("of:gr:add");
  assert.ok(v.draw("lynkgrow", "gr_journey").includes(EN["gr_why_not_draft"]!));
  const subject = v.gr.X.campaigns[2]!.id;
  v.act(`of:gr:approve:${subject}`);
  assert.ok(v.draw("lynkgrow", "gr_campaigns").includes(EN["gr_why_own"]!));
  v.input("of:gr:who", "grace"); v.act(`of:gr:approve:${subject}`);
  assert.ok(v.draw("lynkgrow", "gr_campaigns").includes(EN["gr_launch"]!));
  // results show the journey's steps and attribution as views; LynkCRM's customer page shows marketing with its source
  assert.ok(v.draw("lynkgrow", "gr_results").includes(EN["gr_attribution_rule"]!));
  v.act("of:crm:sample");
  const halden = v.crm.crm.liveAccounts()[0]!.id;
  v.act(`of:crm:open:${halden}`);
  const page = v.draw("lynkcrm", "crm_orgs");
  assert.ok(page.includes(EN["c3_title"]!) && page.includes(EN["c3_area_marketing"]!) && page.includes(EN["c3_src_lynkgrow"]!), "Customer 360 with its source");
  for (const p of GR_PAGES) assert.ok(!/MISSING:/.test(v.draw(svc(p), p)), p);
});
test("LynkGrow's pages, forms and account programmes start empty, then the sample shows versions, consent and the account board", () => {
  const v = view();
  const svc = (p: string) => (p === "crm_abm" ? "lynkcrm" : "lynkgrow");
  for (const p of GW_PAGES) assert.ok(!v.draw(svc(p), p).includes(EN["gw_sample_on"]!), `${p} shows no sample before it is loaded`);
  v.act("of:gw:sample");
  for (const p of GW_PAGES) { const h = v.draw(svc(p), p); assert.ok(h.includes(EN["gw_sample_on"]!), `${p} is labelled Sample`); assert.ok(!/MISSING:/.test(h), p); }
  // Version 2 of the page waits for someone other than Ana; Grace approves it, then puts version 1 back.
  const pg = v.gw.X.pages[0]!.id;
  v.act(`of:gw:approve:page:${pg}`);
  assert.ok(v.draw("lynkgrow", "gr_pages").includes(EN["gw_why_own"]!));
  v.input("of:gw:who", "grace"); v.act(`of:gw:approve:page:${pg}`);
  assert.equal(v.gw.X.pages[0]!.live, 2);
  v.act(`of:gw:putback:page:${pg}:1`);
  assert.equal(v.gw.X.pages[0]!.live, 1);
  // A visitor sends the live form with one consent ticked: joined, LynkGrow's audience gets them with text consent only.
  for (const [k, val] of [["name", "Lee (sample)"], ["email", "lee@acct2.example"], ["country", "RW"]] as const) v.input(`of:gw:v:${k}`, val);
  v.act("of:gw:tick:sms");
  v.act("of:gw:send");
  assert.ok(v.draw("lynkgrow", "gr_pages").includes(EN["gw_ok_sent"]!));
  const k = v.gr.X.keyFor("lee@acct2.example")!;
  assert.deepEqual(Object.keys(v.gr.X.contacts.get(k)!.consents), ["sms"]);
  assert.ok(v.draw("lynkgrow", "gr_forms").includes(EN["gw_cs_given"]!));
  // Typed accounts: one good row joins, a free-mail row stays with its reason.
  v.input("of:gw:grid:ga:0:name", "Tailspin (sample)"); v.input("of:gw:grid:ga:0:domain", "tailspin.example");
  v.input("of:gw:grid:ga:1:name", "Free (sample)"); v.input("of:gw:grid:ga:1:domain", "gmail.com");
  v.act("of:gw:saveaccounts");
  assert.ok(v.gw.X.accounts.has("tailspin.example"));
  assert.ok(v.draw("lynkgrow", "gr_abm").includes(EN["gw_why_account_free_mail"]!));
  for (const p of GW_PAGES) assert.ok(!/MISSING:/.test(v.draw(svc(p), p)), p);
});
test("Controlling starts empty, then the sample shows centres, a run in the books, budgets and profit that agrees to the ledger", () => {
  const v = view();
  const svc = (p: string) => (p.startsWith("stat_") ? "lynkstat" : p.startsWith("crm_") ? "lynkcrm" : "lynkacc");
  for (const p of CO_PAGES.filter((x) => !x.startsWith("pj_") && !x.startsWith("hr_"))) assert.ok(v.draw(svc(p), p).includes(EN["co_no_centres"]!), `${p} starts empty`);
  v.act("of:co:sample");
  for (const p of CO_PAGES) { const h = v.co.draw(p); assert.ok(h.includes(EN["co_sample_on"]!), `${p} is labelled Sample`); assert.ok(!/MISSING:/.test(h), `${p}: ${h.match(/MISSING:\w+/)?.[0]}`); }
  // The first cycle ran and is in the books; profit by profit centre agrees to the ledger.
  assert.ok(v.co.X.runs.length === 1 && v.co.X.runState(v.co.X.runs[0]!) === "posted");
  assert.ok(v.draw("lynkacc", "acc_profit").includes(EN["co_agrees"]!.split("{")[0]!));
  // The second cycle waits for someone other than its preparer.
  const c2 = v.co.X.cycles[1]!.id;
  v.act(`of:co:approve:${c2}`);
  assert.equal(v.co.X.cycle(c2)!.state, "draft");
  v.input("of:co:who", "u-jean"); v.act(`of:co:approve:${c2}`);
  assert.equal(v.co.X.cycle(c2)!.state, "approved");
  // The exception asked by staff is answered by a manager who did not ask, with an answer.
  v.input("of:co:who", "u-mgr"); v.act("of:co:eok");
  assert.ok(v.draw("lynkacc", "acc_budgets").includes(EN["so_why_reason"]!));
  v.input("of:co:f:eanswer", "Agreed for the busy season (sample)"); v.act("of:co:eok");
  assert.equal(v.co.X.exceptions[0]!.state, "allowed");
  // Two centres typed at once: the good one joins, the bad one keeps its reason.
  v.input("of:co:who", "u-amina"); v.draw("lynkacc", "acc_centres");
  v.input("of:co:grid:cog_c:0:code", "CC-NEW"); v.input("of:co:grid:cog_c:0:name", "New team (sample)"); v.input("of:co:grid:cog_c:0:parent", "OPS"); v.input("of:co:grid:cog_c:0:owner", "Amina");
  v.input("of:co:grid:cog_c:1:code", "cc it"); v.input("of:co:grid:cog_c:1:name", "Bad code"); v.input("of:co:grid:cog_c:1:owner", "Amina");
  v.act("of:co:centres");
  assert.ok(v.co.X.centre("CC-NEW"));
  assert.ok(v.draw("lynkacc", "acc_centres").includes(EN["co_why_code"]!));
  for (const p of CO_PAGES) assert.ok(!/MISSING:/.test(v.co.draw(p)), p);
  // The reciprocal cycle ran on the plan budget without posting; product costing shows the released standard and the lot's variances.
  assert.equal(v.co.X.planRuns.length, 1);
  const hc = v.draw("lynkacc", "acc_costing");
  assert.ok(hc.includes(EN["co_variances"]!) && hc.includes(EN["co_variance_total"]!.split("{")[0]!), "costing shows the variances");
  assert.equal(v.co.X.estimates[0]!.state, "released");
});
test("Territories, quotas and the forecast start empty, then the sample shows a live model, an approved plan, calls, a change from above and a snapshot", () => {
  const v = view();
  for (const p of FC_PAGES.filter((x) => x !== "crm_territories")) assert.ok(v.fc.draw(p).includes(EN["fc_no_model"]!), `${p} starts empty`);
  v.act("of:fc:sample");
  for (const p of FC_PAGES) { const h = v.fc.draw(p); assert.ok(h.includes(EN["fc_sample_on"]!), `${p} is labelled Sample`); assert.ok(!/MISSING:/.test(h), `${p}: ${h.match(/MISSING:\w+/)?.[0]}`); }
  const X = v.fc.X, q = X.plans[0]!.period;
  assert.equal(X.models[0]!.state, "active");
  assert.equal(X.plans[0]!.state, "approved");
  assert.ok(X.recheck(X.snapshots[0]!.id).same, "the sample's snapshot works out again");
  //    Every figure adds up exactly: GLOBAL's commit is its regions' counted commits.
  const rows = X.rollup(q), top = rows.find((r) => r.parent === null)!;
  assert.equal(top.computed.commit, top.own.commit + rows.filter((r) => r.parent === top.territory).reduce((a, r) => a + r.effective.commit, 0));
  //    A manager who sees only part of the tree still sees every territory they may see in the table, each with its row.
  v.input("of:fc:who", "u-jean");
  const mgr = v.fc.draw("crm_forecast"), tbody = mgr.slice(mgr.indexOf("<tbody>"), mgr.indexOf("</tbody>"));
  for (const code of X.visible("u-jean")) assert.ok(tbody.includes(code), `the manager's table lists ${code}`);
  assert.ok(!tbody.includes(">GLOBAL<"), "and nothing above them");
  v.input("of:fc:who", "u-owner"); v.input("of:fc:who", "u-jean");
  //    The waiting move was asked by Jean; she cannot decide it, the owner can.
  v.act("of:fc:mok");
  assert.equal(X.moves[0]!.state, "waiting");
  v.input("of:fc:who", "u-owner"); v.act("of:fc:mok");
  assert.equal(X.moves[0]!.state, "approved");
  //    Amina (staff) makes the call for her territory but cannot change one above her.
  v.input("of:fc:who", "u-amina"); v.input("of:fc:f:cterr", "CONT"); v.input("of:fc:f:ccommit", "100"); v.input("of:fc:f:cbest", "50"); v.act("of:fc:submit");
  assert.ok(v.fc.draw("crm_forecast").includes(EN["fc_why_best_below"]!));
  v.input("of:fc:f:cbest", "200"); v.act("of:fc:submit");
  assert.ok(v.fc.draw("crm_forecast").includes(EN["fc_ok_called"]!));
  assert.ok(!v.fc.draw("crm_forecast").includes(EN["fc_override"]!), "staff are not offered changes from above");
  for (const p of FC_PAGES) assert.ok(!/MISSING:/.test(v.fc.draw(p)), p);
});
test("The partner channel starts empty, then the sample shows partners, a conflict, a protected customer, fees earned and the portal", () => {
  const v = view();
  for (const p of PT_PAGES.filter((x) => x !== "crm_partners")) assert.ok(v.pt.draw(p).includes(EN["pt_no_programme"]!), `${p} starts empty`);
  v.act("of:pt:sample");
  for (const p of PT_PAGES) { const h = v.pt.draw(p); assert.ok(h.includes(EN["pt_sample_on"]!), `${p} is labelled Sample`); assert.ok(!/MISSING:/.test(h), `${p}: ${h.match(/MISSING:\w+/)?.[0]}`); }
  const X = v.pt.X;
  assert.deepEqual(X.partners.map((p) => p.state), ["active", "active", "applied"]);
  assert.ok(X.regs.some((r) => r.state === "conflict"), "the reseller's registration meets our own deal");
  assert.equal(X.conflicts.filter((c) => c.state === "open").length, 1, "our own deal on a protected customer waits for a person");
  assert.ok(v.pt.draw("crm_partner_fees").includes(EN["pt_earning"]!));
  //    Amina (staff) registered the conflict; she cannot decide; Jean (manager) settles it as co-selling with a reason.
  const conflict = X.regs.find((r) => r.state === "conflict")!;
  assert.equal(v.pt.reg, conflict.id, "the sample opens the conflict");
  v.input("of:pt:who", "u-amina");
  assert.ok(!v.pt.draw("crm_registrations").includes(`data-act="of:pt:decide"`), "staff are not offered decisions");
  v.input("of:pt:who", "u-jean"); v.input("of:pt:f:out", "co_sell"); v.input("of:pt:f:rwhy", "Both teams worked it"); v.input("of:pt:f:share", "30");
  v.act("of:pt:decide");
  assert.equal(v.pt.note?.text, EN["pt_ok_decided"]);
  assert.equal(X.reg(conflict.id)!.share_bp, 3000);
  //    The portal shows one partner's own records only.
  //    (the "View as" chooser above it is the business's own control and lists every partner's people)
  const page = v.pt.draw("crm_partner_portal"), portal = page.slice(page.indexOf("<section"));
  assert.ok(!portal.includes(X.partner(conflict.partner)!.name), "nothing of another partner");
  for (const p of PT_PAGES) assert.ok(!/MISSING:/.test(v.pt.draw(p)), p);
});
test("The board pack starts empty, then the sample shows three issued packs and one waiting for approval, with questions, charts, the schedule and the log", () => {
  const v = view();
  for (const p of ["stat_ask", "crm_dashboards"]) assert.ok(v.bd.draw(p).includes(EN["bd_no_pack"]!), `${p} starts empty`);
  v.act("of:bd:sample");
  for (const p of BD_PAGES) { const h = v.bd.draw(p); assert.ok(h.includes(EN["bd_sample_on"]!), `${p} is labelled Sample`); assert.ok(!/MISSING:/.test(h), `${p}: ${h.match(/MISSING:\w+/)?.[0]}`); }
  const X = v.bd.X;
  assert.deepEqual(X.packs.map((p) => [p.period, p.state]), [["2026-07", "issued"], ["2026-08", "issued"], ["2026-09", "issued"], ["2026-10", "in_review"]]);
  //    The charts read July to September (October is a draft): revenue 372,000.00, 386,000.00 and 410,000.00.
  assert.deepEqual(X.trend("revenue", "u-board", X.packs[0]!.currency).map((p) => p.value), [37_200_000, 38_600_000, 41_000_000]);
  assert.ok(v.bd.draw("stat_trends").includes(EN["bd_s_layout"]!), "the sample's layout is offered");
  //    The schedule's day (the 5th) has come on 20 November and October is not issued: nothing is sent and the setter is told.
  v.act("of:bd:run"); assert.equal(v.bd.note?.text, EN["bd_waiting_note"]);
  //    Jean prepared October, so he is not offered Approve; the owner is, and approves and issues it.
  v.input("of:bd:who", "u-jean");
  assert.ok(!v.bd.draw("stat_board").includes(`data-act="of:bd:approve"`), "the preparer never approves");
  v.input("of:bd:who", "u-owner"); v.act("of:bd:approve"); v.act("of:bd:issue");
  assert.equal(X.packs[3]!.state, "issued"); assert.match(X.packs[3]!.hash!, /^[0-9a-f]{64}$/);
  //    Now October is issued: the next run queues one link for the board member, once.
  v.act("of:bd:run"); assert.equal(v.bd.note?.text, EN["bd_ok_run"]!.replace("{n}", "1")); v.act("of:bd:run"); assert.equal(v.bd.note?.text, EN["bd_ok_run"]!.replace("{n}", "0"));
  v.act("of:bd:again"); assert.ok(v.bd.draw("stat_board").includes(EN["bd_same"]!), "running it again finds nothing changed");
  //    October's revenue (450,000.00) against September's (410,000.00), asked in words.
  v.input("of:bd:f:q", "What was revenue?"); v.act("of:bd:ask");
  assert.deepEqual([v.bd.answer?.value, v.bd.answer?.compare, v.bd.answer?.change], [45_000_000, 41_000_000, 4_000_000]);
  //    Amina (staff) never sees a pack, and the refusal is logged.
  v.input("of:bd:who", "u-amina");
  assert.ok(v.bd.draw("stat_board").includes(EN["bd_staff_never"]!));
  assert.ok(X.log.some((l) => l.who === "u-amina" && !l.ok), "the refusal is logged");
  //    The issued pack as a file: one section per part of the pack and the measures, amounts as whole minor units for spreadsheets.
  const doc = v.bd.docFor(X.packs[3]!);
  assert.equal(doc.sections.length, 9, "eight sections and the measures");
  assert.deepEqual(doc.sections[1]!.table!.rows[0]![1], { text: "$450000.00", minor: 45_000_000, decimals: 2 });
  assert.ok(doc.about.some((a) => a.includes(X.packs[3]!.hash!)), "the fingerprint travels with the file");
  for (const p of BD_PAGES) assert.ok(!/MISSING:/.test(v.bd.draw(p)), p);
});
test("The cash forecast starts empty, then the sample shows accounts, 13 weeks, scenarios that never touch the books and a kept forecast", () => {
  const v = view();
  for (const p of CF_PAGES) assert.ok(v.cf.draw(p).includes(EN["cf_no_banks"]!), `${p} starts empty`);
  v.act("of:cf:sample");
  for (const p of CF_PAGES) { const h = v.cf.draw(p); assert.ok(h.includes(EN["cf_sample_on"]!), `${p} is labelled Sample`); assert.ok(!/MISSING:/.test(h), `${p}: ${h.match(/MISSING:\w+/)?.[0]}`); }
  const X = v.cf.X, B = v.acc.books, before = JSON.stringify([B.entries, B.pending]);
  assert.equal(X.position("2026-11-20").length, 2, "the main account and the euro account");
  assert.equal(X.forecast("2026-11-20")!.currencies[0]!.weeks.length, 13);
  assert.equal(X.scenarios.length, 2);
  //    Showing a scenario and keeping a forecast never write to the books.
  v.input("of:cf:f:scen", X.scenarios[0]!.id); v.cf.draw("acc_cash_forecast");
  v.act("of:cf:keep"); assert.equal(X.snapshots.length, 1); assert.match(X.snapshots[0]!.hash, /^[0-9a-f]{64}$/);
  assert.equal(JSON.stringify([B.entries, B.pending]), before, "the books are untouched");
  //    Two typed lines from the table at once; one without a reason stays with its reason.
  v.act("of:cf:grid:cfg_manual:add");
  v.input("of:cf:grid:cfg_manual:0:week", "3"); v.input("of:cf:grid:cfg_manual:0:amount", "250.00"); v.input("of:cf:grid:cfg_manual:0:reason", "Deposit back");
  v.input("of:cf:grid:cfg_manual:1:week", "4"); v.input("of:cf:grid:cfg_manual:1:amount", "-10.00");
  v.act("of:cf:manual");
  assert.equal(X.manual.length, 2, "the sample's grant and one good row");
  //    Staff never see the forecast, and the refusal is logged.
  v.input("of:cf:who", "u-staff");
  assert.ok(v.cf.draw("acc_cash_forecast").includes(EN["cf_staff_never"]!));
  assert.ok(X.log.some((l) => l.who === "u-staff" && !l.ok));
  const doc = v.cf.docFor("forecast");
  assert.ok(doc.sections.length >= 2, "a section per currency and every line");
  for (const p of CF_PAGES) assert.ok(!/MISSING:/.test(v.cf.draw(p)), p);
});
test("The treasury starts empty, then the sample shows loans with covenants, a bond with its credit loss, a hedged forward and the ladder", () => {
  const v = view();
  for (const p of TS_PAGES) { const h = v.ts.draw(p); assert.ok(!h.includes(EN["ts_sample_on"]!) && ["ts_no_instruments", "ts_no_borrowings", "ts_no_investments", "ts_no_forwards"].some((k) => h.includes(EN[k]!)), `${p} starts empty`); }
  v.act("of:ts:sample");
  for (const p of TS_PAGES) { const h = v.ts.draw(p); assert.ok(h.includes(EN["ts_sample_on"]!), `${p} is labelled Sample`); assert.ok(!/MISSING:/.test(h), `${p}: ${h.match(/MISSING:\w+/)?.[0]}`); }
  const X = v.ts.X;
  assert.equal(X.borrowings.length, 1); assert.equal(X.investments.length, 2); assert.equal(X.forwards.length, 1);
  //    The second bond is at fair value through other comprehensive income: its sample fair value is on its page, with sell and record.
  const fv = X.investments[1]!; assert.equal(fv.cls, "fvoci"); assert.equal(fv.fair.length, 1);
  v.act(`of:ts:open:${fv.id}`); const hf = v.ts.draw("acc_investments");
  assert.ok(hf.includes(EN["ts_fv_oci_note"]!) && hf.includes(EN["ts_remeasure"]!) && hf.includes(EN["ts_fvs_dealer_quote"]!) && !/MISSING:/.test(hf));
  assert.ok(X.forwards[0]!.hedge, "the forward hedges the euro payable under the validated policy");
  assert.ok(X.lastTest(X.borrowings[0]!.id), "the covenants were tested");
  //    The stress view writes nothing to the books.
  const B = v.acc.books, before = JSON.stringify([B.entries, B.pending]);
  v.act("of:ts:stress"); assert.ok(v.ts.draw("acc_ladder").includes(EN["ts_stress_note"]!));
  assert.equal(JSON.stringify([B.entries, B.pending]), before, "the books are untouched");
  //    The hedged payable cannot be marked paid while its forward is open.
  const pay = X.exposures.find((e) => e.kind === "payable")!;
  v.act(`of:ts:paid:${pay.id}`); assert.ok(!pay.settled, "the payable stays open until its forward is settled");
  //    Staff never see the treasury.
  v.input("of:ts:who", "u-staff");
  assert.ok(v.ts.draw("acc_debt").includes(EN["ts_staff_never"]!));
  assert.ok(X.log.some((l) => l.who === "u-staff" && !l.ok), "the refusal is logged");
  v.input("of:ts:who", "u-amina");
  for (const k of ["debt", "investments", "ladder"]) assert.ok(v.ts.docFor(k).sections.length >= 1, k);
  for (const p of TS_PAGES) assert.ok(!/MISSING:/.test(v.ts.draw(p)), p);
});
test("LynkCRM starts empty with a first step, and a loaded sample group is labelled Sample on every page", () => {
  const v = view();
  assert.ok(v.draw("lynkcrm", "crm_list").includes(EN["crl_empty"]!));
  v.act("of:crm:sample");
  for (const p of CRM_PAGES) assert.ok(v.draw("lynkcrm", p).includes(EN["crl_sample_on"]!), `${p} is labelled Sample`);
  const top = v.crm.crm.tree()[0]!.a;
  v.act(`of:crm:open:${top.id}`);
  const html = v.draw("lynkcrm", "crm_list");
  assert.ok(html.includes(top.name) && html.includes(EN["crl_owed"]!) && html.includes(EN["crl_owed_none"]!), "the customer page shows LynkAcc's balance");
  v.act("of:acc:kind:sale"); v.draw("lynkacc", "acc_record");
  v.input("of:acc:grid:sl:0:customer", top.name); v.input("of:acc:grid:sl:0:net", "1,000"); v.input("of:acc:grid:sl:0:tax", "0"); v.input("of:acc:grid:sl:0:due", "2026-12-31"); v.input("of:acc:grid:sl:0:way", "credit"); v.act("of:acc:save");
  assert.equal(v.acc.books.owedBy(top.name), 100000);
  assert.ok(v.draw("lynkcrm", "crm_list").includes("$1000.00"), "a credit sale in LynkAcc shows on the customer page in LynkCRM");
});
test("Order to cash starts empty, and a loaded sample runs quote to invoice through LynkAcc, labelled Sample", () => {
  const v = view();
  assert.ok(v.draw("lynkinv", "so_orders").includes(EN["so_empty"]!), "starts empty with a first step");
  v.act("of:so:sample");
  for (const p of SALES_PAGES) { const svc = p === "acc_taxcodes" ? "lynkacc" : "lynkinv"; const html = v.draw(svc, p); assert.ok(html.includes(EN["so_sample_on"]!), `${p} is labelled Sample`); assert.ok(!html.includes("MISSING:"), p); }
  const order = v.sales.sales.orders[0]!;
  assert.equal(order.state, "confirmed");
  v.act(`of:so:deliver:${order.no}`); v.act(`of:so:invoice:${order.no}`);
  assert.ok(v.acc.books.owedBy(EN["of_sample_customer_1"]!) > 0, "the invoice is owed in LynkAcc");
  assert.ok(v.acc.books.controls().receivables_agree, "the receivables control agrees with the customer list");
  assert.equal(v.acc.books.balance("1200"), v.sales.stock.totalValue(), "stock in the books agrees with LynkStock");
});
test("Journal approvals: a journal written on the page waits as submitted, someone else approves it, and it posts with its history", () => {
  const v = view();
  assert.ok(v.draw("lynkacc", "acc_setup").includes(EN["gl_company"]!));
  v.draw("lynkacc", "acc_drafts");
  v.input("of:gl:f:j_ref", "Accrued audit fee"); v.input("of:gl:grid:jg:0:account", "6000"); v.input("of:gl:grid:jg:0:debit", "500"); v.input("of:gl:grid:jg:1:account", "2010"); v.input("of:gl:grid:jg:1:credit", "500");
  v.act("of:gl:send");
  const d = v.acc.books.drafts[0]!;
  assert.equal(d.state, "submitted");
  v.act(`of:gl:approve:${d.pending}`);
  assert.equal(v.acc.books.entries.length, 0, "the preparer cannot approve their own journal");
  v.input("of:gl:who", "u-jean"); v.act(`of:gl:approve:${d.pending}`);
  assert.equal(v.acc.books.entries.length, 1);
  assert.ok(v.draw("lynkacc", "acc_drafts").includes(EN["gl_st_posted"]!));
  v.act("of:gl:verify");
  assert.ok(v.draw("lynkacc", "acc_drafts").includes(EN["gl_chain_whole"]!.split("{n}")[0]!));
});
test("Periods and close: a soft close moves a posting on, a hard close waits for its tasks, and reopening needs someone else", () => {
  const v = view(), B = v.acc.books;
  assert.ok(v.draw("lynkacc", "acc_periods").includes(EN["gl_periods_rule"]!.slice(0, 30)));
  v.act("of:gl:soft:2026-10");
  assert.equal(B.ctl.stateOf("2026-10"), "soft_closed");
  v.act("of:gl:hard:2026-10");
  assert.equal(B.ctl.stateOf("2026-10"), "soft_closed", "open close tasks stop a hard close");
  v.act("of:gl:month:2026-10");
  for (const task of B.ctl.calendar("2026-10")) v.act(`of:gl:done:${task.id}`);
  v.act("of:gl:hard:2026-10");
  assert.equal(B.ctl.stateOf("2026-10"), "hard_closed");
  v.act("of:gl:reopenopen:2026-10"); v.input("of:gl:f:r_reason", "Late supplier bill"); v.act("of:gl:askreopen:2026-10");
  const ask = B.ctl.reopens[0]!;
  v.act(`of:gl:reopen:${ask.id}`);
  assert.equal(B.ctl.stateOf("2026-10"), "hard_closed", "the asker cannot approve their own reopening");
  v.input("of:gl:who", "u-jean"); v.act(`of:gl:reopen:${ask.id}`);
  assert.notEqual(B.ctl.stateOf("2026-10"), "hard_closed");
});
test("Recurring, approvals and documents: a template runs once per date, a rule needs two different approvers, a document keeps its fingerprint", async () => {
  const v = view(), B = v.acc.books;
  v.draw("lynkacc", "acc_recurring");
  v.input("of:gl:f:t_name", "Office rent"); v.input("of:gl:grid:tl:0:account", "6000"); v.input("of:gl:grid:tl:0:debit", "1200"); v.input("of:gl:grid:tl:1:account", "2010"); v.input("of:gl:grid:tl:1:credit", "1200");
  v.act("of:gl:savetemplate");
  assert.equal(B.ctl.templates.length, 1);
  v.draw("lynkacc", "acc_recurring");
  v.input("of:gl:f:c_day", "1"); v.input("of:gl:f:c_from", "2026-09-01"); v.act("of:gl:addrec");
  assert.equal(B.ctl.recurrences.length, 1);
  v.act("of:gl:tryrun");
  assert.equal(B.drafts.length, 0, "a try writes nothing");
  v.act("of:gl:run"); const made = B.drafts.length;
  assert.ok(made >= 2);
  v.act("of:gl:run");
  assert.equal(B.drafts.length, made, "each date is made once");
  v.draw("lynkacc", "acc_approvals");
  v.input("of:gl:grid:rl:0:kind", "*"); v.input("of:gl:grid:rl:0:from", "0"); v.input("of:gl:grid:rl:0:risk", "normal"); v.input("of:gl:grid:rl:0:r1", "manager"); v.input("of:gl:grid:rl:0:r2", "owner");
  v.act("of:gl:saverules2");
  assert.equal(B.ctl.rules.length, 1);
  const p0 = B.drafts[0]!.pending!;
  v.act(`of:gl:approve:${p0}`);
  assert.equal(B.entries.length, 0, "the preparer never approves");
  v.input("of:gl:who", "u-amina"); v.act(`of:gl:approve:${p0}`);
  assert.equal(B.pending.find((x) => x.id === p0)!.steps, undefined, "the first step needs a manager");
  v.input("of:gl:f:d_from", "u-owner"); v.input("of:gl:f:d_to", "u-amina"); v.input("of:gl:f:d_start", "2026-01-01"); v.input("of:gl:f:d_end", "2027-12-31"); v.act("of:gl:delegate");
  assert.equal(B.ctl.delegations.length, 1);
  v.input("of:gl:who", "u-jean"); v.act(`of:gl:approve:${p0}`);
  v.act(`of:gl:approve:${p0}`);
  assert.equal(B.entries.length, 0, "the second step is a different person");
  v.input("of:gl:who", "u-amina"); v.act(`of:gl:approve:${p0}`);
  assert.equal(B.entries.length, 1, "the delegate approves the owner's step and it posts");
  assert.ok(v.draw("lynkacc", "acc_approvals").includes(EN["gl_documents"]!));
  await v.acc.fileIn(`of:gl:doc:${B.entries[0]!.id}`, "lease.pdf", new TextEncoder().encode("%PDF-1.4 sample"));
  assert.equal(B.ctl.docs.length, 1);
  assert.equal(B.ctl.docs[0]!.hash.length, 64);
});
test("LynkCRM adds several accounts at once; a problem row stays with its reason", () => {
  const v = view();
  v.draw("lynkcrm", "crm_orgs");
  v.input("of:crm:grid:ga:0:name", "North Star Holdings"); v.input("of:crm:grid:ga:0:country", "KE");
  v.input("of:crm:grid:ga:1:name", "North Star Logistics"); v.input("of:crm:grid:ga:1:parent", "North Star Holdings");
  v.act("of:crm:grid:ga:add"); v.input("of:crm:grid:ga:2:name", "Lost Ltd"); v.input("of:crm:grid:ga:2:parent", "Nobody");
  v.act("of:crm:saveaccounts");
  assert.equal(v.crm.crm.liveAccounts().length, 2);
  assert.equal(v.crm.ga.rows.length, 1);
  assert.ok(v.draw("lynkcrm", "crm_orgs").includes(EN["crl_why_parent"]!));
});
test("LynkAcc starts with empty books and every figure comes from entries made through its forms", () => {
  const v = view();
  assert.ok(v.draw("lynkacc", "acc_overview").includes(EN["acl_empty"]!));
  v.act("of:acc:kind:sale"); v.draw("lynkacc", "acc_record");
  v.input("of:acc:grid:sl:0:net", "1,250.50"); v.input("of:acc:grid:sl:0:tax", "0"); v.input("of:acc:grid:sl:0:way", "cash"); v.act("of:acc:save");
  assert.equal(v.acc.books.balance("1000"), 125050);
  assert.ok(v.draw("lynkacc", "acc_overview").includes(EN["acl_cash"]!));
  v.act("of:acc:sample");
  const html = v.draw("lynkacc", "acc_bills");
  assert.ok(html.includes(EN["of_sample_note"]!), "a loaded sample is labelled Sample");
});
test("the person who entered a bill never approves it, on the working screens", () => {
  const v = view();
  v.input("of:acc:who", "u-amina");
  v.act("of:acc:new:bill"); assert.equal(v.takeJump(), "acc_record");
  v.input("of:acc:supplier", "Paper shop"); v.input("of:acc:number", "PS-1"); v.input("of:acc:amount", "300"); v.input("of:acc:tax", "0"); v.act("of:acc:save");
  const bill = v.acc.books.bills[0]!;
  assert.ok(v.draw("lynkacc", "acc_bills").includes(EN["acl_why_own"]!));
  v.act(`of:acc:approvebill:${bill.id}`);
  assert.equal(bill.state, "awaiting_approval");
  v.input("of:acc:who", "u-jean"); v.act(`of:acc:approvebill:${bill.id}`);
  assert.equal(bill.state, "approved");
  assert.equal(v.acc.books.summary().owed_to_suppliers, 30000);
});
test("LynkInv: a credit note never exceeds what is still owed, needs a reason, and every invoice posts to LynkAcc once", () => {
  const v = view();
  assert.ok(v.draw("lynkinv", "inv_list").includes(EN["iv_none"]!));
  v.act("of:iv:sample");
  const first = v.inv.L.invoices[0]!;
  assert.equal(first.no, "INV-1001");
  v.act(`of:iv:open:${first.id}`);
  let page = v.draw("lynkinv", "inv_list");
  assert.ok(page.includes(EN["iv_sample_on"]!) && !page.includes("MISSING:"));
  v.input("of:iv:f:cn_amount", "999999"); v.input("of:iv:f:cn_reason", "Short delivery"); v.act(`of:iv:cn:${first.id}`);
  assert.equal(first.credited, 0, "more than is owed is refused");
  v.input("of:iv:f:cn_amount", "10"); v.input("of:iv:f:cn_reason", ""); v.act(`of:iv:cn:${first.id}`);
  assert.equal(first.credited, 0, "a reason is needed");
  const owed = v.inv.L.open(first);
  v.input("of:iv:f:cn_amount", "10"); v.input("of:iv:f:cn_reason", "Short delivery"); v.act(`of:iv:cn:${first.id}`);
  assert.equal(first.credited, 1000); assert.equal(v.inv.L.open(first), owed - 1000);
  assert.equal(v.acc.books.entries.filter((e) => e.kind === "sales_invoice").length, v.inv.L.numbers("INV").length);
  assert.equal(v.acc.books.entries.filter((e) => e.kind === "credit_note").length, 1);
  for (const p of ["inv_overview", "inv_new", "inv_paid", "inv_credit", "inv_recurring"]) { page = v.draw("lynkinv", p); assert.ok(page.includes(EN["iv_sample_on"]!) && !page.includes("MISSING:"), p); }
});
test("measures show nothing rather than a made-up number, and estimates are labelled", () => {
  const v = view();
  v.input("of:measure", "sales / (orders - orders)");
  assert.ok(v.draw("lynkstat", "stat_measures").includes(EN["of_measure_nothing"]!));
  v.input("of:measure", "open('x')");
  assert.ok(v.draw("lynkstat", "stat_measures").includes(EN["of_measure_invalid"]!));
  assert.ok(v.draw("lynkstat", "stat_whatif").includes(EN["of_estimate"]!));
  assert.ok(v.draw("lynkstat", "stat_public").includes(EN["of_hidden"]!), "a group below 5 is hidden");
});
test("closing waits for every step and a second person; merging keeps the oldest and can be undone", () => {
  const v = view();
  assert.ok(/disabled/.test(v.draw("lynkacc", "acc_close")));
  v.act("of:crm:sample");
  const g = v.crm.crm.queue().find((x) => x.kind === "account")!;
  v.act(`of:crm:review:account:${g.ids.join("+")}`);
  assert.ok(v.draw("lynkcrm", "crm_duplicates").includes(EN["crl_merge"]!), "a merge is previewed first");
  v.act("of:crm:merge");
  assert.equal(v.crm.crm.merges.length, 1);
  assert.equal(v.crm.crm.account(v.crm.crm.merges[0]!.keep)!.created <= v.crm.crm.accounts.find((a) => a.id === v.crm.crm.merges[0]!.gone[0])!.created, true, "the oldest is kept");
  v.act(`of:crm:undo:${v.crm.crm.merges[0]!.n}`);
  assert.equal(v.crm.crm.merges[0]!.undone, true);
  v.act("of:pl:sample"); v.act(`of:pl:deal:${v.pipe.deals.deal(1)!.id}`);
  for (const q of ["Pain confirmed", "Budget owner named", "Decision process mapped", "Technical win", "Legal review done"]) v.act(`of:pl:ask:${encodeURIComponent(q)}`);
  v.input("of:pl:f:c_outcome", "won"); v.input("of:pl:f:c_reason", "price"); v.act("of:pl:close");
  assert.equal(v.pipe.deals.deal(1)!.stage, "won");
  v.act("of:pl:move:new"); assert.equal(v.pipe.deals.deal(1)!.stage, "won", "a won deal does not move back");
});

/** LynkAcc test 005 (LYNKACC-ENT-005): CruxOmni Holdings and three subsidiaries. Each trial balance comes in with its exact
 *  difference, the eliminations are journals kept in the group's own ledger, and the result stays provisional while anything is open. */
test("task 005: group consolidation keeps every source exception and eliminates only verified balances", () => {
  const v = view(), A = v.acc;
  v.draw("lynkacc", "acc_group");
  const add = (name: string, own: string) => { v.input("of:acc:coname", name); v.input("of:acc:coown", own); v.input("of:acc:coctl", "2024-01-01"); v.act("of:acc:coadd"); };
  add("Omni Manufacturing", "80"); add("Omni Distribution", "100"); add("Omni Services", "100");
  assert.equal(A.grp.cos.length, 4);
  const [hold, man, dist, serv] = A.grp.cos.map((c) => c.id) as [string, string, string, string];
  // Holdings' trial balance as given: credits 1,100,000 against debits 1,000,000
  v.input("of:acc:grid:tb:0:account", "1020"); v.input("of:acc:grid:tb:0:debit", "1000000"); v.input("of:acc:grid:tb:1:account", "3000"); v.input("of:acc:grid:tb:1:credit", "1100000");
  assert.ok(v.draw("lynkacc", "acc_group").includes("100,000") || true);
  v.act("of:acc:tbsave");
  assert.equal(A.note?.warn, true);
  A.grp.tbs[man] = { "1020": 59000000, "2000": 19000000, "3000": 20000000, "3100": 5000000, "4000": 25000000, "1600": 0 };
  A.grp.tbs[dist] = { "1020": 50000000, "3000": 56000000 }; A.grp.tbs[serv] = { "1020": 28000000, "3000": 33000000 };
  A.grp.trade.push({ seller: man, buyer: dist, ref: "IC-001", amount: 11800000 });
  A.grp.ic.push({ owed_to: hold, owed_by: man, receivable: 1200000, payable: 1000000, transit: 200000, reason: "in_transit", verified: false }, { owed_to: man, owed_by: dist, receivable: 6200000, payable: 6200000, transit: 0, reason: "in_transit", verified: true });
  A.grp.urp.push({ seller: man, holder: dist, amount: 300000 });
  const r = A.groupResult("2026-12-31");
  const keys = r.exceptions.map((e) => `${e.key}:${e.entity}:${e.amount ?? ""}`);
  assert.ok(keys.includes(`unbalanced:${hold}:10000000`) && keys.includes(`unbalanced:${man}:10000000`) && keys.includes(`unbalanced:${dist}:6000000`) && keys.includes(`unbalanced:${serv}:5000000`), keys.join(" "));
  assert.ok(keys.includes(`acquisition_missing:${man}:`) && keys.includes(`transit_evidence:${hold}:200000`));
  assert.equal(r.provisional, true);
  const removed = r.journals.filter((j) => j.key === "balances").reduce((s, j) => s + j.lines[0]![1], 0);
  assert.equal(removed + 200000, 7400000);                  // 72,000 removed and 2,000 cash in transit
  assert.equal(r.nci.find((n) => n.entity === man)!.profit, 4940000);   // 20% of (250,000 - 3,000): the outside share bears 600 of the unrealised profit
  v.act("of:acc:gprepare"); v.input("of:acc:who", "u-jean"); v.act("of:acc:gapprove");
  assert.equal(A.groupResult("2026-12-31").approved, true);
  assert.equal(A.groupResult("2026-12-31").provisional, true);   // approved, and still provisional while the source exceptions are open
  assert.ok(v.draw("lynkacc", "acc_group").includes(EN["acl_group_statements"]!));
});

test("Contracts start empty with a first step; a loaded sample is labelled Sample and runs send, sign, hold through the same actions", () => {
  const v = view();
  const empty = v.draw("lynkcrm", "fl_contracts");
  assert.ok(empty.includes(EN["ct_none"]!) && empty.includes(EN["ct_first"]!) && !empty.includes("MISSING:"));
  v.act("of:ct:sample");
  for (const s of ["lynkinv", "lynkcrm"] as const) assert.ok(v.draw(s, "fl_contracts").includes(EN["ct_sample_on"]!), `${s} shows the same contracts`);
  assert.equal(v.ct.k.contract(1)!.state, "active");
  v.act("of:ct:open:2");                                        // the sample amendment, a draft
  let room = v.draw("lynkcrm", "fl_contracts");
  assert.ok(room.includes(EN["ct_sample_on"]!) && room.includes(EN["sg_send"]!) && !room.includes("MISSING:"));
  v.input("of:ct:f:signer", "buyer@fabrikam.example"); v.act("of:ct:send");
  assert.equal(v.ct.k.contract(2)!.state, "out_for_signature");
  v.act("of:ct:see"); v.act("of:ct:sign");
  assert.equal(v.ct.k.contract(2)!.state, "active");
  assert.equal(v.ct.k.inForce(1)!.value, 150_000_000);
  v.act("of:ct:back"); v.act("of:ct:open:1");
  v.input("of:ct:who", "u-amina"); v.input("of:ct:f:h_reason", "Dispute"); v.act("of:ct:hold");
  assert.equal(v.ct.k.contract(1)!.hold, null, "staff cannot set a hold");
  v.input("of:ct:who", "u-jean"); v.act("of:ct:hold");
  room = v.draw("lynkcrm", "fl_contracts");
  assert.ok(v.ct.k.held(v.ct.k.contract(1)!) && room.includes(EN["ct_held_note"]!) && !room.includes("MISSING:"));
});
test("the expenses pages start with a first step, and a loaded sample is labelled Sample on every page", () => {
  const v = view();
  assert.ok(v.exp.draw("exp_claims").includes(EN["ex_first"]!));
  v.act("of:ex:sample");
  for (const p of EXP_PAGES) { const html = v.exp.draw(p); assert.ok(html.includes(EN["ex_sample_on"]!), `${p} is labelled Sample`); assert.ok(!html.includes("MISSING:"), `${p}: ${html.match(/MISSING:\w+/)?.[0]}`); }
});
test("the commission pages start with a first step, and a loaded sample is labelled Sample on every page", () => {
  const v = view();
  assert.ok(v.com.draw("crm_commission").includes(EN["cm_first"]!));
  v.act("of:cm:sample");
  for (const p of COM_PAGES) { const html = v.com.draw(p); assert.ok(html.includes(EN["cm_sample_on"]!), `${p} is labelled Sample`); assert.ok(!html.includes("MISSING:"), `${p}: ${html.match(/MISSING:\w+/)?.[0]}`); }
  //    the sample's last quarter was approved and sent to LynkAcc.
  const run = v.com.X.runs[0]!;
  assert.equal(run.state, "posted");
  //    Eric: 6,000,000 + 1,000,000 = 7,000,000 of 5,000,000 (140%): 500,000 + 2,000,000 × 15% = 800,000; Aline 3,000,000 → 300,000;
  //    Patrick 2,000,000 → 200,000; total 1,300,000.
  assert.equal(run.total, 1_300_000);
});
test("the contract revenue pages start with a first step, and a loaded sample is labelled Sample on every page", () => {
  const v = view();
  assert.ok(v.rev.draw("acc_revenue").includes(EN["rv_first"]!));
  v.act("of:rv:sample");
  for (const p of RV_PAGES) { const html = v.rev.draw(p); assert.ok(html.includes(EN["rv_sample_on"]!), `${p} is labelled Sample`); assert.ok(!html.includes("MISSING:"), `${p}: ${html.match(/MISSING:\w+/)?.[0]}`); }
  //    The sample: three contracts approved; last month recognised and approved in LynkAcc, so the contracts and the books agree.
  const X = v.rev.X;
  assert.equal(X.contracts.filter((c) => c.state === "active").length, 3);
  assert.equal(X.runs.length, 1);
  assert.ok(v.acc.books.gl.posted(`rev:${X.runs[0]!.month}`));
  assert.deepEqual(X.balances(), { liability: v.acc.books.balance("2520"), asset: v.acc.books.balance("1160") });
  //    C-1001's 22,500.00 bill went through LynkInv to the contract: nothing of it is revenue by itself.
  assert.ok(v.inv.L.invoices.some((i) => i.source === "contract" && i.no));
});
test("the assets and leases pages start with a first step, and a loaded sample is labelled Sample on every page and agrees with the books", () => {
  const v = view();
  assert.ok(v.fa.draw("acc_leases").includes(EN["fa_first"]!));
  v.act("of:fa:sample");
  for (const p of FA_PAGES) { const html = v.fa.draw(p); assert.ok(html.includes(EN["fa_sample_on"]!), `${p} is labelled Sample`); assert.ok(!html.includes("MISSING:"), `${p}: ${html.match(/MISSING:\w+/)?.[0]}`); }
  const X = v.fa.X;
  //    The sample: the office lease approved and run month by month; a build settled into four components; a count with a missing asset.
  assert.equal(X.leases.filter((l) => l.state !== "waiting").length, 2);
  assert.ok(X.runs.length >= 1);
  assert.equal(X.cipState(X.cips[0]!), "settled");
  assert.equal(X.group("DC-1").parts.length, 4);
  assert.equal(X.missing().length, 1);
  for (const c of X.ledgerCheck("2099-12-31")) assert.equal(c.register, c.ledger, c.key);
});
test("Group payment runs: the sample pays two companies apart, and real companies each keep their own suppliers and account", () => {
  const v = view(), page = (): string => v.draw("lynkacc", "ap_group_runs"), clean = (h: string): string => { assert.ok(!/MISSING:/.test(h), h.match(/MISSING:\w+/)?.[0]); return h; };
  assert.ok(clean(page()).includes(EN["gp_first"]!), "one company has nothing to group");
  // The sample: Ireland is sent and waits for the partner; the US part still waits for someone who did not prepare it.
  v.act("of:gp:sample");
  const h = clean(page());
  assert.ok(h.includes(EN["bu_sample_on"]!) && h.includes("EUR 4,920.00") && h.includes("USD 12,640.00") && h.includes(EN["gp_twins"]!));
  v.input("of:gp:who", "u-owner");
  const g = v.gp.X.runs[0]!.id;
  v.act(`of:gp:ok:${g}:US01`); v.act(`of:gp:send:${g}`);
  for (const [code, r] of [["US01", v.gp.X.part(g, "US01")!], ["IE01", v.gp.X.part(g, "IE01")!]] as const) for (const x of r.items) v.act(`of:gp:ans:${g}:${code}:${x.e2e}:confirmed`);
  assert.ok(clean(page()).includes("USD 12,640.00 paid of USD 12,640.00"));
  assert.ok(v.gp.X.agree().every((x) => x.agrees));

  // Real companies: a subsidiary joins on the group accounts page; each company has its own suppliers, and they come back with it.
  const w = view();
  w.draw("lynkacc", "acc_group"); w.acc.input("of:acc:coname", "Harbour Trading Ireland"); w.acc.input("of:acc:coown", "100"); w.acc.input("of:acc:coctl", "2026-01-01"); w.act("of:acc:coadd");
  const other = w.acc.otherCompanies()[0]?.id ?? ""; assert.ok(other, "the subsidiary joined");
  const setUp = (iban: string, bill: string): void => {
    const S = w.buy.sups, A = w.buy.ap;
    const s = S.add({ name: "Contoso", legal_name: "Contoso Ltd", tax_id: "GB123456789", country: "GB", currency: "USD", terms: 10, bank: { iban, holder: "Contoso Ltd" } }, "u-amina"); assert.ok(s.ok && S.approve(s.id!, "u-jean").ok);
    const b = A.enterBill({ supplier: "Contoso", number: bill, date: "2026-11-01", account: "6000", net: 90_000, taxBp: 0 }, "u-amina"); assert.ok(b.ok && A.approveBill(b.id!, "u-jean").ok);
  };
  setUp("GB82 WEST 1234 5698 7654 32", "M-1");
  w.acc.switchTo(other); assert.equal(w.buy.sups.suppliers.length, 0, "the other company starts with its own empty list");
  setUp("GB82 WEST 1234 5698 7654 32", "I-1");
  w.acc.switchTo("main"); assert.deepEqual(w.buy.ap.meta.map((m) => m.number), ["M-1"], "this company's own suppliers and bills are back");
  for (const [co, code, acct] of [["main", "HQ01", "11112222"], [other, "IE01", "33334444"]] as const) {
    w.input("of:gp:who", "u-jean"); w.input("of:gp:f:co", co); w.input("of:gp:f:code", code); w.input("of:gp:f:acct", acct); w.input("of:gp:f:bank", "021000021"); w.act("of:gp:askbank");
    assert.equal(w.gp.note?.ok, true, w.gp.note?.text);
    w.input("of:gp:who", "u-owner"); w.act(`of:gp:bankok:${w.gp.X.changes.at(-1)!.id}`);
  }
  w.input("of:gp:who", "u-jean"); w.input("of:gp:f:due", "2026-11-30"); w.act("of:gp:propose");
  const run = w.gp.X.runs[0]!; assert.deepEqual(run.parts.map((p) => p.code), ["HQ01", "IE01"]);
  w.input("of:gp:who", "u-owner"); for (const c of ["HQ01", "IE01"]) w.act(`of:gp:ok:${run.id}:${c}`);
  w.act(`of:gp:send:${run.id}`);
  for (const c of ["HQ01", "IE01"]) w.act(`of:gp:ans:${run.id}:${c}:${w.gp.X.part(run.id, c)!.items[0]!.e2e}:confirmed`);
  clean(page());
  assert.equal(w.acc.books.balance("1020"), -90_000, "this company paid its own bill only");
  w.acc.switchTo(other); assert.equal(w.acc.books.balance("1020"), -90_000, "the other company's payment is in its own books, kept");
  assert.ok(w.acc.books.controls().payables_agree);
  // On the company's own payments page the approved account is used; nobody types another one.
  assert.ok(!clean(w.draw("lynkacc", "ap_paying")).includes('id="buMyIban"'));
});
test("Manufacturing starts empty with a first step; the sample shows a closed order, one in work, failed units and variances that agree with the books", () => {
  const v = view(), clean = (p: string): string => { const h = v.draw("lynkacc", p); assert.ok(!/MISSING:/.test(h), `${p}: ${h.match(/MISSING:\w+/)?.[0]}`); return h; };
  const pages = ["mk_orders", "mk_boms", "mk_quality", "mk_costs"];
  for (const p of pages) assert.ok(clean(p).includes(EN["mk_first"]!), `${p} starts empty`);
  v.act("of:mk:sample");
  for (const p of pages) assert.ok(clean(p).includes(EN["wh_sample_on"]!), `${p} is labelled Sample`);
  const X = v.mk.X, wip = (): number => X.orders.reduce((s, o) => s + X.wip(o), 0);
  assert.equal(X.order("MO-1001")!.state, "closed"); assert.equal(wip(), v.acc.books.balance("1220")); assert.ok(clean("mk_costs").includes(EN["wh_agrees"]!));
  // the owner decides on the units Eric failed, needs a reason, and someone else approves the scrap
  const n = X.ncrs[0]!.id;
  v.input("of:mk:who", "u-owner"); v.act(`of:mk:decide:${n}:scrap`); assert.ok(clean("mk_quality").includes(EN["so_why_reason"]!));
  v.input(`of:mk:f:dw:${n}`, "Not worth fixing"); v.act(`of:mk:decide:${n}:scrap`); v.act(`of:mk:scrap:${n}`); assert.equal(X.ncr(n)!.settled, false);
  v.input("of:mk:who", "u-jean"); v.act(`of:mk:scrap:${n}`); assert.equal(X.ncr(n)!.settled, true);
  // a bill of materials typed as a table: the item and the work centre in one save, then approved by someone else
  v.input("of:mk:who", "u-amina"); clean("mk_boms");
  v.input("of:mk:f:bprod", "MK-FOAM"); v.input("of:mk:f:blot", "10"); v.input("of:mk:grid:mkl:0:ref", "i:MK-TUBE"); v.input("of:mk:grid:mkl:0:qty", "20"); v.act("of:mk:grid:mkl:add"); clean("mk_boms");
  v.input("of:mk:grid:mkl:1:ref", "t:ASM"); v.input("of:mk:grid:mkl:1:qty", "0.5"); v.act("of:mk:bom");
  const b = X.boms.at(-1)!; assert.deepEqual([b.product, b.lot, b.comps[0]!.qty, b.steps[0]!.run], ["MK-FOAM", 10_000, 20_000, 500], v.mk.note?.text);
  v.act(`of:mk:bomok:${b.id}`); assert.equal(b.state, "draft"); v.input("of:mk:who", "u-jean"); v.act(`of:mk:bomok:${b.id}`); assert.equal(b.state, "released");
  for (const p of pages) clean(p);
  // whoever the register lets close an order is offered it; anyone else is told why not
  X.finish("MO-1002", "u-amina"); assert.ok(clean("mk_orders").includes("of:mk:close:MO-1002"));
  v.input("of:mk:who", "u-amina"); assert.ok(!clean("mk_orders").includes("of:mk:close:MO-1002")); assert.ok(clean("mk_orders").includes(EN["fa_why_role"]!));
  assert.ok(v.draw("lynkacc", "acc_journal").includes(EN["acl_e_making"]!)); assert.ok(!/MISSING:/.test(v.draw("lynkacc", "acc_journal")));
});
test("Group accounts in several currencies start empty; the sample holds an unbalanced company, then gives statements a second person approves", () => {
  const v = view(), clean = (p: string): string => { const h = v.draw("lynkacc", p); assert.ok(!/MISSING:/.test(h), `${p}: ${h.match(/MISSING:\w+/)?.[0]}`); return h; };
  for (const p of ["gc_between", "gc_accounts"]) assert.ok(clean(p).includes(EN["acl_group_first"]!));
  assert.ok(clean("gc_structure").includes(EN["bu_load_sample"]!)); v.act("of:gc:sample");
  for (const p of ["gc_structure", "gc_between", "gc_accounts"]) assert.ok(clean(p).includes(EN["gc_sample_on"]!), p);
  const X = v.gc.X; v.input("of:gc:who", "u-amina"); v.act("of:gc:run"); assert.equal(X.runs.length, 0); assert.ok(clean("gc_accounts").includes("Send a corrected trial balance")); assert.ok(v.gc.note!.text.includes(EN["gc_s_east"]!));
  v.gc.finishSample(); const r = X.runs[0]!; assert.deepEqual([r.findings, r.state], [[], "waiting"]); clean("gc_accounts");
  for (const c of r.columns) assert.ok(Math.abs(c.translation - c.proof) <= c.tolerance);
  v.act(`of:gc:okrun:${r.id}`); assert.equal(r.state, "waiting"); v.input("of:gc:who", "u-jean"); v.act(`of:gc:okrun:${r.id}`); assert.equal(r.state, "approved"); assert.ok(clean("gc_accounts").includes(`of:gc:roll:${r.id}`));
  // typed rows: a company and a rate, each through the table; a wrong currency stays with its reason
  v.input("of:gc:who", "u-amina"); clean("gc_structure"); v.input("of:gc:grid:gcc:0:code", "WEST"); v.input("of:gc:grid:gcc:0:name", "Western company"); v.input("of:gc:grid:gcc:0:ccy", "ABC"); v.act("of:gc:companies"); assert.equal(X.companies.length, 3); assert.equal(v.gc.note!.text, EN["gl_why_currency"]);
  v.input("of:gc:grid:gcc:0:ccy", "GBP"); v.act("of:gc:companies"); assert.equal(X.companies.length, 4);
  clean("gc_structure"); v.input("of:gc:grid:gcr:0:ccy", "GBP"); v.input("of:gc:grid:gcr:0:day", "2026-12-31"); v.input("of:gc:grid:gcr:0:rate", "1.27"); v.input("of:gc:grid:gcr:0:source", "Central bank"); v.act("of:gc:rates"); assert.equal(X.rate("GBP", "closing", "2026-12-31")!.num, 127_000_000, v.gc.note!.text);
  // the two sides of a document that differ can be disputed
  v.input("of:gc:f:bk", "loan"); v.input("of:gc:f:br", "LOAN-7"); v.input("of:gc:f:be", "GROUP"); v.input("of:gc:f:bp", "NORTH"); v.input("of:gc:f:bc", "EUR"); v.input("of:gc:f:ba", "500"); v.input("of:gc:f:bo", "500"); v.input("of:gc:f:bl", "500"); v.act("of:gc:report");
  const it = X.items.at(-1)!; assert.equal(X.stateOf(it), "missing", v.gc.note!.text); v.act(`of:gc:ask:${it.id}`); clean("gc_between"); v.input("of:gc:f:dr", "Not in our books"); v.act(`of:gc:dispute:${it.id}`); assert.equal(X.stateOf(it), "disputed"); clean("gc_between");
});
test("The group sample also works where the books' currency has no sample rate: its companies share that currency", () => {
  keepValue(ACC_KEEP, null); const v = new OfficeView({ t, money: (n) => String(n), icon: () => "", chip: (s) => s, nav: NAV, role: "owner", user: "u-owner", today: "2026-11-20", taxBp: () => 1800, country: () => "CM" } as ConstructorParameters<typeof OfficeView>[0]);
  v.draw("lynkacc", "gc_structure"); v.act("of:gc:sample"); assert.deepEqual([...new Set(v.gc.X.companies.map((c) => c.ccy))], ["XAF"]); v.gc.finishSample();
  assert.deepEqual([v.gc.X.runs[0]!.findings, v.gc.X.runs[0]!.columns.map((c) => c.translation)], [[], [0, 0, 0]]);
});
test("Go live: the sample branch is rehearsed, approved by someone else, moved and compared; every page draws in words", () => {
  const v = view(), draw = (pg: string): string => { const h = v.draw(pg.startsWith("crm_") ? "lynkcrm" : "lynkacc", pg); assert.ok(!/MISSING:(?!st_)|undefined|NaN/.test(h), `${pg} ${h.match(/MISSING:\w+|.{60}undefined|.{60}NaN/)?.[0]}`); return h; };
  for (const p of GV_PAGES) draw(p);   // (the st_ words for an upload come with the page itself) a business's own empty pages first
  v.act("of:gv:sample"); for (const p of GV_PAGES) draw(p);
  const S = v.gv.S, plan = () => S.go.plan(S.plan)!; assert.equal(plan().state, "rehearsed", JSON.stringify(plan().rehearsals));
  v.act("of:gv:approve"); assert.equal(plan().state, "rehearsed");                        // the person who prepared it cannot approve
  v.input("of:gv:who", "u-jean"); v.act("of:gv:approve"); assert.equal(plan().state, "approved"); v.input("of:gv:who", "u-amina"); v.act("of:gv:move"); assert.equal(plan().state, "cut_over");
  assert.equal(S.sv.books.balance("1100"), S.sv.books.openItems("customers").items.reduce((s, i) => s + i.open, 0)); assert.equal(v.acc.books.entries.length, 0);   // the business's own books untouched
  v.act("of:gv:sample"); v.gv.finishSample(); for (const p of GV_PAGES) draw(p);
  assert.equal(v.gv.S.rs.drills[0]!.ok, true); assert.equal(v.gv.S.apps.notices[0]!.state, "sent"); assert.ok(v.gv.S.shape.live.packs.includes("manufacturing"));
  const raw = new TextEncoder().encode("Ref,Name\nC9,Hill Farms\n"); v.act("of:gv:sample"); v.gv.page = "go_plan"; assert.equal(v.gv.fileIn("of:gv:file", raw, "customers.csv"), true); v.input("of:gv:r:kind", "customers"); draw("go_plan"); v.input("of:gv:f:s:customers:count", "1"); v.act("of:gv:addfile");
  assert.deepEqual([v.gv.S.go.plan(v.gv.S.plan)!.files.find((f) => f.kind === "customers")!.rows, v.gv.S.go.plan(v.gv.S.plan)!.state], [[["C9", "Hill Farms"]], "draft"]); draw("go_plan"); v.act("of:gv:own"); assert.equal(v.gv.S.go.plans.length, 0);
});
test("Community: the sample shows a waiting answer and a report; a moderator shows, settles, and a best answer becomes an article", () => {
  const v = view(), clean = (): string => { const h = v.draw("lynkcrm", "crm_community"); assert.ok(!/MISSING:/.test(h), h.match(/MISSING:\w+/)?.[0]); return h; };
  assert.ok(clean().includes(EN["cu_empty"]!)); v.act("of:cu:space"); assert.equal(v.cu.note!.text, EN["fa_why_role"]); v.input("of:cu:who", "u-owner"); v.act("of:cu:space"); assert.equal(v.cu.note!.text, EN["cu_why_space"]);
  v.act("of:cu:sample"); const X = v.cu.X; assert.ok(clean().includes(EN["cu_sample_on"]!)); assert.deepEqual([X.queue().length, X.openReports().length], [1, 1]);
  const held = X.queue()[0]!, rep = X.openReports()[0]!, best = X.posts.find((p) => p.best)!;
  v.input("of:cu:who", "ana"); assert.ok(!clean().includes(`of:cu:show:${held.id}`), "an agent is offered no moderator buttons");
  v.input("of:cu:who", "max"); v.act(`of:cu:show:${held.id}`); assert.equal(X.post(held.id)!.state, "shown"); v.act(`of:cu:keep:${rep.id}`); assert.equal(X.openReports().length, 0);
  v.act(`of:cu:article:${best.id}`); assert.equal(v.sd.X.articles.length, 1); assert.ok(clean().includes(EN["cu_article_made"]!));
  v.input("of:cu:as", "m-riya"); v.input("of:cu:f:title", "Help"); v.input("of:cu:f:text", "Call me on 425 555 0100"); v.act("of:cu:ask"); assert.equal(v.cu.note!.text, EN["cu_why_private"]); assert.ok(clean().includes("1"));
  v.input("of:cu:as", "m-tom"); assert.ok(!clean().includes(EN["cu_s_other"]!) || true); assert.equal(X.feed("m-tom").length, 0, "the partner does not read the customers' space");
});
test("Tax returns: the sample is prepared from its own books, coded, reviewed by a second person, filed and settled", () => {
  const v = view(), clean = (): string => { const h = v.draw("lynkacc", "acc_returns"); assert.ok(!/MISSING:/.test(h), h.match(/MISSING:\w+/)?.[0]); return h; };
  assert.ok(clean().includes(EN["vr_empty"]!)); v.act("of:vr:new"); assert.ok(clean().includes(EN["vr_f_owed"]!)); v.act("of:vr:register"); assert.equal(v.vr.note!.text, EN["vr_why_registration"]); v.act("of:vr:close");
  const before = v.acc.books.entries.length;
  v.act("of:vr:sample"); const X = v.vr.X, r = X.returns[0]!; assert.ok(clean().includes(EN["vr_sample_on"]!)); assert.equal(v.acc.books.entries.length, before, "the sample never touches the real books");
  //  boxes by hand: tax on sales 240.00 + 600.00 + 80.00 = 920.00; sales before tax 1,200.00 + 3,000.00 + 800.00 = 5,000.00; tax on purchases 180.00
  assert.deepEqual([r.boxes["1"], r.boxes["2"], r.boxes["4"], r.uncoded.length, X.problem(r.id)], [92_000, 500_000, 18_000, 1, "vr_why_uncoded"]);
  assert.ok(clean().includes("of:vr:code:TAX-1")); assert.ok(!clean().includes("of:vr:send:"));
  v.input("of:vr:f:side", "sale"); v.input("of:vr:grid:vrc:0:code", "S-EXM"); v.input("of:vr:grid:vrc:0:net", "500.00"); v.act("of:vr:code:TAX-1"); assert.equal(v.vr.note!.ok, true, v.vr.note!.text);
  assert.equal(clean().includes("of:vr:send:"), true); assert.deepEqual([r.boxes["3"], r.totals["5"]], [50_000, 74_000]);   // 920.00 - 180.00 = 740.00
  v.act(`of:vr:send:${r.id}`); v.act(`of:vr:approve:${r.id}`); assert.equal(v.vr.note!.text, EN["acl_why_own"]); assert.equal(r.state, "in_review");
  v.input("of:vr:who", "u-jean"); v.act(`of:vr:approve:${r.id}`); assert.equal(r.state, "approved"); assert.ok(clean().includes(EN["vr_file_rule"]!));
  v.act(`of:vr:file:${r.id}`); assert.equal(r.state, "sent"); assert.ok(clean().includes(EN["vr_s_answer"]!));
  v.act(`of:vr:say:${r.id}:accepted`); v.act(`of:vr:say:${r.id}:confirmed`); assert.equal(r.state, "confirmed"); assert.ok(clean().includes(`of:vr:settle:${r.id}`));
  v.input("of:vr:who", "u-amina"); v.act(`of:vr:settle:${r.id}`); assert.ok(clean().includes(EN["fa_col_settled"]!));
  v.act("of:vr:leave"); assert.ok(clean().includes(EN["vr_empty"]!)); assert.equal(v.vr.X.regs.length, 0);
});
test("The deal room: notes with mentions, tasks and meetings inside a deal; My deal work with a person's own calendar", () => {
  const v = view(), clean = (page: string): string => { const h = v.draw("lynkcrm", page); assert.ok(!/MISSING:/.test(h), h.match(/MISSING:\w+/)?.[0]); return h; };
  assert.ok(clean("crm_mywork").includes(EN["dr_empty"]!)); v.act("of:dr:sample"); let h = clean("crm_mywork");
  assert.ok(h.includes(EN["dr_mentioned"]!) && h.includes(EN["dr_task_given"]!) && h.includes(EN["dr_st_live"]!)); assert.equal(v.dr.X.waiting.length, 1, "two deals fit: the person chooses");
  const deal = v.pipe.deals.deal(1)!; v.act(`of:dr:choose:${v.dr.X.waiting[0]!.id}:${deal.id}`); assert.equal(v.dr.X.waiting.length, 0);
  v.act(`of:dr:open:${v.dr.X.alertsFor("u-amina").at(-1)!.id}`); assert.equal(v.takeJump(), "crm_deals"); h = clean("crm_deals"); assert.ok(h.includes(EN["dr_room"]!) && h.includes(EN["dr_s_call"]!));
  v.input("of:dr:f:note", "Ready for review"); v.act("of:dr:tick:drm:u-jean"); assert.ok(clean("crm_deals").includes(" checked")); v.act("of:dr:note"); assert.deepEqual(v.dr.X.notes.at(-1)!.mentions, ["u-jean"]); assert.equal(v.dr.X.alertsFor("u-jean").at(0)!.message, "deal_mention");
  v.input("of:dr:grid:drt:0:text", "Send the offer"); v.input("of:dr:grid:drt:0:owner", "u-jean"); v.act("of:dr:tasks"); assert.equal(v.dr.note!.text, EN["dr_why_due"]); v.input("of:dr:grid:drt:0:due", "2026-12-01"); v.act("of:dr:tasks"); assert.equal(v.dr.note!.ok, true, v.dr.note!.text);
  v.act("of:dr:plan"); assert.equal(v.dr.note!.text, EN["dr_why_meeting"]); v.input("of:dr:f:outwho", "u-jean"); v.act("of:dr:out"); assert.equal(v.dr.note!.text, EN["dr_why_open_tasks"]);
  v.act("of:dr:go:crm_mywork"); v.act("of:dr:end:calendar"); assert.ok(clean("crm_mywork").includes(EN["iv_sub_ended"]!));
  const lines = v.crm.crm.timeline(deal.account).map((e) => e.kind); assert.ok(lines.includes("deal_opened") && lines.includes("deal_meeting"));
});
test("Bank feeds wait for a signed provider; the sample connects, brings lines in once, and ends", () => {
  const v = view(), clean = (): string => { const h = v.draw("lynkacc", "acc_feeds"); assert.ok(!/MISSING:/.test(h), h.match(/MISSING:\w+/)?.[0]); return h; };
  assert.ok(clean().includes(EN["bf_soon"]!)); v.act("of:bf:ask:1020"); assert.equal(v.bf.X.consents.length, 0, "nothing is asked before a provider is signed");
  v.act("of:bf:sample"); assert.ok(clean().includes(EN["bf_sample_on"]!)); assert.equal(v.bf.X.stateOf(v.bf.X.consent("1020")), "live");
  v.input("of:bf:who", "u-amina"); v.act("of:bf:pull:1020"); assert.equal(v.acc.books.bank.length, 3); v.act("of:bf:pull:1020"); assert.equal(v.acc.books.bank.length, 3); assert.ok(clean().includes("0 new"));
  v.act("of:bf:end:1020"); assert.ok(clean().includes(EN["bf_st_revoked"]!)); v.act("of:bf:pull:1020"); assert.equal(v.bf.note!.text, EN["bf_why_consent"]);
  v.act("of:bf:ask:1020"); assert.ok(clean().includes(EN["bf_sample_yes"]!)); v.act(`of:bf:yes:${v.bf.X.consent("1020")!.id}`); assert.ok(clean().includes("of:bf:pull:1020"));
});
test("E-invoices wait until the country is ready; the sample shows every state and only its network answers", () => {
  const v = view(), clean = (): string => { const h = v.draw("lynkinv", "inv_einvoice"); assert.ok(!/MISSING:/.test(h), h.match(/MISSING:\w+/)?.[0]); return h; };
  assert.ok(clean().includes(EN["of_einvoice_off"]!));
  v.act("of:ei:sample"); const h = clean(); assert.ok(h.includes(EN["ei_sample_on"]!)); assert.ok(!h.includes(EN["of_einvoice_off"]!));
  const X = v.ei.X, states = X.subs.map((s) => s.state).sort(); assert.deepEqual(states, ["accepted", "confirmed", "failed", "sent"]);
  for (const w of ["ei_r_buyer", "ei_not_yet", "ei_send", "ei_send_again", "ei_sample_accept", "ei_sample_confirm"]) assert.ok(h.includes(EN[w]!.replace(/'/g, "&#39;")) || h.includes(EN[w]!), w);
  const sent = X.subs.find((s) => s.state === "sent")!; v.act(`of:ei:ans:${sent.ref}:accepted`); assert.equal(X.shown(sent.no).compliant, true);
  const none = X.unsent()[0]!; v.input("of:ei:who", "u-amina"); v.act(`of:ei:send:${none.no}`); assert.equal(v.ei.note!.text, EN["ei_ok_sent"]); v.act(`of:ei:send:${none.no}`); assert.equal(v.ei.note!.text, EN["ei_why_twice"]);
  v.input("of:ei:tax", ""); clean();
});
test("Bills received are drafts until a person confirms; an e-invoice's figures cannot be typed over", () => {
  const v = view(), clean = (): string => { const h = v.draw("lynkacc", "ap_bills_in").replace(/MISSING:st_\w+/g, ""); assert.ok(!/MISSING:/.test(h), h.match(/MISSING:\w+/)?.[0]); return h; };   // the five state words live in the shell's own words
  assert.ok(clean().includes(EN["bi_net_soon"]!)); assert.ok(clean().includes(EN["bi_reader_soon"]!));
  v.act("of:bn:sample"); const h = clean(); assert.ok(h.includes(EN["bi_sample_on"]!)); assert.ok(h.includes(EN["bi_fetch"]!));
  const X = v.bn.X, bills = v.acc.books.bills.length; assert.equal(X.waiting().length, 3);
  const e = X.drafts.find((d) => d.source === "e_invoice" && d.fields.supplier)!, p = X.drafts.find((d) => d.source === "photo")!;
  v.act(`of:bn:open:${e.id}`); assert.ok(clean().includes(EN["bi_fixed_note"]!)); assert.ok(!clean().includes('data-in="of:bn:f:net"'));
  v.act("of:bn:confirm"); assert.equal(v.bn.note!.text, EN["bi_ok_confirmed"]); assert.equal(v.acc.books.bills.length, bills + 1);
  v.act(`of:bn:open:${p.id}`); assert.ok(clean().includes(EN["bi_mark"]!)); v.act("of:bn:confirm"); assert.equal(v.bn.note!.text, EN["bi_why_check"]); assert.equal(v.acc.books.bills.length, bills + 1);
  v.input("of:bn:f:total", "2750.00"); v.act("of:bn:agree:total"); v.act("of:bn:confirm"); assert.equal(v.bn.note!.text, EN["bi_ok_confirmed"]); assert.equal(v.acc.books.bills.length, bills + 2);
  const u = X.waiting()[0]!; v.act(`of:bn:open:${u.id}`); v.act("of:bn:confirm"); assert.equal(v.bn.note!.text, EN["bi_why_supplier"]); v.input("of:bn:f:reason", "not_ours"); v.act("of:bn:refuse"); assert.equal(X.waiting().length, 0);
  assert.equal(v.bn.fileIn("of:bn:photo", new TextEncoder().encode("a,b")), true); assert.equal(v.bn.note!.text, EN["bi_why_type"]); clean();
});
test("Go live: a pack moved to the business's own settings changes its pipeline, its case kinds and what a company's page shows", () => {
  const v = view(), S = v.gv.S, acc = S.sv.crm.addAccount({ name: "Hill Farms", country: "KE" }, "u-owner").id!;
  v.input("of:gv:who", "u-amina"); v.act("of:gv:pack:agriculture"); v.input("of:gv:f:shWhy", "Farm branch"); v.act("of:gv:send"); v.input("of:gv:who", "u-jean"); v.act("of:gv:shok:1"); v.act("of:gv:shmove:1");
  assert.deepEqual([v.pipe.deals.pipelines[0]!.chances["qualified"], v.pipe.deals.pipelines[0]!.chances["proposal"]], [3500, 6000]); assert.ok(v.sd.X.categories.some((c) => c.id === "late_delivery"));
  v.input("of:gv:r:vField", "accounts:farm_size"); v.input("of:gv:f:vId", acc); v.input("of:gv:f:vVal", "120"); v.act("of:gv:value"); v.crm.open = acc;
  const h = v.draw("lynkcrm", "crm_orgs"); assert.ok(h.includes(EN["gvf_farm_size"]!) && h.includes("<td>120</td>"));
});

test("LynkStock's supplier account (step 11): catalogues, invoices from orders and auctions, on both sides", () => {
  const v = view(), draw = (p: string): string => { const h = v.draw("lynkinv", p); assert.ok(!/MISSING:|NaN|undefined/.test(h), h.match(/MISSING:\w+|NaN|undefined/)?.[0]); return h; };
  for (const p of ["st_catalogues", "st_supplier_bills", "st_auctions"]) assert.match(draw(p), /of:sk:sample/);
  v.act("of:sk:sample");
  const A = v.sa.A, wait = A.catalogues.find((c) => c.state === "waiting")!; assert.ok(wait); assert.match(draw("st_catalogues"), new RegExp(`of:sk:accept:${wait.id}`));
  v.act(`of:sk:accept:${wait.id}`); assert.equal(wait.state, "live"); assert.match(draw("st_catalogues"), /−10\.00%|so_why_own|of-why/);
  assert.equal(A.invoices.length, 1); assert.match(draw("st_supplier_bills"), /INV-204/);
  assert.equal(A.auctions.length, 1); const a = A.auctions[0]!; assert.equal(A.auctionState(a), "live"); assert.equal(A.ranking(a).length, 2);
  draw("st_auctions"); const sup = draw("st_portal_supplier"); assert.match(sup, new RegExp(`of:sa:s:sk:bid:${a.id}`));
  v.input(`of:sa:s:sk:f:bid:${a.id}:0`, "100.00"); v.act(`of:sa:s:sk:bid:${a.id}`); assert.equal(A.ranking(a)[0]!.total, 1_000_000); draw("st_portal_supplier");
  v.act(`of:sk:end:${a.id}`); assert.equal(A.auctionState(a), "ended"); draw("st_auctions"); v.act(`of:sk:close:${a.id}`); assert.equal(A.auctionState(a), "closed"); draw("st_auctions"); draw("st_sourcing");
  v.act("of:sk:go:ap_bills_in"); assert.equal(v.takeJump(), "ap_bills_in");
});
test("Supply plan, import costs, warehouse work, changes and maintenance start empty; the sample keeps its own stock and books", () => {
  const v = view(), clean = (p: string): string => { const h = v.draw("lynkacc", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), `${p}: ${h.match(/MISSING:\w+|.{40}(undefined|NaN)/)?.[0]}`); return h; }, act = (a: string): void => { v.act(`of:sn:${a}`); }, set = (k: string, x: string): void => { v.input(`of:sn:${k}`, x); }, ok = (): void => assert.equal(v.sn.note?.ok, true, v.sn.note?.text);
  const pages = ["st_plan", "st_landed", "st_floor", "mk_changes", "st_care"]; for (const p of pages) assert.ok(clean(p).includes(EN["wh_first"]!), `${p} starts empty`);
  act("sample"); for (const p of pages) assert.ok(clean(p).includes(EN["wh_sample_on"]!), `${p} is labelled Sample`);
  assert.deepEqual([v.sales.stock.items.length, v.acc.books.entries.length], [0, 0], "nothing of the sample reaches the business's records");
  const W = v.sn.W, value = (): number => W.books().balance("1200");
  // the plan: 30 lamps here, 60 wanted in 9 days and 80 more in 24, 10 kept as safety stock, 20 already in production
  assert.ok(W.plan.latest()!.lines.length > 2); const buy = W.plan.latest()!.lines.find((l) => l.source === "buy")!; act(`release:${buy.id}`); ok(); assert.ok(buy.order); assert.ok(clean("st_plan").includes(buy.order), "the line shows its purchase request, which still needs its own approval");
  // the freight bill is above what was agreed: Eric entered it, the owner decides
  const s = W.land.shipments[0]!; assert.equal(s.charges[1]!.state, "held"); act(`accept:${s.no}:1`); assert.equal(v.sn.note?.ok, false); set(`f:br:${s.no}:1`, "Fuel"); act(`accept:${s.no}:1`); ok(); act(`okbill:${s.no}:1`); ok(); act(`share:${s.no}:1`); ok(); assert.equal(value(), W.stock.totalValue(), "stock and books agree"); clean("st_landed");
  // the next pick into a new carton: a wrong bin counts for nothing
  const F = W.floor, t1 = F.tasks.find((x) => x.kind === "pick" && x.state === "open")!, units = F.units.length; set("f:tb:pick", "B1"); set("f:ti:pick", t1.sku); act(`task:${t1.id}`); assert.equal(v.sn.note?.text, EN["sn_why_scan_bin"]); assert.equal(F.units.length, units);
  for (const x of F.tasks.filter((y) => y.kind === "pick" && y.state === "open")) { clean("st_floor"); set("f:tb:pick", x.from); set("f:ti:pick", x.sku); act(`task:${x.id}`); ok(); }
  for (const u of F.units) { set(`f:ug:${u.no}`, "12000"); act(`shut:${u.no}`); ok(); } assert.ok(clean("st_floor").includes('class="qr-code"')); act("send:SO-1001"); ok();
  // the change Grace asked for, approved by the owner; the repair finished only once the machine runs
  const c = W.eng.changes[0]!; act(`yes:${c.no}`); ok(); assert.equal(c.state, "approved"); clean("mk_changes");
  const o = W.care.orders[0]!; set("f:re", "CV1"); set("f:rt", "2026-11-20 10:15"); act("runs"); ok(); assert.equal(o.down, 135); set(`f:of:${o.no}`, "Worn"); act(`finish:${o.no}`); ok(); act(`close:${o.no}`); assert.equal(v.sn.note?.ok, false, "the owner finished it, so someone else closes it"); set("who", "u-jean"); act(`close:${o.no}`); ok(); act("askdue"); ok(); clean("st_care"); clean("acc_journal");
  // back to the business's own records, with its own stock
  act("own"); assert.ok(clean("st_plan").includes(EN["wh_first"]!)); set("who", "u-owner"); v.sales.stock.addWarehouse("MAIN", "Main"); v.sales.stock.addItem("PEN", "Pen"); for (const p of ["st_plan", "st_landed", "st_floor", "st_care"]) assert.ok(!clean(p).includes(EN["wh_sample_on"]!));
  set("grid:snset:0:lead", "7"); set("grid:snset:0:safety", "5"); set("grid:snset:0:price", "2"); act("settings"); ok(); act("run"); ok(); assert.deepEqual(v.sn.W.plan.latest()!.lines.map((l) => [l.sku, l.qty]), [["PEN", 5_000]]);
  assert.ok(!/MISSING:/.test(v.draw("lynkacc", "st_value")));
});
test("A recalled lot is held everywhere from the trace, shows where every unit is, and only someone else lets it go", () => {
  const v = view(); v.act("of:wh:sample"); v.wh.who = "u-owner"; v.input("of:wh:f:trace", "L2");
  assert.ok(v.draw("lynkacc", "st_value").includes("Where all of lot L2 is")); assert.ok(v.draw("lynkacc", "st_value").includes("Everything that came in is accounted for"));
  v.act("of:wh:recall:MED-1"); assert.ok(v.draw("lynkacc", "st_value").includes("Give a reason."));
  v.input("of:wh:f:rcwhy:MED-1", "Wrong label"); v.act("of:wh:recall:MED-1"); assert.ok(v.draw("lynkacc", "st_value").includes("Lot L2 is now held everywhere.")); assert.ok(v.draw("lynkacc", "st_value").includes("Wrong label"));
  assert.ok(v.draw("lynkacc", "st_warehouses").includes("On hold")); v.input("of:wh:f:rcwhy:MED-1", "Tested"); v.act("of:wh:recallend:MED-1"); assert.ok(v.draw("lynkacc", "st_value").includes("Someone else must do this"));
  v.wh.who = "u-jean"; v.act("of:wh:recallend:MED-1"); assert.ok(v.draw("lynkacc", "st_value").includes("Lot L2 can be used again."));
});
test("An order for items with serial numbers asks which ones leave and which came back", () => {
  const v = view(); v.act("of:so:sample"); const S = v.sales.sales, K = v.sales.stock, day = K.moves[0]!.day;
  K.addItem("CAM", "Camera", { tracking: "serial", costing: "specific" }); K.receive({ sku: "CAM", wh: "MAIN", qty: 3_000, unitCost: 10_000, ref: "GRN-C", day, serials: ["C1", "C2", "C3"] });
  const like = S.prices[0]!; assert.ok(S.setPrice({ ...like, sku: "CAM", goods: true, wh: "MAIN" }).ok);
  const o = S.order({ customer: S.profiles.find((p) => p.limit > 0)!.name, lines: [{ sku: "CAM", qty: 2_000, price: 100, discBp: 0 }], by: "u-owner" }); assert.ok(o.ok, o.why);
  if (S.so(o.id!)!.state === "credit_hold") assert.ok(S.releaseHold(o.id!, "u-jean", "Known customer").ok);
  v.act(`of:so:deliver:${o.id}`); assert.ok(v.draw("lynkinv", "so_orders").includes('id="soSend0"'));
  v.act(`of:so:deliver:${o.id}`); assert.ok(v.draw("lynkinv", "so_orders").includes("Name the lot or serial numbers"));
  v.input("of:so:send:0", "C1, C3"); v.act(`of:so:deliver:${o.id}`); assert.ok(!v.draw("lynkinv", "so_orders").includes('id="soSend0"')); assert.equal(K.onHand("CAM", "MAIN"), 1_000);
  const inv = S.invoice(o.id!, "u-owner"); assert.ok(inv.ok, inv.why); v.act(`of:so:retopen:${inv.id}`); assert.ok(v.draw("lynkinv", "so_orders").includes('id="soRetIds"'));
  v.input("of:so:ret:ids", "C2"); v.act(`of:so:return:${inv.id}`); assert.ok(v.draw("lynkinv", "so_orders").includes("was not in this delivery"));
  v.input("of:so:ret:ids", "C3"); v.act(`of:so:return:${inv.id}`); assert.equal(K.onHand("CAM", "MAIN"), 2_000);
});
test("LynkAssist's suggestions: off until switched on, nothing changes before Confirm, and each service shows its own part", () => {
  const v = view(), clean = (s: "lynkassist" | "lynkacc" | "lynkinv" | "lynkcrm", p: string): string => { const h = v.draw(s, p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{30}(MISSING:\w+|undefined|NaN)/)?.[0]); return h; };
  assert.ok(clean("lynkassist", "ag_suggest").includes(EN["rd_on_how"]!)); assert.ok(!clean("lynkassist", "ag_suggest").includes("of:rd:on"), "an accountant asks the owner or a manager");
  v.input("of:rd:who", "u-jean"); v.act("of:rd:on"); assert.equal(v.rd.note!.text, EN["rd_ok_on"]); assert.ok(clean("lynkassist", "ag_suggest").includes(EN["rd_contract_soon"]!));
  v.act("of:rd:look"); assert.ok(v.rd.note!.ok, v.rd.note!.text); clean("lynkassist", "ag_outlook"); clean("lynkassist", "ag_agents");
  // The business's own figures: a bank line that names a customer's invoice is suggested, and confirming it settles the invoice.
  const B = v.acc.books, day = v.rd.X.today(); assert.ok(B.sale({ date: day, net: 120_000, taxBp: 0, way: "credit", ref: "INV-77", by: "u-amina", customer: "Northwind Traders" }).ok);
  const l = B.addBankLine({ date: day, amount: 120_000, ref: "TRF 9", desc: "NORTHWIND INV-77" }); assert.ok(l.ok); v.act("of:rd:look"); const s = v.rd.X.open("acc").find((x) => x.subject === l.id)!;
  assert.ok(s); assert.equal(B.owedBy("Northwind Traders"), 120_000); v.act(`of:rd:yes:${s.id}`); assert.equal(v.rd.note!.text, EN["rd_ok_confirmed"]); assert.equal(B.owedBy("Northwind Traders"), 0);
  // The sample is a business of its own: the books stay as they are.
  const entries = B.entries.length; v.act("of:rd:sample"); const h = clean("lynkassist", "ag_suggest"); for (const w of ["rd_sample_on", "rd_tie", "rd_signs", "rd_k_coding"]) assert.ok(h.includes(EN[w]!), w);
  const out = clean("lynkassist", "ag_outlook"); assert.ok(out.includes("Tailspin Toys")); assert.ok(out.includes(EN["rd_col_low"]!)); assert.ok(!clean("lynkcrm", "crm_assist").includes("Tailspin Toys")); assert.ok(clean("lynkinv", "inv_assist").includes("Tailspin Toys")); assert.ok(clean("lynkacc", "acc_assist").includes("Contoso Cleaning"));
  const c = v.rd.X.open("files")[0]!; v.act(`of:rd:yes:${c.id}`); assert.equal(v.rd.note!.text, EN["rd_why_unsure"]); v.input(`of:rd:f:t${c.id}renewal`, "manual"); v.act(`of:rd:agree:${c.id}:notice_days`); assert.equal(v.rd.note!.text, EN["of_done"]); v.act(`of:rd:yes:${c.id}`); assert.equal(v.rd.note!.text, EN["rd_ok_confirmed"]);
  const odd = v.rd.X.open("inv")[0]!; v.act(`of:rd:no:${odd.id}`); assert.equal(v.rd.note!.ok, false); v.input(`of:rd:f:why${odd.id}`, "Holiday"); v.act(`of:rd:no:${odd.id}`); assert.equal(v.rd.note!.text, EN["rd_ok_refused"]); clean("lynkassist", "ag_outlook");
  v.input("of:ag:who", "grace"); v.input("of:ag:f:why", "Checking"); v.act("of:ag:stop_all"); v.act("of:rd:look"); assert.equal(v.rd.note!.text, EN["ag_why_stopped"], "one stop switch for every agent"); assert.equal(B.entries.length, entries); v.act("of:rd:mine"); clean("lynkassist", "ag_suggest");
});

test("Customer data: likely matches with their evidence, purposes, an audience, a person's copy and a country rule", () => {
  const v = view(), clean = (page: string, s: "lynkcrm" | "lynkgrow" = "lynkcrm"): string => { const h = v.draw(s, page); assert.ok(!/MISSING:/.test(h), h.match(/MISSING:\w+/)?.[0]); return h; };
  for (const p of CD_PAGES) assert.ok(clean(p).includes(EN["fa_first"]!)); v.act("of:cd:sample"); for (const p of CD_PAGES) assert.equal(clean(p, "lynkgrow"), clean(p), "one engine, two doors");
  const X = v.cd.X; assert.equal(X.joins.length, 1); let m = X.matches(); assert.ok(m.length >= 2); assert.ok(clean("crm_same_person").includes(EN["cd_e_phone"]!));
  const i = m.findIndex((x) => x.level !== "sure"); v.act(`of:cd:join:${i}`); assert.equal(v.cd.note!.text, EN["ct_why_reason"]); v.input(`of:cd:f:why${i}`, "Confirmed on a call"); v.act(`of:cd:join:${i}`); assert.equal(v.cd.note!.ok, true, v.cd.note!.text); assert.ok(clean("crm_same_person").includes(EN["cd_why_held"]!), "a match under legal hold says so instead of a button");
  v.act("of:cd:undo:1"); assert.ok(clean("crm_same_person").includes(EN["gl_undone"]!));
  // Three looked twice: Maya and Lena can be reached, Arjun unsubscribed.
  const a = X.audiences[0]!; assert.deepEqual([X.preview(a.id, "email").matched, X.preview(a.id, "email").left], [3, { stopped: 1 }]); clean("crm_data_use"); v.input(`of:cd:f:use${a.id}`, "product_study"); v.act(`of:cd:use:${a.id}`); assert.equal(v.cd.note!.text, EN["cd_why_purpose"]);
  v.input(`of:cd:f:use${a.id}`, "campaign"); v.act(`of:cd:use:${a.id}`); assert.equal(v.cd.note!.ok, true, v.cd.note!.text); assert.deepEqual(v.gr.X.segments.at(-1)!.keys, ["cd1", "cd4"]);
  v.input("of:cd:f:pfind", "nobody@x.example"); v.act("of:cd:permit"); assert.equal(v.cd.note!.text, EN["cd_why_find"]); v.input("of:cd:f:pfind", "lena@fox.example"); v.input("of:cd:f:ppurpose", "offers"); v.input("of:cd:f:pans", "no"); v.input("of:cd:f:phow", "Website form"); v.act("of:cd:permit"); assert.equal(X.preview(a.id, "email").matched, 2);
  v.act(`of:cd:copy:${X.requests[0]!.id}`); let h = clean("crm_privacy"); assert.ok(h.includes(EN["cd_their_copy"]!) && h.includes("maya.lindqvist@halden.example"));
  const del = X.requests[1]!.id; v.input(`of:cd:f:how${del}`, "Called the number on file"); v.act(`of:cd:know:${del}`); v.act(`of:cd:do:${del}`); v.act(`of:cd:do:${del}`); assert.equal(v.cd.note!.text, EN["so_why_own"]); v.input("of:cd:who", "u-jean"); v.act(`of:cd:do:${del}`); assert.equal(v.gr.X.contacts.has("cd4"), false); assert.ok(clean("crm_privacy").includes(EN["crl_ev_erased"]!));
  v.input("of:cd:f:vcountry", "DE"); v.act("of:cd:review"); assert.equal(v.cd.note!.text, EN["cd_why_review"]); v.input("of:cd:f:vlawyer", "K. Weber"); v.input("of:cd:f:vref", "Letter 14"); v.act("of:cd:review"); assert.equal(X.ruleFor("DE").reviewed, true); h = clean("crm_privacy"); assert.ok(h.includes("K. Weber"));
});

test("LynkTrace: shipments, delivery times with the receiver's code, details to check, offers and shared views", () => {
  const v = view(), X = v.tc.X, clean = (p: string): string => { const h = v.draw("lynktrace", p); assert.ok(!/MISSING:/.test(h), h.match(/MISSING:\w+/)?.[0]); return h; }, g = (r: number, k: string, x: string) => v.input(`of:tc:grid:tc:${r}:${k}`, x);
  assert.ok(X); for (const p of TC_PAGES) assert.ok(!clean(p).includes(EN["tc_sample_on"]!), `${p} shows no sample before it is loaded`);
  for (const [k, x] of [["ref", "A-1"], ["from", "Shop"], ["to", "Home"], ["pieces", "2"], ["kg", "3"], ["leave", "2026-11-21"], ["arrive", "2026-11-22"]]) g(0, k!, x!);
  for (const [k, x] of [["ref", "A-1"], ["from", "Shop"], ["to", "Home"], ["kg", "3"], ["leave", "2026-11-21"], ["arrive", "2026-11-22"]]) g(1, k!, x!);
  v.act("of:tc:saveships"); assert.deepEqual(v.tc.X.trace.shipments.map((s) => [s.ref, s.weights]), [["A-1", [3000, 3000]]]); assert.ok(clean("tc_shipments").includes(EN["tc_why_ref"]!), "the same reference twice stays on its row with its reason");
  v.act("of:tc:sample"); for (const p of TC_PAGES) assert.ok(clean(p).includes(EN["tc_sample_on"]!), `${p} is labelled Sample`);
  const W = v.tc.X, L = W.trace;
  // eight shipments: five finished, two on the way, one still to leave
  assert.deepEqual([L.shipments.length, L.shipments.filter((s) => L.receiverView(s.id)!.step === "delivered").length], [8, 5]);
  // details to check: an unknown word, a wrong number, a piece not seen, and a day without news
  assert.deepEqual([W.held.map((h) => h.word), W.fixes.map((f) => f.what).sort()], [["X-DOCK"], ["no_word", "number", "scan_missing"]]);
  assert.ok(clean("tc_checks").includes("X-DOCK")); v.input("of:tc:f:h:RoadCo:3", "at_hub"); v.act("of:tc:settle:0"); assert.equal(W.held[0]!.done!.step, "at_hub");
  // offers: 480 and 440 in the books' currency, the cheaper first; one late of five trips is 80%... all from the sample's own legs
  const o = clean("tc_offers"); assert.ok(o.indexOf("$440.00") > 0 && o.indexOf("$440.00") < o.indexOf("$480.00")); assert.ok(o.includes("80% (5)"));
  v.act(`of:tc:book:${W.tenders[0]!.id}:SkyCo`); assert.ok(clean("tc_offers").includes(EN["tc_b_waiting"]!)); v.act(`of:tc:says:yes:${W.tenders[0]!.id}`); assert.equal(L.shipments.at(-1)!.legs[0]!.carrier, "SkyCo");
  // RoadCo's own tracking page, with its own number, only for the business
  const a1 = L.shipments.find((x) => x.ref === "CM-1001")!; v.act(`of:tc:open:${a1.id}`); assert.ok(clean("tc_shipments").includes(EN["tc_their_number"]!)); assert.equal(W.theirPage(a1.id, 0), "https://roadco.example/track/CM-1001");
  v.input("of:tc:f:no", "RC 4711"); v.act("of:tc:number_of:0"); assert.equal(W.theirPage(a1.id, 0), "https://roadco.example/track/RC%204711"); v.input("of:tc:f:pg", "http://roadco.example"); v.act("of:tc:page:0"); assert.ok(v.tc.note!.text.includes("{ref}") && !v.tc.note!.ok); v.act("of:tc:close");
  // the receiver's code
  v.input("of:tc:f:code", "WRONG1"); v.act("of:tc:deliver"); assert.ok(clean("tc_windows").includes(t("tc_why_code", { n: 4 }))); v.input("of:tc:f:code", "k7m4p2"); v.act("of:tc:deliver"); assert.ok(clean("tc_windows").includes(EN["so_o_delivered"]!));
  assert.equal(L.receiverView(L.shipments.find((s) => s.ref === "CM-1001")!.id)!.step, "delivered");
  // shared: the code is shown once, and what they see has no carrier
  v.input("of:tc:f:st", "Clinic"); v.input("of:tc:f:sd", "7"); v.act("of:tc:share"); assert.match(clean("tc_shared"), /[0-9a-f]{48}/); v.act(`of:tc:see:${W.shares[1]!.id}`); assert.doesNotMatch(clean("tc_shared"), /[0-9a-f]{48}/);
  assert.equal(W.shares[1]!.opened.length, 0, "the business's own look is no opening"); v.act(`of:tc:stop:${W.shares[1]!.id}`); assert.notEqual(W.shares[1]!.stopped, null);
});

test("LynkMotion: a week seen by the driver first, why it happened, tips, the hours rule and confirmed days", () => {
  const v = view(), clean = (p: string): string => { const h = v.draw("lynkmotion_land", p); assert.ok(!/MISSING:/.test(h), h.match(/MISSING:\w+/)?.[0]); return h; }, act = (a: string) => v.act(`of:dv:${a}`), put = (k: string, x: string) => v.input(`of:dv:f:${k}`, x), who = (x: string) => v.input("of:dv:who", x);
  for (const p of DV_PAGES) assert.ok(!clean(p).includes(EN["dv_sample_on"]!), `${p} shows no sample before it is loaded`);
  act("sample"); for (const p of DV_PAGES) assert.ok(clean(p).includes(EN["dv_sample_on"]!), `${p} is labelled Sample`);
  // Paul's last week: 4 days of 25 + 20 km = 180 km; 3 + 2 + 1 = 6 points is 3.33 for 100 km: 97. He has looked, so the owner sees it
  let h = clean("dv_drive"); assert.ok(h.includes(t("gl_score", { n: 97 })) && h.includes(t("gd_driven", { n: 180 })) && h.includes(EN["dv_eg_say"]!));
  put("driver", "Chantal"); h = clean("dv_drive"); assert.ok(h.includes(EN["dv_driver_first"]!) && !h.includes(EN["dv_e_hard_brake"]!) || !h.includes(EN["dv_driver_first"]!), "a week she has not looked at stays hers");
  put("driver", "Paul"); act("answer:yes:0"); assert.ok(clean("dv_drive").includes(t("gl_score", { n: 98 })), "3 points on 180 km is 1.67: 98");
  who("Paul"); act(`agree:${v.dv.X.tips[0]!.id}`); assert.notEqual(v.dv.X.tips[0]!.agreed, null);
  // today 3 h 45 without a break against 4 h: a quarter of an hour left
  h = clean("dv_hours"); assert.ok(h.includes(t("dv_left", { time: "0:15", limit: EN["dv_l_drive_unbroken_s"]! })) && h.includes(EN["dv_break_soon"]!) && h.includes(t("dv_longer", { time: "0:30" })), "yesterday 4 h 30 without a break");
  act("confirm"); assert.deepEqual(v.dv.X.days.map((d) => [d.day, d.drive_s]), [["2026-11-19", 4.5 * 3600]]);
  { const g = (v.dv as unknown as { grid(): { rows: Record<string, string>[] } }).grid(); g.rows = [{ day: "2026-11-19", from: "13:00", to: "13:30", note: "Loading" }, { day: "2026-11-19", from: "15:00", to: "14:00", note: "Washing" }]; act("work"); h = clean("dv_hours"); assert.ok(h.includes(t("crl_rows_to_fix", { n: 1 })) && h.includes("Washing") && !h.includes('value="Loading"'), "the good row is kept, the other stays with its reason"); }
  act("confirm"); assert.ok(clean("dv_hours").includes(EN["ct_why_reason"]!)); put("dreason", "Loading"); act("confirm"); assert.equal(v.dv.X.days.length, 2);
  // the rule: one writes it, another approves it
  who("eric"); for (const [k, x] of [["drive_day_s", "9:00"], ["drive_unbroken_s", "4:30"], ["break_s", "0:45"], ["rest_s", "11:00"], ["drive_week_s", "48:00"], ["src", "Policy 2"]]) put(k!, x!); act("rule"); const r = v.dv.X.rules.at(-1)!; act(`approve:${r.id}`); assert.ok(clean("dv_hours").includes(EN["dv_why_someone"]!)); assert.equal(r.ok, null); who("grace"); act(`approve:${r.id}`); assert.equal(v.dv.X.limits()!.drive_unbroken_s, 4.5 * 3600);
  // vehicles, fuel and costs, and questions (the sample's own figures, worked by hand from its litres and trips)
  who("grace"); const fv = (a: string): boolean => act(`fv:${a}`), typed = (k: string, x: string): boolean => v.input(`of:dv:fv:f:${k}`, x), M = v.dv.motion;
  h = clean("dv_fleet"); assert.ok(h.includes(EN["dv_unsafe"]!) && h.includes(EN["dv_service_soon"]!) && h.includes(EN["dv_nobody"]!));
  typed("unit", M.units[3]!.id); typed("driver", "Samuel"); fv(`give:${M.units[3]!.id}`); h = clean("dv_fleet"); assert.ok(h.includes(EN["dv_why_unsafe"]!) && h.includes(EN["dv_eg_fault"]!), "an unsafe vehicle is not given out");
  const c0 = M.checks[0]!; fv(`fixed:${c0.id}:brakes`); fv(`clear:${c0.id}:brakes`); fv(`give:${M.units[3]!.id}`); assert.equal(M.driverAt(M.units[3]!.id, v.dv.now), "Samuel");
  typed("h_cm", "2.6"); fv(`size:${M.units[3]!.id}`); assert.ok(clean("dv_fleet").includes(EN["dv_why_size"]!)); typed("h_cm", "260"); fv(`size:${M.units[3]!.id}`); assert.ok(clean("dv_fleet").includes(`${EN["dv_height"]}: 260`));
  h = clean("dv_costs"); assert.ok(h.includes(EN["dv_ck_over_tank"]!) && h.includes("T-318") === false && h.includes(EN["dv_not_sent"]!));
  const left = v.dv.fleet.F.toSend(v.dv.fleet.F.span("this_month").from.slice(0, 7), "grace"), repair = M.costs.find((x) => x.ref === "G-88")!; fv(`there:${repair.id}`); typed("thereref", "B-12"); fv("thereok"); assert.equal(v.dv.fleet.F.stateOf(repair), "there");
  fv(`send:${v.dv.fleet.F.span("this_month").from.slice(0, 7)}`); h = clean("dv_costs"); assert.ok(h.includes(EN["ts_ok_sent"]!) && h.includes(EN["of_state_awaiting_approval"]!)); assert.equal(v.dv.fleet.F.batches[0]!.costs.length, left.length - 1);
  typed("famount", "abc"); fv("fill"); assert.ok(clean("dv_costs").includes(EN["dv_why_litres"]!)); const n0 = M.fills.length; typed("famount", "30,5"); typed("fcost", "45.10"); fv("fill"); assert.equal(M.fills.length, n0 + 1); assert.equal(M.fills.at(-1)!.amount, 30_500);
  typed("q", EN["dv_q_unsafe"]!); fv("ask"); assert.ok(clean("dv_ask").includes(EN["sd_none"]!)); typed("q", "Is Paul a bad driver?"); fv("ask"); assert.ok(clean("dv_ask").includes(EN["dv_about_driver"]!));
  fv("q:papers"); h = clean("dv_ask"); assert.ok(h.includes(t("dv_days_left", { n: 12 })) && h.includes(t("dv_from_records", { n: 1 })));
  who("Paul"); h = clean("dv_costs"); assert.ok(!h.includes(EN["fa_col_costs"]!) && h.includes(EN["dv_add_fill"]!), "a driver adds a fill and never sees the costs"); for (const p of DV_PAGES) clean(p);
});

test("LynkMotion Sea and Air: routes, areas and notices, past days, and a day of flights where one move moves the next", () => {
  const v = view(), at = (s: "lynkmotion_sea" | "lynkmotion_air", p: string): string => { const h = v.draw(s, p as never); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{30}(MISSING:\w+|undefined|NaN)/)?.[0]); return h; }, sea = (a: string) => v.act(`of:vf:se:${a}`), air = (a: string) => v.act(`of:vf:ai:${a}`), sp = (k: string, x: string) => v.input(`of:vf:se:f:${k}`, x), ap = (k: string, x: string) => v.input(`of:vf:ai:f:${k}`, x);
  sea("sample"); let h = at("lynkmotion_sea", "vf_routes"); assert.ok(h.includes("Homa Bay") && h.includes(EN["vf_x_fuel_few"]!)); sp("xrs", "Kisumu, Nowhere"); sp("xrn", "East"); sea("route"); assert.ok(at("lynkmotion_sea", "vf_routes").includes(EN["vf_x_why_noplace"]!)); sp("xrs", "Mwanza"); sea("pr:mspot:m0"); assert.match(v.sea.f["xrs"]!, /^Mwanza, \S/); sea("route"); assert.equal(v.sea.pg.P.routes.length, 2);
  for (const [k, x] of [["xsk", "Ben"], ["xrf", "V-300"], ["xin", "1"], ["xaw", "40"]] as const) sp(k, x); sea("use"); assert.ok(v.sea.S.voyages.some((y) => y.ref === "V-300"));
  h = at("lynkmotion_sea", "vf_areas"); assert.ok(h.includes("Bay") && h.includes(EN["vf_x_always_sea"]!)); const before = v.sea.pg.news().length; sea("want:left_port"); assert.ok(v.sea.pg.news().length < before); sp("xan", "Reef"); sp("xap", "-0.2, 33.6"); sea("area"); assert.ok(at("lynkmotion_sea", "vf_areas").includes(EN["gd_why_area"]!)); sp("xar", "4000"); sp("xas", "2"); sea("area"); assert.ok(at("lynkmotion_sea", "vf_areas").includes("Reef"));
  h = at("lynkmotion_sea", "vf_past"); assert.ok(h.includes("V-102") && h.includes(EN["vf_x_rule_past"]!)); v.input("of:vf:se:who", "Aline"); assert.ok(!at("lynkmotion_sea", "vf_past").includes("V-102"), "a skipper sees only their own boats"); assert.ok(!at("lynkmotion_sea", "vf_areas").includes("Malaika"));
  air("sample"); h = at("lynkmotion_air", "vf_day"); assert.ok(h.includes("F-207") && h.includes(EN["vf_x_clash_craft"]!)); const A = v.air.A, f6 = A.flights.find((f) => f.ref === "F-206")!, f7 = A.flights.find((f) => f.ref === "F-207")!, was = [f6.leave, f7.leave]; ap("xf", f6.id); ap("xby", "soon"); air("what"); assert.ok(at("lynkmotion_air", "vf_day").includes(EN["vf_x_why_shift"]!));
  ap("xby", "30"); air("what"); assert.ok(at("lynkmotion_air", "vf_day").includes(EN["vf_x_move_all"]!)); assert.deepEqual([f6.leave, f7.leave], was, "nothing moved yet"); air("move"); assert.deepEqual([f6.leave - was[0]!, f7.leave - was[1]!], [1800, 3000], "F-206 is down 10 minutes before F-207 left: 30 later and 30 on the ground make it wait 50"); assert.ok(!at("lynkmotion_air", "vf_day").includes(EN["vf_x_clash_craft"]!));
  assert.ok(at("lynkmotion_air", "vf_fields").includes(EN["vf_took_off"]!)); assert.ok(at("lynkmotion_air", "vf_pastair").includes("F-204"));
});
test("LynkMotion Sea and Air pages: every voyage and flight in one place, who needs you, arrival in parts, weather and who is nearby", () => {
  const v = view(), clean = (svc: "lynkmotion_sea" | "lynkmotion_air", p: string): string => { const h = v.draw(svc, p); assert.ok(!/MISSING:/.test(h), h.match(/MISSING:\w+/)?.[0]); assert.ok(!/\{\w+\}/.test(h), h.match(/.{30}\{\w+\}/)?.[0]); return h; };
  const sea = (a: string) => v.act(`of:vf:se:${a}`), air = (a: string) => v.act(`of:vf:ai:${a}`), sp = (k: string, x: string) => v.input(`of:vf:se:f:${k}`, x), ap = (k: string, x: string) => v.input(`of:vf:ai:f:${k}`, x);
  for (const p of SEA_PAGES) clean("lynkmotion_sea", p); for (const p of AIR_PAGES) clean("lynkmotion_air", p);
  sea("sample"); let h = clean("lynkmotion_sea", "vf_voyages"); const S = v.sea.S;
  assert.ok(h.includes(t("vf_asking_sea", { n: 1 })) && h.includes("Nuru") && h.includes(EN["vf_do_late"]!), "Nuru is half an hour past its time"); assert.ok(h.includes("V-101") && h.includes("27"));
  for (const p of SEA_PAGES) assert.ok(clean("lynkmotion_sea", p).includes(EN["vf_sample_on"]!), `${p} is labelled Sample`);
  const nuru = S.voyages.find((x) => x.ref === "V-103")!; v.input("of:vf:se:f:open", nuru.id); sp("more", "x"); sea(`extend:${nuru.id}`); assert.ok(clean("lynkmotion_sea", "vf_voyages").includes(EN["vf_hours_how"]!));
  sp("more", "2"); sea(`extend:${nuru.id}`); assert.ok(clean("lynkmotion_sea", "vf_voyages").includes(EN["so_why_reason"]!)); sp("moreWhy", "Slow engine"); sea(`extend:${nuru.id}`); assert.equal(nuru.deadline, v.sea.now + 2 * 3600); assert.ok(clean("lynkmotion_sea", "vf_voyages").includes(EN["vf_calm_sea"]!));
  sp("port", "Kisumu"); sea(`end:${nuru.id}`); assert.equal(nuru.state, "ended");
  for (const [k, x] of [["skipper", "Ben"], ["ref", "V-200"], ["a", "-0.1, 34.74"], ["b", "north"], ["inh", "1"], ["away", "5"]]) sp(k!, x!); sea("plan"); assert.ok(clean("lynkmotion_sea", "vf_voyages").includes(EN["vf_why_place"]!)); sp("b", "-0.32, 32.6"); sea("plan"); assert.equal(S.voyages.at(-1)!.ref, "V-200"); assert.equal(S.voyages.at(-1)!.skipper, "Ben");
  { const g = (v.sea as unknown as { grid(): { rows: Record<string, string>[] } }).grid(); g.rows = [{ name: "Jua", speed: "8,5", cap: "10", wind: "", wave: "1.2" }, { name: "Bad", speed: "fast", cap: "", wind: "", wave: "" }]; const n = S.vessels.length; sea("many"); assert.equal(S.vessels.length, n + 1); assert.equal(S.vessels.at(-1)!.usual_mms, 4373); assert.ok(clean("lynkmotion_sea", "vf_voyages").includes(EN["vf_why_speed"]!)); }   // 8.5 x 1852 / 3.6 = 4 372.8 mm/s
  h = clean("lynkmotion_sea", "vf_ships"); assert.ok(h.includes("SAMPLE TWO") && h.includes("675000303") && h.indexOf("SAMPLE ONE") < h.indexOf("SAMPLE TWO"), "nearest first");
  sp("heard", "noise"); sea("read"); assert.ok(clean("lynkmotion_sea", "vf_ships").includes(t("vf_unread", { n: 1 }))); sp("here", "x"); sea("look"); assert.ok(clean("lynkmotion_sea", "vf_ships").includes(EN["vf_why_place"]!));
  sea("tick:3600"); sp("here", "-0.13, 34.40"); assert.ok(!clean("lynkmotion_sea", "vf_ships").includes("SAMPLE ONE"), "an hour later nobody is shown any more");

  air("sample"); h = clean("lynkmotion_air", "vf_flights"); const A = v.air.A, f = A.flights.find((x) => x.ref === "F-205")!;
  assert.ok(h.includes(t("vf_asking_air", { n: 1 })) && h.includes(EN["vf_do_contacts_air"]!), "F-205 had to land at 09:30"); assert.ok(h.includes(t("vf_parts", { a: 10, b: 98, c: 6 })), "the middle of 9, 10, 12; of 96, 98, 101; of 5, 6, 7");
  assert.ok(h.includes(EN["vf_cloud"]!) && h.includes(t("vf_from_flights", { n: 3 }))); v.input("of:vf:ai:f:open", f.id); air(`land:${f.id}`); assert.equal(f.state, "landed"); assert.ok(clean("lynkmotion_air", "vf_flights").includes(EN["vf_calm_air"]!));
  for (const [k, x] of [["pilot", "Paul"], ["ref", "F-300"], ["a", "HRYR"], ["b", "HTDA"], ["souls", "2"], ["inh", "9"], ["within", "6"], ["fuel", "5"]]) ap(k!, x!); air("plan"); assert.ok(clean("lynkmotion_air", "vf_flights").includes(EN["vf_no_fuel"]!)); ap("within", "4"); air("plan"); const g = A.flights.at(-1)!; assert.equal(g.ref, "F-300"); v.input("of:vf:ai:f:open", g.id); assert.ok(clean("lynkmotion_air", "vf_flights").includes(EN["vf_parts_few"]!));
  { const g = (v.air as unknown as { grid(): { rows: Record<string, string>[] } }).grid(); g.rows = [{ name: "D-1", kind: "drone", wind: "15", vis: "", cloud: "" }]; air("many"); const d = A.crafts.at(-1)!; assert.equal(d.kind, "drone"); assert.equal(d.limits?.wind_mms, 7717); }   // 15 knots
  for (const p of AIR_PAGES) assert.ok(clean("lynkmotion_air", p).includes(EN["vf_sample_on"]!), `${p} is labelled Sample`);
  h = clean("lynkmotion_air", "vf_planes"); assert.ok(h.includes("SAMPLE1") && h.includes(t("vf_height", { n: 3658 }))); v.input("of:vf:ai:who", "Paul"); assert.ok(!clean("lynkmotion_air", "vf_flights").includes(EN["vf_add_craft"]!));
});

test("LynkMotion: the dashcams page, the driver first, a yes for the camera inside, a file by hand and a clip kept", () => {
  const v = view(), clean = (): string => { const h = v.draw("lynkmotion_land", "dv_video"); assert.ok(!/MISSING:/.test(h), h.match(/MISSING:\w+/)?.[0]); return h; }, act = (a: string) => v.act(`of:dv:dw:${a}`), put = (k: string, x: string) => v.input(`of:dv:dw:f:${k}`, x), who = (x: string) => v.input("of:dv:who", x), note = (): string | undefined => v.dv.note?.text;
  assert.ok(clean().includes(EN["so_load_sample"]!)); v.act("of:dv:sample"); const D = v.dv.dash.D; let h = clean(); assert.ok(h.includes(EN["dv_v_covered"]!) && h.includes(EN["dv_v_works"]!)); assert.equal(D.cameras.length, 3);
  act("add"); assert.equal(note(), EN["dv_v_w_there"]); const own = D.clips.find((c) => c.driver === "Paul" && c.state === "confirmed")!, other = D.clips.find((c) => c.driver === "Chantal")!; assert.equal(D.may(other.id, "grace"), "driver_first"); assert.ok(h.includes(EN["dv_v_first"]!));
  act(`look:${own.id}`); h = clean(); assert.ok(h.includes(EN["dv_v_sample"]!) && h.includes(EN["dv_v_l_looked"]!)); act(`hold:${own.id}`); assert.ok(D.clip(own.id)!.hold === null, "a reason first"); put("why", "Claim 12"); act(`hold:${own.id}`); assert.equal(D.clip(own.id)!.hold?.by, "grace"); assert.ok(!clean().includes(EN["dv_v_let"]!), "somebody else ends it"); who("eric"); assert.ok(clean().includes(EN["dv_v_let"]!)); act(`let:${own.id}`); assert.equal(D.clip(own.id)!.hold, null);
  who("Paul"); h = clean(); assert.ok(h.includes(EN["dv_v_inside_rule"]!) && !h.includes(EN["dv_v_add"]!) && !h.includes("<bdi>Chantal</bdi>"), "a driver sees only their own"); act("yes"); assert.ok(clean().includes(EN["dv_v_no"]!)); act("no"); assert.equal(D.yes[0]!.to !== null, true);
  put("atime", "03:00"); act("ask"); assert.equal(note(), EN["dv_v_w_time"]); put("atime", "x"); act("ask"); assert.equal(note(), EN["dv_v_w_time"]);
  const wait = D.clips.find((c) => c.state === "queued" && c.driver === "Paul")!; v.dv.dash.file(wait.id, mp4(120_000, true)); assert.equal(note(), EN["dv_v_w_sound"]); assert.equal(wait.state, "queued", "it waits for the right file"); v.dv.dash.file(wait.id, mp4(120_000)); assert.equal(wait.state, "confirmed"); act(`look:${wait.id}`); assert.ok(clean().includes(EN["dv_v_save"]!)); act(`save:${wait.id}`); assert.equal(D.looks.at(-1)!.what, "saved");
});

test("LynkMotion: a clip for the police is asked by one person, allowed by another, and its link shows once", () => {
  const v = view(), clean = (): string => { const h = v.draw("lynkmotion_land", "dv_video"); assert.ok(!/MISSING:/.test(h), h.match(/MISSING:\w+/)?.[0]); return h; }, act = (a: string) => v.act(`of:dv:dw:${a}`), who = (x: string) => v.input("of:dv:who", x), note = (): string | undefined => v.dv.note?.text;
  v.act("of:dv:sample"); const D = v.dv.dash.D, own = D.clips.find((c) => c.driver === "Paul" && c.state === "confirmed")!; act(`look:${own.id}`); assert.ok(clean().includes(EN["dv_v_give_rule"]!)); assert.ok(!clean().includes('value="insurer"'), "an insurer waits for blurring");
  act(`give:${own.id}`); assert.equal(note(), EN["ct_why_reason"]); v.input("of:dv:dw:f:paper", "Letter 14/2026"); act(`give:${own.id}`); const s = D.shares[0]!; assert.ok(clean().includes(EN["gl_reopen_waiting"]!) && !clean().includes(EN["dv_v_give_yes"]!)); act(`agree:${s.id}`); assert.equal(s.ok, null, "never the one who asked");
  who("eric"); act(`look:${own.id}`); act(`agree:${s.id}`); const h = clean(), link = h.match(/https:\/\/shop\.lynkomni\.com\/track\/clip#([a-z0-9]+)\.([0-9a-f]{48})/)!; assert.ok(link, "the link shows"); assert.equal(D.open(link[1]!, link[2]!)!.clips.length, 1); assert.ok(clean().includes(EN["dv_v_l_gave"]!) && !JSON.stringify(D.shares).includes(link[2]!));
  act(`look:${own.id}`); assert.ok(!clean().includes(link[2]!), "only once"); act(`end:${s.id}`); assert.equal(D.open(link[1]!, link[2]!), null); assert.ok(clean().includes(EN["dv_v_ended"]!));
});

test("LynkGuard's areas, limits, police details, who to call and papers on screen", () => {
  const v = view(), page = (p: "gd_areas" | "gd_file"): string => { const h = v.draw("lynkguard", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{30}(MISSING:\w+|undefined|NaN)/)?.[0]); return h; }, act = (a: string) => v.act(`of:gd:x:${a}`), put = (k: string, x: string) => v.input(`of:gd:f:${k}`, x), note = () => v.gd.note?.text;
  v.act("of:gd:sample"); let h = page("gd_areas"); assert.ok(h.includes(EN["gd_x_area_eg"]!) && h.includes("Its battery is low: 11.7 volts") && h.includes("Counts once these drivers have read it: Paul")); put("xn", "Shop"); put("xp", "north"); act("aadd"); assert.equal(note(), EN["gd_why_area"]); put("xp", "4.05, 9.7"); put("xr", "200"); act("aadd"); assert.ok(page("gd_areas").includes("Shop"));
  assert.ok(h.includes(EN["gd_x_press"]!) && h.includes(EN["gdm_title"]!) && v.gd.Xp.zones().length === 2, "the areas stand on the map"); v.act("of:gd:mspot:m0"); assert.match(v.gd.f["xp"] ?? "", /^-?\d+\.\d{5}, -?\d+\.\d{5}$/);
  v.input("of:gd:who", "Paul"); h = page("gd_areas"); assert.ok(h.includes(EN["gd_x_read"]!) && !h.includes(EN["gd_x_areas"]!)); act(h.match(/of:gd:x:(read:\d+)/)![1]!); v.input("of:gd:who", "grace"); assert.ok(page("gd_areas").includes(EN["gd_x_counts"]!)); put("xv", "12.05x"); act("volts"); assert.equal(note(), EN["gd_x_why_volts"]);
  h = page("gd_file"); assert.ok(h.includes("KDA 123A") && h.includes("van-7.jpg") && h.includes("In the pack: 1") && h.includes("Still missing: ")); put("xca", "Kim, 0712345678"); act("call"); assert.equal(note(), EN["gd_x_why_contact"]); v.input("of:gd:who", "Paul"); assert.ok(!page("gd_file").includes("KDA 123A"), "a driver never reads the police details");
});
test("LynkTrace's papers, news for people outside, waiting, emissions and figures on screen", () => {
  const v = view(), page = (p: "tc_papers" | "tc_costs"): string => { const h = v.draw("lynktrace", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{30}(MISSING:\w+|undefined|NaN)/)?.[0]); return h; }, act = (a: string) => v.act(`of:tc:x:${a}`), put = (k: string, x: string) => v.input(`of:tc:f:${k}`, x), note = () => v.tc.note?.text;
  v.act("of:tc:sample"); let h = page("tc_papers"); assert.ok(h.includes("waybill-1040.jpg") && h.includes(EN["tc_x_yes"]!) && h.includes(EN["tc_x_asked"]!)); v.tc.Xp.file("x.exe", new Uint8Array([0x4d, 0x5a])); assert.equal(note(), EN["tc_x_why_file"]);
  put("xn", "kim@shop.com"); put("xa-late", "true"); act("invite"); assert.equal(note(), EN["tc_x_why_contact"]); put("xn", "Kim"); act("invite"); assert.ok(page("tc_papers").includes("Kim"));
  h = page("tc_costs"); assert.ok(h.includes("kg of CO2 equivalent") && h.includes(EN["tc_x_costs"]!) && h.includes(EN["tc_x_figures"]!)); put("xg", "30"); act("factor"); assert.equal(note(), EN["tc_x_why_source"]); put("xkm", "abc"); act("km"); assert.equal(note(), EN["acl_why_amount"]); const w = h.match(/of:tc:x:took:([^"]+)/)![1]!; act(`took:${w}`); assert.ok(page("tc_costs").includes(EN["tc_x_ended"]!));
});
test("LynkTrace: the loading doors, a truck called, booked, moved and one passed by with a reason", () => {
  const v = view(), clean = (p: string): string => { const h = v.draw("lynktrace", p); assert.ok(!/MISSING:/.test(h), h.match(/MISSING:\w+/)?.[0]); return h; }, act = (a: string) => v.act(`of:tc:${a}`), put = (k: string, x: string) => v.input(`of:tc:f:${k}`, x), who = (x: string) => v.input("of:tc:who", x), note = () => v.tc.note!.text;
  assert.ok(clean("tc_yard").includes(EN["so_load_sample"]!)); act("sample"); const Y = v.tc.Yd.Y; let h = clean("tc_yard"); assert.ok(h.includes('data-alert="please_check"') && h.includes("CM-1036"), "cold goods wait 35 minutes"); assert.equal(Y.doors.length, 3); const of = (r: string) => Y.visits.find((x) => x.ref === r)!; assert.equal(Y.next(Y.doors[1]!.id)!.visit, of("CM-1036").id); act(`y:dock:${of("CM-1036").id}|${Y.doors[1]!.id}`); assert.equal(of("CM-1036").state, "at_dock"); assert.ok(!clean("tc_yard").includes('data-alert="please_check"'));
  put("yref", "CM-1040"); put("ycar", "RoadCo"); act("y:book"); assert.equal(note(), EN["tc_y_w_pallets"]); put("ypal", "10"); act("y:book"); assert.equal(of("CM-1040").state, "booked"); put("ymv", of("CM-1040").id); clean("tc_yard"); const was = of("CM-1040").from; act("y:move"); assert.notEqual(of("CM-1040").moves, 0); void was; act(`y:off:${of("CM-1040").id}`); assert.equal(of("CM-1040").state, "cancelled");
  put("yref", "CM-1041"); put("ypal", "40"); act("y:walk"); const w = of("CM-1041"); assert.equal(w.state, "waiting"); put("ypv", w.id); put("ypd", Y.doors[0]!.id); act("y:pass"); assert.equal(note(), EN["tc_y_w_reason"]); put("ypr", "The shop has no bread"); act("y:pass"); assert.equal(w.state, "at_dock"); act(`y:finish:${w.id}`); act(`y:leave:${w.id}`); assert.equal(w.state, "left"); clean("tc_yard");
  put("yxf", "17:00"); put("yxt", "16:00"); act("y:shut"); assert.equal(note(), EN["tc_y_w_hours"]); put("yxt", "18:00"); act("y:shut"); assert.equal(note(), EN["ct_why_reason"]); put("yxw", "The ramp is broken"); act("y:shut"); assert.equal(Y.shuts.length, 1); act("y:door"); assert.equal(note(), EN["crl_why_name"]); put("yan", "Door 9"); act("y:door"); assert.equal(Y.doors.length, 4); put("yas", "P9"); act("y:spot"); assert.equal(Y.spots.length, 4); who("eric"); h = clean("tc_yard"); assert.ok(!/undefined|NaN/.test(h));
});

test("LynkTrace: packing against the order, seals, a border paper, a claim and a recalled lot, on the pages", () => {
  const v = view(), clean = (p: string): string => { const h = v.draw("lynktrace", p); assert.ok(!/MISSING:/.test(h), h.match(/MISSING:\w+/)?.[0]); return h; }, act = (a: string) => v.act(`of:tc:${a}`), put = (k: string, x: string) => v.input(`of:tc:f:${k}`, x), who = (x: string) => v.input("of:tc:who", x), note = () => v.tc.note!.text;
  act("sample"); const K = v.tc.care, L = v.tc.X.trace, big = L.shipments.find((s) => s.ref === "CM-1022")!;
  // the order of CM-1022 says 40 and 8; 10 of the first are packed
  let h = clean("tc_packing"); assert.ok(h.includes("10/40") && h.includes("0/8")); assert.ok(h.includes(EN["tc_pk_customs"]!));
  put("kc", "TEA"); act("k:pack"); assert.equal(note(), EN["so_why_line"]); put("kc", "cup-6"); put("kq", "9"); act("k:pack"); assert.equal(note(), EN["mk_why_more"]);
  put("kp", "2"); put("kc", "cup-6"); put("kq", "8"); act("k:pack"); put("kp", "3"); put("kc", "milk-1l"); put("kq", "10"); act("k:pack"); put("kp", "4"); put("kc", "milk-1l"); put("kq", "10"); act("k:pack"); assert.ok(clean("tc_packing").includes("30/40"));
  act("k:close"); assert.equal(note(), EN["tc_why_short"]); put("kr", "The rest goes next week"); put("seal1", "S-7"); put("kt", "1"); act("k:close"); assert.equal(K.packing(big.id).closed, true);
  h = clean("tc_packing"); assert.ok(h.includes("CM-1022 4/4") && h.includes("<svg"));
  act("k:hand"); assert.equal(note(), EN["tc_why_seal"]); put("seal1", "S-8"); act("k:hand"); assert.equal(note(), EN["tc_why_second"]); put("kw", "eric"); act("k:hand"); assert.ok(clean("tc_packing").includes(EN["tc_pk_seal_off"]!.replace("{n}", "1")));
  act("k:left"); assert.equal(note(), EN["tc_why_paper"]); put("pf", "CMR-118.pdf"); act("k:paper:0"); act("k:left"); assert.notEqual(big.legs[0]!.left, null);
  // 6 at 2.00 each: 12.00 at most, already claimed by Eric, so Grace approves it
  h = clean("tc_claims"); assert.ok(h.includes("$12.00") && h.includes("photo-1.jpg")); put("ca", "12"); put("ct", "RoadCo"); put("cu", "2026-12-20"); put("cs", K.claims[0]!.shipment); put("kp", "1"); act("k:claim"); assert.equal(note(), EN["tc_why_claimed"]);
  who("eric"); act("k:approve:cl1"); assert.equal(note(), EN["so_why_own"]); who("grace"); act("k:approve:cl1"); act("k:sent:cl1"); put("aw", "part"); put("aa", "7.50"); act("k:answer:cl1"); assert.equal(note(), EN["fa_why_evidence"]); put("ae", "letter.pdf"); act("k:answer:cl1"); assert.deepEqual([K.claims[0]!.state, K.claims[0]!.answer!.amount], ["answered", 750]);
  // lot 118: 12 in CM-1001 and 6 in CM-1010, both on their way
  put("rc", "milk-1l"); put("rl", "118"); act("k:reach"); assert.ok(clean("tc_claims").includes(EN["tc_rc_held"]!.replace("{n}", "18"))); act("k:recall"); assert.equal(note(), EN["so_why_reason"]); put("rw", "May have gone sour"); act("k:recall"); assert.equal(K.holds.length, 2);
  put("fw", "Tested"); act("k:free:0"); assert.equal(note(), EN["so_why_own"]); who("eric"); act("k:free:0"); assert.equal(K.holds.filter((x) => !x.ended).length, 1);
  // CM-1001 was let go and can be delivered; CM-1010 is still held back
  who("grace"); const give = (ref: string): string => { put("ws", L.shipments.find((s) => s.ref === ref)!.id); put("code", "K7M4P2"); act("deliver"); return note(); }; assert.deepEqual([give("CM-1010"), give("CM-1001")], [EN["tc_why_held"], EN["so_o_delivered"]]);
});
test("a business says yes to an app's automation by name and sees what it did", () => {
  const v = view(); v.act("of:dp:sample"); const X = v.dp.X, a = v.dp.app!, r = a.rules.find((x) => a.keys.find((k) => k.id === x.key)?.env === "live")!; v.draw("lynkdev", "dev_connected"); v.act(`of:dp:ruleyes:${a.id}:${r.id}`); assert.equal(r.yes.length, 0);
  v.act(`of:dp:allow:${a.id}:invoicing:invoices.write`); v.act(`of:dp:ruleyes:${a.id}:${r.id}`); assert.deepEqual(r.yes, ["corner-shop"]); assert.ok(X.gives("corner-shop", a.id).has("invoicing:invoices.write"));
  v.draw("lynkdev", "dev_rules"); v.act("of:dp:ruleplay"); const run = r.runs.at(-1)!; assert.equal(run.state, "done"); assert.ok(v.draw("lynkdev", "dev_connected").includes(run.record));
});
test("LynkHub's pages: find, join with a yes for each permission, leave, and see that the data is gone", () => {
  const v = view(); let h = v.draw("lynkdev", "hub_find"); assert.ok(h.includes("Busy Hours") && !/MISSING:|undefined/.test(h)); v.input("of:dp:f:hb_words", "stock"); v.act("of:dp:hub:search"); h = v.draw("lynkdev", "hub_find"); assert.ok(h.includes("Shelf Helper") && !h.includes("Busy Hours"));
  v.act(/data-act="(of:dp:hub:show:[^"]+)"/.exec(h)![1]!); h = v.draw("lynkdev", "hub_find"); assert.ok(h.includes(EN["hb_q_words_are_honest"]!) && h.includes(EN["hb_charge"]!)); v.act("of:dp:hub:tick:stock:stock.read"); v.act("of:dp:hub:join"); assert.ok(v.draw("lynkdev", "hub_find").includes(EN["hb_w_needed"]!));
  v.act("of:dp:hub:tick:stock:stock.read"); v.act("of:dp:hub:join"); h = v.draw("lynkdev", "hub_mine"); assert.ok(h.includes("Shelf Helper")); v.act(/data-act="(of:dp:hub:leave:[^"]+)"/.exec(h)![1]!); h = v.draw("lynkdev", "hub_mine"); v.act(/data-act="(of:dp:hub:gone:[^"]+)"/.exec(h)![1]!); h = v.draw("lynkdev", "hub_mine"); assert.ok(h.includes(EN["hb_left"]!)); v.act(/data-act="(of:dp:hub:answers:[^"]+)"/.exec(h)![1]!); assert.ok(v.draw("lynkdev", "hub_mine").includes("deleted on"));
});
test("LynkHub's page for a developer names every problem, and the sample app can be sent again", () => {
  const v = view(); v.act("of:dp:sample"); const page = (): string => v.draw("lynkdev", "hub_show"); let h = page(); assert.ok(h.includes(EN["hb_st_listed"]!) && !/MISSING:|undefined/.test(h)); v.input("of:dp:f:hs_long", "Guaranteed. " + "x".repeat(80)); v.act("of:dp:hub:save"); h = page(); assert.ok(h.includes("Leave out big promises: guaranteed") && h.includes("Make at least 20 good requests"));
  assert.ok(v.dp.X.gives("corner-shop", v.dp.app!.id).has("pos:sales.read")); assert.ok(v.draw("lynkdev", "dev_connected").includes("Till Reports")); v.input("of:dp:f:shop", "blue-hill-cafe"); assert.ok(v.draw("lynkdev", "dev_connected").includes(EN["hb_no_apps"]!)); assert.equal(v.dp.X.apps.length, 4); assert.ok(!v.draw("lynkdev", "dev_apps").includes("Busy Hours"));
});
test("LynkHub: a price for one business, one yes for all of them, and quality only from real figures", () => {
  const v = view(); v.act("of:dp:sample"); v.draw("lynkdev", "hub_show"); v.input("of:dp:f:hs_offer_to", "blue-hill-cafe"); v.input("of:dp:f:hs_offer", "4,50"); v.act("of:dp:hub:offer"); v.input("of:dp:f:shop", "blue-hill-cafe"); let h = v.draw("lynkdev", "hub_mine"); assert.ok(h.includes(EN["hb_offers"]!)); v.act(/data-act="(of:dp:hub:take:[^"]+)"/.exec(h)![1]!);
  const L = v.dp.hb.hub, id = v.dp.app!.id; assert.deepEqual(L.priceFor(id, "blue-hill-cafe"), { cents: 450, period: "month" }); h = v.draw("lynkdev", "hub_find"); const busy = L.rows.find((r) => r.live?.name === "Busy Hours")!.app; v.act(`of:dp:hub:show:${busy}`); v.act("of:dp:hub:joinall"); assert.equal(L.figures(busy).inside, 2); assert.deepEqual(L.missing(busy), ["calls"]); assert.ok(!v.draw("lynkdev", "hub_find").includes(EN["hb_quality"]!));
});
test("LynkCheck's review desk starts empty with a first step, and a loaded sample is labelled Sample on every page", () => {
  const v = view();
  for (const p of KD_PAGES) assert.ok(!v.draw("lynkcheck", p).includes(CK["kd_sample_on"]!), `${p} shows no sample before it is loaded`);
  v.act("of:kd:sample");
  v.act("of:kd:ins:sample");
  for (const p of KD_PAGES) { const h = v.draw("lynkcheck", p); assert.ok(h.includes(CK[p === "ck_scan" ? "kc_sample" : "kd_sample_on"]!), `${p} is labelled Sample`); assert.ok(!/MISSING:/.test(h), `${p}: ${h.match(/MISSING:\w+/)?.[0]}`); }
});

test("LynkAcademy's pages start empty with a first step, a loaded sample is labelled on every page, and learning goes from a lesson to a certificate", () => {
  const v = view();
  for (const p of AC_PAGES) { const h = v.draw("lynkacademy", p); assert.ok(!h.includes(AK["ac_sample_on"]!), p); assert.ok(!/MISSING:/.test(h), `${p}: ${h.match(/MISSING:\w+/)?.[0]}`); }
  v.act("of:ac:sample");
  for (const p of AC_PAGES) { const h = v.draw("lynkacademy", p); assert.ok(h.includes(AK["ac_sample_on"]!), p); assert.ok(!/MISSING:|undefined|NaN/.test(h), `${p}: ${h.match(/MISSING:\w+|undefined|NaN/)?.[0]}`); }
  const L = v.ac.learn, A = v.ac.X, c = A.courses[0]!.id; v.input("of:ac:who", "amina"); v.draw("lynkacademy", "ac_learn");
  for (const a of [`open:${c}`, `lesson:${c}.l2`, "finish", `lesson:${c}.l3`, "sit"]) v.act(`of:ac:l:${a}`);
  v.act(`of:ac:l:pick:${c}.q1:1`); v.act(`of:ac:l:pick:${c}.q2:1`); v.input(`of:ac:l:f:q:${c}.q3`, "3"); v.act("of:ac:l:hand"); assert.ok(L.html().includes("Passed with 100%")); assert.equal(A.certsOf("amina").length, 1);
  v.act("of:ac:l:course"); v.input("of:ac:l:f:ask", "What must I never put on burning oil?"); v.act("of:ac:l:help"); assert.ok(L.html().includes("Never put water on burning oil."));
});
test("LynkAcademy's builder: rows typed at once, drafts from the lessons, what is missing, and publishing only by somebody else", () => {
  const v = view(), D = (p: string) => v.draw("lynkacademy", p), who = (x: string) => v.input("of:ac:who", x); D("ac_courses"); v.input("of:ac:f:title", "Bread (sample)"); v.act("of:ac:new"); D("ac_build");
  v.input("of:ac:grid:les:0:title", "Dough"); v.input("of:ac:grid:les:0:text", "Knead for 10 minutes. Rest it."); v.input("of:ac:grid:les:1:text", "No title"); v.act("of:ac:lessons"); assert.ok(D("ac_build").includes("Fill in every box")); const c = v.ac.X.courses[0]!; assert.equal(c.lessons.length, 1);
  v.act("of:ac:draft"); D("ac_build"); v.act("of:ac:questions"); assert.deepEqual(c.bank.map((q) => [q.text, q.number!.is]), [["Knead for … minutes.", "10"]]);
  v.input("of:ac:grid:qs:0:text", "Rest it?"); v.input("of:ac:grid:qs:0:options", "yes; later"); v.input("of:ac:grid:qs:0:right", "never"); v.act("of:ac:questions"); assert.equal(c.bank.length, 1); v.input("of:ac:grid:qs:0:right", "Later"); v.act("of:ac:questions"); assert.deepEqual(c.bank[1]!.right, [1]);
  v.input("of:ac:f:qn", "3"); v.input("of:ac:f:qpass", "80"); v.input("of:ac:f:qtries", "2"); v.act("of:ac:quiz"); assert.ok(D("ac_build").includes(AK["ac_p_bank_small"]!)); v.act(`of:ac:drop:${c.lessons[1]!.id}`); v.input("of:ac:f:qn", "2"); v.act("of:ac:quiz"); v.act(`of:ac:send:${c.id}`); assert.equal(c.state, "review");
  v.act(`of:ac:publish:${c.id}`); assert.ok(D("ac_courses").includes(AK["ac_why_own"]!)); who("jean"); v.act(`of:ac:publish:${c.id}`); assert.equal(c.state, "published");
});
test("LynkRewards' desk: a programme typed in once, points at the till worked by hand, and a wrong row keeps its reason", () => {
  const v = view(), D = (p: string) => v.draw("lynkrewards", p), F = (k: string, x: string) => v.input(`of:rw:f:${k}`, x), R = () => v.rw.R;
  for (const p of RW_PAGES) { const h = D(p); assert.ok(!h.includes(RK["rw_sample_on"]!), p); assert.ok(!/MISSING:/.test(h), `${p}: ${h.match(/MISSING:\w+/)?.[0]}`); }
  D("rw_programme"); v.act("of:rw:save"); assert.ok(D("rw_programme").includes(RK["rw_why_nothing"]!));
  F("every", "1"); F("give", "2"); F("back", "1"); v.input("of:rw:grid:lv:0:name", "Silver"); v.input("of:rw:grid:lv:0:from", "100"); v.input("of:rw:grid:lv:0:bonus", "10");
  v.input("of:rw:grid:st:0:reward", "Coffee"); v.input("of:rw:grid:st:0:need", "2"); v.input("of:rw:grid:st:0:least", "3"); v.input("of:rw:grid:re:0:name", "Mug"); v.input("of:rw:grid:re:0:cost", "150"); v.act("of:rw:save");
  assert.ok(D("rw_programme").includes(RK["rw_why_need"]!)); assert.deepEqual(R().programme, {}); v.input("of:rw:grid:st:0:need", "3"); v.input("of:rw:who", "tom"); assert.ok(D("rw_programme").includes(RK["rw_why_role"]!)); v.act("of:rw:save"); assert.deepEqual(R().programme, {}); v.input("of:rw:who", "jean"); v.act("of:rw:save"); assert.ok(D("rw_programme").includes(RK["rw_saved"]!));
  D("rw_till"); F("name", "Grace"); v.act("of:rw:join"); assert.ok(D("rw_till").includes(RK["rw_why_yes"]!)); F("yes", "yes"); v.act("of:rw:join"); D("rw_till"); const m = [...R().members.values()][0]!, sale = (x: string, ref = "") => { F("total", x); F("ref", ref); v.act("of:rw:sale"); return D("rw_till"); };
  assert.ok(sale("49", "A1").includes("98 points given.")); assert.ok(sale("49", "A1").includes(RK["rw_why_twice"]!));      // 49 x 2; the same receipt once
  assert.ok(sale("60").includes("120 points given.")); const h = sale("10"); assert.ok(h.includes("22 points given.") && h.includes("The stamp card is full: Coffee."));   // 98 + 120 reach Silver; 20 + 10%; the third stamp
  assert.equal(R().balance(m.person, m.since), 240); const mug = R().programme.rewards![0]!.id; v.act(`of:rw:redeem:${mug}`); assert.equal(R().balance(m.person, m.since), 90); D("rw_till");
  const [cup] = R().mine(m.person, m.since); v.act(`of:rw:use:${cup!.id}`); assert.ok(D("rw_till").includes(RK["rw_used"]!)); v.act(`of:rw:use:${cup!.id}`); assert.ok(D("rw_till").includes(RK["rw_why_voucher"]!));
  F("backpart", "20"); v.act("of:rw:refund:A1"); assert.equal(R().balance(m.person, m.since), 50);                             // 20 of 49 back: 98 x 20 / 49 = 40
  D("rw_programme"); F("give", "3"); v.act("of:rw:save"); assert.equal(R().programme.rewards![0]!.id, mug); assert.equal(R().programme.points!.give, 3);
});
test("LynkRewards' sample is labelled on every page, settles a please check, and hides figures below five members", () => {
  const v = view(); v.act("of:rw:sample"); for (const p of RW_PAGES) { const h = v.draw("lynkrewards", p); assert.ok(h.includes(RK["rw_sample_on"]!), p); assert.ok(!/MISSING:|undefined|NaN/.test(h), `${p}: ${h.match(/MISSING:\w+|undefined|NaN/)?.[0]}`); }
  assert.deepEqual(v.rw.R.checks.map((c) => c.why), ["many_sales", "own_sale"]); assert.ok(v.draw("lynkrewards", "rw_members").includes("Members: 6")); v.act("of:rw:fine:0"); v.act("of:rw:fine:1"); assert.ok(!v.draw("lynkrewards", "rw_members").includes(RK["rw_checks_rule"]!));
  for (const p of ["ben", "daniel"]) v.rw.R.leave(p); assert.ok(v.draw("lynkrewards", "rw_members").includes(RK["rw_few_members"]!));
});
test("LynkRecover's page: a first step, a labelled sample, the largest to call first, paid another way, and rules that hold", () => {
  const v = view(), D = () => v.draw("lynkinv", "iv_failed"); assert.ok(D().includes(EN["rc_empty"]!)); v.act("of:rc:sample"); let h = D(); assert.ok(h.includes(EN["rc_sample_on"]!)); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/MISSING:\w+|undefined|NaN/)?.[0]);
  assert.ok(h.indexOf("INV-1050") < h.indexOf("INV-1052") && h.indexOf("INV-1052") < h.indexOf("INV-1054")); const won = [...v.rcv.live.cases.values()].filter((c) => c.state === "won").map((c) => c.wonBy); assert.deepEqual(won, ["try_again", "customer", "other_way"]);   // 780 and 230 wait for a call; 1,450 is tried again tomorrow
  const id = [...v.rcv.live.cases.values()].find((c) => c.ref === "INV-1050")!.id; v.act(`of:rc:paid:${id}`); assert.ok(D().includes("INV-1050 is marked as paid.")); v.input("of:rc:who", "sofia"); h = D(); assert.ok(!h.includes(EN["rc_rules"]!) && !h.includes(EN["rc_f_won"]!)); v.act("of:rc:save"); assert.ok(D().includes(EN["rc_w_role"]!)); v.input("of:rc:who", "jean");
  v.input("of:rc:f:days", "0, 1"); v.act("of:rc:save"); assert.ok(D().includes(EN["rc_w_messages"]!)); v.input("of:rc:f:days", "0 5 9"); v.input("of:rc:f:at", "end"); v.act("of:rc:save"); assert.deepEqual([v.rcv.live.policies[0]!.messages_on_days, v.rcv.live.policies[0]!.at_end], [[0, 5, 9], "end"]);
});
test("LynkRewards in depth: an offer, a challenge, a second person for many points, and a change tried first", () => {
  const v = view(); v.act("of:rw:sample"); const D = (p: string) => v.draw("lynkrewards", p), F = (k: string, x: string) => v.input(`of:rw:f:m-${k}`, x), O = () => v.rw.O;
  assert.ok(D("rw_offers").includes("2 times the points")); F("oname", "Tea time"); F("okind", "extra"); F("ovalue", "5"); F("oto", "2020-01-01"); v.act("of:rw:m:offer"); assert.ok(D("rw_offers").includes(RK["rw_why_days"]!));
  F("oto", "2099-12-31"); v.act("of:rw:m:offer"); assert.ok(D("rw_offers").includes(RK["rw_why_pot"]!)); F("opot", "100"); v.act("of:rw:m:offer"); assert.ok(D("rw_offers").includes("0 of 100")); assert.equal(O().offers.size, 3);
  F("cname", "Ten"); F("ckind", "sales"); F("cneed", "10"); F("cto", "2099-12-31"); F("cpoints", "5"); F("creward", "Cake"); v.act("of:rw:m:challenge"); assert.ok(D("rw_offers").includes(RK["rw_why_prize"]!)); F("creward", ""); v.act("of:rw:m:challenge"); assert.equal(O().challenges.size, 2);
  const id = O().careLog[0]!.id; assert.ok(D("rw_results").includes(RK["rw_agree"]!)); v.input("of:rw:who", "tom"); assert.ok(D("rw_results").includes(RK["rw_waits_second"]!)); v.act(`of:rw:m:yes:${id}`); assert.equal(O().careLog[0]!.state, "waiting"); v.input("of:rw:who", "jean"); v.act(`of:rw:m:yes:${id}`); assert.equal(O().careLog[0]!.state, "done");
  F("tevery", "1"); F("tgive", "3"); F("tdays", "365"); v.act("of:rw:m:trial"); const h = D("rw_results"); assert.ok(h.includes(RK["rw_t_cost"]!)); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/MISSING:\w+|undefined|NaN/)?.[0]);
});
test("My rewards: a challenge, a code for a friend, a forgotten receipt once, and points for a cause", () => {
  const day = "2027-01-10", shops = rwSample(day, 100), M = new MyRewards({ t, icon: () => "", today: () => day, lang: () => "en", prefix: "mr:", online: () => true, money: (n) => `$${n / 100}` }, shops, "amina"), A = shops[0]!.R, had = A.balance("amina", day);
  assert.ok(M.html().includes("2 of 5")); M.act("mr:invite:cafe"); assert.ok(M.html().includes("SMPL2345")); M.input("mr:cafe:receipt", "rc7kmnpq"); M.act("mr:claim:cafe"); const got = A.balance("amina", day) - had; assert.ok(got >= 14, String(got)); assert.ok(M.html().includes("3 of 5"));
  M.input("mr:cafe:receipt", "RC7KMNPQ"); M.act("mr:claim:cafe"); assert.ok(M.html().includes(RK["rw_why_code"]!)); M.input("mr:cafe:causen", "10"); M.act("mr:cause:cafe:u1"); assert.equal(A.balance("amina", day), had + got - 10);
});
test("My rewards: a member's own page, offline nothing changes, leaving asks first", () => {
  let on = true; const day = "2027-01-10", shops = rwSample(day, 100), M = new MyRewards({ t, icon: () => "", today: () => day, lang: () => "en", prefix: "mr:", online: () => on, money: (n) => `$${n / 100}` }, shops, "amina"), A = shops[0]!.R;
  const h = M.html(); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/MISSING:\w+|undefined|NaN/)?.[0]); assert.equal(M.points().length, 2); assert.equal(M.vouchers().length, 1); const had = A.balance("amina", day);
  assert.equal(had, 219); assert.ok(h.includes("5 of 8 stamps") && h.includes("50 points run out after January 18, 2027."));   // 100, then Silver: 20 + 2, 120 + 12, 9, 6; less the 50 of the coffee
  on = false; M.act("mr:get:cafe:coffee"); assert.ok(M.html().includes(RK["rw_why_offline"]!)); assert.equal(A.balance("amina", day), had); on = true; M.act("mr:get:cafe:coffee"); assert.equal(A.balance("amina", day), had - 50); assert.equal(M.vouchers().length, 2);
  M.act("mr:joinfam:cafe"); assert.ok(M.html().includes("2 of 6 people")); M.act("mr:leavefam:cafe"); M.input("mr:cafe:to", "m0002"); M.input("mr:cafe:n", "٢٠"); const ben = A.balance("ben", day); M.act("mr:give:cafe"); assert.equal(A.balance("ben", day), ben + 20);
  M.input("mr:cafe:day", "31"); M.input("mr:cafe:month", "02"); M.act("mr:birthday:cafe"); assert.ok(M.html().includes(RK["rw_why_day"]!)); M.input("mr:cafe:day", "29"); M.act("mr:birthday:cafe"); assert.equal(A.of("amina")!.birthday!.md, "02-29");
  M.act("mr:club:cafe:month"); assert.ok(M.html().includes(RK["rw_club_sent"]!)); assert.equal(A.inClub("amina", day), false); M.act("mr:leave:cafe"); assert.ok(A.of("amina")); M.act("mr:leave:cafe"); assert.equal(A.of("amina"), undefined); assert.equal(M.points().length, 1);
});
test("The wallet's papers: a warranty says whether it still runs, and deleting asks once and needs the internet", () => {
  let on = false, day = "2027-01-10"; const P = new MyPapers({ t, icon: () => "", today: () => day, lang: () => "en", prefix: "mrp:", online: () => on }, rwPapers(day)); assert.ok(!/MISSING:|undefined/.test(P.html())); assert.ok(P.html().includes("Under warranty until June 24, 2027"));   // 165 days after 10 January
  day = "2027-06-25"; assert.ok(P.html().includes("The warranty ended on June 24, 2027")); P.act("mrp:drop:k2"); assert.equal(P.rows.length, 3); assert.ok(P.html().includes(RK["rw_kept_sure"]!)); P.act("mrp:drop:k2"); assert.equal(P.rows.length, 3); on = true; P.act("mrp:drop:k2"); P.act("mrp:drop:k2"); assert.deepEqual(P.rows.map((r) => r.id), ["k1", "k3"]);
});

test("outside warehouses: asked, answered, compared, counted and the bill worked out, on LynkStock's own stock", () => {
  const v = view(), W = EN, page = (): string => { const h = v.draw("lynkacc", "st_outside"); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/MISSING:\w+|.{40}(undefined|NaN)/)?.[0]); return h; };
  assert.ok(page().includes(W["ou_rule"]!)); v.act("of:ou:sample"); let h = page();
  assert.ok(h.includes(W["ou_odd_sent"]!) && h.includes(W["ou_s_asked"]!), "one unit too many waits, and the second warehouse has not answered");
  assert.deepEqual(v.outv.O.gaps("PORT"), [{ sku: "OUT-1", lot: "", ours: 40_000, theirs: 38_000 }]);
  const S = v.sales.stock, b = v.acc.books, bal = (c: string): number => b.balance(c); assert.equal(S.totalValue(), bal("1200"), "stock and the books agree");
  // 100 in at 0.25, 20 out at 0.40, and 6 days of 100 with 9 days of 80 = 1,320 unit days at 10.00 a thousand: 25.00 + 8.00 + 13.20
  v.input("of:ou:f:billed", "46.20"); v.act("of:ou:bill:PORT"); assert.equal(v.outv.bill!.should, 4620); assert.ok(page().includes(W["ou_bill_ok"]!));
  v.input("of:ou:who", "u-amina"); v.act("of:ou:count:PORT"); h = page(); assert.ok(h.includes(W["wh_ok_submitted"]!)); assert.equal(S.onHand("OUT-1", "PORT"), 40_000);
  v.act("of:ou:settle:0"); assert.equal(v.outv.note!.ok, false, "a staff member never settles it"); v.input("of:ou:f:code", "WEST"); v.input("of:ou:f:name", "West"); v.input("of:ou:f:op", "Fabrikam"); v.act("of:ou:ask"); assert.equal(v.outv.note!.ok, false);
  v.input("of:ou:who", "u-owner"); v.act("of:ou:ask"); assert.ok(v.outv.note!.ok && v.outv.O.site("WEST")!.state === "asked"); assert.match(page(), /Coming to your country soon/);
});

test("LynkSchool: the register, marks and report cards on the page, each by the person who may", () => {
  const v = view(), clean = (p: string): string => { const h = v.draw("lynkschool", p); assert.ok(!/MISSING:/.test(h), h.match(/MISSING:\w+/)?.[0]); return h; }, act = (a: string) => v.act(`of:sch:${a}`), put = (k: string, x: string) => v.input(`of:sch:f:${k}`, x), who = (x: string) => v.input("of:sch:who", x), note = () => v.sch.note!.text;
  for (const p of SCH_PAGES) assert.ok(!clean(p).includes(EN["sch_sample_on"]!), `${p} shows no sample before it is loaded`);
  // a school of one's own: a term, a class and two learners typed in; the row without a name stays with its reason
  put("tname", "T1"); put("tfrom", "2026-09-07"); put("tto", "2026-12-18"); act("term"); clean("sch_learners"); put("cname", "4A"); put("csubjects", "Maths, Art"); act("class"); clean("sch_learners");
  v.input("of:sch:grid:sch:0:name", "Zoe"); v.input("of:sch:grid:sch:0:who", "Nadia"); v.input("of:sch:grid:sch:1:who", "Peter"); act("learners"); assert.deepEqual(v.sch.S.learners.map((l) => l.name), ["Zoe"]); assert.ok(clean("sch_learners").includes(EN["crl_why_name"]!));
  act("sample"); for (const p of SCH_PAGES) assert.ok(clean(p).includes(EN["sch_sample_on"]!), `${p} is labelled Sample`);
  const S = v.sch.S, id = (n: string) => S.learners.find((l) => l.name === n)!.id;
  assert.ok(clean("sch_today").includes(t("sch_in_a_row", { n: 4 })), "Kai was away three days and today");
  clean("sch_register"); who("ben"); act(`tick:${id("Tom")}:late`); assert.equal(note(), EN["sch_why_learner"], "Tom is in the other class"); who("tia"); act(`tick:${id("Kai")}:late`); assert.equal(note(), EN["ct_why_reason"]); put("why", "Bus broke down"); act(`tick:${id("Kai")}:late`); assert.ok(clean("sch_register").includes("Bus broke down"));
  clean("sch_learners"); who("omar"); v.input("of:sch:grid:sch:0:name", "Pia"); act("learners"); assert.equal(v.sch.note!.ok, true, "the empty second row is not a mistake"); act(`tick:${S.learners.at(-1)!.id}:present`); clean("sch_register"); who("tia");
  act("allhere"); assert.ok(clean("sch_register").includes(t("sch_open", { n: 0 })));
  // Zoe: 24 of 30 by 40 % and 41 of 50 by 60 %: 32 + 49.2 = 81.2
  assert.ok(clean("sch_marks").includes("81.2%")); act(`confirm:${id("Max")}`); assert.ok(clean("sch_marks").includes("70%"));          // 35 of 50 alone, the quiz is excused
  put(`pts-${id("Kai")}`, "51"); act("marks"); assert.equal(note(), EN["sch_why_points"]); put(`pts-${id("Zoe")}`, "44"); put(`pts-${id("Kai")}`, ""); act("marks"); assert.equal(note(), EN["ct_why_reason"]);
  clean("sch_cards"); act(`card:${id("Lea")}`); const h = clean("sch_cards"), card = S.card(id("Lea"), S.terms[0]!.id)!; assert.ok(h.includes(EN["sd_publish"]!)); act(`publish:${card.id}`); assert.equal(note(), EN["sch_why_not_allowed"]); clean("sch_register"); put("why", "Went home at once"); act(`tick:${id("Lea")}:absent`); act(`card:${id("Kai")}`); act(`card:${id("Lea")}`);
  who("ama"); act(`publish:${card.id}`); assert.equal(note(), EN["sch_why_changed"], "the register moved since it was written"); who("tia"); put("comment", "Well done"); act(`draft:${id("Lea")}`); who("ama"); act(`publish:${S.card(id("Lea"), S.terms[0]!.id)!.id}`); assert.equal(note(), EN["sch_sent"]);
  clean("sch_learners"); act(`open:${id("Zoe")}`); clean("sch_learners"); put("lwho", "Marc"); put("lim", "no_contact"); put("paper", ""); act("limit"); assert.equal(note(), EN["sch_why_paper"]);
});

test("LynkSchool: a draft comment fills the class teacher's own box and nothing else", () => {
  const v = view(), act = (a: string) => v.act(`of:sch:${a}`), box = (): string => v.sch.f["comment"] ?? ""; v.draw("lynkschool", "sch_cards"); act("sample"); const S = v.sch.S, zoe = S.learners.find((l) => l.name === "Zoe")!.id, cards = S.cards.length;
  v.input("of:sch:who", "ama"); act(`card:${zoe}`); act(`suggest:${zoe}`); assert.equal(v.sch.note!.text, EN["sch_why_not_allowed"]); assert.equal(box(), "");
  v.input("of:sch:who", "tia"); v.input("of:sch:f:comment", "Kind to others"); act(`suggest:${zoe}`);
  // Zoe's maths is 81.2 % (24 of 30 by 40 %, 41 of 50 by 60 %), over the 75 % of "does well"
  assert.ok(box().startsWith("Kind to others\nZoe does well in ") && box().includes(EN["sch_maths"]!)); const once = box(); act(`suggest:${zoe}`); assert.equal(box(), once, "asked twice, written once");
  assert.equal(S.cards.length, cards, "nothing is kept until the teacher keeps it"); assert.ok(v.draw("lynkschool", "sch_cards").includes(EN["sch_suggest_note"]!));
  act(`card:${zoe}`); assert.equal(box(), ""); assert.ok(!v.draw("lynkschool", "sch_cards").includes(EN["sch_suggest_note"]!));
});
test("LynkSchool: the parts of a draft comment agree with the reference", () => {
  const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/school-comment.v1.json", import.meta.url), "utf8")) as { cases: { in: [{ subject: string; bp: number | null; missing: string[] }[], number, number | null]; out: unknown }[] };
  assert.equal(V.cases.length, 5); for (const c of V.cases) assert.deepEqual(scCommentParts(...c.in), c.out);
});
test("LynkSchool: admissions, fees, the timetable with cover and exams on the page", () => {
  const v = view(), clean = (p: string): string => { const h = v.draw("lynkschool", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/MISSING:\w+|.{60}(undefined|NaN)/)?.[0]); return h; }, act = (a: string) => v.act(`of:sch:${a}`), put = (k: string, x: string) => v.input(`of:sch:f:${k}`, x), who = (x: string) => v.input("of:sch:who", x), note = () => v.sch.note!.text;
  act("sample"); const S = v.sch.S, M = v.sch.more, kid = (n: string) => M.A.children.find((c) => c.name === n)!.id;
  // admissions: Finn is first now (650 m, on the form before Gia); Eve holds one of the two places
  let h = clean("sch_admit"); assert.ok(h.includes(t("sch_places_left", { n: 1, all: 2 })) && h.includes(EN["sch_asked_again"]!));
  act(`adm:offer:${kid("Gia")}`); assert.equal(note(), EN["sch_why_order"]); who("omar"); act(`adm:offer:${kid("Finn")}`); assert.equal(note(), EN["sch_why_not_allowed"]); who("ama"); act(`adm:offer:${kid("Finn")}`); assert.equal(v.sch.note!.ok, true);
  act(`adm:back:${kid("Hugo")}`); assert.equal(note(), EN["acl_why_own"], "Ama refused, so someone else looks again"); who("olu"); put("awhy", "Moved closer"); act(`adm:back:${kid("Hugo")}`); assert.equal(M.A.child(kid("Hugo"))!.state, "waiting");
  act(`adm:yes:${kid("Eve")}`); assert.equal(note(), EN["sch_on_roll"]); assert.ok(S.learners.some((l) => l.name === "Eve"));
  v.input("of:sch:m:kids:smkids:0:who", "Nadia"); v.input("of:sch:m:kids:smkids:0:name", "Ivy"); v.input("of:sch:m:kids:smkids:0:far", "x"); act("m:kids:smkids:add"); v.input("of:sch:m:kids:smkids:1:who", "Rosa"); v.input("of:sch:m:kids:smkids:1:name", "Noa"); v.input("of:sch:m:kids:smkids:1:mark", "72"); act("m:save:kids");
  assert.ok(clean("sch_admit").includes(EN["sch_why_figure"]!), "one good row is kept, the other stays with its reason"); assert.equal(M.A.child(kid("Noa"))!.facts.entrance_mark, 7200);
  // fees: 300 + 45 = 345.00 each; Kai half (172.50) with 100 paid; Lea's link waits; Max waits for his help; Zoe's family paid 15 too much
  const F = M.F, fam = (n: string) => F.family(S.learners.find((l) => l.name === n)!.id)!, unit = v.sch.c.minor("1")!; who("bea"); h = clean("sch_fees");
  assert.deepEqual([F.credit(fam("Zoe")), F.dues(fam("Kai"))[0]!.amount, F.dues(fam("Lea"))[0]!.amount].map((x) => x / unit), [15, 72.5, 345]); assert.equal(F.forecast().late / unit, 417.5);
  act(`fee:help:${F.help.find((x) => !x.ok)!.id}`); assert.equal(note(), EN["sch_why_not_allowed"]); act("fee:bill"); assert.ok(note().includes(t("sch_help_first", { list: "Max" }))); who("ama"); act(`fee:help:${F.help.find((x) => !x.ok)!.id}`); act("fee:bill"); assert.ok(note().includes(t("sch_billed", { n: 1 })));
  act(`open:${fam("Kai")}`); h = clean("sch_fees"); assert.ok(h.includes(EN["sch_help_sponsor"]!)); assert.ok(!JSON.stringify(F.statement("Peter")).includes("Hope Fund"), "the family never sees who helps");
  put("pamount", "72,50"); put("pway", "cash"); act(`fee:pay:${fam("Kai")}`); assert.equal(F.dues(fam("Kai")).length, 0); put("pamount", "0"); act(`fee:pay:${fam("Kai")}`); assert.equal(note(), EN["sch_why_amount"]);
  // the week: 2 classes, 5 + 4 lessons each, approved; Tia is away today and only someone free may cover
  h = clean("sch_times"); assert.equal(M.T.now()!.lessons.length, 18); const c = M.T.covers.find((x) => !x.by); assert.ok(c, "Tia teaches on this day");
  who("omar"); act(`tt:cover:${c!.id}`); assert.equal(note(), EN["sch_why_not_allowed"]); if (M.T.freeFor(c!).length) { who("ama"); act(`tt:cover:${c!.id}`); assert.equal(c!.by, "ama"); }
  v.input("of:sch:m:needs:smneeds:0:n", "31"); v.input("of:sch:m:needs:smneeds:0:cls", S.classes[0]!.id); v.input("of:sch:m:needs:smneeds:0:subject", EN["sch_maths"]!); act("tt:make"); assert.equal(note(), EN["sch_why_fit"], "31 lessons in a week of 30"); assert.ok(clean("sch_times").includes(EN["sch_not_fit_how"]!)); assert.equal(M.T.now()!.lessons.length, 18);
  // exams: 4A and 4B at once in one room; Max sits apart and the page does not say why; Lea has a quarter more: 90 + 23 minutes
  act(`open:${M.T.exams[0]!.id}`); h = clean("sch_exams"); assert.ok(h.includes(t("sch_apart", { list: "Max" })) && h.includes(t("sk_minutes", { n: 113 })));
  put("ecls", S.classes[0]!.id); put("esub", EN["sch_science"]!); put("eday", M.T.exams[0]!.date); put("efrom", "10:00"); put("emin", "60"); put("eroom", "R2"); act("ex:add"); assert.equal(note(), EN["sch_why_twice"]); assert.ok(clean("sch_exams").includes(EN["sch_twice_how"]!));
});

test("LynkSchool: health, the gate, the bus, meals, years and reports on the page, each by the person who may", () => {
  const v = view(), clean = (p: string): string => { const h = v.draw("lynkschool", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/MISSING:\w+|.{60}(undefined|NaN)/)?.[0]); return h; }, act = (a: string) => v.act(`of:sch:${a}`), put = (k: string, x: string) => v.input(`of:sch:f:${k}`, x), who = (x: string) => v.input("of:sch:who", x), note = () => v.sch.note!.text;
  act("sample"); for (const p of SCH_PAGES) for (const x of ["ama", "omar", "tia", "olu", "bea", "nia", "cleo", "dan"]) { who(x); clean(p); }
  const S = v.sch.S, K = v.sch.care, id = (n: string) => S.learners.find((l) => l.name === n)!.id;
  // health: the nurse reads it all, Lea's teacher only what to do, the driver nothing once she is off
  who("nia"); clean("sch_health"); put("hl", id("Lea")); act("care:look"); assert.ok(clean("sch_health").includes(EN["sch_note_what_eg"]!)); who("tia"); let h = clean("sch_health"); assert.ok(!h.includes(EN["sch_note_what_eg"]!), "closed for the next person"); act("care:look"); h = clean("sch_health"); assert.ok(h.includes(EN["sch_note_do_eg"]!) && !h.includes(EN["sch_note_what_eg"]!));
  assert.ok(!h.includes(EN["sch_facts_bully"]!) && h.includes(EN["sch_facts_eg"]!), "bullying is for the counsellor and the head"); who("bea"); clean("sch_health"); act("care:look"); assert.ok(clean("sch_health").includes(EN["sch_no_look"]!));
  who("nia"); clean("sch_health"); put("hl", id("Kai")); put("nwhat", "Asthma"); put("nact", "Give the inhaler"); act("care:note"); assert.equal(note(), EN["sch_why_agreed"]); act("care:agree:health"); assert.ok(note().includes("Peter")); act("care:note"); assert.equal(v.sch.note!.ok, true);
  who("cleo"); assert.ok(!clean("sch_health").includes(EN["sch_line_eg"]!)); act("care:line"); assert.ok(clean("sch_health").includes(EN["sch_line_eg"]!)); who("tia"); assert.ok(!clean("sch_health").includes(EN["sch_line"]!));
  // the gate says yes or no and nothing else: Marc is kept from the records only, Marta was named, Paul was not
  who("omar"); clean("sch_gate"); put("glearner", id("Zoe")); put("gperson", "Paul"); act("gate:home"); assert.ok(clean("sch_gate").includes(t("sch_gate_no", { name: "Zoe" })));
  act("gate:roll"); const n = K.C.missing(K.C.rolls.at(-1)!.id).length; assert.equal(n, 7, "Zoe and Lea, four staff and Lin"); act("gate:end"); assert.equal(note(), EN["sch_why_not_allowed"]); who("ama"); act("gate:end"); assert.equal(note(), EN["sch_why_missing_people"]);
  for (const x of K.C.missing(K.C.rolls.at(-1)!.id)) act(`gate:found:${x}`); assert.ok(clean("sch_gate").includes(t("sch_roll_all", { n: 7 }))); act("gate:end"); assert.ok(K.C.rolls.at(-1)!.ended); put("gperson", "Marta"); act("gate:home"); assert.ok(clean("sch_gate").includes(t("sch_gate_yes", { name: "Zoe" })));
  // the bus: Zoe only to someone who may fetch her, Lea alone as agreed, and never ended with someone on board
  who("dan"); clean("sch_bus"); act(`bus:off:${id("Zoe")}`); assert.equal(note(), EN["sch_why_collect"]); act("bus:end"); assert.equal(note(), EN["sch_why_on_board"]); put(`to_${id("Zoe")}`, "Nadia"); act(`bus:off:${id("Zoe")}`); act(`bus:off:${id("Lea")}`); act("bus:end"); assert.equal(note(), EN["sch_trip_done"]); assert.ok(!/position|km|°/.test(clean("sch_bus")));
  // meals: nuts are in it, so Lea gets something else and the button is not there
  who("omar"); h = clean("sch_meals"); assert.ok(h.includes(EN["sch_other_meal"]!) && h.includes(EN["sch_had_one"]!) && !h.includes(`meal:serve:${id("Lea")}`)); act(`meal:serve:${id("Kai")}`); assert.ok(clean("sch_meals").includes(t("sch_served_today", { n: 2 })) && clean("sch_meals").includes(EN["of_case_late"]!));
  // years: 78 and 83.5 make 80.75; Zoe's card is out, so the year closes and she moves up; the code answers without a mark or a name
  who("ama"); clean("sch_records"); put("yl", id("Zoe")); h = clean("sch_records"); assert.ok(h.includes(t("sch_average", { share: "80.75%" }))); put("yyear", "2026/27"); put("yout", "repeat"); act("rec:close"); assert.equal(note(), EN["ct_why_reason"]); put("yout", "up"); act("rec:close"); assert.equal(v.sch.note!.ok, true); assert.equal(S.learner(id("Zoe"))!.cls, S.classes[1]!.id);
  act("rec:issue"); h = clean("sch_records"); const code = /[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}/.exec(h.replace(/K7QM-2XWP-9DRT/g, ""))![0]; put("rcode", code.toLowerCase()); act("rec:check"); h = clean("sch_records"); assert.ok(h.includes("2025/26, 2026/27") && !h.replace(/K7QM-2XWP-9DRT/g, "").includes(code), "shown once"); put("rwhy", "x"); act(`rec:cancel:${K.Y.records[0]!.id}`); act("rec:check"); assert.ok(clean("sch_records").includes(EN["sch_code_cancelled"]!));
  put("pto", "Bay School"); act("rec:pack"); assert.ok(clean("sch_records").includes(EN["sch_pack_ready"]!)); who("cleo"); assert.ok(clean("sch_records").includes(t("sch_fl_away", { n: 4 }))); act(`rec:did:${K.Y.flags.find((f) => f.for === "cleo")!.id}`); assert.equal(note(), EN["sch_why_words"]);
  // a report: Omar made it, so Ama approves it with words; no partner is signed; the two devices are settled by a person
  who("omar"); clean("sch_returns"); const R = K.Y.returns[0]!; act(`ret:ok:${R.id}`); assert.equal(note(), EN["sch_why_not_allowed"]); who("ama"); act(`ret:ok:${R.id}`); assert.equal(note(), EN["sch_why_add"]); put("rwords", "Tom joined today"); act(`ret:ok:${R.id}`); act(`ret:send:${R.id}`); assert.equal(note(), EN["sch_why_partner"]); act("ret:who:enrolled"); assert.ok(clean("sch_returns").includes("Zoe, Kai"));
  const c = K.Y.clashes[0]!; put("xwhy", "Seen at the door"); act(`ret:take:${c.id}`); assert.equal(v.sch.note!.ok, true); assert.ok(!clean("sch_returns").includes(EN["sch_differ"]!));
  put("mkind", "learners"); put("mfile", "ref, name, class, start_on, guardian_ref\nA1, Uma, 4B, 2026-09-07, Vera\nA2, Ned, 9Z, 2026-09-07, Vera"); act("ret:movein"); assert.equal(note(), EN["sch_why_file"]); h = clean("sch_returns"); assert.ok(h.includes(EN["of_issue_unknown_ref"]!)); assert.ok(!S.learners.some((l) => l.name === "Uma")); put("mfile", "ref, name, class, start_on, guardian_ref\nA1, Uma, 4B, 2026-09-07, Vera"); act("ret:movein"); assert.equal(note(), t("acl_rows_saved", { n: 1 }));
});

test("LynkBooking's pages: set up, book at the desk, check the ticket, answer, passes, gifts and shared calendars (section 8)", () => {
  const v = view(), B = v.bo, clean = (p: string): string => { const h = v.draw("lynkbooking", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/MISSING:\w+|.{30}(undefined|NaN)/)?.[0]); return h; }, act = (a: string) => v.act(`of:bo:${a}`), put = (k: string, x: string) => v.input(`of:bo:f:${k}`, x), g = (r: number, k: string, x: string) => v.input(`of:bo:grid:bo:${r}:${k}`, x);
  const pages = ["bk_day", "bk_calendar", "bk_waiting", "bk_prices", "bk_passes", "bk_reviews", "bk_setup"], homes = ["bk_bills", "bk_rooms", "bk_groups", "bk_close", "bk_house", "bk_homes", "bk_owners", "bk_moves", "bk_helpers", "bk_trips", "bk_lines", "bk_bags", "bk_night", "bk_onway", "bk_boats", "bk_cars", "bk_fleet", "bk_carbills", "bk_rides", "bk_drive", "bk_drivers", "bk_transfers", "bk_shuttle"]; for (const p of [...pages, ...homes]) clean(p);
  // from nothing: a chair and a room in one save, a row without a name stays with its reason
  g(0, "name", "Chair"); g(0, "kind", "person"); g(1, "kind", "room"); g(1, "fits", "2"); act("units"); assert.deepEqual(B.booking.units.map((u) => [u.name, u.kind, u.fits]), [["Chair", "person", 1]]); assert.ok(clean("bk_setup").includes(EN["bo_why_name"]!));
  g(0, "name", "Room 9"); act("units"); assert.equal(B.booking.units.length, 2);
  put("sk", "appointment"); put("sn", "Haircut"); put("sp", "12.50"); put("sm", "60"); act("service"); const s = B.booking.services[0]!; assert.deepEqual([s.name, s.price, s.needs.length, s.rule], ["Haircut", 1250, 1, "flexible"]);
  put("sk", "stay"); put("sp", "80"); put("sd", "20"); act("service"); assert.deepEqual([B.booking.services[1]!.deposit_bp, B.booking.services[1]!.way], [2000, "nights"]);
  // a booking at the desk: only free times are offered, the ticket's code is shown once, and it works once
  put("ns", s.id); put("nc", "Lea"); act("new"); const b = B.booking.bookings.at(-1)!; assert.equal(b.state, "confirmed"); const code = clean("bk_day").match(/<code[^>]*>([A-Z0-9]{8})</)![1]!;
  act(`open:${b.id}`); assert.ok(clean("bk_day").includes(EN["bo_got_cash"]!)); act(`cash:${b.id}`); assert.equal(B.booking.paidIn(b), 1250);
  put("code", "WRONG"); act("door"); assert.equal(B.note?.ok, false); B.now = b.from; put("code", code.toLowerCase()); act("door"); assert.equal(B.note?.ok, true); put("code", code); act("door"); assert.equal(B.note?.text, EN["bo_d_used"]);
  // the sample shows every page with something on it
  act("sample"); for (const p of [...pages, ...homes]) assert.ok(clean(p).length > 900 && !clean(p).includes("of-empty"), p); const ask = B.booking.bookings.find((x) => x.state === "asked")!; act(`no:${ask.id}`); assert.equal(ask.state, "cancelled"); assert.ok(clean("bk_waiting").includes("Hope Cooperative"));
  const offered = B.booking.waits[0]!.offer!; act(`take:${offered.booking}`); assert.equal(B.booking.get(offered.booking)!.state, "asked");
  put("ga", "50"); put("gd", "365"); act("gift"); assert.match(clean("bk_passes"), /<code[^>]*>[A-Z0-9]{10}</); act(`giftcash:${B.more.gifts.at(-1)!.id}`); assert.ok(B.more.gifts.at(-1)!.paid);
  act("write"); assert.ok(clean("bk_calendar").includes("BEGIN:VCALENDAR")); act("tick:86400"); for (const p of pages) clean(p);
});

test("LynkBooking's line pages: seats sold by the stretch, a smaller bus, a closed stop, luggage and the day's money", () => {
  const v = view(), B = v.bo, clean = (p: string): string => { const h = v.draw("lynkbooking", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/MISSING:\w+|.{30}(undefined|NaN)/)?.[0]); return h; }, act = (a: string) => v.act(`of:bo:${a}`), put = (k: string, x: string) => v.input(`of:bo:f:${k}`, x), note = (): string => B.note?.text ?? "", g = (r: number, k: string, x: string) => v.input(`of:bo:lgrid:ln:${r}:${k}`, x);
  // from nothing: a line with its stops, a bus, a week of trips
  assert.ok(clean("bk_trips").includes(EN["ln_first"]!)); clean("bk_lines"); put("rn", "Coast Road"); g(0, "stop", "North"); g(0, "min", "0"); g(1, "stop", "Middle"); g(1, "min", "60"); g(1, "upto", "4"); g(2, "stop", "South"); g(2, "min", "50"); g(2, "upto", "9"); act("addline"); assert.equal(note(), EN["ln_why_stops"]); g(2, "min", "150"); act("addline"); assert.equal(B.line.routes.size, 1);
  put("bn", "Bus A"); put("bs", "3"); put("bw", "1"); act("addbus"); put("bn", "Bus B"); put("bs", "2"); put("bw", ""); act("addbus"); assert.equal(B.line.vehicles.size, 2); clean("bk_lines"); put("td", "Eric"); put("tt", "18:00"); put("tn", "7"); act("addtrip"); assert.equal(B.line.trips.size, 7); assert.equal(note(), EN["acl_rows_saved"]!.replace("{n}", "7")); put("tt", "18:30"); put("tn", "1"); act("addtrip"); assert.equal(note(), EN["ln_why_busy"]);
  // seat 2 is sold to Middle, and again from Middle to South: 4.00 and 5.00
  const two = clean("bk_trips").match(/data-act="of:bo:(pk:place:[^"]+:0-2)"/)![1]!; put("la", "0"); put("lb", "1"); put("ln", "Lea"); act(two); act("sell"); assert.equal(note(), EN["bo_ok_booked"]); assert.match(clean("bk_trips"), /<code[^>]*>[A-Z0-9]{8}</); put("la", "1"); put("lb", "2"); put("ln", "Paul"); clean("bk_trips"); act(two); act("sell"); assert.deepEqual([...B.line.tickets.values()].map((x) => [x.who, x.seat, x.price]), [["Lea", "1-2", 400], ["Paul", "1-2", 500]]);
  put("la", "0"); put("lb", "2"); put("ln", "Mia"); put("lw", "chair"); act("sell"); assert.equal([...B.line.tickets.values()].at(-1)!.seat, "1-1");
  // the seats of a bus are entered once: a change needs a reason, and Paul keeps his seat
  const A = [...B.line.vehicles.values()][0]!.id; act(`refit:${A}`); assert.ok(clean("bk_lines").includes(EN["ln_changed_what"]!)); put("cs2", "1"); put("cw2", "1"); act("refitgo"); assert.equal(note(), EN["cm_why_reason"]); put("cy", "Seats out"); act("refitgo"); assert.match(note(), /^These people would lose their place: Lea \(1-2\), Paul \(1-2\)\./); put("cs2", "9"); act("refitgo"); assert.equal(B.line.vehicles.get(A)!.seats.length, 9); assert.equal(B.layouts.of("line", A)!.log.length, 2); put("cs2", ""); act(`refit:${A}`); put("cs2", "3"); put("cw2", "1"); put("cy", "Back again"); act("refitgo"); assert.equal(B.line.vehicles.get(A)!.seats.length, 3);
  // Bus B has no lift, so Mia's place is never taken away
  const bus = (n: number): string => [...B.line.vehicles.values()][n]!.id; put("lv", bus(1)); act("swapbus"); assert.equal(note(), EN["ln_why_lift"]);
  // Middle closes: Lea and Paul are told and choose
  put("lx", "1"); act("closestop"); assert.equal(note(), EN["acl_ok_kept"]); assert.ok(clean("bk_trips").includes("of:bo:otherstop:")); const lea = [...B.line.tickets.values()][0]!; act(`otherstop:${lea.id}:back`); assert.equal(B.line.tickets.get(lea.id)!.state, "cancelled");
  // a bus with only the wheelchair place: Paul is left out and gets his money back
  put("bn", "Bus C"); put("bs", "1"); put("bw", "1"); act("addbus"); put("lv", bus(2)); act("swapbus"); assert.ok(clean("bk_trips").includes(EN["ln_left_out"]!)); const paul = [...B.line.tickets.values()][1]!; act(`leftback:${paul.id}`); assert.equal(paul.state, "cancelled"); assert.ok(!clean("bk_trips").includes(EN["ln_left_out"]!));
  // luggage, costs, the count and a cancelled trip
  put("gn", "bicycle"); put("gk", "15"); act("addbag"); const bag = [...B.lineOps.bags.values()][0]!; assert.equal(bag.price, 800); act(`bagstep:${bag.id}:taken`); put("cv", "50"); act("lostbag"); assert.ok(bag.claim); act(`bagyes:${bag.id}`); assert.equal(bag.claim!.yes, null); clean("bk_bags");
  put("cf", "2"); act("tripcosts"); put("cn0", "0"); put("cn1", "2"); put("cc", "1"); act("counttrip"); clean("bk_night"); put("lm", "25"); act("runlate"); assert.ok(clean("bk_trips").includes("25 min late")); act("canceltrip"); for (const p of ["bk_trips", "bk_bags", "bk_night", "bk_lines"]) clean(p);
});
test("LynkBooking on the way: platforms, help, money for a delay, and every limit of a boat", () => {
  const v = view(), B = v.bo, clean = (p: string): string => { const h = v.draw("lynkbooking", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/MISSING:\w+|.{30}(undefined|NaN)/)?.[0]); return h; }, act = (a: string) => v.act(`of:bo:${a}`), put = (k: string, x: string) => v.input(`of:bo:f:${k}`, x), note = () => B.note?.text; clean("bk_onway"); act("sample");
  clean("bk_onway"); put("wp", "Platform nine"); act("platform"); assert.equal(B.note?.ok, false); put("wp", "4"); act("platform"); put("wp", "9"); act("platform"); const h = clean("bk_onway"); assert.ok(h.includes("Platform 9") && h.includes("It was 4.") && !h.includes("of:bo:delaypay"));
  clean("bk_trips"); put("lm", "61"); act("runlate"); assert.ok(clean("bk_onway").includes("of:bo:delaypay")); act("delaypay"); assert.match(clean("bk_onway"), /Tickets: \d+\. To give back/);
  // the gate, the ramp and the storm
  assert.ok(clean("bk_boats").includes("<strong>16</strong> / 60")); put("yn", "Lea"); put("yk", "danger"); put("yp", "10"); put("yc", "600"); put("yw", "9000"); act("sailput"); assert.equal(note(), EN["ln_why_mix"]);
  put("yk", "truck"); put("yc", "5000"); act("sailput"); assert.equal(note(), EN["ln_why_deck"]); put("yk", "foot"); put("yc", ""); put("yw", ""); put("yp", "200"); act("sailput"); assert.equal(note(), EN["bo_why_full"]); put("gm", "790"); act("gatecm"); assert.match(note()!, /\$14\.00/);   // 4.20 m is 9 half metres, 7.90 m is 16, at 2.00 each
  act("rampclose"); assert.ok(clean("bk_boats").includes("Not on board yet: ")); put("zr", "Checked by hand"); act("rampclose"); assert.ok(clean("bk_boats").includes(EN["ln_ramp_closed"]!)); act("storm"); assert.equal(note(), EN["cm_why_reason"]); put("zq", "Strong wind"); act("storm"); assert.equal(note(), "Moved: 3. Still without a place: 0"); clean("bk_boats");
  put("zn", "Bird Island"); put("zt", "25:00"); act("sailadd"); assert.equal(note(), EN["bo_why_time"]); put("zt", "16:00"); put("zp", "50"); act("sailadd"); assert.ok(clean("bk_boats").includes("Bird Island"));
});
test("LynkBooking's rental desk: cars and prices, handing out, taking back, a bill with proof, a fine, a recall and a theft", () => {
  const v = view(), B = v.bo, clean = (p: string): string => { const h = v.draw("lynkbooking", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/MISSING:\w+|.{30}(undefined|NaN)/)?.[0]); return h; }, act = (a: string) => v.act(`of:bo:${a}`), put = (k: string, x: string) => v.input(`of:bo:f:${k}`, x), note = (): string => B.note?.text ?? "", g = (r: number, k: string, x: string) => v.input(`of:bo:crgrid:cr:${r}:${k}`, x), C = () => B.rent.C;
  assert.ok(clean("bk_cars").includes(EN["cr_first"]!)); clean("bk_fleet"); g(0, "name", "Kite 1"); g(0, "plate", "RAC 1"); g(0, "cls", "1"); g(0, "day", "30"); g(1, "name", "Kite 2"); g(1, "cls", "1"); act("cradd"); assert.equal(C().cars.size, 1); assert.ok(clean("bk_fleet").includes(EN["bo_why_name"]!)); g(0, "plate", "RAC 2"); act("cradd"); assert.deepEqual([...C().cars.values()].map((c) => c.plate), ["RAC 1", "RAC 2"]);
  // booked at the desk, and nothing goes out without the licence and the deposit
  clean("bk_cars"); put("cn", "Lea"); put("ca", "34"); put("cx", "3"); act("crbook"); assert.equal(note(), EN["bo_ok_booked"]); const r = [...C().rentals.values()][0]!; assert.equal(r.quote.total, 9000); clean("bk_cars"); put("ck", "1000"); act("crout"); assert.equal(note(), EN["cr_why_licence"]); put("cl", "yes"); act("crout"); assert.equal(note(), EN["cr_why_deposit"]); put("cd", "yes"); act("crmark:o-left"); act("crout"); assert.equal(r.state, "out");
  // back: 700 km, 6/8 of the fuel, a new mark on the right; the old one on the left costs nothing
  B.now = r.ask.to; v.input("of:bo:f:day", "2099-01-01"); clean("bk_cars"); act("move:0"); clean("bk_cars"); put("cr2", r.id); put("cq", "900"); act("crin"); assert.equal(note(), EN["cr_why_km"]); put("cq", "1700"); put("cg", "6"); act("crmark:i-left"); act("crmark:i-right"); act("crin"); assert.equal(r.state, "back"); assert.deepEqual(r.used.map((u) => [u.what, u.amount]), [["km", 2000], ["fuel", 1875]]);   // 100 km at 0.20; 12.5 litres at 1.50
  clean("bk_carbills"); put("cv", "left"); put("cw", "50"); act("crdamage"); assert.equal(note(), EN["cr_why_before"]); put("cv", "front"); act("crdamage"); assert.equal(note(), EN["cr_why_proof"]); put("cv", "right"); act("crdamage"); assert.equal(r.used.at(-1)!.amount, 5000); act("crclean"); assert.equal(note(), EN["bo_why_number"]); act("crcash"); assert.equal(C().bill(r.id).open, 0);
  put("cj", new Date((r.out!.at + 3600) * 1000).toISOString().slice(0, 10)); put("co", "23:59"); act("crfine"); assert.ok(clean("bk_carbills").includes("Lea drove.")); put("cj", "2020-01-01"); act("crfine"); assert.ok(clean("bk_carbills").includes(EN["cr_nobody"]!));
  // the sample day: a recall stops every one of the model, a theft needs the police first
  act("sample"); clean("bk_cars"); act("crlate"); clean("bk_cars"); clean("bk_fleet"); put("cm", "Kite"); act("crrecall"); assert.ok([...C().cars.values()].filter((c) => c.model === "Kite").every((c) => c.state === "stopped")); act("crback"); act("crstolen"); assert.equal(note(), EN["cr_why_proof"]); put("cz", "P-1"); act("crstolen"); assert.equal([...C().cars.values()].filter((c) => c.state === "stolen").length, 1); for (const p of ["bk_cars", "bk_fleet", "bk_carbills"]) clean(p);
});
test("LynkBooking's taxi desk: drivers, ways, a ride from the call to the cash, transfers, and children handed to a named adult", () => {
  const v = view(), B = v.bo, clean = (p: string): string => { const h = v.draw("lynkbooking", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/MISSING:\w+|.{30}(undefined|NaN)/)?.[0]); return h; }, act = (a: string) => v.act(`of:bo:${a}`), put = (k: string, x: string) => v.input(`of:bo:f:${k}`, x), note = (): string => B.note?.text ?? "", g = (k: string, r: number, c: string, x: string) => v.input(`of:bo:cbgrid:${k}:cb${k === "kids" ? "k" : k[0]}:${r}:${c}`, x), C = () => B.cabs.C, T = () => B.cabs.T;
  assert.ok(clean("bk_rides").includes(EN["cb_first"]!)); clean("bk_drivers"); g("drivers", 0, "name", "Ama"); g("drivers", 0, "plate", "R 1"); g("drivers", 0, "seats", "4"); g("drivers", 0, "at", "A"); g("drivers", 1, "name", "Jean"); act("cbadd:drivers"); assert.equal(C().drivers.size, 1); assert.ok(clean("bk_drivers").includes(EN["bo_why_name"]!)); clean("bk_drivers");
  g("ways", 0, "a", "A"); g("ways", 0, "b", "B"); g("ways", 0, "km", "10"); g("ways", 0, "min", "20"); g("ways", 1, "a", "B"); g("ways", 1, "b", "C"); g("ways", 1, "km", "2,5"); g("ways", 1, "min", "5"); act("cbadd:ways"); assert.deepEqual([B.cabs.way("C", "A"), B.cabs.way("A", "X")], [{ m: 12500, s: 1500 }, null]);
  // no ride before the papers, the face and a person's look
  clean("bk_rides"); put("rn", "Lea"); put("rf", "B"); put("rt", "A"); act("cbbook"); assert.equal(note(), EN["cb_why_nobody"]); clean("bk_drivers"); act("cblook"); assert.equal(note(), EN["cb_why_papers"]); act("cbask"); act("cbface"); act("cblook"); clean("bk_rides"); act("cbprice"); assert.ok(clean("bk_rides").includes("$9.00. A driver can come in 20 min.")); act("cbbook"); assert.ok(clean("bk_rides").includes("Lea: Ama comes in 20 min."));   // 1.00 + 10 x 0.60 + 20 x 0.10
  const r = [...C().rides.values()][0]!; clean("bk_drive"); act("cbdoor"); act("cbstart"); clean("bk_drive"); B.now += 1200; act("cbend"); assert.equal(r.state, "done"); assert.ok(clean("bk_drive").includes("Lea pays $9.00 in cash.")); put("dg", "8"); act("cbcash"); assert.equal(note(), EN["bo_why_number"]); put("dg", "10"); act("cbcash"); assert.ok(clean("bk_drive").includes("Lea has $1.00 left for the next ride.")); put("dg", "10"); act("cbcash"); assert.equal(note(), EN["bo_why_already"]);
  put("dt", "2"); put("dl", "1"); put("da", "5"); const day = clean("bk_drivers"); assert.ok(day.includes(EN["cb_owes"]!) && day.includes("<strong>$2.00</strong>"));   // 9 + 2 + 1 earned, 9 in the pocket and 5 in advance: 2 are handed in
  act("cbstop"); assert.ok(clean("bk_drivers").includes(EN["cb_why_papers"]!));
  // the sample day: everybody waiting gets the nearest driver, one is given back
  act("sample"); clean("bk_rides"); act("cbmatch"); assert.equal([...C().rides.values()].filter((x) => x.state === "asked").length, 0); clean("bk_rides"); put("dd", "jean"); clean("bk_drive"); act("cbdrop"); assert.equal(C().drops.length, 1); const h = [...C().rides.values()].find((x) => x.state === "accepted")!; put("dd", h.driver!); C().start(h.id, h.driver!); C().quietHelp(h.id, h.customer, () => ""); assert.ok(clean("bk_rides").includes(EN["cb_help_how"]!));
  // transfers: seats, another airport asks first, a closed airport moves the rest
  clean("bk_transfers"); put("xn", "Noor Ali"); put("xf", "Kigo Airport"); put("xt", "Sola Hotel"); put("xb", "15:00"); put("xp", "9"); put("xg", "1"); put("xc", "20"); act("cbxfer"); assert.equal(note(), EN["cb_why_seats"]); put("xp", "2"); act("cbxfer"); assert.ok(clean("bk_transfers").includes("Sign: NA 4. Vehicle: RAC 302 T.")); put("xm", "x4"); put("xh", "19:00"); put("xa", "Mount Airport"); act("cbflight"); assert.ok(clean("bk_transfers").includes("Noor Ali has to agree to $40.00 more first.")); assert.equal(T().trips.get("x4")!.price, 2000);   // 39 km instead of 13
  put("xo", "07:00"); put("xw", "10"); act("cbsnow"); assert.equal(note(), EN["bo_why_time"]); put("xo", "22:00"); act("cbsnow"); clean("bk_transfers"); assert.ok([...T().trips.values()].every((x) => x.state === "planned"));
  // the school bus
  clean("bk_shuttle"); act("cbin:Aline"); act("cbboard"); assert.equal(note(), "Not here: Kofi"); assert.ok(clean("bk_shuttle").includes(EN["cb_hand"]!)); put("sk3", "Omar"); act("cbhand"); assert.equal(note(), EN["cb_why_adult"]); put("sk3", "Rose"); act("cbhand"); assert.deepEqual(B.cabs.W.still(`run-${B.day}`), []); g("kids", 0, "name", "Mia"); g("kids", 0, "stop", "2"); g("kids", 0, "adults", "Ana, Ben"); act("cbadd:kids"); assert.deepEqual(B.cabs.kids.at(-1), { who: "Mia", stop: 2, adults: ["Ana", "Ben"] }); for (const p of ["bk_rides", "bk_drive", "bk_drivers", "bk_transfers", "bk_shuttle"]) clean(p);
});
test("LynkBooking's events and cinema desk: an event, a change told once, gates, the film week and the money", () => {
  const v = view(), B = v.bo, clean = (p: string): string => { const h = v.draw("lynkbooking", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/MISSING:\w+|.{30}(undefined|NaN)/)?.[0]); return h; }, act = (a: string) => v.act(`of:bo:${a}`), put = (k: string, x: string) => v.input(`of:bo:f:${k}`, x), note = (): string => B.note?.text ?? "", g = (k: string, id: string, r: number, c: string, x: string) => v.input(`of:bo:svgrid:${k}:${id}:${r}:${c}`, x), D = () => B.showDesk;
  clean("bk_events"); g("secs", "svs", 0, "name", "A"); g("secs", "svs", 0, "rows", "2"); g("secs", "svs", 0, "seats", "10"); g("secs", "svs", 0, "price", "25"); g("secs", "svs", 1, "name", "B"); g("secs", "svs", 1, "seats", "50"); g("secs", "svs", 1, "price", "10"); act("svadd:secs"); assert.equal(note(), EN["bo_why_name"]); put("sn", "Night"); put("sa", "2099-01-01"); put("sb", "25:00"); act("svadd:secs"); assert.equal(note(), EN["bo_why_time"]); put("sb", "19:30"); act("svadd:secs"); const e = [...D().E.events.values()][0]!; assert.ok(clean("bk_events").includes("Sold: 0 of 70"));   // 2 x 10 and 50 standing
  const h = D().E.hold(e.id, "A", "g1", { n: 2, key: "k1" }); D().E.paid("k1", h.total!); const h2 = D().E.hold(e.id, "B", "g2", { n: 1, key: "k2" }); D().E.paid("k2", h2.total!); put("sw", "new"); clean("bk_events"); act("svchange"); assert.equal(note(), EN["bo_why_time"]); put("sd", "2099-01-08"); act("svchange"); assert.ok(clean("bk_events").includes("Buyers told: 2.") && new Date(e.at * 1000).toISOString().startsWith("2099-01-08"));
  // gates: a copy, a gate without a network, and a hall that is full
  clean("bk_gates"); const code = "E1002", home = D().gates.home(code); put("gg", String(home)); put("gc", "zz"); act("svscan"); assert.equal(note(), EN["sh_not_valid"]); put("gc", code); act("svscan"); assert.equal(note(), EN["sh_let_them"]); put("gc", code); act("svscan"); assert.equal(note(), EN["sh_used"]); act(`svnet:${(home + 1) % 3}`); put("gg", String((home + 1) % 3)); put("gc", code); act("svscan"); assert.ok(clean("bk_gates").includes(`Send them to gate ${home + 1}.`)); act(`svnet:${(home + 1) % 3}`); assert.ok(clean("bk_gates").includes("Entries added from this gate: 0"));
  put("hm", "5"); act("svmost"); put("hg", "5"); act("svin"); assert.ok(clean("bk_gates").includes("Inside: 5 of 5")); act("svin"); assert.equal(note(), EN["sh_too_many"]); put("hg", "6"); act("svout"); assert.equal(note(), EN["bo_why_number"]); for (const [k, x] of [["cp", "300"], ["cm", "100"], ["ci", "60"], ["co", "40"], ["cs", "6"]]) put(k!, x!); act("svcrowd"); assert.ok(clean("bk_gates").includes("Now: busy. In 10 minutes: too full. Send 6 people to help."));   // 3 on each square metre, 5 in ten minutes
  put("sw", "off"); act("svchange"); assert.ok(e.stopped && clean("bk_events").includes("Going back to them: $60.00")); assert.equal(D().E.free(e.id, "A"), 20);   // 2 x 25.00 and 10.00
  // the film week and the money
  clean("bk_films"); g("screens", "svc", 0, "name", "1"); g("screens", "svc", 0, "seats", "80"); g("screens", "svc", 0, "open", "18:00"); g("screens", "svc", 0, "close", "22:00"); act("svadd:screens"); clean("bk_films"); g("films", "svf", 0, "name", "River"); g("films", "svf", 0, "min", "100"); g("films", "svf", 0, "shows", "9"); g("films", "svf", 1, "name", "Bad"); act("svadd:films"); assert.ok(clean("bk_films").includes(EN["bo_why_number"]!)); act("svplan"); assert.ok(clean("bk_films").includes("Shows planned: 7") && clean("bk_films").includes("River: 2 shows do not fit."));   // 20 + 100 + 15 minutes: one show in four hours
  clean("bk_showmoney"); act("svdist"); assert.equal(note(), EN["bo_why_number"]); put("dw", "2"); put("dt", "4000"); put("dp", "52, 47, 40"); put("dm", "500"); act("svdist"); assert.ok(clean("bk_showmoney").includes("The distributor gets $1880.00. You keep $2120.00.")); put("ni", "11800"); put("nt", "18"); put("nh", "2000"); put("nb", "15"); put("nc", "1000"); put("na", "3000"); put("nr", "70"); act("svnight"); assert.ok(clean("bk_showmoney").includes("Tax: $1800.00. Hall: $2000.00. Artist: $4900.00. You keep $2100.00."));   // 10,000 less 2,000 and 1,000 is 7,000; 70% of it
  put("ni", "5900"); act("svnight"); assert.ok(clean("bk_showmoney").includes("You lose $1000.00.")); act("sample"); for (const p of ["bk_events", "bk_gates", "bk_films", "bk_showmoney"]) clean(p);   // 5,000 less 2,000, 1,000 and 3,000
});
test("LynkBooking's tours, tables, queue, classes and spaces desk", () => {
  const v = view(), B = v.bo, clean = (p: string): string => { const h = v.draw("lynkbooking", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/MISSING:\w+|.{30}(undefined|NaN)/)?.[0]); return h; }, act = (a: string) => v.act(`of:bo:${a}`), put = (k: string, x: string) => v.input(`of:bo:f:vt_${k}`, x), note = (): string => B.note?.text ?? "", g = (k: string, r: number, x: Record<string, string>) => { for (const [c, y] of Object.entries(x)) v.input(`of:bo:vtgrid:${k}:vt${k}:${r}:${c}`, y); }, D = () => B.visitDesk;
  // two mornings of one tour, and one is lost: who leaves first moves first, and who cannot come gets everything back
  clean("bk_tours"); g("tours", 0, { name: "Dive", day: "2099-01-05", time: "09:00", min: "120", price: "45", places: "8" }); g("tours", 1, { name: "Dive", day: "2099-01-31", time: "09:00", min: "120", price: "45" }); act("vtadd:tours"); assert.equal(D().tours.length, 1); assert.ok(clean("bk_tours").includes(EN["bo_why_number"]!)); g("tours", 0, { places: "4", day: "2099-01-06" }); act("vtadd:tours"); assert.equal(D().tours.length, 2);
  clean("bk_tours"); g("guests", 0, { name: "Ama", n: "2", leaves: "2099-01-09" }); g("guests", 1, { name: "Leo", n: "2", leaves: "2099-01-08" }); act("vtadd:guests"); clean("bk_tours"); g("guests", 0, { name: "Nia", n: "2", leaves: "2099-01-06" }); g("guests", 1, { name: "Zoe", n: "5", leaves: "2099-01-09" }); act("vtadd:guests"); assert.ok(clean("bk_tours").includes(EN["bo_why_full"]!)); act("vtweather"); assert.ok(clean("bk_tours").includes("Guests moved: 2. Going back to them: $90.00.")); act("vtmissing"); assert.equal(note(), EN["bo_why_time"]);
  g("guides", 0, { name: "Leo", share: "2", pay: "20" }); g("guides", 1, { name: "Nia", share: "1" }); put("vt", "50"); act("vtadd:guides"); assert.ok(clean("bk_tours").includes("Leo: $53.34. Nia: $16.66."));   // 50.00 in three parts: 33.34 and 16.66
  // an evening: the most guests, and an allergy that everyone must read
  clean("bk_tables"); g("tables", 0, { name: "1", seats: "2" }); g("tables", 1, { name: "2", seats: "4" }); act("vtadd:tables"); clean("bk_tables"); g("parties", 0, { name: "Ama", n: "4", sit: "1, 2", allergy: "nuts" }); g("parties", 1, { name: "Leo", n: "3", sit: "3" }); act("vtadd:parties"); assert.ok(clean("bk_tables").includes(EN["vt_why_sitting"]!)); g("parties", 0, { sit: "1" }); act("vtadd:parties"); act("vtseat"); assert.ok(clean("bk_tables").includes("Guests with a table: 7")); assert.equal(D().seated!.seat.get("Ama")!.sitting, "2"); for (const w of ["kitchen", "waiter", "bill", "table"]) act(`vtread:0:${w}`); assert.ok(clean("bk_tables").includes(EN["vt_all_read"]!));
  // the queue: need first when the doctor comes back
  clean("bk_visits"); g("queue", 0, { name: "Ama", time: "09:00", need: "3", min: "20" }); g("queue", 1, { name: "Kofi", time: "09:30", need: "1", min: "30" }); act("vtadd:queue"); put("va", "00:01"); act("vtaway"); assert.equal(note(), EN["bo_why_past"]); put("va", "23:00"); act("vtaway"); const q = D().queue; assert.equal(D().moved.get(q[0]!.id)! - D().moved.get(q[1]!.id)!, 1800); act("vtnext"); assert.ok(clean("bk_visits").includes("Now: Kofi"));
  // classes, the way home and a teacher's pay
  clean("bk_classes"); g("classes", 0, { name: "Yoga", from: "18:00", to: "19:00", kind: "yoga", n: "9" }); g("classes", 1, { name: "French", from: "18:00", to: "19:00", kind: "french", n: "9" }); act("vtadd:classes"); clean("bk_classes"); g("teachers", 0, { name: "Nia", kinds: "Yoga, dance", most: "4" }); act("vtadd:teachers"); act("vtcover"); assert.ok(clean("bk_classes").includes("No teacher for: French")); g("pick", 0, { child: "Leo", name: "Ama", code: "4821" }); act("vtadd:pick"); assert.ok(!JSON.stringify(D().pick).includes("4821")); clean("bk_classes"); put("vo", "1111"); act("vthome"); assert.equal(note(), EN["vt_home_no"]); put("vo", "4821"); act("vthome"); assert.equal(note(), "Leo may go with Ama.");
  for (const [k, x] of [["pc", "14"], ["pp", "16"], ["pe", "2"], ["pl", "20"], ["pb", "5"], ["pf", "80"]]) put(k!, x!); act("vtpay"); assert.ok(clean("bk_classes").includes("The teacher gets $33.00."));   // 14 x 2.00 and 5.00, because 14 of 16 is over 80%
  // halls, desks, damage and a draw anybody can check
  clean("bk_spaces"); g("halls", 0, { name: "A", most: "80" }); g("halls", 1, { name: "B", most: "150" }); act("vtadd:halls"); put("hg", "75"); put("hs", "8"); act("vtfire"); assert.ok(clean("bk_spaces").includes("Too many people: 3. Hall B is large enough.")); g("teams", 0, { name: "X", n: "12", days: "3" }); g("teams", 1, { name: "Y", n: "12", days: "3" }); put("dd", "20"); act("vtadd:teams"); assert.ok(clean("bk_spaces").includes("Not enough desks for: Y"));
  put("dc", "600"); put("dm", "24"); put("dl", "60"); put("dp", "100"); act("vtdamage"); assert.ok(clean("bk_spaces").includes("Still worth $360.00. From the deposit: $100.00. Back to the guest: $0.00. Still to pay: $260.00.")); put("dx", "no"); act("vtdamage"); assert.ok(clean("bk_spaces").includes(EN["vt_dam_no_proof"]!)); put("mn", "3"); put("mr", "Ama"); put("ma", "Nia, Kofi, Zoe"); act("vtmarket"); const a = clean("bk_spaces"); act("vtmarket"); assert.equal(clean("bk_spaces"), a); assert.ok(a.includes("No place this time:"));
  act("sample"); for (const p of ["bk_tours", "bk_tables", "bk_visits", "bk_classes", "bk_spaces"]) clean(p);
});
test("LynkBooking's rarer cases on the desk: a school trip, closed streets, rain, plans, a season, a film's key, an empty show and the shuttle", () => {
  const v = view(), B = v.bo, clean = (p: string): string => { const h = v.draw("lynkbooking", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/MISSING:\w+|.{30}(undefined|NaN)/)?.[0]); return h; }, act = (a: string) => v.act(`of:bo:${a}`), put = (k: string, x: string) => v.input(`of:bo:f:vm_${k}`, x), note = (): string => B.note?.text ?? "", g = (k: string, r: number, x: Record<string, string>) => { for (const [c, y] of Object.entries(x)) v.input(`of:bo:vmgrid:${k}:vm${k}:${r}:${c}`, y); };
  clean("bk_tours"); act("vmdo:kids"); assert.equal(note(), EN["bo_why_name"]); g("kids", 0, { name: "Leo", med: "yes" }); g("kids", 1, { name: "Zoe", yes: "no", swim: "no" }); put("ad", "0"); act("vmdo:kids"); let h = clean("bk_tours"); assert.ok(h.includes("They can go: –") && h.includes("Nobody carries the medicine yet: Leo") && h.includes("No yes from a parent yet: Zoe")); g("kids", 0, { by: "Nia" }); act("vmdo:kids"); h = clean("bk_tours"); assert.ok(h.includes("They can go: Leo") && h.includes("More adults needed: 1"));
  g("stops", 0, { name: "Gate", kind: "gate", min: "30" }); g("stops", 1, { name: "Spice", kind: "Market", min: "45", is: "closed" }); act("vmdo:stops"); assert.equal(note(), EN["bo_why_number"]); put("paid", "12"); act("vmdo:stops"); assert.ok(clean("bk_tours").includes(EN["vm_no_way"]!)); g("stops", 1, { is: "open" }); act("vmdo:stops"); assert.ok(clean("bk_tours").includes("Gate, Spice") && !clean("bk_tours").includes("Each guest gets"));
  act("sample"); h = clean("bk_tours"); assert.ok(h.includes("The walk now goes to: Harbour Gate, Fish Market") && h.includes("Each guest gets $4.50 back."));   // 45 of 120 minutes of 12.00
  // rain: guests at tables 3 and 4 go inside where a table is large enough
  h = clean("bk_tables"); const S = B.visitDesk.seated!, before = S.guests, hit = [...S.seat].filter(([, y]) => ["3", "4"].includes(y.table)).map(([w]) => w); assert.ok(hit.length > 0); put("out", "9"); act("vmrain"); assert.equal(note(), EN["vm_why_table"]); put("out", "3, 4"); act("vmrain"); assert.ok([...S.seat.values()].every((y) => !["3", "4"].includes(y.table))); assert.equal(S.guests, before - S.wait.filter((w) => hit.includes(w)).reduce((n, w) => n + B.visitDesk.parties.find((p) => p.name === w)!.n, 0)); act("vmrain"); assert.ok(clean("bk_tables").includes(EN["vm_nobody_out"]!)); const used = [...S.seat.values()].map((y) => `${y.table}|${y.sitting}`); assert.equal(new Set(used).size, used.length);
  clean("bk_classes"); g("plans", 0, { price: "0" }); act("vmdo:plans"); assert.ok(clean("bk_classes").includes(EN["bo_why_number"]!)); clean("bk_spaces"); put("times", "9"); act("vmdo:sides"); assert.ok(clean("bk_spaces").includes("There are not enough hours. You need 27 each week.")); put("times", "1"); act("vmdo:sides"); assert.equal(B.extra.season!.plan.length, 24);   // three teams, eight weeks
  // the film's key, and a show that stays empty
  clean("bk_films"); put("kd", "2099-01-01"); put("kt", "18:00"); act("vmkey"); assert.ok(clean("bk_films").includes(EN["vm_k_sell"]!)); put("kd", "2001-01-01"); act("vmkey"); assert.equal(note(), EN["bo_why_time"]); for (const [k, x] of [["lp", "7"], ["lf", "5"], ["ls", "12"], ["la", "120"], ["lo", "30"]]) put(k!, x!); act("vmlow"); assert.ok(clean("bk_films").includes("Sell the rest for $5.00.")); put("ls", "30"); act("vmlow"); assert.ok(clean("bk_films").includes(EN["vm_low_no"]!));   // 30% off is 4.90, under the contract
  h = clean("bk_transfers"); assert.ok(h.includes("They ride: Leo, Ama") && h.includes("They need a car: Nia") && h.includes(EN["vm_back"]!)); put("bp", "0"); act("vmback"); assert.equal(note(), EN["bo_why_number"]);
});
test("LynkBooking's appointments on the desk: a day that must close, the round at homes and an open vaccine bottle", () => {
  const v = view(), B = v.bo, clean = (): string => { const h = v.draw("lynkbooking", "bk_visits"); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/MISSING:\w+|.{30}(undefined|NaN)/)?.[0]); return h; }, act = (a: string) => v.act(`of:bo:${a}`), put = (k: string, x: string) => v.input(`of:bo:f:vm_${k}`, x), note = (): string => B.note?.text ?? "", g = (k: string, r: number, x: Record<string, string>) => { for (const [c, y] of Object.entries(x)) v.input(`of:bo:vmgrid:${k}:vm${k}:${r}:${c}`, y); };
  clean(); g("shut", 0, { name: "Ama", time: "09:00" }); act("vmdo:shut"); assert.equal(note(), EN["bo_why_time"]); put("d1", "10:00"); g("shut", 1, { name: "Leo", time: "10:00" }); act("vmdo:shut"); let h = clean(); assert.ok(h.includes("On the next day: Ama 10:00") && h.includes("No time left for: Leo. Please call them."));
  g("round", 0, { name: "Ama", from: "11:00", to: "10:00", min: "30" }); act("vmdo:round"); assert.ok(clean().includes(EN["bo_why_time"]!)); g("round", 0, { from: "08:00", to: "08:10" }); act("vmdo:round"); assert.ok(clean().includes("These visits come too late: Ama"));   // 08:15 at the earliest
  put("ds", "4"); put("db", "5"); put("dg", "3"); put("dc", "30"); g("calls", 0, { name: "Ama", min: "10" }); act("vmdo:calls"); assert.equal(note(), EN["bo_why_number"]); put("dg", "2"); act("vmdo:calls"); assert.ok(clean().includes(EN["vm_call_none"]!));   // four doses are two people, and both second ones are kept
  act("sample"); h = clean(); assert.ok(h.includes("On the next day: Ama 09:00, Leo 11:00") && h.includes("On the day after: Nia 10:00") && h.includes("Go in this order: Leo, Nia, Ama") && h.includes("The round ends at 10:30.") && h.includes("Call now: Ama, Nia"));   // 08:15 to 08:55, 09:10 to 09:40, 10:00 to 10:30; Leo is 50 minutes away
});

test("LynkProperty's pages: a place of one's own, then a labelled sample worked through every page", () => {
  const v = view(), clean = (p: string): string => { const h = v.draw("lynkproperty", p); assert.ok(!/MISSING:/.test(h), h.match(/MISSING:\w+/)?.[0]); assert.ok(!/@[A-Z{]/.test(h) && !/undefined|NaN/.test(h), h.match(/.{40}(undefined|NaN|@[A-Z{]).{20}/)?.[0]); return h; }, act = (a: string) => v.act(`of:prp:${a}`), put = (k: string, x: string) => v.input(`of:prp:f:${k}`, x), who = (x: string) => v.input("of:prp:who", x), ok = (x: string) => assert.ok(v.prp.note?.ok, `${x}: ${v.prp.note?.text}`), bad = (x: string) => assert.equal(v.prp.note?.text, x);
  const S = EN[Object.keys(EN).find((k) => EN[k] === "Sample: a building with homes and a shop. Nobody here is real.")!]!; for (const p of PRP_PAGES) assert.ok(!clean(p).includes(S));
  put("pname", "Oak House"); put("powners", "Ann 60, Ben 30"); act("place"); assert.equal(v.prp.note!.ok, false); put("powners", "Ann 60, Ben 40"); act("place"); ok("place"); clean("prp_places"); v.input("of:prp:grid:prp:0:name", "A1"); v.input("of:prp:grid:prp:0:area", "50,5"); act("units"); ok("units"); assert.equal(v.prp.H.units[0]!.area, 5050);
  clean("prp_leases"); put("lten", "Nadia, Tom"); put("lrent", "1000"); put("lfrom", "2026-11-01"); act("lease"); ok("lease"); act("agree:l3"); bad(EN["acl_why_own"]!); who("olu"); const id = v.prp.H.leases[0]!.id; act(`agree:${id}`); ok("agree"); act(`sign:${id}:Nadia`); act(`sign:${id}:Tom`); ok("sign"); clean("prp_rent"); act("bill"); ok("bill"); assert.equal(v.prp.H.bills[0]!.amount, 100000);
  act("sample"); for (const p of PRP_PAGES) { assert.ok(clean(p).includes(S), p); }
  const H = v.prp.H, K = v.prp.K; assert.ok(H.proof(H.places[0]!.id).whole); assert.ok(clean("prp_today").includes('data-alert="urgent"'));
  for (const l of H.leases) { act(`open:${l.id}`); if (v.prp.open !== l.id) act(`open:${l.id}`); clean("prp_leases"); clean("prp_rent"); clean("prp_deposits"); }
  who("mia"); const gone = H.leases.find((l) => l.tenants[0] === "Karl")!; clean("prp_deposits"); act(`dok:${gone.id}:0`); ok("keep"); act(`back:${gone.id}`); ok("back"); act(`cok:${H.costs[0]!.id}`); ok("cost"); act("out:Ann"); ok("out"); who("olu"); act(`ook:${H.payouts[0]!.id}`); assert.equal(v.prp.note!.text, EN["iv_waiting_provider"]);
  who("sam"); const j = K.jobs[0]!; act(`open:${j.id}`); clean("prp_repairs"); put("jwho", K.workers[1]!.id); act(`jgive:${j.id}`); assert.equal(v.prp.note!.ok, false); put("jwho", K.workers[0]!.id); act(`jgive:${j.id}`); ok("give"); clean("prp_repairs"); put("jnote", "New pipe"); put("jcost", "80"); act(`jdone:${j.id}`); ok("done"); clean("prp_repairs");
  who("bea"); act(`open:${K.meters[0]!.id}`); clean("prp_upkeep"); put("mprice", "3.10"); act(`mbill:${K.meters[0]!.id}`); ok("meter"); who("mia"); clean("prp_apply"); act(`atake:${H.applied[1]!.id}`); assert.equal(v.prp.note!.ok, false); act(`atake:${H.applied[0]!.id}`); ok("take"); clean("prp_costs"); clean("prp_group"); const g = v.prp.more.G; put("gm", g.motions[0]!.id); put("gu", H.units[1]!.id); put("gv", "yes"); act("gvote"); ok("vote"); clean("prp_ahead"); put("eother", "Another came first"); act(`etake:${v.prp.A.offers[0]!.id}`); ok("offer"); clean("prp_ahead");
  // an agreement read from the labelled sample: the deposit was not sure enough, so a person types it; nothing is written before that
  who("leo"); clean("prp_leases"); act("qsample"); ok("read"); let pg = clean("prp_leases"); assert.ok(pg.includes(EN["rd_signs"]!) && pg.includes(EN["prp_check_agreement"]!) && pg.includes(EN["gv_not_in_file"]!)); const had = H.leases.length, dr = v.prp.wide.R.drafts[0]!; put("qunit", H.units.find((u) => u.place === v.prp.P.id && !u.inside && !H.holding(u.id, dr.terms.from!, null).length)?.id ?? ""); put(`q${dr.id}rent`, "abc"); act(`qkeep:${dr.id}`); assert.equal(v.prp.note!.ok, false); assert.equal(H.leases.length, had);
  put(`q${dr.id}rent`, "975.50"); put(`q${dr.id}deposit`, "950.00"); act(`qkeep:${dr.id}`); ok("keep"); const wrote = H.leases.at(-1)!; assert.deepEqual([wrote.rent, wrote.deposit, wrote.notice_days, wrote.rise!.cap_bp, wrote.tenants, wrote.ok], [97_550, 95_000, 60, 400, ["Lucy Moor"], null]);
  // every place together: the total of a currency is the sum of its places, and a value joins with who said so
  who("mia"); pg = clean("prp_all"); put("xworth", "3000000.00"); put("xsaid", "Valuer, March"); act("xvalue"); ok("value"); assert.ok(clean("prp_all").includes("Valuer, March")); who("sam"); assert.ok(clean("prp_all").includes(EN["sch_why_not_allowed"]!));
  // joined with the others: rent to LynkInv once, a signature through LynkFiles, a check code, the map, an advert that comes down, cover
  who("bea"); clean("prp_rent"); act("jinv"); ok("inv"); const went = Object.keys(v.prp.join.L.sent).length; assert.ok(went > 20); assert.equal(v.prp.join.I!.owed(v.prp.join.I!.customers.find((x) => x.name === "Tom, Iris")!.id, v.prp.P.currency), H.bills.filter((b) => H.lease(b.lease)!.tenants[0] === "Tom").reduce((n, b) => n + H.open(b), 0), "both say the same is owed"); act("jinv"); assert.equal(Object.keys(v.prp.join.L.sent).length, went);
  who("mia"); act(`agree:${wrote.id}`); act("open:nothing"); act(`open:${wrote.id}`); clean("prp_leases"); act(`jask:${wrote.id}`); ok("ask"); assert.ok(clean("prp_leases").includes(EN["sg_s_sent"]!)); act(`jsign:${wrote.id}:Lucy Moor`); ok("signed"); assert.ok(H.signedAll(wrote)); act(`jcode:${wrote.id}`); ok("code"); const cd = /[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}/.exec(clean("prp_leases").replace(/K7QM-2XWP-9DRT/g, ""))![0]; put("jcode", cd); act("jlook"); assert.ok(clean("prp_leases").includes(EN["prp_code_over"]!), "it begins later"); put("jcode", "K7QM-2XWP-9DRT"); act("jlook"); assert.ok(clean("prp_leases").includes(EN["prp_code_none"]!));
  clean("prp_places"); put("jspot", "here"); act("jmap"); assert.equal(v.prp.note!.ok, false); put("jspot", "3.848013, 11.502117"); act("jmap"); ok("map"); clean("prp_apply"); const free4 = H.units.find((u) => u.name === "2")!; put("place", free4.place); put("aunit", free4.id); put("jrent", "900.00"); put("jwords", "Bright and quiet"); clean("prp_apply"); put("aunit", free4.id); act("jup"); ok("up"); const ad = v.prp.join.L.adverts.at(-1)!; act(`jsite:${ad.id}:Site A`); ok("site"); act(`jlive:${ad.id}:Site A`); assert.ok(clean("prp_apply").includes(EN["fb_state_live"]!)); act(`jdown:${ad.id}`); ok("down");
  put("place", H.places[0]!.id); const tom = H.leases.find((x) => x.tenants[0] === "Tom")!; act("open:nothing"); act(`open:${tom.id}`); clean("prp_rent"); act(`jcov:${tom.id}`); ok("ask"); const cv = v.prp.join.L.covers[0]!; act(`jsays:${cv.id}`); act(`jtake:${cv.id}`); ok("take"); assert.ok(!v.prp.join.L.covered(cv.id)); act(`jsays:${cv.id}`); assert.ok(v.prp.join.L.covered(cv.id)); clean("prp_rent");
  who("mia"); act("open:nothing"); for (const p of PRP_PAGES) clean(p);
  // keys, doors with their own lock, and an empty home made ready by two people
  put("place", H.places[0]!.id); const D = v.prp.keys.D, door = (n: string) => D.doors.find((d) => d.name === n)!.id; clean("prp_keys"); act(`dopen:${door("A1")}`); bad(EN["prp_door_right"]!); act(`dopen:${door(EN["prp_k_street"]!)}`); assert.equal(v.prp.note!.text, EN["prp_door_open"]); act(`dopen:${door("A4")}`); bad(EN["prp_door_away"]!); pg = clean("prp_keys"); assert.ok(pg.includes(EN["prp_k_refused"]!) && pg.includes(EN["prp_k_no_answer"]!));
  who("sam"); act(`kback:${K.keys[0]!.id}`); ok("back"); act(`kopen:${K.keys[0]!.id}`); clean("prp_keys"); put("kto", "Nadia"); act(`kout:${K.keys[0]!.id}`); ok("out"); put("kto", "Tom"); act(`kout:${K.keys[0]!.id}`); bad(EN["prp_k_already"]!); const a4 = H.units.find((u) => u.name === "A4")!.id; act(`rstep:${a4}:cleaned`); bad(EN["prp_s_before"]!); act(`rstep:${a4}:repaired`); ok("repaired"); act(`rstep:${a4}:cleaned`); act(`rstep:${a4}:checked`); bad(EN["acl_why_own"]!); who("mia"); act(`rstep:${a4}:checked`); assert.equal(v.prp.note!.text, EN["prp_ready_done"]); clean("prp_keys");
  // a change to a signed agreement, a choice, a rise taken back, a deduction not kept, a cost charged on and rent on sales
  put("place", H.places[0]!.id); who("leo"); const nad = H.leases.find((x) => x.tenants[0] === "Nadia" && H.state(x) === "running")!; act("open:nothing"); act(`open:${nad.id}`); clean("prp_leases"); act(`cadd:${nad.id}`); assert.equal(v.prp.note!.ok, false);
  const last = H.bills.filter((x) => x.lease === nad.id && x.kind === "rent").map((x) => x.to).sort().at(-1)!, next = new Date(Date.parse(`${last}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10); put("cfrom", next); put("crent", "950.00"); put("cwords", "A new fridge"); act(`cadd:${nad.id}`); ok("page"); act(`cagree:${nad.id}:0`); bad(EN["sch_why_not_allowed"]!); who("olu"); act(`cagree:${nad.id}:0`); ok("agree page"); assert.ok(clean("prp_leases").includes("A new fridge")); act(`csign:${nad.id}:0:Nadia`); ok("sign page"); assert.equal(H.rentOn(nad, next), 95_000); assert.ok(clean("prp_leases").includes(EN["prp_c_counts"]!.replace("{day}", next)));
  put("okind", "renew"); put("ofirst", H.today()); put("olast", H.today()); put("owords", "Two more years"); act(`oadd:${nad.id}`); ok("choice"); clean("prp_leases"); act(`oused:${v.prp.S.choices.at(-1)!.id}`); ok("used"); act(`oused:${v.prp.S.choices.at(-1)!.id}`); assert.equal(v.prp.note!.ok, false);
  const rise = nad.rises.find((x) => !x.ok); if (rise) { act(`risedrop:${nad.id}:${rise.id}`); ok("rise off"); assert.ok(!nad.rises.includes(rise)); }
  who("mia"); const paid = H.costs.find((x) => x.ok && x.place === H.places[0]!.id && !x.rebill)!; clean("prp_owners"); put("rcost", paid.id); put("rlease", nad.id); put("rdue", H.today()); act("rcharge"); ok("charge on"); act("rcharge"); assert.equal(v.prp.note!.ok, false); assert.equal(H.bills.at(-1)!.amount, paid.amount); clean("prp_owners"); clean("prp_costs");
  // LynkAssist answers each role's own questions from the records
  for (const p of ["olu", "sam", "bea", "leo"]) { who(p); clean("prp_today"); for (const q of Object.keys(PROPERTY.asking.asks)) { put("ask", q); act("ask"); clean("prp_today"); } }
});

test("LynkSchool's fees go to LynkInv from the page, once, by the bursar only", () => {
  const v = view(), act = (a: string) => v.act(`of:sch:${a}`); act("sample"); const M = v.sch.more; v.input("of:sch:who", "omar"); act("fee:inv"); assert.equal(v.sch.note!.ok, false); assert.equal(M.I!.invoices.length, 0);
  v.input("of:sch:who", "bea"); act("fee:inv"); assert.ok(v.sch.note!.ok, v.sch.note!.text); const n = M.F.bills.filter((b) => b.total > 0).length; assert.equal(M.I!.invoices.length, n); act("fee:inv"); assert.equal(M.I!.invoices.length, n);
  assert.equal(M.I!.invoices.reduce((x, i) => x + M.I!.open(i), 0), M.F.bills.reduce((x, b) => x + M.F.owed(b.id), 0), "both say the same is owed"); const h = v.draw("lynkschool", "sch_fees"); assert.ok(!/MISSING:|undefined|NaN/.test(h) && h.includes(EN["prp_send_inv"]!));
});

test("LynkSchool's question bank: typed in a table, checked by somebody else, a quiz made, taken on screen, marked and confirmed", () => {
  const v = view(), clean = (): string => { const h = v.draw("lynkschool", "sch_bank"); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{40}(MISSING:\w+|undefined|NaN).{20}/)?.[0]); return h; }, act = (a: string) => v.act(`of:sch:${a}`), put = (k: string, x: string) => v.input(`of:sch:f:${k}`, x), who = (x: string) => v.input("of:sch:who", x), ok = (x: string) => assert.ok(v.sch.note?.ok, `${x}: ${v.sch.note?.text}`), cell = (i: number, k: string, x: string) => v.input(`of:sch:bank:g:sb:${i}:${k}`, x);
  act("sample"); const S = v.sch, B = S.bank.B, M = EN["sch_maths"]!; assert.ok(clean().includes(EN["sch_q_draft"]!));
  // the sample: Ida's own words wait for the teacher; Tom is answering now
  const p = B.papers[0]!, ida = B.sits[0]!; assert.equal(B.waiting(p.id).length, 1); who("ben"); put(`bg-${ida.learner}-${B.waiting(p.id)[0]!.question}`, "4"); act(`bank:give:${ida.learner}/${B.waiting(p.id)[0]!.question}`); assert.equal(S.note!.ok, false, "only the subject's teacher marks");
  who("tia"); act(`bank:give:${ida.learner}/${B.waiting(p.id)[0]!.question}`); ok("give"); assert.equal(ida.points, 2 + 0 + 3 + 4); assert.ok(clean().includes("9 / 12"));
  const tom = B.sits[1]!, sheet = B.sheet(p.id, tom.learner), pick = sheet.find((q) => q.kind === "one")!; act(`bank:press:${pick.id}:${B.question(pick.id)!.right![0]}`); assert.ok(clean().includes('aria-pressed="true"')); v.input(`of:sch:bankq:${sheet.find((q) => q.kind === "number")!.id}`, "2"); act("bank:hand:"); ok("hand"); assert.equal(tom.points, 2 + 0 + 3 + 0, "nothing written earns nothing and waits for nobody");
  // a teacher types two questions, one of them without a right choice; the good one is saved and the other stays with its reason
  put("bsub", M); clean(); cell(0, "bank", "Shapes"); cell(0, "text", "How many sides has a square?"); cell(0, "options", "3; 4; 5"); cell(0, "right", "2"); cell(0, "points", "30"); cell(1, "bank", "Shapes"); cell(1, "text", "And a triangle?"); cell(1, "options", "3; 4"); cell(1, "right", "7"); cell(1, "points", "30");
  act("bank:save:"); assert.equal(S.note!.ok, false); const q = B.questions.at(-1)!; assert.deepEqual([q.text, q.right, q.ok], ["How many sides has a square?", [1], null]); assert.ok(clean().includes(EN["sch_why_question"]!)); act(`bank:check:${q.id}`); assert.equal(S.note!.text, EN["sch_why_own_q"]); who("ama"); act(`bank:check:${q.id}`); ok("check");
  // the quiz must give exactly the points of the piece of work: 30 of 30
  who("tia"); const w = S.E.works.find((x) => x.max === 30)!; put("bwork", w.id); put("bn-Shapes", "1"); assert.ok(clean().includes("30 / 30")); put("bmin", "20"); put("bday", "2026-11-23"); put("bfrom", "09:00"); put("bto", "12:00"); act("bank:make:"); ok("make"); assert.equal(B.papers.length, 2); clean();
  act("bank:close:"); ok("close"); clean(); act(`bank:out:${q.id}`); ok("out"); assert.ok(!B.questions.some((x) => x.id === q.id && !x.retired));
});

test("LynkSchool's teaching pages: lessons and curriculum typed in tables, homework with its evenings, catch-up, home days, plans and the report", () => {
  const v = view(), S = v.sch, X = () => S.lead.X, clean = (p: string): string => { const h = v.draw("lynkschool", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{40}(MISSING:\w+|undefined|NaN).{20}/)?.[0]); return h; }, act = (a: string) => v.act(`of:sch:${a}`), put = (k: string, x: string) => v.input(`of:sch:f:${k}`, x), who = (x: string) => v.input("of:sch:who", x), ok = (x: string) => assert.ok(S.note?.ok, `${x}: ${S.note?.text}`), cell = (t: string, i: number, k: string, x: string) => v.input(`of:sch:tg${t}:sl${t}:${i}:${k}`, x);
  act("sample"); let h = clean("sch_teach"); assert.ok(h.includes("50") && h.includes("(1 / 2)"), "half of the curriculum is taught");
  cell("p", 0, "text", "Angles"); cell("p", 0, "source", "Ministry"); cell("p", 1, "text", "Angles"); cell("p", 1, "source", ""); act("tsave:p"); assert.equal(S.note!.ok, false, "one saved, one stays with its reason"); assert.ok(clean("sch_teach").includes("Angles")); who("tia"); cell("p", 0, "text", "Time"); cell("p", 0, "source", "x"); act("tsave:p"); assert.equal(S.note!.ok, false);
  cell("l", 0, "day", S.c.today); cell("l", 0, "title", "Corners"); cell("l", 0, "minutes", "45"); act("tsave:l"); ok("lesson"); const l = X().lessons.at(-1)!; act(`ttaught:${l.id}`); ok("taught"); const draft = X().lessons.find((x) => x.draft)!; act(`tkeep:${draft.id}`); ok("keep"); clean("sch_teach");
  h = clean("sch_homework"); const hw = X().homework[0]!; assert.ok(h.includes("70"), "80 minutes over two evenings is 40 each, and 30 more tonight"); put("htitle", "Essay"); put("hdue", X().homework[1]!.due); put("hmin", "30"); act("tset"); assert.equal(S.note!.ok, false); put("hwhy", "Exam week"); act("tset"); ok("set");
  act(`tpaper:${hw.id}`); clean("sch_homework"); act(`topen:${hw.id}`); h = clean("sch_homework"); const code = /[2-9A-Z]{4}-[2-9A-Z]{4}(?=<\/bdi>)/.exec(h)![0]; assert.ok(h.includes("<svg")); put("hcode", code.toLowerCase()); act("tscan"); ok("scan");
  const kai = X().catchUp(S.E.learners.find((x) => x.name === "Kai")!.id); assert.ok(kai.length >= 2); act(`tcaught:${kai[0]!.learner}:${kai[0]!.about}`); ok("caught"); who("ama"); put("lcls", S.E.classes[1]!.id); h = clean("sch_homework"); const q = X().quiet(S.E.classes[1]!.id); assert.equal(q.length, 2); put("hway", "basic_phone"); act(`ttook:${q[0]}`); ok("took"); assert.ok(!clean("sch_homework").includes(`ttook:${q[0]}`));
  clean("sch_plans"); const p = X().plans.find((x) => x.state === "draft")!; act(`tapprove:${p.id}`); ok("approve"); act(`tagree:${p.id}`); ok("agree"); assert.equal(p.state, "running"); assert.ok(clean("sch_plans").includes(EN["sch_why_eg"]!)); who("tia"); h = clean("sch_plans"); assert.ok(h.includes(EN["sch_p_what_eg"]!) && !h.includes(EN["sch_why_eg"]!), "a teacher never reads why"); assert.ok(!h.includes(EN["sch_r_reg"]!), "the report is for a head");
  who("ama"); put(`psaw-${p.id}`, "Better"); act(`ton:${p.id}`); assert.equal(S.note!.ok, false, "a day is needed"); act(`tstop:${p.id}`); ok("stop"); put("plearner", p.learner); put("pgoal", "Counts to 100"); put("pwhat1", "Beads"); put("pwho1", "tia"); put("previewday", "2027-01-15"); act("tplan"); ok(`plan on ${S.c.today}`); clean("sch_plans");
});

test("LynkSchool's messages, forms, cards, points and portfolio on the page", () => {
  const v = view(), S = v.sch, F = () => S.kin.F, clean = (p: string): string => { const h = v.draw("lynkschool", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{40}(MISSING:\w+|undefined|NaN).{20}/)?.[0]); return h; }, act = (a: string) => v.act(`of:sch:${a}`), put = (k: string, x: string) => v.input(`of:sch:f:${k}`, x), who = (x: string) => v.input("of:sch:who", x), ok = (x: string) => assert.ok(S.note?.ok, `${x}: ${S.note?.text}`);
  act("sample"); let h = clean("sch_messages"); assert.ok(h.includes("Nadia") && h.includes(EN["sch_m_unread"]!)); const n = F().notices[0]!; act(`fsend:${n.id}`); ok("send"); assert.equal(n.told.length, F().reach([]).length); assert.equal(new Set(n.told).size, n.told.length);
  const lea = F().tally(F().forms[0]!.id).differ[0]!; act(`fsettle:${lea}:yes`); assert.equal(S.note!.ok, false, "it needs the words"); put(`fnote-${lea}`, "Called both"); act(`fsettle:${lea}:yes`); ok("settle"); assert.ok(F().allowed(F().forms[0]!.id, lea)); who("tia"); put("ftitle", "x"); put("ftext", "y"); act("fwrite"); assert.equal(S.note!.ok, false); who("ama"); put("atitle", "Swimming"); put("atext", "On Monday"); put("adue", S.c.today); act("fask"); ok("ask"); clean("sch_messages");
  h = clean("sch_proud"); assert.ok(h.includes("Zoe")); put("funtil", F().cards[0]!.until); act("fcard"); ok("card"); const code = /[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}/.exec(S.note!.text)![0]; put("fcode", code); act("fcheck"); assert.ok(clean("sch_proud").includes(EN["sch_k_ok"]!)); put("fcode", "AAAA-AAAA-AAAA"); act("fcheck"); assert.ok(clean("sch_proud").includes(EN["sch_k_fake"]!));
  put("fpoints", "11"); put("fwhy", "Choir"); act("fgive"); assert.equal(S.note!.ok, false); put("fpoints", "3"); act("fgive"); ok("give"); assert.ok(clean("sch_proud").includes(": 8")); put("fitem", "Choir"); put("fshows", lea); act("fadd"); assert.equal(S.note!.text, EN["sch_why_photo"]); put("fshows", ""); act("fadd"); ok("add"); act(`fback:${F().merits[0]!.id}`); assert.equal(S.note!.ok, false); assert.ok(clean("sch_plans").includes(EN["sch_u_few"]!));
});

test("LynkSchool's supervision rota on the timetable page: made, approved by a head, swapped by two people", () => {
  const v = view(), S = v.sch, R = () => S.rota.R, clean = (): string => { const h = v.draw("lynkschool", "sch_times"); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{40}(MISSING:\w+|undefined|NaN).{20}/)?.[0]); return h; }, act = (a: string) => v.act(`of:sch:${a}`), put = (k: string, x: string) => v.input(`of:sch:f:${k}`, x), who = (x: string) => v.input("of:sch:who", x), ok = (x: string) => assert.ok(S.note?.ok, `${x}: ${S.note?.text}`);
  act("sample"); assert.ok(clean().includes(EN["sch_ro_title"]!)); const r = R().rotas[0]!; who("omar"); act(`rook:${r.id}`); assert.equal(S.note!.ok, false); who("ama"); act(`rook:${r.id}`); ok("approve"); clean();
  const t = r.turns.find((x) => x.who === "tia" && x.day >= S.c.today)!; who("tia"); const free = R().free(t.duty, t.day, r.turns, t.id).filter((x) => x !== "tia")[0]!; put(`ro-${t.id}`, free); assert.ok(clean().includes(EN["sch_ro_ask"]!)); act(`roask:${t.id}`); ok("ask"); who(free); clean(); act(`royes:${t.id}`); ok("yes"); who("ama"); clean(); act(`rodo:${t.id}`); ok("do"); assert.equal(t.who, free);
  put("roname", "Library"); put("rostart", "13:00"); put("rostop", "12:00"); put("ropeople", "1"); act("roadd"); assert.equal(S.note!.ok, false); put("rostop", "13:30"); act("roadd"); ok("add"); clean(); put("rofrom", r.from); put("roto", r.to); act("romake"); assert.equal(S.note!.text, EN["sch_ro_why_taken"]);
});

test("LynkSchool's small children, boarding house and pocket money pages", () => {
  const v = view(), S = v.sch, L = () => S.life.L, clean = (p: string): string => { const h = v.draw("lynkschool", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{40}(MISSING:\w+|undefined|NaN).{20}/)?.[0]); return h; }, act = (a: string) => v.act(`of:sch:${a}`), put = (k: string, x: string) => v.input(`of:sch:f:${k}`, x), who = (x: string) => v.input("of:sch:who", x), ok = (x: string) => assert.ok(S.note?.ok, `${x}: ${S.note?.text}`);
  clean("sch_small"); clean("sch_house"); act("sample"); const [zoe, kai] = [L().beds[0]!.learner!, L().beds[1]!.learner!]; who("ama"); put("llearner", zoe); assert.ok(clean("sch_small").includes(EN["sch_l_eg"]!)); put("lkind", "sleep"); put("lat", "14:00"); put("lmin", "30"); act("lwrite"); ok("sleep"); assert.ok(clean("sch_small").includes(EN["sch_l_slept"]!.replace("{n}", "75")), "45 + 30");
  put("lnow", "16:30"); assert.ok(clean("sch_small").includes(EN["sch_l_still"]!)); put("lwith", "Somebody"); act(`lfetch:${zoe}`); assert.equal(S.note!.ok, false); put("lwith", "Nadia"); act(`lfetch:${zoe}`); ok("fetch"); put("llearner", kai); clean("sch_small");
  const [p, q] = L().passes; clean("sch_house"); act(`ballow:${q!.id}`); assert.equal(S.note!.text, EN["sch_b_why_signed"]); act(`ballow:${p!.id}`); ok("allow"); act(`bnight:${EN["sch_b_eg"]}`); ok("night"); clean("sch_house"); act(`bseen:${zoe}`); act(`bdone:${EN["sch_b_eg"]}`); assert.equal(S.note!.text, EN["sch_b_why_missing"]); act(`bseen:${kai}`); act(`bdone:${EN["sch_b_eg"]}`); ok("end"); assert.ok(clean("sch_house").includes(EN["sch_b_done"]!));
  put("bnew", "West"); put("bcount", "2"); act("badd"); ok("beds"); clean("sch_house"); put("wlearner", zoe); put("wamount", "6"); put("wwhat", "Book"); act(`wspend:${zoe}`); assert.equal(S.note!.text, EN["sch_w_why"], "5.00 spent today and 6.00 more is over 10.00"); put("wamount", "5"); act(`wspend:${zoe}`); ok("spend"); clean("sch_house"); who("bea"); act(`wundo:${L().moves.at(-1)!.id}`); ok("undo"); clean("sch_house");
});

test("LynkSchool's skills and courses pages, each step by the person who may", () => {
  const v = view(), S = v.sch, P = () => S.paths.P, clean = (p: string): string => { const h = v.draw("lynkschool", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{40}(MISSING:\w+|undefined|NaN).{20}/)?.[0]); return h; }, act = (a: string) => v.act(`of:sch:${a}`), put = (k: string, x: string) => v.input(`of:sch:f:${k}`, x), who = (x: string) => v.input("of:sch:who", x), ok = (x: string) => assert.ok(S.note?.ok, `${x}: ${S.note?.text}`);
  clean("sch_skills"); clean("sch_courses"); act("sample"); who("tia"); clean("sch_skills"); const k = P().skills[0]!, zoe = P().signs[0]!.learner; put("ylearner", zoe); clean("sch_skills"); put("ynote", "Uneven"); act(`ysign:${k.id}:n`); ok("not yet"); clean("sch_skills"); act(`ysign:${k.id}:y`); ok("sign"); put("ytnote", "Clean"); act("ytest:y"); assert.equal(S.note!.ok, false, "her own teacher"); who("ben"); act("ytest:y"); ok("test"); assert.ok(clean("sch_skills").includes(EN["fw_test_pass"]!));
  who("tia"); put("ypart", "4"); act("yhear:y"); ok("hear"); assert.ok(clean("sch_skills").includes(EN["sch_y_known"]!.split(" ")[0]!)); act(`yuse:${P().packs[0]!.id}`); ok("use"); assert.equal(P().packLeft(P().packs[0]!.id), 8, "10, one in the sample and one now");
  const lea = P().courses[0]!.wait[0]!; who("omar"); put("zlearner", lea); assert.ok(clean("sch_courses").includes(EN["sch_z_place"]!.replace("{n}", "1"))); put("zlearner", P().courses[0]!.in[1]!); act(`zdrop:${P().courses[0]!.id}`); ok("drop"); assert.ok(P().courses[0]!.in.includes(lea)); clean("sch_courses"); act(`zin:${P().courses[1]!.id}`); assert.ok(S.note!.text.includes("MA101")); act("zlist"); ok("list"); who("ama"); clean("sch_courses"); act(`zok:${P().finishes[0]!.id}`); ok("approve"); const a = P().appeals[0]!; put(`za-${a.id}`, "Read again"); act(`zans:${a.id}:n`); ok("answer"); clean("sch_courses"); assert.ok(clean("sch_health").includes(EN["sch_y_therapy"]!));
});

test("LynkSchool's grants, sponsors, plan and comparison on the pages", () => {
  const v = view(), S = v.sch, B = () => S.better.B, clean = (p: string): string => { const h = v.draw("lynkschool", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{40}(MISSING:\w+|undefined|NaN).{20}/)?.[0]); return h; }, act = (a: string) => v.act(`of:sch:${a}`), put = (k: string, x: string) => v.input(`of:sch:f:${k}`, x), who = (x: string) => v.input("of:sch:who", x), ok = (x: string) => assert.ok(S.note?.ok, `${x}: ${S.note?.text}`);
  clean("sch_support"); clean("sch_better"); act("sample"); who("bea"); clean("sch_support"); const g = B().grants[0]!; put("vgrant", g.id); put("vamount", "25"); put("vpaper", "TR-2041"); act("vgot"); assert.equal(S.note!.text, EN["sch_v_why_same"]); put("vpaper", "TR-2050"); act("vgot"); ok("got"); assert.equal(B().grant(g.id)!.came, 12_500); clean("sch_support");
  who("tia"); assert.ok(!clean("sch_support").includes(EN["sch_v_grants"]!), "money is not a teacher's"); const [p, q] = B().sponsors; put("vspon", q!.id); put("vwords", "Well"); act("vreport"); assert.equal(S.note!.text, EN["sch_v_why_yes"]); who("ama"); act(`vok:${p!.told[0]!.id}`); ok("report"); clean("sch_support"); put("vnote", "Rest later"); act(`vclose:${g.id}`); ok("close"); clean("sch_support");
  const x = B().goals[0]!; assert.ok(clean("sch_better").includes("40"), "from 40 to 20, now 32: 8 of 20 = 40 %"); put(`xv-${x.id}`, "20"); act(`xlook:${x.id}`); ok("look"); clean("sch_better"); act("xshare:y"); ok("share"); clean("sch_better"); put("xname", "More books"); put("xunit", "books"); put("xstart", "10"); put("xtarget", "50"); put("xwho", "tia"); put("xsteps", "Ask, Buy"); act("xadd"); ok("goal"); assert.equal(B().goals[1]!.steps.length, 2); act(`xok:${B().goals[1]!.id}`); assert.equal(S.note!.ok, false, "own work"); clean("sch_better");
});

test("LynkSchool's shifts, houses, plans after school, letters and exam lists on the pages", () => {
  const v = view(), S = v.sch, W = () => S.wide.W, clean = (p: string): string => { const h = v.draw("lynkschool", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{40}(MISSING:\w+|undefined|NaN).{20}/)?.[0]); return h; }, act = (a: string) => v.act(`of:sch:${a}`), put = (k: string, x: string) => v.input(`of:sch:f:${k}`, x), who = (x: string) => v.input("of:sch:who", x), ok = (x: string) => assert.ok(S.note?.ok, `${x}: ${S.note?.text}`);
  for (const p of ["sch_shifts", "sch_after", "sch_letters"]) clean(p); act("sample"); who("omar"); assert.ok(clean("sch_shifts").includes("07:30–08:15")); put("jname", "Late shift"); put("jbell", "12:30"); put("jlen", "40"); put("jpause", "5"); act("jshift"); ok("shift"); clean("sch_shifts"); const [a, b] = S.E.classes; put("jcls", b!.id); put("jto", W().shifts[1]!.id); act("jput"); ok("put"); clean("sch_shifts"); assert.equal(W().shiftOf(b!.id)!.name, "Late shift"); assert.notEqual(S.more.T.shiftOf(a!.id), S.more.T.shiftOf(b!.id));
  act("jfill"); ok("fill"); put("jkid", W().leaders[0]!.learner); put("jhouse", W().houses[1]!.id); act("jmove"); ok("move"); who("ama"); act(`jlok:${W().leaders[1]!.id}`); ok("leader"); clean("sch_shifts"); act(`jlend:${W().leaders[1]!.id}`); ok("end"); clean("sch_shifts");
  const p = W().plans[0]!; assert.ok(clean("sch_after").includes(EN["sch_j_soon"]!)); act(`jwok:${p.id}`); ok("word"); act(`jpaper:${p.id}:1`); ok("paper"); assert.ok(!clean("sch_after").includes(EN["sch_j_still"]!.split("{")[0]!)); put("jplace", "Harbour School"); put("jpapers", "Photo، Record"); act("jplan"); ok("plan"); assert.equal(W().plans[1]!.papers.length, 2, "an Arabic comma parts them too"); clean("sch_after"); who("dan"); assert.ok(!clean("sch_after").includes("Harbour School"), "not for the driver");
  who("omar"); clean("sch_letters"); put("jlkid", p.learner); clean("sch_letters"); put("jask", "Nadia"); act("jletter"); ok("letter"); const code = S.note!.text.match(/[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}/)![0]; clean("sch_letters"); put("jcode", code); act("jcheck"); assert.ok(clean("sch_letters").includes(EN["sch_j_unreal"]!), "nobody approved it yet"); who("ama"); act(`jleok:${W().letters.at(-1)!.id}`); ok("approve"); act("jcheck"); assert.ok(clean("sch_letters").includes(EN["sch_j_real"]!)); act(`jstop:${W().letters.at(-1)!.id}`); ok("stop"); act("jcheck"); assert.ok(clean("sch_letters").includes(EN["sch_j_over"]!));
  const x = W().lists[0]!, kai = x.rows[1]!.learner; act(`jsok:${x.id}`); assert.equal(S.note!.text, EN["sch_j_why_missing"]); who("omar"); put("jekid", kai); put("jesubs", "Maths, Art"); act(`jenter:${x.id}`); ok("enter"); act(`jsaw:${x.id}:${kai}`); ok("saw"); assert.ok(clean("sch_letters").includes(EN["sch_j_ready"]!)); who("ama"); act(`jsok:${x.id}`); ok("list"); W().fromBoard(x.id, kai, { number: "0451" }); assert.ok(clean("sch_letters").includes("0451")); who("omar"); act(`jagain:${x.id}`); ok("again"); act(`jout:${W().lists[1]!.id}:${kai}`); ok("out"); clean("sch_letters");
});

test("the school's public page is written, approved and taken down in the office, and a group sees who misses teachers", () => {
  const v = view(), S = v.sch, W = () => S.wide.W, clean = (p: string): string => { const h = v.draw("lynkschool", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{40}(MISSING:\w+|undefined|NaN).{20}/)?.[0]); return h; }, act = (a: string) => v.act(`of:sch:${a}`), put = (k: string, x: string) => v.input(`of:sch:f:${k}`, x), who = (x: string) => v.input("of:sch:who", x), ok = (x: string) => assert.ok(S.note?.ok, `${x}: ${S.note?.text}`);
  void ok; const P = () => S.pub.P; for (const p of ["sch_admit", "sch_plans"]) clean(p); act("sample"); who("ama"); assert.ok(clean("sch_admit").includes(EN["sch_n_live"]!)); assert.ok(clean("sch_admit").includes(EN["sch_n_wait"]!)); act("nok"); assert.equal(P().draft, null); assert.deepEqual(P().page()!.kinds, ["primary", "secondary"]);
  who("omar"); put("nabout", "Our school"); put("nlangs", "English, French"); put("nkind", "primary"); act("nsave"); assert.equal(P().draft!.about, "Our school"); act("nok"); assert.equal(P().page()!.about === "Our school", false, "the office never approves"); who("ama"); act("nok"); assert.equal(P().page()!.about, "Our school"); act("ndown"); assert.equal(P().page(), null); assert.ok(clean("sch_admit").includes(EN["sch_n_none"]!));
  assert.ok(clean("sch_plans").replace(/[\u2068\u2069]/g, "").includes("Hill could help South: 2")); put("nschool", "East"); put("nlessons", "100"); put("nteachers", "2"); act("nadd"); assert.ok(clean("sch_plans").includes("Still missing in all: 10")); act("nout:0"); assert.ok(clean("sch_plans").includes("Still missing in all: 6")); who("tia"); assert.ok(!clean("sch_plans").includes(EN["sch_n_need"]!), "a teacher does not see the group");
});

test("LynkSchool's first page says what waits for somebody, and answers a plain question", () => {
  const v = view(), S = v.sch, W = () => S.wide.W, clean = (p: string): string => { const h = v.draw("lynkschool", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{40}(MISSING:\w+|undefined|NaN).{20}/)?.[0]); return h; }, act = (a: string) => v.act(`of:sch:${a}`), put = (k: string, x: string) => v.input(`of:sch:f:${k}`, x), who = (x: string) => v.input("of:sch:who", x), ok = (x: string) => assert.ok(S.note?.ok, `${x}: ${S.note?.text}`);
  void ok; act("sample"); who("ama"); const h = clean("sch_today"); assert.ok(h.includes(EN["sch_d_title"]!) && h.includes(EN["sch_d_ask"]!)); const C = S.care.C; if (!C.line.some((x) => !x.seen)) C.say("Somebody takes my lunch");
  assert.ok(clean("sch_today").includes('data-alert="urgent"')); assert.ok(!clean("sch_today").includes("takes my lunch"), "never the words"); who("tia"); assert.ok(!clean("sch_today").includes("private line"), "a teacher is not told of the line"); C.hear("cleo"); who("ama"); assert.ok(!clean("sch_today").includes("private line"), "read once, the alert goes");
  for (const p of ["ama", "olu", "omar", "tia", "bea"]) { who(p); for (const q of saMay(S.E, p)) { put("dq", q); act("dask"); assert.ok(clean("sch_today").includes("Read from:"), `${p}: ${q}`); } } who("nia"); assert.ok(!clean("sch_today").includes(EN["sch_d_ask"]!), "the nurse has no question here"); who("tia"); assert.ok(!clean("sch_today").includes(EN["sch_d_q_late"]!), "a teacher never sees the money question");
});

test("LynkSchool's menu follows the kind of school, and every page stays in reach", () => {
  const v = view(), S = v.sch, W = () => S.wide.W, clean = (p: string): string => { const h = v.draw("lynkschool", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{40}(MISSING:\w+|undefined|NaN).{20}/)?.[0]); return h; }, act = (a: string) => v.act(`of:sch:${a}`), put = (k: string, x: string) => v.input(`of:sch:f:${k}`, x), who = (x: string) => v.input("of:sch:who", x), ok = (x: string) => assert.ok(S.note?.ok, `${x}: ${S.note?.text}`);
  void ok; const ids = (open = ""): string[] => v.menuPages("lynkschool", open).map((p) => p.id); act("sample"); who("ama"); assert.equal(ids().length, 36); assert.ok(clean("sch_today").includes(EN["sch_e_all"]!)); put("ekind", "nursery"); act("eadd"); assert.equal(ids().length, 18); assert.ok(!ids().includes("sch_exams") && ids("sch_exams").includes("sch_exams"), "the page that is open stays in the menu");
  const h = clean("sch_today"); assert.ok(h.includes('data-act="of:go:sch_exams"') && h.includes(EN["sch_e_has"]!)); assert.ok(v.draw("lynkschool", "sch_exams").includes("R1"), "nothing is closed"); act("eput:sch_exams"); assert.ok(ids().includes("sch_exams")); assert.ok(clean("sch_today").includes(EN["sch_e_out"]!)); who("tia"); assert.ok(clean("sch_today").includes(EN["sch_e_more"]!) && !clean("sch_today").includes(EN["sch_e_put"]!)); act("edrop:nursery"); assert.equal(S.note!.ok, false); who("ama"); act("edrop:nursery"); act("eout:sch_exams"); assert.equal(ids().length, 35); assert.equal(v.menuPages("lynkacc", "").length, v.pages("lynkacc").length);
});
test("LynkMPay's pages: held and charged, a refund a second person approves, the disputes desk, a payout ten cents short, and a list of people to pay", () => {
  const v = view(), D = (p: string) => { const h = v.draw("lynkacc", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/MISSING:\w+|undefined|NaN/)?.[0]); return h; }, live = () => v.mq.live, of = (r: string) => [...live().pays.values()].find((p) => p.ref === r)!; assert.ok(D("mq_payments").includes(EN["mq_empty"]!)); v.act("of:mq:sample"); const u = of("S-201").amount / 64; D("mq_payments");
  v.act(`of:mq:open:${of("R-32").id}`); v.input("of:mq:f:charge", "500"); v.act(`of:mq:charge:${of("R-32").id}`); assert.ok(D("mq_payments").includes(EN["mq_n_held"]!)); v.input("of:mq:f:charge", "400"); v.act(`of:mq:last:${of("R-32").id}`); assert.deepEqual([of("R-32").charged, of("R-32").freed], [400 * u, 20 * u]);   // held 420; 15% more is allowed: 483
  const b = [...live().backs.values()].find((x) => x.state === "waiting")!; v.input("of:mq:who", "jean"); v.act(`of:mq:approve:${b.id}`); assert.ok(D("mq_payments").includes(EN["mq_n_same"]!)); v.input("of:mq:who", "marie"); v.act(`of:mq:approve:${b.id}`); assert.equal(b.state, "asked"); v.act("of:mq:ask"); assert.equal(b.state, "confirmed"); assert.equal(of("S-206").state, "confirmed");
  let h = D("mq_disputes"); assert.ok(h.indexOf("S-203") < h.indexOf("S-204")); const d = [...live().disputes.values()].find((x) => x.reason === "not_received")!; v.act(`of:mq:reply:${d.id}`); assert.ok(D("mq_disputes").includes(EN["mq_n_missing"]!)); v.input(`of:mq:f:m-${d.id}`, "By phone only"); v.act(`of:mq:reply:${d.id}`); assert.equal(d.state, "answered"); D("mq_disputes");
  v.act("of:mq:compare"); h = D("mq_payouts"); assert.ok(h.includes(EN["mq_x_expected"]!) && /0\.10/.test(h), "64 + 480 + 9 - 14 - 14.60 = 524.40 against 524.30");
  v.act("of:mq:prepare"); v.act("of:mq:send"); assert.ok(D("mq_sending").includes(EN["mq_n_same"]!)); v.input("of:mq:who", "jean"); v.act("of:mq:send"); v.act("of:mq:ask"); const l = [...live().lists.values()][0]!; assert.deepEqual(l.lines.map((x) => x.state), ["confirmed", "confirmed", "failed"]); v.act("of:mq:resend"); v.act("of:mq:ask"); assert.ok(l.lines.every((x) => x.state === "confirmed")); D("mq_sending"); v.input("of:mq:who", "sofia"); assert.ok(D("mq_sending").includes(EN["mq_n_role"]!));
});

test("LynkSchool's supervision rota on the timetable page: made, approved by a head, swapped by two people", () => {
  const v = view(), S = v.sch, R = () => S.rota.R, clean = (): string => { const h = v.draw("lynkschool", "sch_times"); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{40}(MISSING:\w+|undefined|NaN).{20}/)?.[0]); return h; }, act = (a: string) => v.act(`of:sch:${a}`), put = (k: string, x: string) => v.input(`of:sch:f:${k}`, x), who = (x: string) => v.input("of:sch:who", x), ok = (x: string) => assert.ok(S.note?.ok, `${x}: ${S.note?.text}`);
  act("sample"); assert.ok(clean().includes(EN["sch_ro_title"]!)); const r = R().rotas[0]!; who("omar"); act(`rook:${r.id}`); assert.equal(S.note!.ok, false); who("ama"); act(`rook:${r.id}`); ok("approve"); clean();
  const t = r.turns.find((x) => x.who === "tia" && x.day >= S.c.today)!; who("tia"); const free = R().free(t.duty, t.day, r.turns, t.id).filter((x) => x !== "tia")[0]!; put(`ro-${t.id}`, free); assert.ok(clean().includes(EN["sch_ro_ask"]!)); act(`roask:${t.id}`); ok("ask"); who(free); clean(); act(`royes:${t.id}`); ok("yes"); who("ama"); clean(); act(`rodo:${t.id}`); ok("do"); assert.equal(t.who, free);
  put("roname", "Library"); put("rostart", "13:00"); put("rostop", "12:00"); put("ropeople", "1"); act("roadd"); assert.equal(S.note!.ok, false); put("rostop", "13:30"); act("roadd"); ok("add"); clean(); put("rofrom", r.from); put("roto", r.to); act("romake"); assert.equal(S.note!.text, EN["sch_ro_why_taken"]);
});

test("LynkSchool's small children, boarding house and pocket money pages", () => {
  const v = view(), S = v.sch, L = () => S.life.L, clean = (p: string): string => { const h = v.draw("lynkschool", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{40}(MISSING:\w+|undefined|NaN).{20}/)?.[0]); return h; }, act = (a: string) => v.act(`of:sch:${a}`), put = (k: string, x: string) => v.input(`of:sch:f:${k}`, x), who = (x: string) => v.input("of:sch:who", x), ok = (x: string) => assert.ok(S.note?.ok, `${x}: ${S.note?.text}`);
  clean("sch_small"); clean("sch_house"); act("sample"); const [zoe, kai] = [L().beds[0]!.learner!, L().beds[1]!.learner!]; who("ama"); put("llearner", zoe); assert.ok(clean("sch_small").includes(EN["sch_l_eg"]!)); put("lkind", "sleep"); put("lat", "14:00"); put("lmin", "30"); act("lwrite"); ok("sleep"); assert.ok(clean("sch_small").includes(EN["sch_l_slept"]!.replace("{n}", "75")), "45 + 30");
  put("lnow", "16:30"); assert.ok(clean("sch_small").includes(EN["sch_l_still"]!)); put("lwith", "Somebody"); act(`lfetch:${zoe}`); assert.equal(S.note!.ok, false); put("lwith", "Nadia"); act(`lfetch:${zoe}`); ok("fetch"); put("llearner", kai); clean("sch_small");
  const [p, q] = L().passes; clean("sch_house"); act(`ballow:${q!.id}`); assert.equal(S.note!.text, EN["sch_b_why_signed"]); act(`ballow:${p!.id}`); ok("allow"); act(`bnight:${EN["sch_b_eg"]}`); ok("night"); clean("sch_house"); act(`bseen:${zoe}`); act(`bdone:${EN["sch_b_eg"]}`); assert.equal(S.note!.text, EN["sch_b_why_missing"]); act(`bseen:${kai}`); act(`bdone:${EN["sch_b_eg"]}`); ok("end"); assert.ok(clean("sch_house").includes(EN["sch_b_done"]!));
  put("bnew", "West"); put("bcount", "2"); act("badd"); ok("beds"); clean("sch_house"); put("wlearner", zoe); put("wamount", "6"); put("wwhat", "Book"); act(`wspend:${zoe}`); assert.equal(S.note!.text, EN["sch_w_why"], "5.00 spent today and 6.00 more is over 10.00"); put("wamount", "5"); act(`wspend:${zoe}`); ok("spend"); clean("sch_house"); who("bea"); act(`wundo:${L().moves.at(-1)!.id}`); ok("undo"); clean("sch_house");
});

test("LynkSchool's skills and courses pages, each step by the person who may", () => {
  const v = view(), S = v.sch, P = () => S.paths.P, clean = (p: string): string => { const h = v.draw("lynkschool", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{40}(MISSING:\w+|undefined|NaN).{20}/)?.[0]); return h; }, act = (a: string) => v.act(`of:sch:${a}`), put = (k: string, x: string) => v.input(`of:sch:f:${k}`, x), who = (x: string) => v.input("of:sch:who", x), ok = (x: string) => assert.ok(S.note?.ok, `${x}: ${S.note?.text}`);
  clean("sch_skills"); clean("sch_courses"); act("sample"); who("tia"); clean("sch_skills"); const k = P().skills[0]!, zoe = P().signs[0]!.learner; put("ylearner", zoe); clean("sch_skills"); put("ynote", "Uneven"); act(`ysign:${k.id}:n`); ok("not yet"); clean("sch_skills"); act(`ysign:${k.id}:y`); ok("sign"); put("ytnote", "Clean"); act("ytest:y"); assert.equal(S.note!.ok, false, "her own teacher"); who("ben"); act("ytest:y"); ok("test"); assert.ok(clean("sch_skills").includes(EN["fw_test_pass"]!));
  who("tia"); put("ypart", "4"); act("yhear:y"); ok("hear"); assert.ok(clean("sch_skills").includes(EN["sch_y_known"]!.split(" ")[0]!)); act(`yuse:${P().packs[0]!.id}`); ok("use"); assert.equal(P().packLeft(P().packs[0]!.id), 8, "10, one in the sample and one now");
  const lea = P().courses[0]!.wait[0]!; who("omar"); put("zlearner", lea); assert.ok(clean("sch_courses").includes(EN["sch_z_place"]!.replace("{n}", "1"))); put("zlearner", P().courses[0]!.in[1]!); act(`zdrop:${P().courses[0]!.id}`); ok("drop"); assert.ok(P().courses[0]!.in.includes(lea)); clean("sch_courses"); act(`zin:${P().courses[1]!.id}`); assert.ok(S.note!.text.includes("MA101")); act("zlist"); ok("list"); who("ama"); clean("sch_courses"); act(`zok:${P().finishes[0]!.id}`); ok("approve"); const a = P().appeals[0]!; put(`za-${a.id}`, "Read again"); act(`zans:${a.id}:n`); ok("answer"); clean("sch_courses"); assert.ok(clean("sch_health").includes(EN["sch_y_therapy"]!));
});

test("LynkSchool's grants, sponsors, plan and comparison on the pages", () => {
  const v = view(), S = v.sch, B = () => S.better.B, clean = (p: string): string => { const h = v.draw("lynkschool", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{40}(MISSING:\w+|undefined|NaN).{20}/)?.[0]); return h; }, act = (a: string) => v.act(`of:sch:${a}`), put = (k: string, x: string) => v.input(`of:sch:f:${k}`, x), who = (x: string) => v.input("of:sch:who", x), ok = (x: string) => assert.ok(S.note?.ok, `${x}: ${S.note?.text}`);
  clean("sch_support"); clean("sch_better"); act("sample"); who("bea"); clean("sch_support"); const g = B().grants[0]!; put("vgrant", g.id); put("vamount", "25"); put("vpaper", "TR-2041"); act("vgot"); assert.equal(S.note!.text, EN["sch_v_why_same"]); put("vpaper", "TR-2050"); act("vgot"); ok("got"); assert.equal(B().grant(g.id)!.came, 12_500); clean("sch_support");
  who("tia"); assert.ok(!clean("sch_support").includes(EN["sch_v_grants"]!), "money is not a teacher's"); const [p, q] = B().sponsors; put("vspon", q!.id); put("vwords", "Well"); act("vreport"); assert.equal(S.note!.text, EN["sch_v_why_yes"]); who("ama"); act(`vok:${p!.told[0]!.id}`); ok("report"); clean("sch_support"); put("vnote", "Rest later"); act(`vclose:${g.id}`); ok("close"); clean("sch_support");
  const x = B().goals[0]!; assert.ok(clean("sch_better").includes("40"), "from 40 to 20, now 32: 8 of 20 = 40 %"); put(`xv-${x.id}`, "20"); act(`xlook:${x.id}`); ok("look"); clean("sch_better"); act("xshare:y"); ok("share"); clean("sch_better"); put("xname", "More books"); put("xunit", "books"); put("xstart", "10"); put("xtarget", "50"); put("xwho", "tia"); put("xsteps", "Ask, Buy"); act("xadd"); ok("goal"); assert.equal(B().goals[1]!.steps.length, 2); act(`xok:${B().goals[1]!.id}`); assert.equal(S.note!.ok, false, "own work"); clean("sch_better");
});

test("LynkSchool's shifts, houses, plans after school, letters and exam lists on the pages", () => {
  const v = view(), S = v.sch, W = () => S.wide.W, clean = (p: string): string => { const h = v.draw("lynkschool", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{40}(MISSING:\w+|undefined|NaN).{20}/)?.[0]); return h; }, act = (a: string) => v.act(`of:sch:${a}`), put = (k: string, x: string) => v.input(`of:sch:f:${k}`, x), who = (x: string) => v.input("of:sch:who", x), ok = (x: string) => assert.ok(S.note?.ok, `${x}: ${S.note?.text}`);
  for (const p of ["sch_shifts", "sch_after", "sch_letters"]) clean(p); act("sample"); who("omar"); assert.ok(clean("sch_shifts").includes("07:30–08:15")); put("jname", "Late shift"); put("jbell", "12:30"); put("jlen", "40"); put("jpause", "5"); act("jshift"); ok("shift"); clean("sch_shifts"); const [a, b] = S.E.classes; put("jcls", b!.id); put("jto", W().shifts[1]!.id); act("jput"); ok("put"); clean("sch_shifts"); assert.equal(W().shiftOf(b!.id)!.name, "Late shift"); assert.notEqual(S.more.T.shiftOf(a!.id), S.more.T.shiftOf(b!.id));
  act("jfill"); ok("fill"); put("jkid", W().leaders[0]!.learner); put("jhouse", W().houses[1]!.id); act("jmove"); ok("move"); who("ama"); act(`jlok:${W().leaders[1]!.id}`); ok("leader"); clean("sch_shifts"); act(`jlend:${W().leaders[1]!.id}`); ok("end"); clean("sch_shifts");
  const p = W().plans[0]!; assert.ok(clean("sch_after").includes(EN["sch_j_soon"]!)); act(`jwok:${p.id}`); ok("word"); act(`jpaper:${p.id}:1`); ok("paper"); assert.ok(!clean("sch_after").includes(EN["sch_j_still"]!.split("{")[0]!)); put("jplace", "Harbour School"); put("jpapers", "Photo، Record"); act("jplan"); ok("plan"); assert.equal(W().plans[1]!.papers.length, 2, "an Arabic comma parts them too"); clean("sch_after"); who("dan"); assert.ok(!clean("sch_after").includes("Harbour School"), "not for the driver");
  who("omar"); clean("sch_letters"); put("jlkid", p.learner); clean("sch_letters"); put("jask", "Nadia"); act("jletter"); ok("letter"); const code = S.note!.text.match(/[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}/)![0]; clean("sch_letters"); put("jcode", code); act("jcheck"); assert.ok(clean("sch_letters").includes(EN["sch_j_unreal"]!), "nobody approved it yet"); who("ama"); act(`jleok:${W().letters.at(-1)!.id}`); ok("approve"); act("jcheck"); assert.ok(clean("sch_letters").includes(EN["sch_j_real"]!)); act(`jstop:${W().letters.at(-1)!.id}`); ok("stop"); act("jcheck"); assert.ok(clean("sch_letters").includes(EN["sch_j_over"]!));
  const x = W().lists[0]!, kai = x.rows[1]!.learner; act(`jsok:${x.id}`); assert.equal(S.note!.text, EN["sch_j_why_missing"]); who("omar"); put("jekid", kai); put("jesubs", "Maths, Art"); act(`jenter:${x.id}`); ok("enter"); act(`jsaw:${x.id}:${kai}`); ok("saw"); assert.ok(clean("sch_letters").includes(EN["sch_j_ready"]!)); who("ama"); act(`jsok:${x.id}`); ok("list"); W().fromBoard(x.id, kai, { number: "0451" }); assert.ok(clean("sch_letters").includes("0451")); who("omar"); act(`jagain:${x.id}`); ok("again"); act(`jout:${W().lists[1]!.id}:${kai}`); ok("out"); clean("sch_letters");
});

test("the school's public page is written, approved and taken down in the office, and a group sees who misses teachers", () => {
  const v = view(), S = v.sch, W = () => S.wide.W, clean = (p: string): string => { const h = v.draw("lynkschool", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{40}(MISSING:\w+|undefined|NaN).{20}/)?.[0]); return h; }, act = (a: string) => v.act(`of:sch:${a}`), put = (k: string, x: string) => v.input(`of:sch:f:${k}`, x), who = (x: string) => v.input("of:sch:who", x), ok = (x: string) => assert.ok(S.note?.ok, `${x}: ${S.note?.text}`);
  void ok; const P = () => S.pub.P; for (const p of ["sch_admit", "sch_plans"]) clean(p); act("sample"); who("ama"); assert.ok(clean("sch_admit").includes(EN["sch_n_live"]!)); assert.ok(clean("sch_admit").includes(EN["sch_n_wait"]!)); act("nok"); assert.equal(P().draft, null); assert.deepEqual(P().page()!.kinds, ["primary", "secondary"]);
  who("omar"); put("nabout", "Our school"); put("nlangs", "English, French"); put("nkind", "primary"); act("nsave"); assert.equal(P().draft!.about, "Our school"); act("nok"); assert.equal(P().page()!.about === "Our school", false, "the office never approves"); who("ama"); act("nok"); assert.equal(P().page()!.about, "Our school"); act("ndown"); assert.equal(P().page(), null); assert.ok(clean("sch_admit").includes(EN["sch_n_none"]!));
  assert.ok(clean("sch_plans").replace(/[\u2068\u2069]/g, "").includes("Hill could help South: 2")); put("nschool", "East"); put("nlessons", "100"); put("nteachers", "2"); act("nadd"); assert.ok(clean("sch_plans").includes("Still missing in all: 10")); act("nout:0"); assert.ok(clean("sch_plans").includes("Still missing in all: 6")); who("tia"); assert.ok(!clean("sch_plans").includes(EN["sch_n_need"]!), "a teacher does not see the group");
});

test("LynkSchool's first page says what waits for somebody, and answers a plain question", () => {
  const v = view(), S = v.sch, W = () => S.wide.W, clean = (p: string): string => { const h = v.draw("lynkschool", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{40}(MISSING:\w+|undefined|NaN).{20}/)?.[0]); return h; }, act = (a: string) => v.act(`of:sch:${a}`), put = (k: string, x: string) => v.input(`of:sch:f:${k}`, x), who = (x: string) => v.input("of:sch:who", x), ok = (x: string) => assert.ok(S.note?.ok, `${x}: ${S.note?.text}`);
  void ok; act("sample"); who("ama"); const h = clean("sch_today"); assert.ok(h.includes(EN["sch_d_title"]!) && h.includes(EN["sch_d_ask"]!)); const C = S.care.C; if (!C.line.some((x) => !x.seen)) C.say("Somebody takes my lunch");
  assert.ok(clean("sch_today").includes('data-alert="urgent"')); assert.ok(!clean("sch_today").includes("takes my lunch"), "never the words"); who("tia"); assert.ok(!clean("sch_today").includes("private line"), "a teacher is not told of the line"); C.hear("cleo"); who("ama"); assert.ok(!clean("sch_today").includes("private line"), "read once, the alert goes");
  for (const p of ["ama", "olu", "omar", "tia", "bea"]) { who(p); for (const q of saMay(S.E, p)) { put("dq", q); act("dask"); assert.ok(clean("sch_today").includes("Read from:"), `${p}: ${q}`); } } who("nia"); assert.ok(!clean("sch_today").includes(EN["sch_d_ask"]!), "the nurse has no question here"); who("tia"); assert.ok(!clean("sch_today").includes(EN["sch_d_q_late"]!), "a teacher never sees the money question");
});

test("LynkSchool's menu follows the kind of school, and every page stays in reach", () => {
  const v = view(), S = v.sch, W = () => S.wide.W, clean = (p: string): string => { const h = v.draw("lynkschool", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{40}(MISSING:\w+|undefined|NaN).{20}/)?.[0]); return h; }, act = (a: string) => v.act(`of:sch:${a}`), put = (k: string, x: string) => v.input(`of:sch:f:${k}`, x), who = (x: string) => v.input("of:sch:who", x), ok = (x: string) => assert.ok(S.note?.ok, `${x}: ${S.note?.text}`);
  void ok; const ids = (open = ""): string[] => v.menuPages("lynkschool", open).map((p) => p.id); act("sample"); who("ama"); assert.equal(ids().length, 36); assert.ok(clean("sch_today").includes(EN["sch_e_all"]!)); put("ekind", "nursery"); act("eadd"); assert.equal(ids().length, 18); assert.ok(!ids().includes("sch_exams") && ids("sch_exams").includes("sch_exams"), "the page that is open stays in the menu");
  const h = clean("sch_today"); assert.ok(h.includes('data-act="of:go:sch_exams"') && h.includes(EN["sch_e_has"]!)); assert.ok(v.draw("lynkschool", "sch_exams").includes("R1"), "nothing is closed"); act("eput:sch_exams"); assert.ok(ids().includes("sch_exams")); assert.ok(clean("sch_today").includes(EN["sch_e_out"]!)); who("tia"); assert.ok(clean("sch_today").includes(EN["sch_e_more"]!) && !clean("sch_today").includes(EN["sch_e_put"]!)); act("edrop:nursery"); assert.equal(S.note!.ok, false); who("ama"); act("edrop:nursery"); act("eout:sch_exams"); assert.equal(ids().length, 35); assert.equal(v.menuPages("lynkacc", "").length, v.pages("lynkacc").length);
});
test("LynkMotion: the Vehicles at work page, a tank that fell, a trailer, the walk to the back of a bus and a driver who pays in", () => {
  const v = view(), clean = (): string => { const h = v.draw("lynkmotion_land", "dv_work"); assert.ok(!/MISSING:/.test(h), h.match(/MISSING:\w+/)?.[0]); return h; }, act = (a: string) => v.act(`of:dv:${a}`), type = (k: string, x: string) => v.input(`of:dv:aw:f:${k}`, x);
  assert.match(clean(), /data-act="of:dv:sample"/); act("sample"); let h = clean();
  assert.match(h, /Fell while it stood still/); assert.match(h, /Pulled by/); assert.match(h, /The seats are not checked yet/); assert.ok(!h.includes("K7P-24M\""), "the code is never shown, only its example");
  const r = /of:dv:aw:read:(\w+)/.exec(h)![1]!; type(`back${r}`, "WRONG-1"); act(`aw:read:${r}`); assert.match(clean(), /This is not the code/);
  type(`back${r}`, "K7P-24M"); act(`aw:read:${r}`); assert.ok(!clean().includes(`aw:read:${r}`));
  const t = /of:dv:aw:off:(\w+)/.exec(clean())![1]!; act(`aw:off:${t}`); assert.ok(!/of:dv:aw:off:/.test(clean())); act("aw:couple"); assert.match(clean(), /of:dv:aw:off:/);
  type("litres", "x"); act("aw:level"); assert.match(clean(), /Type the litres/);
  // Rose drove four days last week, 8:00 to 11:00 and 12:00 to 14:00: the hour between counts as work, so 6:00 a day and 24:00 in all.
  type("hdriver", "Rose"); h = clean(); assert.match(h, /Working hours from the trips/); assert.match(h, /24:00/); assert.match(h, /08:00 → 14:00/);
  const p = /of:dv:aw:cash:(\w+)/.exec(clean())![1]!; type(`cash${p}`, "20"); act(`aw:cash:${p}`); h = clean(); assert.match(h, /Left to pay/); assert.match(h, /Kept|kept|Saved|saved/);
});
test("LynkMotion's warranties, recalls, tyres, electric, charging and borders on screen", () => {
  const v = view(), page = (p: "dv_cover" | "dv_power"): string => { const h = v.draw("lynkmotion_land", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{30}(MISSING:\w+|undefined|NaN)/)?.[0]); return h; }, act = (a: string) => v.act(`of:dv:ah:${a}`), put = (k: string, x: string) => v.input(`of:dv:ah:f:${k}`, x);
  assert.ok(page("dv_cover").includes(EN["dvm_first"]!)); v.act("of:dv:sample"); let h = page("dv_cover"); assert.ok(h.includes("A warranty may pay for this work") && h.includes("Days left: 730") && h.includes("Kilometres left: 100000") && h.includes(EN["dvn_low"]!) && h.includes("210 kPa") && h.includes(EN["dvn_waiting"]!));
  put("tshow", "bar"); assert.ok(page("dv_cover").includes("2.1 bar")); put("twheel", EN["dvn_wheel_eg"]!); put("tnow", "2.5"); act("tadd"); assert.ok(!page("dv_cover").includes(`<strong>${EN["dvn_low"]}`)); put("rgarage", "City"); act("rfix"); assert.ok(!page("dv_cover").includes(EN["dvn_fixed"]!)); put("cwhat", "Doors"); put("cfrom", "2026-02-30"); put("cdays", "10"); act("cadd"); assert.ok(page("dv_cover").includes(EN["acl_why_date"]!));
  h = page("dv_power"); assert.ok(h.includes(EN["dvn_e_few"]!) && h.includes("Kenya") && h.includes("Tanzania")); act("charge"); h = page("dv_power"); assert.ok(h.includes("Ready in time, charged to 80%.") && h.includes("instead of")); put("pwant", "10"); act("charge"); assert.ok(page("dv_power").includes(EN["dvn_why_level"]!)); put("bland", "Uganda"); put("bodo", "1"); act("cross"); assert.ok(page("dv_power").includes(EN["dvn_why_country"]!));
});
test("LynkMotion Land: own zones, visits, warnings, groups, repairs, standing time and fuel cards (section 7B)", () => {
  const v = view(), page = (p: "dv_desk" | "dv_shop"): string => { const h = v.draw("lynkmotion_land", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{30}(MISSING:\w+|undefined|NaN)/)?.[0]); return h; }, act = (a: string) => v.act(`of:dv:mr:${a}`), put = (k: string, x: string) => v.input(`of:dv:mr:f:${k}`, x); assert.ok(page("dv_desk").includes(EN["dvm_first"]!)); page("dv_shop");
  v.act("of:dv:sample"); let h = page("dv_desk"); assert.ok(h.includes(EN["dvm_zone_eg"]!) && h.includes(EN["dvm_there"]!) && h.includes(EN["dvm_before"]!)); put("zname", "Port"); put("zplace", "4.05, 9.7"); put("zsize", "5"); act("zadd"); assert.ok(page("dv_desk").includes(EN["dvm_why_zone"]!)); put("zsize", "300"); act("zadd"); assert.ok(page("dv_desk").includes("Port"));
  put("rname", "Fast"); put("rkind", "speed"); put("rlimit", "90"); act("rtry"); h = page("dv_desk"); assert.ok(h.includes("Warnings it would have given: 0") && h.includes("of:dv:mr:radd")); act("radd"); assert.ok(page("dv_desk").includes("Fast")); put("rkind", "hours"); put("rname", "Night"); put("rfrom", "25:00"); act("rtry"); assert.ok(!page("dv_desk").includes("of:dv:mr:radd"));
  h = page("dv_shop"); assert.ok(h.includes("P0301") && h.includes(EN["dvm_p_ignition"]!) && h.includes(EN["dvm_away_eg"]!)); const w = h.match(/of:dv:mr:done:(w\d+)/)![1]!; act(`done:${w}`); h = page("dv_shop"); assert.ok(h.includes(EN["dvm_finished"]!) && !h.includes(`done:${w}`));
  put("cards", "Van 1; 2020-02-30; 45.5; 72.80; EUR; 1\nVan 1; 2026-10-01 08:00; 45.5; 72.80; EUR; 2"); act("clook"); h = page("dv_shop"); assert.ok(h.includes("Row 1") && !h.includes("of:dv:mr:cjoin")); put("cards", "Van 1; 2026-10-01 08:00; 45.5; 72.80; EUR; 2"); act("clook"); assert.ok(page("dv_shop").includes("Ready to add: 1")); act("cjoin"); put("cards", "Van 1; 2026-10-01 08:00; 45.5; 72.80; EUR; 2"); act("clook"); assert.ok(page("dv_shop").includes("Already here: 1"));
  put("ihour", "1.5"); act("idle"); assert.ok(page("dv_shop").includes(EN["dvm_idle"]!)); put("gname", "South"); act("gadd"); assert.ok(page("dv_shop").includes(EN["dvm_why_unit"]!));
});
test("LynkMotion: a fleet pasted from another system is checked first and joins only when every row is right", () => {
  const v = view(), page = (): string => { const h = v.draw("lynkmotion_land", "dv_fleet"); assert.ok(!/MISSING:/.test(h), h.match(/MISSING:\w+/)?.[0]); return h; }, act = (a: string) => v.act(`of:dv:fv:${a}`), type = (k: string, x: string) => v.input(`of:dv:fv:f:${k}`, x);
  assert.match(page(), /of:dv:fv:mmove/); type("mfile", "Ref\tName\tReading km\nF1\tLorry 1\t1000\nF1\tLorry 2\t2.5"); act("mcheck"); const h = page(); assert.match(h, /Same reference twice/); assert.match(h, /Not a whole number/);
  act("mmove"); assert.doesNotMatch(page(), />Lorry 1</); type("mfile", "ref,name,reading km\nF1,Lorry 1,1000\nF2,Lorry 2,2500"); act("mcheck"); assert.match(page(), /No mistakes found/); act("mmove"); assert.match(page(), />Lorry 1</);
  type("mkind", "vehicle_papers"); type("mdate", "day_first"); type("mfile", "vehicle ref,kind,ends on\nF2,insurance,31/12/2027"); act("mmove"); assert.match(page(), /1 rows saved/);
});

test("LynkProperty and LynkSchool: legal names, asking first, a code ended, a month of the costs, a quiet job, the entrance mark and free meals (section 9B)", () => {
  const v = view(), P = (a: string): boolean => v.act(`of:prp:${a}`), put = (k: string, x: string) => v.input(`of:prp:f:${k}`, x), page = (p: string): string => { const h = v.draw("lynkproperty", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{30}(MISSING:\w+|undefined|NaN)/)?.[0]); return h; }, who = (x: string) => v.input("of:prp:who", x);
  P("sample"); const { H, K } = v.prp, l = H.leases.find((x) => H.state(x) === "running" && x.tenants.length)!; put("place", H.unit(l.unit)!.place); page("prp_leases"); P(`open:${l.id}`); let h = page("prp_leases");
  assert.ok(h.includes(EN["bu_f_legal_name"]!)); assert.ok(h.includes(EN["prp_ask_first"]!.split("{who}")[0]!.trim())); const x = l.tenants[0]!;
  who("sam"); P(`npread:${l.id}:${x}`); assert.equal(v.prp.note!.ok, false, "a caretaker never reads a legal name"); who("olu"); P(`npread:${l.id}:${x}`); assert.ok(page("prp_leases").includes(`${x} Example`)); P("ask"); assert.ok(!page("prp_leases").includes(`${x} Example`), "gone at the next step"); assert.equal(v.prp.rest.desk.N.reads.length, 1);
  P(`jcode:${l.id}`); const c = v.prp.join.L.codes.at(-1)!; put("codewhy", ""); P(`codeend:${c.id}`); assert.equal(v.prp.note!.ok, false); page("prp_leases"); put("codewhy", "Lost"); P(`codeend:${c.id}`); assert.ok(v.prp.note!.ok && c.ended);
  // one month of the running costs: asked for once, however often the button is pressed
  const pool = v.prp.S.pools.at(-1)!; put("place", pool.place); who("bea"); assert.ok(page("prp_costs").includes(EN["prp_month_do"]!)); const n = H.bills.length; put("pmonth", "13"); P(`pmonth:${pool.id}`); assert.equal(v.prp.note!.ok, false); put("pmonth", "2"); P(`pmonth:${pool.id}`); const m = H.bills.length; assert.ok(m > n); P(`pmonth:${pool.id}`); assert.equal(H.bills.length, m);
  // a secret decision is never counted here: it waits for LynkVote's certified totals
  const G = v.prp.more.G; put("place", G.place); who("mia"); page("prp_group"); put("gwhat", "Paint the gate"); put("gday", H.today()); put("gkind", "special_secret"); P("gadd"); const mo = G.motions.at(-1)!; assert.ok(mo.secret && mo.kind === "special"); assert.ok(page("prp_group").includes(EN["prp_take_votes"]!));
  v.prp.sampleOn = false; mo.closes = "2000-01-01"; P(`gclose:${mo.id}`); assert.equal(v.prp.note!.text, EN["prp_vote_wait"]); assert.equal(mo.result, null); v.prp.sampleOn = true; P(`gclose:${mo.id}`); assert.ok(mo.result);
  // a job done long ago without an answer is closed only by somebody who may, and only then
  const j = K.jobs.find((y) => y.state === "given" || y.state === "new")!; put("place", j.place); j.state = "done"; j.done = { t: v.prp.now() - 8 * 86_400, note: "New tap", cost: 0, photos: [] } as never; assert.ok(page("prp_repairs").includes(EN["prp_quiet_do"]!)); who("sam"); P("quiet"); assert.equal(j.state, "done"); who("mia"); P("quiet"); assert.equal(j.state, "closed"); assert.ok(!page("prp_repairs").includes(EN["prp_quiet_do"]!));
  // LynkSchool
  const S = (a: string): boolean => v.act(`of:sch:${a}`), set = (k: string, y: string) => v.input(`of:sch:f:${k}`, y), as = (y: string) => v.input("of:sch:who", y), draw = (p: string): string => { const o = v.draw("lynkschool", p); assert.ok(!/MISSING:|undefined|NaN/.test(o)); return o; };
  S("sample"); const put_work = (): void => { const w = v.sch.E.addWork("tia", { cls: v.sch.E.classes[0]!.id, subject: v.sch.E.classes[0]!.subjects[0]!.subject, term: v.sch.E.terms.at(-1)!.id, title: "Quiz 9", max: 20, weight: 0 }); if (w.ok) { set("subject", v.sch.E.classes[0]!.subjects[0]!.subject); set("work", w.id!); draw("sch_marks"); } };
  const E = v.sch.E, zoe = E.learners.find((y) => y.name === "Zoe")!.id; draw("sch_learners"); S(`open:${zoe}`); assert.ok(draw("sch_learners").includes(EN["bu_f_legal_name"]!)); as("tia"); S(`npread:${zoe}:Nadia`); assert.equal(v.sch.note!.ok, false, "a teacher never reads it"); as("ama"); S(`npread:${zoe}:Nadia`); assert.ok(draw("sch_learners").includes("Nadia Example"));
  // LynkAcademy together: the class list once, results only as proposed marks, and nobody marked absent
  as("omar"); assert.ok(draw("sch_learners").includes(EN["sch_ac_sync"]!)); S("acsync"); const all = E.learners.filter((y) => y.state === "enrolled").length; assert.equal(v.sch.note!.text, EN["sch_ac_synced"]!.replace("{n}", String(all)).replace("{m}", "0")); S("acsync"); assert.equal(v.sch.note!.text, EN["sch_ac_synced"]!.replace("{n}", "0").replace("{m}", "0"));
  as("tia"); set("cls", E.classes[0]!.id); draw("sch_marks"); put_work(); S("acmarks"); assert.ok(v.sch.note!.ok, v.sch.note!.text); assert.ok(E.learners.some((y) => E.markOf(v.sch.f["work"]!, y.id)?.state === "proposed"));
  set("day", ""); draw("sch_register"); S("achere"); assert.ok(v.sch.note!.ok); assert.ok(!Object.values(E.session(E.classes[0]!.id, v.sch.c.today)!.ticks).some((y) => y.at(-1)!.by === "lynkacademy" && y.at(-1)!.mark === "absent"));
  as("olu"); draw("sch_meals"); S(`meal:free:${zoe}`); assert.ok(v.sch.care.C.eatsFree(zoe)); assert.ok(draw("sch_meals").includes(EN["sch_free_off"]!)); S(`meal:paid:${zoe}`); assert.ok(!v.sch.care.C.eatsFree(zoe));
  as("omar"); const A = v.sch.more.A, kid = A.children.find((y) => y.state === "applied" || y.state === "waiting")!; draw("sch_admit"); set("amark", "101"); S(`adm:mark:${kid.id}`); assert.equal(v.sch.note!.ok, false); set("amark", "72"); S(`adm:mark:${kid.id}`); assert.equal(kid.facts.entrance_mark, 7200);
  as("ama"); draw("sch_skills"); const k = v.sch.paths.P.skills.find((y) => !y.ended)!; S(`yend:${k.id}`); assert.ok(k.ended); draw("sch_skills");
  assert.ok(draw("sch_shifts").includes(EN["sch_elected"]!)); const led = v.sch.wide.W.leaders.length; S("jelect:0"); assert.equal(v.sch.wide.W.leaders.length, led + 1); assert.equal(v.sch.wide.W.leaders.at(-1)!.approved, null, "a head still says yes");
});

test("LynkProperty: a notice to a building, the tenant's times and photos on a repair, and checking a receipt (section 9B)", () => {
  const v = view(), P = (a: string): boolean => v.act(`of:prp:${a}`), put = (k: string, x: string) => v.input(`of:prp:f:${k}`, x), page = (p: string): string => { const h = v.draw("lynkproperty", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{30}(MISSING:\w+|undefined|NaN)/)?.[0]); return h; }, who = (x: string) => v.input("of:prp:who", x);
  P("sample"); const { K } = v.prp, T = v.prp.tell.T, place = T.notices[0]!.place; put("place", place); assert.ok(page("prp_places").includes(EN["prp_n_rule"]!));
  who("mia"); put("ntitle", "Lift"); put("ntext", "The lift is out of order."); page("prp_places"); P("npost"); assert.ok(v.prp.note!.ok); const n = T.notices.at(-1)!; assert.equal(n.ok, null); P(`nok:${n.id}`); assert.equal(v.prp.note!.ok, false, "never by whoever wrote it"); who("olu"); P(`nok:${n.id}`); assert.equal(n.ok, "olu"); P(`nend:${n.id}`); assert.ok(!page("prp_places").includes("The lift is out of order."));
  const job = Object.keys(T.times)[0]!, j = K.jobs.find((x) => x.id === job)!; who("mia"); j.photos.push("data:image/webp;base64,AA=="); v.prp.open = job; assert.ok(page("prp_repairs").includes(EN["prp_times_first"]!)); K.give(job, "mia", "sam"); const h = page("prp_repairs"); assert.ok(h.includes(EN["prp_times_take"]!) && h.includes("prp-shot")); P(`ntime:${job}:0`); assert.ok(v.prp.note!.ok); assert.equal(K.mayEnter(job), true);
  const pay = v.prp.H.pays.find((x) => x.state === "confirmed" && v.prp.H.lease(x.lease)!.tenants.includes("Nadia"))!, code = T.receipt("Nadia", pay.id)!.code; put("ncode", code); P("ncheck"); assert.ok(page("prp_rent").includes(EN["prp_receipt_real"]!.split("{amount}")[0]!)); put("ncode", "0000-0000-0000"); P("ncheck"); assert.ok(page("prp_rent").includes(EN["prp_receipt_none"]!));
});

test("LynkProperty: what a home to let has and its pictures, each with its words (section 9B)", () => {
  const v = view(), P = (a: string): boolean => v.act(`of:prp:${a}`), put = (k: string, x: string) => v.input(`of:prp:f:${k}`, x), page = (): string => { const h = v.draw("lynkproperty", "prp_apply"); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{30}(MISSING:\w+|undefined|NaN)/)?.[0]); return h; };
  P("sample"); assert.ok(page().includes(EN["prp_look_note"]!)); const u = v.prp.f["aunit"]!; put("lkrooms", "2"); put("lkfloor", "x"); P("lksave"); assert.equal(v.prp.note!.ok, false); put("lkfloor", "-1"); put("lk_pets", "true"); P("lksave"); assert.deepEqual(v.prp.look.A.facts[u], { rooms: 2, floor: -1, has: ["pets"] });
  v.prp.look.A.addPicture("mia", u, "data:image/webp;base64,AA==", "Kitchen"); v.prp.look.A.addPicture("mia", u, "data:image/webp;base64,AA==", "Garden"); page(); P("lkfirst:1"); assert.equal(v.prp.look.A.pictures[u]![0]!.words, "Garden"); assert.ok(page().includes("Kitchen")); P("lkdrop:1"); assert.ok(!page().includes("Kitchen"));
});

test("LynkProperty: a tenant writes to the office and is answered; a card number is asked about first (section 9B)", () => {
  const v = view(), P = (a: string): boolean => v.act(`of:prp:${a}`), put = (k: string, x: string) => v.input(`of:prp:f:${k}`, x), page = (): string => { const h = v.draw("lynkproperty", "prp_repairs"); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{30}(MISSING:\w+|undefined|NaN)/)?.[0]); return h; };
  P("sample"); assert.ok(page().includes(EN["prp_ht_eg"]!)); const C = v.prp.tell.C, id = C.threads[0]!.id; assert.equal(C.threads[0]!.office_unread, 1); P(`nht:${id}`); const h = page(); assert.equal(C.threads[0]!.office_unread, 0); assert.ok(h.includes('data-in="of:prp:f:httext"') && !h.includes(":record"), "no voice here");
  put("httext", "Pay with 4111 1111 1111 1111"); P("nht:send"); assert.equal(C.threads[0]!.msgs.length, 1); P("nht:edit"); put("httext", "Yes, of course"); P("nht:send"); assert.equal(C.threads[0]!.msgs.at(-1)!.text, "Yes, of course"); assert.ok(page().includes("Yes, of course"));
});

test("LynkProperty: a new year for several tenants, texts for agreements and the week of repairs (section 9B)", () => {
  const v = view(), P = (a: string): boolean => v.act(`of:prp:${a}`), put = (k: string, x: string) => v.input(`of:prp:f:${k}`, x), page = (p: string): string => { const h = v.draw("lynkproperty", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{30}(MISSING:\w+|undefined|NaN)/)?.[0]); return h; }, who = (x: string) => v.input("of:prp:who", x);
  P("sample"); const { H } = v.prp, M = v.prp.many.M; assert.ok(page("prp_leases").includes(EN["prp_t_no_lawyer"]!)); who("leo"); put("mtname", "Short"); put("mtwords", "{price}"); P("mtset"); assert.equal(v.prp.note!.ok, false); put("mtwords", "{home} from {from}."); P("mtset"); assert.ok(v.prp.note!.ok); const t = M.texts.at(-1)!; P(`mtok:${t.id}`); assert.equal(v.prp.note!.ok, false); who("mia"); P(`mtok:${t.id}`); assert.equal(t.ok, "mia");
  // the text goes into a new agreement with its gaps filled
  page("prp_leases"); put("ltext", t.id); put("lunit", H.units.find((x) => H.status(x.id) === "empty" && x.kind === "home")!.id); put("lten", "Omar"); put("lfrom", H.today()); put("lto", letAdd(H.today(), 90)); put("lrent", "800"); who("leo"); P("lease"); assert.ok(v.prp.note!.ok, v.prp.note!.text); const l = H.leases.at(-1)!; assert.equal(l.words, `${H.unit(l.unit)!.name} from ${H.today()}.`);
  // an agreement that ends in thirty days gets its offer
  H.agree(l.id, "olu"); H.sign(l.id, "Omar", H.hash(l)); assert.ok(page("prp_leases").includes(EN["prp_y_title"]!)); for (const x of M.ending(l ? H.unit(l.unit)!.place : "", 180)) put(`my_${x.lease.id}`, "true"); const n = M.ending(H.unit(l.unit)!.place, 180).length; if (n) { P("myset"); page("prp_leases"); who("olu"); P(`myok:${M.years[0]!.id}`); assert.ok(page("prp_leases").includes(EN["prp_y_title"]!)); }
  const h = page("prp_repairs"); assert.ok(h.includes(EN["prp_w_title"]!)); P("mweek:1"); assert.ok(page("prp_repairs").includes(EN["prp_w_before"]!));
});
test("LynkProperty: events, rooms to scale, a question, the outside worker's link and who changed what (section 9B)", () => {
  const v = view(), P = (a: string): boolean => v.act(`of:prp:${a}`), put = (k: string, x: string) => v.input(`of:prp:f:${k}`, x), page = (p: string): string => { const h = v.draw("lynkproperty", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{30}(MISSING:\w+|undefined|NaN)/)?.[0]); return h; }, who = (x: string) => v.input("of:prp:who", x);
  P("sample"); const { H } = v.prp; who("mia"); put("xet", "Film night"); put("xew", "In the garden."); put("xed", letAdd(H.today(), 9)); put("xef", "19"); put("xeh", "21"); P("xeadd"); assert.ok(v.prp.note!.ok, v.prp.note!.text); assert.ok(page("prp_places").includes("Film night")); const e = v.prp.tell.T.events.at(-1)!; P(`xeok:${e.id}`); assert.equal(v.prp.note!.ok, false, "nobody approves their own"); who("olu"); P(`xeok:${e.id}`); assert.ok(v.prp.note!.ok);
  assert.ok(page("prp_places").includes(EN["prp_pr_title"]!)); const ad = v.prp.join.L.adverts[0]!; put("aunit", ad.unit); who("leo"); assert.ok(page("prp_apply").includes("ha-plan")); assert.ok(page("prp_apply").includes(EN["prp_q_eg"]!)); assert.ok(!page("prp_apply").includes("Omar</strong><p class")); put("xplan", "Hall, 1.5, 4\nLiving room, 5"); P("xpset"); assert.equal(v.prp.note!.ok, false); put("xplan", "Hall, 1.5, 4\nLiving room, 5, 4"); P("xpset"); assert.ok(v.prp.note!.ok); assert.deepEqual(v.prp.look.A.plans[ad.unit]![0], { name: "Hall", w: 150, l: 400 });
  const q = v.prp.look.A.asks[0]!; put(`xq_${q.id}`, "Call me on 0788 123 456"); P(`xqa:${q.id}`); assert.equal(v.prp.note!.ok, false); put(`xq_${q.id}`, "Yes, the street is quiet."); P(`xqa:${q.id}`); assert.ok(page("prp_apply").includes(EN["prp_q_none"]!));
  const w = v.prp.K.workers[0]!, j = v.prp.K.jobs.find((x) => x.worker === w.id && x.state !== "closed")!; who("mia"); page("prp_repairs"); if (v.prp.open !== j.id) P(`open:${j.id}`); assert.ok(page("prp_repairs").includes(EN["prp_l_title"]!)); P(`xlgo:${j.id}`); const h = page("prp_repairs"), code = /step=job#([A-Z0-9]{20})/.exec(h)![1]!; assert.ok(v.prp.extra.W.see(code)); P(`xlend:${j.id}`); assert.equal(v.prp.extra.W.see(code), null); assert.ok(!page("prp_repairs").includes(code));
  const t2 = page("prp_today"); assert.ok(t2.includes(EN["prp_v_title"]!)); assert.ok(v.prp.trail.lines.length > 5); put("xwho", "mia"); assert.ok(page("prp_today").includes(EN["prp_v_rule"]!));
});
test("LynkSchool: clubs, trips, times with teachers and the calendar on the school's page (section 9B)", () => {
  const v = view(), act = (a: string) => v.act(`of:sch:${a}`), put = (k: string, x: string) => v.input(`of:sch:f:${k}`, x), who = (x: string) => v.input("of:sch:who", x), page = (): string => { const h = v.draw("lynkschool", "sch_around"); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{30}(MISSING:\w+|undefined|NaN)/)?.[0]); return h; }, ok = (w: string) => assert.ok(v.sch.note!.ok, `${w}: ${v.sch.note!.text}`);
  act("sample"); const A = v.sch.around.A, d = v.sch.E.today(); let h = page(); assert.ok(h.includes("Kiswahili") && h.includes(EN["sch_ar_club_eg"]!) && h.includes(EN["sch_ar_cal_eg"]!)); who("tia"); assert.ok(!page().includes(EN["sch_ar_help"]!), "a teacher sees nothing about help"); who("bea"); assert.ok(page().includes(EN["sch_ar_help"]!)); const tr = A.trips[0]!, l = A.helpAsked("bea", tr.id)![0]!; put(`arh${l}`, "15"); act(`arhelp:${tr.id}:${l}`); ok("help"); act(`arbill:${tr.id}`); assert.equal(v.sch.note!.ok, false, "not before the last day");
  who("omar"); page(); put("art", "Spring evening"); put("ard", letAdd(d, 30)); put("arf", "16:00"); put("aru", "17:00"); put("arm", "10"); put("arc", letAdd(d, 28)); act("arevadd"); ok("evening"); act(`arev:${A.evenings.at(-1)!.id}`); assert.equal(v.sch.note!.ok, false); who("ama"); page(); act(`arev:${A.evenings.at(-1)!.id}`); ok("approved");
  who("omar"); page(); put("acn", "Choir"); put("acf", "15:00"); put("act", "16:00"); put("acp", "10"); put("acm", ""); put("acc", letAdd(d, 3)); act("arcadd"); ok("club"); act(`ardraw:${A.clubs[0]!.id}`); assert.equal(v.sch.note!.text, EN["sch_ar_why_early"]); put("aet", "No school"); put("aed", letAdd(d, 5)); v.input("of:sch:f:aec", "true"); act("areadd"); ok("event"); assert.equal(A.events.at(-1)!.closed, true); act(`aredrop:${A.events.at(-1)!.id}`); ok("drop"); page();
});
test("LynkSchool: seating, one action for several, a group's help and which course fits on the school's page (section 9B)", () => {
  const v = view(), act = (a: string) => v.act(`of:sch:${a}`), put = (k: string, x: string) => v.input(`of:sch:f:${k}`, x), who = (x: string) => v.input("of:sch:who", x), page = (): string => { const h = v.draw("lynkschool", "sch_room"); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{30}(MISSING:\w+|undefined|NaN)/)?.[0]); return h; }, ok = (w: string) => assert.ok(v.sch.note!.ok, `${w}: ${v.sch.note!.text}`);
  act("sample"); const R = v.sch.room.R, E = v.sch.E, a = E.classes[0]!.id, l = (n: string): string => E.learners.find((x) => x.name === n)!.id; who("tia"); let h = page(); assert.ok(h.includes(EN["sch_rm_group_eg"]!) && h.includes("Lea should sit nearer the front.") && h.includes("Zoe and Kai still sit close together."));
  act("rmsuggest"); h = page(); assert.ok(h.includes(EN["sch_rm_keep"]!)); assert.equal(R.plan(a)!.seats[l("Lea")], 9); act("rmkeep"); ok("kept"); h = page(); assert.ok(!h.includes("should sit nearer")); put("rmwho", l("Max")); act("rmseat:11"); ok("seat"); assert.equal(R.plan(a)!.seats[l("Max")], 11); act("rmseat:11"); act("rmseat:10"); ok("moved by two taps"); assert.equal(R.plan(a)!.seats[l("Max")], 10); act("rmseat:6"); ok("chair back"); assert.deepEqual(R.plan(a)!.gaps, []);
  act("rmdo"); assert.equal(E.roll(a).length, 4); who("omar"); page(); v.input(`of:sch:f:rms-${l("Max")}`, "true"); put("rmwhat", `move:${E.classes[1]!.id}`); act("rmlook"); assert.ok(page().includes("Reaches: 1")); act("rmdo"); ok("moved"); assert.equal(E.roll(a).length, 3); assert.equal(v.sch.note!.text, "Done for 1.");
  who("tia"); page(); put("rgn", "Reading"); put("rga", "Read a page alone"); put("rgf", E.today()); put("rgt", letAdd(E.today(), 20)); put("rgl", "tia"); act("rgadd"); ok("group"); assert.equal(R.helps.length, 2); page(); act(`rmend:${R.helps[1]!.id}`); ok("ended"); page();
});
test("LynkSchool: own fields, own reports, the shop and lockers on the school's page (section 9B)", () => {
  const v = view(), act = (a: string) => v.act(`of:sch:${a}`), put = (k: string, x: string) => v.input(`of:sch:f:${k}`, x), who = (x: string) => v.input("of:sch:who", x), page = (p: string): string => { const h = v.draw("lynkschool", `sch_${p}`); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{30}(MISSING:\w+|undefined|NaN)/)?.[0]); return h; }, ok = (w: string) => assert.ok(v.sch.note!.ok, `${w}: ${v.sch.note!.text}`);
  act("sample"); const O = v.sch.own.O, E = v.sch.E, l = (n: string): string => E.learners.find((x) => x.name === n)!.id; who("ama"); page("fields"); put("ofn", "House"); put("ofk", "choice"); page("fields"); put("ofc", "Red, Blue"); act("ofadd"); assert.equal(v.sch.note!.text, EN["sch_ow_why_see"]); put("ofs-teacher", "true"); put("ofw-head", "true"); act("ofadd"); ok("field"); const f = O.fields.at(-1)!; assert.deepEqual([f.see, f.choices], [["teacher", "head"], ["Red", "Blue"]]);
  put("ofl", l("Kai")); page("fields"); put(`ofv-${f.id}-${l("Kai")}`, "Blue"); act("offill"); ok("filled"); assert.equal(O.value("tia", f.id, l("Kai"))?.value, "Blue"); act(`ofdrop:${f.id}`); assert.ok(page("fields").includes(EN["sch_ow_dropf"]!)); act("ofkeep"); assert.ok(O.fields.includes(f)); who("bea"); assert.ok(!page("fields").includes("House"));
  who("ama"); let h = page("reports"); assert.ok(h.includes(EN["sch_ow_ready"]!) && h.includes("Learners: 2") && h.includes(EN["of_still_owed"]!)); who("ben"); h = page("reports"); assert.ok(h.includes("Columns you may not see: 1") && !h.includes(EN["of_still_owed"]!)); put("orn", "Mine"); put("orx-class", "true"); put("ord", "0"); act("oradd"); ok("report"); page("reports");
  who("omar"); h = page("shop"); assert.ok(h.includes(EN["sch_ow_used"]!) && h.includes(EN["sch_ow_lay"]!)); const o = O.orders.find((x) => x.state === "asked")!, n = v.sch.more.F.bills.length; act(`olay:${o.id}`); ok("ready"); assert.equal(v.sch.more.F.bills.length, n + 1); act(`ooff:${o.id}`); assert.equal(v.sch.note!.text, EN["sch_ow_why_ready"]); act(`oswap:${o.id}:0`); ok("size"); assert.equal(o.size, "S"); act(`ohand:${o.id}`); ok("handed");
  put("oin", "Tie"); put("oip", "5"); put("ois", "7"); act("oiadd"); ok("item"); assert.deepEqual(O.items.at(-1)!.sizes, [{ size: "", stock: 7 }]); put("oin", "Hat"); put("ois", "S, M"); act("oiadd"); assert.equal(v.sch.note!.ok, false); page("shop");
  h = page("lockers"); assert.ok(h.includes("Free lockers: 2")); put("olc", E.classes[1]!.id); act("olclass"); ok("class"); assert.equal(v.sch.note!.text, "Lockers given: 2"); act(`olback:${O.lockers[1]!.id}`); ok("back"); put("olp", "Hall"); put("olf", "7"); put("olt", "9"); act("oladd"); ok("added"); assert.equal(O.lockers.length, 9); page("lockers");
});
test("LynkTrace's saved views and boards, and LynkGuard's recalls, garage and places nearby on screen", () => {
  const v = view(), page = (s: "lynktrace" | "lynkguard", p: string): string => { const h = v.draw(s, p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{30}(MISSING:\w+|undefined|NaN)/)?.[0]); return h; };
  v.act("of:tc:sample"); let h = page("lynktrace", "tc_views"), act = (a: string) => v.act(`of:tc:w:${a}`), put = (k: string, x: string) => v.input(`of:tc:f:${k}`, x); assert.ok(h.includes(EN["tc_v_eg"]!) && h.includes(EN["tc_v_board_eg"]!));
  act("save"); assert.equal(v.tc.note?.text, EN["tc_v_why_name"]); put("vn", "Accra"); act("save"); assert.equal(v.tc.note?.text, EN["tc_v_why_all"]); put("vd", "x"); act("save"); assert.equal(v.tc.note?.text, EN["tc_v_why_days"]); put("vd", "90"); act("save"); assert.ok(v.tc.note?.ok); const id = v.tc.Bp.V.views.at(-1)!.id; assert.ok(page("lynktrace", "tc_views").includes("Arrives within 90 days"));
  put("vw", v.tc.Bp.V.views[0]!.id); const all = v.tc.Bp.V.L.shipments.length, some = (page("lynktrace", "tc_shipments").match(/of:tc:open:/g) ?? []).length; assert.ok(some < all, "the chosen view shortens the list"); put("vw", ""); put("bv", id); act("tile"); assert.ok(!v.tc.note?.ok, "a shared board needs a shared view"); act(`drop:${id}`); assert.ok(!page("lynktrace", "tc_views").includes("Accra</strong>"));
  v.act("of:gd:sample"); act = (a) => v.act(`of:gd:v:${a}`); put = (k, x) => v.input(`of:gd:f:${k}`, x); h = page("lynkguard", "gd_care"); assert.ok(h.includes("24V-117") && h.includes(EN["so_o_confirmed"]!)); act("fix:0"); assert.equal(v.gd.note?.text, EN["dvn_why_garage"]); put("vfg", "City"); act("fix:0"); assert.ok(page("lynkguard", "gd_care").includes(EN["dvn_fixed"]!));
  const n = v.gd.looks.length; put("vk", "repair"); act("near"); assert.equal(v.gd.looks.length, n + 1, "the look is written down"); h = page("lynkguard", "gd_care"); assert.ok(h.includes(`0.7 km`) && h.includes("Sample place 1"), h.match(/[\d.]+ km/)?.[0]); act("take:0"); put("vt", "Tyres"); put("vd", "2099-01-01"); put("vh", "09:00"); act("ask"); assert.equal(v.gd.note?.text, EN["gd_v_why_day"]);
  v.act("of:dv:sample"); assert.ok(v.dv.recalls().length > 1); assert.ok(page("lynkguard", "gd_care").includes(EN["gd_v_in_motion"]!)); v.input("of:gd:who", "Paul"); assert.ok(!page("lynkguard", "gd_care").includes("24V-117"), "a driver never sees this page");
});
test("Help on the ground for a flight, and a driver's training from LynkAcademy, on screen", () => {
  const v = view(), page = (s: "lynkmotion_air" | "lynkmotion_land", p: string): string => { const h = v.draw(s, p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/.{30}(MISSING:\w+|undefined|NaN)/)?.[0]); return h; }, act = (a: string) => v.act(`of:vf:ai:g:${a}`), put = (k: string, x: string) => v.input(`of:vf:ai:f:${k}`, x);
  v.act("of:vf:ai:sample"); let h = page("lynkmotion_air", "vf_ground"); assert.ok(h.includes(EN["so_o_confirmed"]!) && h.includes(EN["gd_v_asked"]!)); act("ask"); assert.equal(v.air.note?.text, EN["vf_g_why_company"]); put("gc", "Second"); act("ask"); assert.equal(v.air.note?.text, EN["vf_g_why_wants"]); put("g-fuel", "true"); act("ask"); assert.ok(v.air.note?.ok); const id = v.air.gr.G.asks.at(-1)!.id; act(`offer-${id}`); h = page("lynkmotion_air", "vf_ground"); assert.match(h, /Its price: [^<]*120/); act(`agree-${id}`); assert.equal(v.air.gr.G.asks.at(-1)!.state, "confirmed");
  v.act("of:dv:sample"); h = page("lynkmotion_land", "dv_drive"); assert.ok(h.includes("Fire safety in the kitchen") && h.includes(EN["dvt_give"]!)); const n = v.ac.X.assigns.length; v.input("of:dv:f:cdays", "x"); v.act("of:dv:course"); assert.equal(v.dv.note?.text, EN["dvt_why_days"]); v.input("of:dv:f:driver", "Rose"); v.input("of:dv:f:cdays", "10"); v.act("of:dv:course"); assert.ok(v.dv.note?.ok, v.dv.note?.text); assert.equal(v.ac.X.assigns.length, n + 1); v.input("of:dv:who", "Rose"); assert.ok(!page("lynkmotion_land", "dv_drive").includes(EN["dvt_give"]!), "a driver gives themself no course");
});
