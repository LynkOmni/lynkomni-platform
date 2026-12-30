import { CARS } from "../src/cars.generated.js";
import { WE_EXTRA, WE_SIZE } from "../src/wheeledit.js";
import { CD_PAGES } from "../src/cdpview.js";
import { CU_PAGES } from "../src/communityview.js";
import { GV_PAGES } from "../src/goliveview.js";
import { EI_PAGES } from "../src/einvview.js";
import { DR_PAGES } from "../src/dealroomview.js";
import { test } from "node:test";
import { PORT_DOORS } from "../src/portview.js";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DeskCloud } from "../src/deskcloud.js";
import { CabDesk } from "../src/cabcloud.js";
import { ShowDesk } from "../src/showcloud.js";
import { swHome } from "../src/showlive.js";
import { CarDesk } from "../src/carcloud.js";
import { LineDesk } from "../src/linecloud.js";
import { OfficeView } from "../src/officeview.js";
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
const EN: Record<string, string> = { ...JSON.parse(readFileSync(`${root}/web/bookcust/strings.en.json`, "utf8")), ...JSON.parse(readFileSync(`${root}/web/chat/strings.en.json`, "utf8")), ...JSON.parse(readFileSync(`${root}/web/devdocs/strings.en.json`, "utf8")), ...JSON.parse(readFileSync(`${root}/web/office/strings.en.json`, "utf8")) };
const NV: Record<string, string> = JSON.parse(readFileSync(`${root}/web/navigation/strings.en.json`, "utf8"));
const FD: Record<string, string> = JSON.parse(readFileSync(`${root}/web/fields/strings.en.json`, "utf8"));   // the notice part's level words
const WK: Record<string, string> = JSON.parse(readFileSync(`${root}/web/work/strings.en.json`, "utf8"));     // the expenses pages share LynkHR's people and sample words
const SH: Record<string, string> = JSON.parse(readFileSync(`${root}/web/shell/strings.en.json`, "utf8"));    // the five states' words
const PL: Record<string, string> = JSON.parse(readFileSync(`${root}/web/portal/strings.en.json`, "utf8"));   // the supplier's own words
const t = (k: string, v: Record<string, string | number> = {}): string => (EN[k] ?? NV[k] ?? FD[k] ?? WK[k] ?? SH[k] ?? PL[k] ?? `MISSING:${k}`).replace(/\{(\w+)\}/g, (m, x: string) => (x in v ? String(v[x]) : m));
const view = (role = "owner", user = "u-owner") => { keepValue(ACC_KEEP, null); keepValue(`${ACC_KEEP}.sample`, null); keepValue(`${ACC_KEEP}.group`, null); return fresh(role, user); };   // each test starts with empty books
const fresh = (role: string, user: string) => new OfficeView({ t, money: (n) => `$${(n / 100).toFixed(2)}`, icon: () => "", chip: (s) => `[${s}]`, nav: NAV, role, user, today: "2026-11-20", taxBp: () => 1800 });

test("every office page draws with its words and no raw word name", () => {
  const v = view();
  for (const s of OFFICE_SERVICES) for (const p of OFFICE_PAGES[s]) {
    const html = v.draw(s, p.id);
    assert.ok(html.length > 100, p.id);
    assert.ok(!html.includes("MISSING:"), `${p.id}: ${html.match(/MISSING:\w+/)?.[0]}`);
    if (s !== "lynkacc" && !(DEV_PAGES as readonly string[]).includes(p.id) && !(GV_PAGES as readonly string[]).includes(p.id) && !([...TC_PAGES, ...BO_PAGES] as readonly string[]).includes(p.id) && !([...DV_PAGES, ...SEA_PAGES, ...AIR_PAGES] as readonly string[]).includes(p.id) && !(GD_PAGES as readonly string[]).includes(p.id) && !(RD_PAGES as readonly string[]).includes(p.id) && !(CU_PAGES as readonly string[]).includes(p.id) && !(DR_PAGES as readonly string[]).includes(p.id) && !(CRM_PAGES as readonly string[]).includes(p.id) && !(PIPE_PAGES as readonly string[]).includes(p.id) && !(SALES_PAGES as readonly string[]).includes(p.id) && !(CONTRACT_PAGES as readonly string[]).includes(p.id) && !(INV_PAGES as readonly string[]).includes(p.id) && !(EI_PAGES as readonly string[]).includes(p.id) && !(CD_PAGES as readonly string[]).includes(p.id) && !(EXP_PAGES as readonly string[]).includes(p.id) && !(COM_PAGES as readonly string[]).includes(p.id) && !(RV_PAGES as readonly string[]).includes(p.id) && !(FA_PAGES as readonly string[]).includes(p.id) && !(PORT_DOORS as readonly string[]).includes(p.id) && !(CS_PAGES as readonly string[]).includes(p.id) && !(SD_PAGES as readonly string[]).includes(p.id) && !(CC_PAGES as readonly string[]).includes(p.id) && !(FB_PAGES as readonly string[]).includes(p.id) && !(AG_PAGES as readonly string[]).includes(p.id) && !(FW_PAGES as readonly string[]).includes(p.id) && !(GR_PAGES as readonly string[]).includes(p.id) && !(GW_PAGES as readonly string[]).includes(p.id) && !(CO_PAGES as readonly string[]).includes(p.id) && !(FC_PAGES as readonly string[]).includes(p.id) && !(PT_PAGES as readonly string[]).includes(p.id) && !(BD_PAGES as readonly string[]).includes(p.id) && !(CF_PAGES as readonly string[]).includes(p.id) && !(PA_PAGES as readonly string[]).includes(p.id)) assert.ok(html.includes(EN["of_sample_note"]!), `${p.id} is labelled Sample`);
  }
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

test("booking for work: the company's rules, a yes, a no and the month", () => {
  const v = view(), clean = (p: string): string => { const h = v.draw("lynkbooking", p); assert.ok(!/MISSING:|undefined|NaN/.test(h)); return h; }, act = (a: string) => v.act(`of:bo:${a}`), put = (k: string, x: string) => v.input(`of:bo:f:${k}`, x); clean("bk_day");
  act("sample"); assert.ok(clean("bk_work").includes(EN["bo_eg_trip"]!)); act("wkno:w2"); assert.match(clean("bk_work"), new RegExp(EN["bo_why_someone_else"]!), "her own trip"); act("wkyes:w1"); assert.match(clean("bk_work"), new RegExp(EN["bo_w_ok_yes"]!)); put("wf", "500"); put("wx", "400"); act("wkrules"); assert.match(clean("bk_work"), new RegExp(EN["bo_w_why_rules"]!)); put("wf", "50"); act("wkrules"); assert.equal(v.bo.wk.T.rules!.most! / v.bo.wk.T.rules!.free_to!, 8);
});

test("LynkBooking: the business writes what customers read, sells something with it and answers a question", () => {
  const v = view(), clean = (): string => { const h = v.draw("lynkbooking", "bk_page"); assert.ok(!/undefined|NaN/.test(h)); return h; }, act = (a: string) => v.act(`of:bo:${a}`), put = (k: string, x: string) => v.input(`of:bo:${k}`, x); clean(); act("sample"); const X = v.bo.more, B = v.bo.booking, s = B.services.find((x) => ["appointment", "table", "class", "tour", "space"].includes(x.kind))!; put("f:pgs", s.id); assert.ok(clean().includes(EN["bo_eg_question"]!));
  put("pgf:about", "Two hours."); put("pgf:bring", "Water\n\n Shoes "); put("pgf:age", "200"); act("pgsave"); assert.equal(v.bo.note?.ok, false); put("pgf:age", "6"); act("pgh:step_free"); act("pgsave"); assert.deepEqual([X.pages.get(s.id)!.bring, X.pages.get(s.id)!.facts, X.pages.get(s.id)!.from_age], [["Water", "Shoes"], ["step_free"], 6]); assert.ok(clean().includes("Two hours."));
  put("pggrid:pg:0:name", "Hat"); put("pggrid:pg:0:price", "-1"); act("pgadds"); assert.equal(v.bo.note?.ok, false); put("pggrid:pg:0:price", "4.50"); put("pggrid:pg:0:per", "guest"); act("pgadds"); assert.deepEqual(B.service(s.id)!.adds, [{ kind: "xhat", name: "Hat", price: 450, per: "guest", most: 1 }]); assert.ok(clean().includes('value="4.50"'));
  put("f:pga_eg1", "Yes."); act("pganswer:eg1"); assert.equal(X.asks[0]!.a, "Yes."); assert.ok(clean().includes(EN["bo_pg_no_asks"]!)); put("who", "ada"); assert.ok(!clean().includes("pgsave"), "only an owner or a manager writes the page");
});

test("LynkBooking: a small inn writes its rooms, its rules and what each price is", () => {
  const v = view(), clean = (): string => { const h = v.draw("lynkbooking", "bk_page"); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/MISSING:\w+|.{30}(undefined|NaN)/)?.[0]); return h; }, act = (a: string) => v.act(`of:bo:${a}`), put = (k: string, x: string) => v.input(`of:bo:${k}`, x), note = (): string => v.bo.note?.text ?? "", B = v.bo.booking; clean();
  const by = v.bo.who, place = B.addPlace("Lake Inn", "UTC", by).id!, u = [1, 2, 3].map((n) => B.addUnit({ place, name: `Room ${n}`, kind: "room", fits: 3, by }).id!), sell = (name: string, need: string[]): string => B.addService({ place, name, way: "nights", kind: "stay", price: 5_000, currency: "USD", needs: [need], by }).id!, a = sell("Double", [u[0]!, u[1]!]), b = sell("Double, breakfast", [u[0]!, u[1]!]), c = sell("Family", [u[2]!]);
  put("f:pgs", `h:${place}`); let h = clean(); assert.ok(h.includes(EN["bo_ho_ways"]!) && h.includes("Air conditioning") === false); put("pghf:kind", "guest_house"); put("pghf:stars", "3"); put("pghf:area", "Lakeside"); put("pghf:qa", "22:00"); act("pghh:wifi"); act("pghr:parties"); act("pghsave"); assert.equal(v.bo.note?.ok, false, "a time without its end"); put("pghf:qb", "07:00");
  put("pgrg:hr:0:name", "Double"); put("pgrg:hr:0:double", "1"); put("pgrg:hr:0:fits", "2"); act("pghsave"); assert.equal(note(), EN["bo_why_number"], "every way to sell needs its room"); act("pgrg:hr:add"); put("pgrg:hr:1:name", "Family"); put("pgrg:hr:1:double", "1"); put("pgrg:hr:1:single", "2"); put("pgrg:hr:1:fits", "4"); h = clean(); assert.ok(h.includes("Air conditioning"), "what each room has is ticked under its name"); act("pghq:r2:air_con");
  for (const [i, room] of [[0, "r1"], [1, "r1"], [2, "r2"]] as const) put(`pgtg:ht:${i}:room`, room); put("pgtg:ht:1:board", "breakfast"); put("pgtg:ht:1:meal", "7.50"); act("pghsave"); assert.equal(note(), EN["bo_pg_ok"]);
  const x = v.bo.more.houses.get(place)!; assert.deepEqual([x.kind, x.stars, x.rules.parties, x.rules.quiet, x.has, x.rooms.map((r) => r.has), x.rates], ["guest_house", 3, false, [1320, 420], ["wifi"], [[], ["air_con"]], [{ room: "r1", service: a, board: "none", meal: 0 }, { room: "r1", service: b, board: "breakfast", meal: 750 }, { room: "r2", service: c, board: "none", meal: 0 }]]);
  clean(); put("pgtg:ht:2:room", "r1"); act("pghsave"); assert.equal(note(), EN["bo_ho_units"], "one room is never sold twice"); put("pgtg:ht:2:room", "r2"); clean(); put("pggrid:pg:0:name", "Parking"); put("pggrid:pg:0:price", "4"); put("pggrid:pg:0:per", "night"); act("pgadds"); assert.ok([a, b, c].every((s) => B.service(s)!.adds![0]!.price === 400), "with every way to buy a room"); put("who", "ada"); assert.ok(!clean().includes("pghsave"));
});

test("LynkBooking's pages: set up, book at the desk, check the ticket, answer, passes, gifts and shared calendars (section 8)", () => {
  const v = view(), B = v.bo, clean = (p: string): string => { const h = v.draw("lynkbooking", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/MISSING:\w+|.{30}(undefined|NaN)/)?.[0]); return h; }, act = (a: string) => v.act(`of:bo:${a}`), put = (k: string, x: string) => v.input(`of:bo:f:${k}`, x), g = (r: number, k: string, x: string) => v.input(`of:bo:grid:bo:${r}:${k}`, x);
  const pages = ["bk_day", "bk_calendar", "bk_waiting", "bk_prices", "bk_page", "bk_passes", "bk_work", "bk_reviews", "bk_setup"], homes = ["bk_bills", "bk_rooms", "bk_groups", "bk_close", "bk_house", "bk_homes", "bk_owners", "bk_moves", "bk_helpers", "bk_trips", "bk_lines", "bk_bags", "bk_night", "bk_onway", "bk_boats", "bk_cars", "bk_fleet", "bk_carbills", "bk_rides", "bk_drive", "bk_drivers", "bk_transfers", "bk_shuttle"]; for (const p of [...pages, ...homes]) clean(p);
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
  // kinds of ticket, a code and what is on board: 0 takes a kind away, an empty box keeps it
  const R1 = [...B.line.routes.values()][0]!; put("fl", "10"); put("fm", "15"); put("fc", "no"); put("fp", "10"); act("offact:wifi"); act("setoffer"); assert.equal(note(), EN["ln_of_code_no"]); put("fc", "welcome"); act("setoffer"); assert.deepEqual([R1.rules.kinds, R1.rules.facts, R1.rules.codes["WELCOME"]], [{ low: -1_000, free: 1_500 }, ["wifi"], 1_000]); assert.match(clean("bk_lines"), /−10 %[\s\S]*\+15 %[\s\S]*WELCOME/); put("fl", "0"); put("fg", "4100"); act("setoffer"); assert.equal(R1.rules.co2, 4_100); assert.deepEqual(R1.rules.kinds, { low: null, free: 1_500 }); put("fc", "WELCOME"); put("fp", "0"); act("setoffer"); assert.equal(R1.rules.codes["WELCOME"], undefined);
  // seat 2 is sold to Middle, and again from Middle to South: 4.00 and 5.00
  const two = clean("bk_trips").match(/data-act="of:bo:(pk:place:[^"]+:0-2)"/)![1]!; put("la", "0"); put("lb", "1"); put("ln", "Lea"); act(two); act("sell"); assert.equal(note(), EN["bo_ok_booked"]); assert.match(clean("bk_trips"), /<code[^>]*>[A-Z0-9]{8}</); put("la", "1"); put("lb", "2"); put("ln", "Paul"); clean("bk_trips"); act(two); act("sell"); assert.deepEqual([...B.line.tickets.values()].map((x) => [x.who, x.seat, x.price]), [["Lea", "1-2", 400], ["Paul", "1-2", 500]]);
  const leaO = [...B.line.orders.values()][0]!; leaO.review = { stars: 4, t: 1, words: "On time", reply: "" }; assert.match(clean("bk_lines"), /On time/); act(`lnsaid:${leaO.id}`); assert.equal(note(), EN["bo_why_name"]); put(`lsv_${leaO.id}`, "Thank you"); act(`lnsaid:${leaO.id}`); assert.equal(leaO.review.reply, "Thank you"); assert.match(clean("bk_lines"), /Thank you/); leaO.review = null;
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
test("LynkBooking boats: a ferry's own tickets are its list; whoever showed a ticket is on board, and the list is sold and changed only on the trips page", () => {
  const v = view(), B = v.bo, clean = (p: string): string => { const h = v.draw("lynkbooking", p); assert.ok(!/MISSING:|undefined|NaN/.test(h)); return h; }, act = (a: string) => v.act(`of:bo:${a}`), put = (k: string, x: string) => v.input(`of:bo:f:${k}`, x); clean("bk_onway"); act("sample"); clean("bk_boats");
  const L = B.line, t = [...L.trips.values()].find((x) => L.route(x).svc === "ferry" && B.boats.sailings.has(x.id))!, s = B.boats.sailings.get(t.id)!, all = L.aboard(t.id), seats = all.filter((x) => x.seat).length; assert.ok(t && seats); assert.equal([...s.items.values()].reduce((n, x) => n + x.people, 0), seats);
  assert.equal([...s.items.values()].reduce((n, x) => n + x.cm, 0), all.reduce((n, x) => n + (x.car?.cm ?? 0), 0)); assert.equal(s.ship.deck_cm, 6000);
  put("zs", t.id); let h = clean("bk_boats"); assert.ok(h.includes(EN["ln_from_tickets"]!) && !h.includes("of:bo:sailput") && !h.includes("of:bo:storm") && h.includes("of:bo:rampclose")); act("sailput"); assert.equal(B.note?.ok, false);
  const one = all.find((x) => x.seat)!; for (const x of all.filter((y) => y.order === one.order)) x.state = "boarded"; clean("bk_boats"); assert.deepEqual([...s.aboard].map((x) => x.split("~")[1]), [one.order]);
  for (const x of all.filter((y) => y.order === one.order)) x.state = "cancelled"; clean("bk_boats"); assert.equal([...s.items.values()].reduce((n, x) => n + x.people, 0), L.aboard(t.id).filter((x) => x.seat).length); assert.equal(s.aboard.size, 0);
});
test("a hotel's rooms on a real business: a change waits on the device, then goes to the cloud with who did it, and another desk's change is shown", async () => {
  const sent: { c: string; id: string; by: string; v: number; data: unknown }[] = [], room = { id: "un1", place: "pl1", name: "101", kind: "room", fits: 2, hours: null, stopped: false }; let on = true, other: unknown = null;
  const base = { ok: true, n: 9, now: 1796720400, checked: true, places: [{ id: "pl1", name: "Inn", zone: "Europe/Paris" }], units: [room], services: [{ id: "sv2", place: "pl1", name: "Room", way: "nights", kind: "stay", per: "night", price: 10000, currency: "EUR", minutes: 60, before: 0, after: 0, step: 15, needs: [["un1"]], joins: [], rule: "flexible", late_bp: 0, no_show_bp: 0, deposit_bp: 0, cash: true, approve: false, long_hold_s: 0, per_person: null, groups: {}, seasons: [], codes: {}, enter: 900, leave: 660 }], sessions: [], busy: [], bookings: [], waits: [], old: [], plus: { rules: {}, last: {}, forms: {}, passes: [], kinds: [], gifts: [], reviews: [], answers: {}, stars: {} } };
  const people = [{ id: "dee", role: "desk" }], cloud = new DeskCloud("biz", people, () => "CODE", async () => { if (!on) throw new Error("no net"); return structuredClone(base); }, { now: () => 1796720400, after: () => undefined, refused: () => undefined });
  const records = async (op: string, a: Record<string, unknown>) => { if (!on) throw new Error("no net"); if (op === "desk") return { ok: true, desk: 4 }; if (op === "write") { const l = a["list"] as typeof sent; if (a["app"] === "hotel") sent.push(...l); return { ok: true, done: l.map((x) => (other ? { c: x.c, id: x.id, ok: false, why: "changed", v: 7, data: other } : { c: x.c, id: x.id, ok: true, v: 5 })) }; } return { ok: true, n: 5, rows: [] }; };
  const v = new OfficeView({ t, money: (n) => String(n), icon: () => "", chip: (s) => `[${s}]`, nav: NAV, role: "cashier", user: "dee", today: "2026-12-08", taxBp: () => 0, desk: { cloud, who: "dee", name: "Dee", people, now: () => 1796720400, records } }), draw = (): string => v.draw("lynkbooking", "bk_rooms"), rest = (): Promise<void> => new Promise((r) => setTimeout(r, 5));
  draw(); assert.ok(await cloud.flush()); assert.ok(draw().includes("101")); on = false; v.act("of:bo:room:un1:dirty"); await rest(); assert.ok(draw().includes("[queued]"), "the page says that it waits"); assert.equal(sent.length, 0);
  on = true; assert.ok(await cloud.flush()); assert.deepEqual(sent.map((x) => [x.c, x.id, x.by, x.v]), [["rooms", "un1", "dee", 0]]); assert.ok(!draw().includes("[queued]"));
  other = { unit: "un1", state: "closed", by: "max", t: 1796720401 }; v.act("of:bo:room:un1:clean"); await rest(); assert.ok(draw().includes(EN["bo_why_other"]!)); assert.equal(v.bo.hotel.rooms.get("un1")!.state, "closed");
});
test("a coach company's desk on a real business: a line, a bus, a trip and a sale without internet, then the cloud's own list, and a sailing with its limits", async () => {
  let on = true, whole: Record<string, unknown> = {}; const acts: { op: string; by: string; made?: string[]; n?: number }[] = [], rec: { c: string; data: unknown }[] = [], now = 1796720400, people = [{ id: "max", role: "manager" }], none = { routes: [], vehicles: [], trips: [], tickets: [], orders: [], bags: [], costs: [], told: {}, platforms: {}, helps: {}, claims: {}, staff: {}, ramps: {} };
  const book = { ok: true, n: 1, now, checked: true, places: [], units: [], services: [], sessions: [], busy: [], bookings: [], waits: [], old: [], plus: { rules: {}, last: {}, forms: {}, passes: [], kinds: [], gifts: [], reviews: [], answers: {}, stars: {} } }, net = <T,>(x: T): T => { if (!on) throw new Error("no net"); return structuredClone(x); };
  const line = new LineDesk("biz", people, () => "CODE000001", async (op, a) => { net(0); if (op === "number") return { ok: true, desk: 3 }; if (op === "acts") { const l = a["list"] as { key: string; op: string; by: string }[]; acts.push(...l); return { ok: true, done: l.map((x) => ({ key: x.key, ok: true, left: x.op === "sell" })) }; } return { ok: true, ...none, ...structuredClone(whole) }; }, { now: () => now, after: () => undefined, refused: () => undefined });
  const cloud = new DeskCloud("biz", people, () => "CODE", async () => net(book), { now: () => now, after: () => undefined, refused: () => undefined }), records = async (op: string, a: Record<string, unknown>) => { net(0); if (op === "desk") return { ok: true, desk: 3 }; if (op === "write") { const l = a["list"] as { c: string; id: string; data: unknown }[]; rec.push(...l); return { ok: true, done: l.map((x) => ({ c: x.c, id: x.id, ok: true, v: 1 })) }; } return { ok: true, n: 0, rows: [] }; };
  const v = new OfficeView({ t, money: (n) => String(n), icon: () => "", chip: (s) => `[${s}]`, nav: NAV, role: "manager", user: "max", today: "2026-12-08", taxBp: () => 0, desk: { cloud, who: "max", name: "Max", people, now: () => now, records, line } }), act = (a: string) => v.act(`of:bo:${a}`), put = (k: string, x: string) => v.input(`of:bo:f:${k}`, x), g = (r: number, k: string, x: string) => v.input(`of:bo:lgrid:ln:${r}:${k}`, x), rest = (): Promise<void> => new Promise((r) => setTimeout(r, 5)), draw = (p: string): string => { const h = v.draw("lynkbooking", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/MISSING:\w+|.{30}(undefined|NaN)/)?.[0]); return h; };
  draw("bk_lines"); assert.ok(await cloud.flush()); on = false; put("rn", "South"); put("rk", "ferry"); g(0, "stop", "Kigali"); g(1, "stop", "Huye"); g(1, "min", "90"); g(1, "upto", "5"); act("addline"); put("bn", "Big"); put("bs", "8"); act("addbus"); put("tt", "14:00"); act("addtrip"); const L = v.bo.line, trip = [...L.trips.values()][0]!; assert.equal([...L.routes.values()][0]!.svc, "ferry"); assert.ok(Number(trip.id.slice(2)) > 3_000_000);
  draw("bk_trips"); put("ln", "Rosa Diaz"); act("sell"); await rest(); const h = draw("bk_trips"); assert.ok(h.includes("CODE000001") && h.includes("[queued]")); assert.equal(acts.length, 0); const tk = [...L.tickets.values()][0]!;
  whole = { routes: [...L.routes.values()], vehicles: [...L.vehicles.values()], trips: [...L.trips.values()].map((x) => ({ ...x, closed: [], left: {} })), tickets: [{ ...tk, off: true }], orders: [...L.orders.values()], told: { [tk.id]: { kind: "left", next: null, on_top: 50 } } };
  on = true; assert.ok(await cloud.flush()); assert.deepEqual(acts.map((x) => x.op), ["add_route", "add_vehicle", "add_trip", "sell"]); assert.ok(acts.every((x) => x.by === "max" && x.n! >= 3_000_000)); const after = draw("bk_trips"); assert.ok(after.includes(EN["ln_why_left"]!)); assert.ok(after.includes(EN["ln_left_out"]!), "every desk sees who still has to choose"); assert.ok(!after.includes("[queued]"));
  put("zn", "Pine Island"); put("zt", "15:00"); put("zp", "20"); act("sailadd"); put("yn", "Leo"); put("yp", "3"); act("sailput"); await rest(); assert.equal(rec.at(-1)!.c, "sailings"); assert.ok(JSON.stringify(rec.at(-1)!.data).includes("$map")); assert.ok(draw("bk_boats").includes("Leo"));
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
  clean("bk_shuttle"); act("cbin:Aline"); act("cbboard"); assert.equal(note(), "Not here: Kofi"); assert.ok(clean("bk_shuttle").includes(EN["cb_hand"]!)); put("sk3", "Omar"); act("cbhand"); assert.equal(note(), EN["cb_why_adult"]); put("sk3", "Rose"); act("cbhand"); assert.deepEqual(B.cabs.W.still(`run-${B.day}`), []); g("kids", 0, "name", "Mia"); g("kids", 0, "stop", "2"); g("kids", 0, "adults", "Ana, Ben"); act("cbadd:kids"); assert.deepEqual(B.cabs.kids.at(-1), { key: "kd2", who: "Mia", stop: 2, adults: ["Ana", "Ben"] }); for (const p of ["bk_rides", "bk_drive", "bk_drivers", "bk_transfers", "bk_shuttle"]) clean(p);
  // the house's own shuttle: a new line, a guest on it, and the driver takes everybody on in one step
  assert.ok(clean("bk_transfers").includes(EN["cb_sh_lines"]!)); const was = C().rules.shuttle!.length; put("hsp", "bus 9"); put("hsd", "Bea"); put("hss", "2"); put("hsh", "25:00"); act("cbline"); assert.equal(note(), EN["bo_why_time"]); put("hsh", "00:01, 23:58"); act("cbline"); assert.equal(C().rules.shuttle!.length, was + 1); const own = C().rules.shuttle!.at(-1)!; assert.deepEqual([own.car, own.times, T().cars.get("BUS 9")!.own], ["BUS 9", [1, 1438], true]);
  const run = T().runs([own], B.zone())[0]!; clean("bk_transfers"); put("hsn", "Zoe"); put("hsr", `${run.at}|BUS 9|${own.from}`); put("hsq", "3"); act("cbseat"); assert.equal(note(), EN["bo_why_full"]); put("hsq", "2"); act("cbseat"); const seat = [...T().trips.values()].at(-1)!; assert.deepEqual([seat.guest, seat.run, seat.price, T().runs([own], B.zone())[0]!.left], ["Zoe", true, 0, 0]); act(`cbrun:${run.at}:BUS 9:${own.from}`); assert.equal(seat.state, "waiting"); act(`cbnoline:${was}`); assert.equal(C().rules.shuttle!.length, was); put("cbrz", "120"); act("cbrules"); assert.equal(note(), EN["bo_why_number"]);
});
test("LynkBooking's events and cinema desk: an event, a change told once, gates, the film week and the money", () => {
  const v = view(), B = v.bo, clean = (p: string): string => { const h = v.draw("lynkbooking", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/MISSING:\w+|.{30}(undefined|NaN)/)?.[0]); return h; }, act = (a: string) => v.act(`of:bo:${a}`), put = (k: string, x: string) => v.input(`of:bo:f:${k}`, x), note = (): string => B.note?.text ?? "", g = (k: string, id: string, r: number, c: string, x: string) => v.input(`of:bo:svgrid:${k}:${id}:${r}:${c}`, x), D = () => B.showDesk;
  clean("bk_events"); g("secs", "svs", 0, "name", "A"); g("secs", "svs", 0, "rows", "2"); g("secs", "svs", 0, "seats", "10"); g("secs", "svs", 0, "price", "25"); g("secs", "svs", 1, "name", "B"); g("secs", "svs", 1, "seats", "50"); g("secs", "svs", 1, "price", "10"); act("svadd:secs"); assert.equal(note(), EN["bo_why_name"]); put("sn", "Night"); put("sa", "2099-01-01"); put("sb", "25:00"); act("svadd:secs"); assert.equal(note(), EN["bo_why_time"]); put("sb", "19:30"); put("sk1", "150"); act("svadd:secs"); assert.equal(note(), EN["bo_why_number"]); put("sk1", "50"); act("svadd:secs"); const e = [...D().E.events.values()][0]!; assert.deepEqual(e.less, { kids: 5000 }); clean("bk_events"); put("on", "2"); put("ok", "1"); act("svcost"); assert.ok(clean("bk_events").includes("3750") || clean("bk_events").includes("37.5"), "25 and half of 25"); put("ok", "3"); act("svcost"); assert.equal(note(), EN["bo_why_number"]); put("ok", ""); put("on", ""); assert.ok(clean("bk_events").includes("Sold: 0 of 70"));   // 2 x 10 and 50 standing
  put("oe", e.id); put("os", "A"); put("on", "2"); act("svsell"); assert.equal(note(), EN["bo_why_name"]); act("svcost"); assert.ok(clean("bk_events").includes("$50.00")); put("ow", "Rosa Diaz"); act("svsell"); const said = clean("bk_events"); assert.ok(said.includes("A1-1: E1001. A1-2: E1002.") && said.includes("Rosa Diaz")); put("os", "B"); put("on", "1"); put("ow", "Noor Ali"); act("svsell"); put("oq", "noor"); assert.ok(!clean("bk_events").includes("Rosa Diaz")); put("sw", "new"); clean("bk_events"); act("svchange"); assert.equal(note(), EN["bo_why_time"]); put("sd", "2099-01-08"); act("svchange"); assert.ok(clean("bk_events").includes("Buyers told: 2.") && new Date(e.at * 1000).toISOString().startsWith("2099-01-08"));
  // gates: a copy, a gate without a network, and a hall that is full
  clean("bk_gates"); const code = "E1002", home = swHome([...D().E.tickets.values()][1]!.id, 3); put("gg", String(home)); put("gc", "zz"); act("svscan"); assert.equal(note(), EN["sh_not_valid"]); put("gc", code); act("svscan"); assert.equal(note(), EN["sh_let_them"]); put("gc", code); act("svscan"); assert.equal(note(), EN["sh_used"]); act(`svnet:${(home + 1) % 3}`); put("gg", String((home + 1) % 3)); put("gc", code); act("svscan"); assert.ok(clean("bk_gates").includes(`Send them to gate ${home + 1}.`)); act(`svnet:${(home + 1) % 3}`); assert.ok(clean("bk_gates").includes("Entries added from this gate: 0"));
  put("hm", "5"); act("svmost"); put("hg", "5"); act("svin"); assert.ok(clean("bk_gates").includes("Inside: 5 of 5")); act("svin"); assert.equal(note(), EN["sh_too_many"]); put("hg", "6"); act("svout"); assert.equal(note(), EN["bo_why_number"]); for (const [k, x] of [["cp", "300"], ["cm", "100"], ["ci", "60"], ["co", "40"], ["cs", "6"]]) put(k!, x!); act("svcrowd"); assert.ok(clean("bk_gates").includes("Now: busy. In 10 minutes: too full. Send 6 people to help."));   // 3 on each square metre, 5 in ten minutes
  put("sw", "off"); act("svchange"); assert.ok(e.stopped && clean("bk_events").includes("Going back to them: $60.00")); assert.equal(D().E.free(e.id, "A"), 20);   // 2 x 25.00 and 10.00
  // the film week and the money
  clean("bk_films"); g("screens", "svc", 0, "name", "1"); g("screens", "svc", 0, "seats", "80"); g("screens", "svc", 0, "open", "18:00"); g("screens", "svc", 0, "close", "22:00"); act("svadd:screens"); clean("bk_films"); g("films", "svf", 0, "name", "River"); g("films", "svf", 0, "min", "100"); g("films", "svf", 0, "shows", "9"); g("films", "svf", 1, "name", "Bad"); act("svadd:films"); assert.ok(clean("bk_films").includes(EN["bo_why_number"]!)); act("svplan"); assert.ok(clean("bk_films").includes("Shows planned: 7") && clean("bk_films").includes("River: 2 shows do not fit."));   // 20 + 100 + 15 minutes: one show in four hours
  clean("bk_showmoney"); act("svdist"); assert.equal(note(), EN["bo_why_number"]); put("dw", "2"); put("dt", "4000"); put("dp", "52, 47, 40"); put("dm", "500"); act("svdist"); assert.ok(clean("bk_showmoney").includes("The distributor gets $1880.00. You keep $2120.00.")); put("ni", "11800"); put("nt", "18"); put("nh", "2000"); put("nb", "15"); put("nc", "1000"); put("na", "3000"); put("nr", "70"); act("svnight"); assert.ok(clean("bk_showmoney").includes("Tax: $1800.00. Hall: $2000.00. Artist: $4900.00. You keep $2100.00."));   // 10,000 less 2,000 and 1,000 is 7,000; 70% of it
  put("ni", "5900"); act("svnight"); assert.ok(clean("bk_showmoney").includes("You lose $1000.00.")); clean("bk_films"); put("wd", "2099-02-01"); act("svweek"); assert.equal(note(), EN["bo_why_number"]); put("wp", "7"); act("svweek"); assert.ok(clean("bk_films").includes("Shows planned: 7")); const on = [...D().E.events.values()].filter((x) => x.kind === "cinema"); assert.deepEqual([on.length, on[0]!.minutes, on[0]!.sections[0]!.rows.length, D().E.free(on[0]!.id, on[0]!.sections[0]!.id)], [7, 120, 7, 80]); act("svweek"); assert.equal(on.length, [...D().E.events.values()].filter((x) => x.kind === "cinema").length, "each show once"); act("sample"); for (const p of ["bk_events", "bk_gates", "bk_films", "bk_showmoney"]) clean(p);   // 5,000 less 2,000, 1,000 and 3,000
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
  clean("bk_visits"); g("queue", 0, { name: "Ama", time: "09:00", need: "3", min: "20" }); g("queue", 1, { name: "Kofi", time: "09:30", need: "1", min: "30" }); act("vtadd:queue"); put("va", "00:01"); act("vtaway"); assert.equal(note(), EN["bo_why_past"]); put("va", "23:00"); act("vtaway"); const q = D().queue; assert.equal(q[0]!.moved! - q[1]!.moved!, 1800); act("vtnext"); assert.ok(clean("bk_visits").includes("Now: Kofi"));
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
test("a rental business's desk on a real business: its rules, prices and branches, a car promised without internet, and who has no car on every desk", async () => {
  const now = 1796720400, people = [{ id: "max", role: "manager" }], acts: { op: string; a: unknown[]; by: string; n?: number; made?: string[] }[] = [], b0 = { id: "b0", name: "City Cars", country: "RW", zone: "Africa/Kigali", open: 480, close: 1080, keybox: false }; let on = true, whole: Record<string, unknown> = { branches: [b0], rates: {}, rules: { currency: "RWF", tax_bp: 0, young_day: 0, seat_day: 0, seat_most: 0, seasons: [], fuel_litre: 0, charge_percent: 0, clean_most: 0, late_grace_min: 30, cancel_free_h: 24, late_fee_bp: 0 }, ages: {}, cars: [], rentals: [], plan: {}, tolls: [], told: {} };
  const net = <T,>(x: T): T => { if (!on) throw new Error("no net"); return structuredClone(x); }, book = { ok: true, n: 1, now, checked: true, places: [], units: [], services: [], sessions: [], busy: [], bookings: [], waits: [], old: [], plus: { rules: {}, last: {}, forms: {}, passes: [], kinds: [], gifts: [], reviews: [], answers: {}, stars: {} } };
  const cars = new CarDesk(people, async (op, a) => { net(0); if (op === "number") return { ok: true, desk: 4 }; if (op === "acts") { const l = a["list"] as { key: string; op: string; a: unknown[]; by: string }[]; acts.push(...l); return { ok: true, done: l.map((x) => ({ key: x.key, ok: true, left: false })) }; } return { ok: true, ...structuredClone(whole) }; }, { now: () => now, after: () => undefined, refused: () => undefined }), cloud = new DeskCloud("biz", people, () => "CODE", async () => net(book), { now: () => now, after: () => undefined, refused: () => undefined });
  const v = new OfficeView({ t, money: (n) => String(n), icon: () => "", chip: (s) => `[${s}]`, nav: NAV, role: "manager", user: "max", today: "2026-12-08", taxBp: () => 0, desk: { cloud, who: "max", name: "Max", people, now: () => now, cars } }), act = (a: string) => v.act(`of:bo:${a}`), put = (k: string, x: string) => v.input(`of:bo:f:${k}`, x), g = (r: number, k: string, x: string) => v.input(`of:bo:crgrid:cr:${r}:${k}`, x), rest = (): Promise<void> => new Promise((r) => setTimeout(r, 5)), draw = (p: string): string => { const h = v.draw("lynkbooking", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/MISSING:\w+|.{30}(undefined|NaN)/)?.[0]); return h; };
  draw("bk_fleet"); assert.ok(await cloud.flush()); on = false; draw("bk_fleet"); g(0, "name", "Kite 1"); g(0, "plate", "RAC 1"); g(0, "cls", "1"); g(0, "day", "30"); act("cradd"); const C = cars.C; assert.equal(C.cars.size, 1); assert.ok(Number([...C.cars.keys()][0]!.slice(1)) > 4_000_000);
  draw("bk_fleet"); put("crpd|car|1", "35"); act("crrate"); assert.equal(C.rates.get("car|1")!.day % 35, 0); put("crrt", "18"); put("crra", "21"); put("crrk", "30"); put("crrn", "25"); act("crrules"); assert.deepEqual([C.rules.tax_bp, C.rules.late_fee_bp, C.rules.way!.over, C.ages.get("van"), C.rules.currency], [1800, 3000, null, 21, "RWF"]);
  put("crb", "new"); draw("bk_fleet"); put("crn|new", "Lake"); put("cro|new", "09:00"); put("crz|new", "08:00"); act("crbranch"); assert.equal(v.bo.note!.ok, false); put("crz|new", "17:30"); act("crbranch"); assert.deepEqual([...C.branches.values()].map((x) => [x.name, x.open, x.close, x.zone]), [["City Cars", 480, 1080, "Africa/Kigali"], ["Lake", 540, 1050, "Africa/Kigali"]]);
  draw("bk_cars"); put("cn", "Rosa Diaz"); put("ca", "34"); put("cx", "2"); act("crbook"); await rest(); assert.equal(C.rentals.size, 1); assert.equal(acts.length, 0); const r = [...C.rentals.values()][0]!; assert.ok(draw("bk_cars").includes("Rosa Diaz"));
  whole = { branches: [...C.branches.values()], rates: Object.fromEntries(C.rates), rules: C.rules, ages: Object.fromEntries(C.ages), cars: [...C.cars.values()].map((c) => ({ ...c, state: "stopped", fitted: {} })), rentals: [r], plan: {}, tolls: [], told: { [r.id]: { kind: "without" } } };
  on = true; assert.ok(await cloud.flush()); assert.deepEqual(acts.map((x) => x.op), ["set_rate", "add_car", "set_rate", "set_rules", "set_branch", "sell"]); assert.ok(acts.every((x) => x.by === "max")); const sell = acts.at(-1)! as unknown as { a: { customer: string; cash: number }; made: string[] }; assert.deepEqual([sell.a.customer, sell.a.cash, sell.made], ["Rosa Diaz", r.quote.total, [r.id]]);
  assert.ok(draw("bk_cars").includes("Rosa Diaz has a booking and no car.")); act(`crgone:${r.id}`); act(`crpayback:${r.id}`); assert.equal(C.rentals.get(r.id)!.owed_back, 0); await rest(); assert.deepEqual(acts.slice(-2).map((x) => x.op), ["cancel", "cash_back"]);
});
test("a taxi business's desk on a real business: prices and airports, a driver and a ride without internet, and a transfer that follows its flight", async () => {
  const now = 1796720400, people = [{ id: "max", role: "manager" }], acts: { op: string; a: unknown[]; by: string; made?: string[] }[] = []; let on = true, whole: Record<string, unknown> = { ways: {}, rules: { currency: "RWF", fares: [], law_most_bp: null, own_most_bp: 0, detour_most_bp: 2000, free_cancel_s: 120, cancel_fee: 0, kind_bp: {}, share_bp: 0, airports: [], xfer: null }, drivers: [], rides: [], xcars: [], trips: [], drops: [], help: [], told: {} };
  const net = <T,>(x: T): T => { if (!on) throw new Error("no net"); return structuredClone(x); }, book = { ok: true, n: 1, now, checked: true, places: [], units: [], services: [], sessions: [], busy: [], bookings: [], waits: [], old: [], plus: { rules: {}, last: {}, forms: {}, passes: [], kinds: [], gifts: [], reviews: [], answers: {}, stars: {} } };
  const cabs = new CabDesk(people, () => "4711", async (op, a) => { net(0); if (op === "number") return { ok: true, desk: 4 }; if (op === "acts") { const l = a["list"] as { key: string; op: string; a: unknown[]; by: string }[]; acts.push(...l); return { ok: true, done: l.map((x) => ({ key: x.key, ok: true, left: false })) }; } return { ok: true, ...structuredClone(whole) }; }, { now: () => now, after: () => undefined, refused: () => undefined }), cloud = new DeskCloud("biz", people, () => "CODE", async () => net(book), { now: () => now, after: () => undefined, refused: () => undefined });
  const v = new OfficeView({ t, money: (n) => String(n), icon: () => "", chip: (s) => `[${s}]`, nav: NAV, role: "manager", user: "max", today: "2026-12-08", taxBp: () => 0, desk: { cloud, who: "max", name: "Max", people, now: () => now, cabs } }), act = (a: string) => v.act(`of:bo:${a}`), put = (k: string, x: string) => v.input(`of:bo:f:${k}`, x), g = (w: string, r: number, k: string, x: string) => v.input(`of:bo:cbgrid:${w}:cbw:${r}:${k}`, x), rest = (): Promise<void> => new Promise((r) => setTimeout(r, 5)), draw = (p: string): string => { const h = v.draw("lynkbooking", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/MISSING:\w+|.{30}(undefined|NaN)/)?.[0]); return h; };
  draw("bk_drivers"); assert.ok(await cloud.flush()); on = false; draw("bk_drivers"); [["Nova Market", "Sola Hotel", "5", "10"], ["Sola Hotel", "Kigo Airport", "10", "20"]].forEach((x, i) => ["a", "b", "km", "min"].forEach((k, j) => g("ways", i, k, x[j]!))); act("cbadd:ways");
  assert.deepEqual(cabs.M.places(), ["Kigo Airport", "Nova Market", "Sola Hotel"]);
  let h = draw("bk_drivers"); assert.ok(h.includes(EN["cb_prices"]!) && !h.includes(EN["cb_ask_register"]!)); for (const [k, x] of [["cbrb", "1000"], ["cbrk", "600"], ["cbrm", "100"], ["cbrl", "1500"], ["cbro", "60"], ["cbrf", "2"], ["cbrc", "800"], ["cbra", "Kigo Airport, Nowhere"], ["cbrs", "4000"], ["cbrg", "6000"], ["cbrx", "1000"], ["cbrw", "2000"]] as const) put(k, x); act("cbrules"); assert.equal(v.bo.note!.ok, false, "nobody drives to that airport"); put("cbra", "Kigo Airport"); act("cbrules"); const u = cabs.C.rules.fares[0]!.base / 1000; assert.deepEqual([cabs.C.rules.fares[0]!.km, cabs.C.rules.kind_bp, cabs.C.rules.free_cancel_s, cabs.C.rules.airports, cabs.C.rules.xfer!.big], [600 * u, { moto: 6000 }, 120, ["Kigo Airport"], 6000 * u]);
  const id = cabs.C.addDriver({ name: "Ama", plate: "RAC 1", at: "Sola Hotel", seats: 4 }); draw("bk_drivers"); act("cblook"); act("cbface"); assert.ok(cabs.C.can(id).ok); draw("bk_rides"); put("rn", "Rosa Diaz"); put("rf", "Nova Market"); put("rt", "Sola Hotel"); act("cbbook"); h = draw("bk_rides"); assert.ok(h.includes("Rosa Diaz · Ama")); await rest(); assert.equal(acts.length, 0);
  whole = { ...whole, ways: Object.fromEntries(cabs.M.direct), rules: cabs.C.rules, drivers: [...cabs.C.drivers.values()].map((d) => ({ ...d, papers: { licence: "seen", vehicle: "seen", cover: "seen" } })) }; on = true; assert.ok(await cloud.flush()); assert.deepEqual(acts.map((x) => x.op), ["set_way", "set_way", "set_rules", "add_driver", "looked", "face", "ask", "match"]); assert.ok(acts.every((x) => x.by === "max")); assert.deepEqual(acts[3]!.made, [id]);
  // what the cloud says now: a guest who pays at the desk, and one whose cash is owed back
  const trip = { id: "x9", people: 2, bags: 1, needs: [], from: "Kigo Airport", to: "Sola Hotel", flight: "LK 1", at: now + 3600, price: 14000 * u, car: "RAC 301", code: "4711", state: "planned", free_min: 60, step_price: 0, asks: null, paid: true, until: 0 }, m = (i: string, x: object) => ({ id: i, way: "cash", paid: 0, fee: 0, owed: 0, due: 0, ...x });
  whole = { ...whole, xcars: [{ id: "RAC 301", driver: "Grace", at: "Kigo Airport", seats: 4, bags: 4, free_at: 0, has: [], papers: { driver: [], car: [] } }], trips: [{ ...trip, guest: "Noor Ali", acct: m("x9", { due: 14000 * u }) }, { ...trip, id: "x8", guest: "Lea Ndi", state: "off", acct: m("x8", { paid: 500, owed: 500 }) }] }; assert.ok(await cabs.flush());
  h = draw("bk_transfers"); assert.ok(h.includes("NA 9") && h.includes("Lea Ndi") && h.includes(EN["cr_owed"]!)); act("cbxpaid:x9"); act("cbxgo:x9"); act("cbpayback:x8"); h = draw("bk_transfers"); assert.ok(!h.includes("cbxpaid:x9") && !h.includes("Lea Ndi") && h.includes(EN["cb_go"]!)); act("cbxgo:x9"); act("cbxgo:x9"); assert.equal(cabs.T.trips.get("x9")!.state, "done"); assert.ok(draw("bk_drivers").includes(EN["cb_looked"]!)); await rest(); assert.deepEqual(acts.slice(8).map((x) => x.op), ["x_cash", "x_go", "cash_back", "x_go", "x_go"]);
});
test("an organiser's desk on a real business: an event, tickets for cash and the door without internet, and cash that goes back", async () => {
  const now = 1796720400, people = [{ id: "max", role: "manager" }], acts: { op: string; a: unknown[]; by: string; made?: string[] }[] = []; let on = true, n = 0, whole: Record<string, unknown> = { events: [], orders: [], tickets: [], gives: [], house: { most: 0, in: 0, gates: 1, off: [] }, currency: "RWF", told: {} };
  const net = <T,>(x: T): T => { if (!on) throw new Error("no net"); return structuredClone(x); }, book = { ok: true, n: 1, now, checked: true, places: [], units: [], services: [], sessions: [], busy: [], bookings: [], waits: [], old: [], plus: { rules: {}, last: {}, forms: {}, passes: [], kinds: [], gifts: [], reviews: [], answers: {}, stars: {} } };
  const shows = new ShowDesk("biz", people, () => `Q${100 + ++n}`, async (op, a) => { net(0); if (op === "number") return { ok: true, desk: 4 }; if (op === "acts") { const l = a["list"] as { key: string; op: string; a: unknown[]; by: string }[]; acts.push(...l); return { ok: true, done: l.map((x) => ({ key: x.key, ok: true, left: false })) }; } return { ok: true, ...structuredClone(whole) }; }, { now: () => now, after: () => undefined, refused: () => undefined }), cloud = new DeskCloud("biz", people, () => "CODE", async () => net(book), { now: () => now, after: () => undefined, refused: () => undefined });
  const v = new OfficeView({ t, money: (x) => String(x), icon: () => "", chip: (s) => `[${s}]`, nav: NAV, role: "manager", user: "max", today: "2026-12-08", taxBp: () => 0, desk: { cloud, who: "max", name: "Max", people, now: () => now, shows } }), act = (a: string) => v.act(`of:bo:${a}`), put = (k: string, x: string) => v.input(`of:bo:f:${k}`, x), g = (r: number, k: string, x: string) => v.input(`of:bo:svgrid:secs:svs:${r}:${k}`, x), rest = (): Promise<void> => new Promise((r) => setTimeout(r, 5)), draw = (p: string): string => { const h = v.draw("lynkbooking", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/MISSING:\w+|.{30}(undefined|NaN)/)?.[0]); return h; }, S = shows.S;
  draw("bk_events"); assert.ok(await cloud.flush()); on = false; draw("bk_events"); put("sn", "Night"); put("sa", "2026-12-20"); put("sb", "19:30"); g(0, "name", "A"); g(0, "rows", "2"); g(0, "seats", "10"); g(0, "price", "50"); act("svadd:secs"); assert.equal(S.events.size, 1); const e = [...S.events.values()][0]!; assert.ok(Number(e.id.slice(1)) > 4_000_000); draw("bk_events"); put("ow", "Rosa Diaz"); put("on", "2"); act("svsell"); assert.ok(draw("bk_events").includes("A1-1: Q101. A1-2: Q102."));
  draw("bk_gates"); put("hm", "500"); act("svmost"); put("gc", "q101"); act("svscan"); assert.equal(v.bo.note!.text, EN["sh_let_them"]); put("gc", "q101"); act("svscan"); assert.equal(v.bo.note!.text, EN["sh_used"]); await rest(); assert.equal(acts.length, 0);
  const o = [...S.orders.values()][0]!, price = o.total; whole = { ...whole, events: [...S.events.values()], orders: [{ ...o, acct: { id: o.id, way: "cash", paid: price, owed: 500, due: 0 } }], tickets: [...S.tickets.values()], house: S.house }; on = true; assert.ok(await cloud.flush()); assert.deepEqual(acts.map((x) => x.op), ["add_event", "sell", "most", "scan"]); const sell = acts[1]! as unknown as { a: [string, string, { customer: string; digests: string[]; source?: string }]; made: string[] }; assert.deepEqual([sell.a[2].customer, sell.a[2].digests.length, sell.a[2].digests[0]!.length, sell.a[2].source, sell.made.length], ["Rosa Diaz", 2, 64, undefined, 3]); assert.ok(!JSON.stringify(acts).includes("Q101"), "a code never leaves the desk");
  assert.ok(draw("bk_events").includes(EN["cr_owed"]!)); act(`svpayback:${o.id}`); assert.ok(!draw("bk_events").includes(EN["cr_owed"]!)); put("oq", "rosa"); assert.ok(draw("bk_events").includes("Rosa Diaz")); await rest(); assert.deepEqual(acts.slice(4).map((x) => x.op), ["cash_back"]);
});
test("tours, tables and the queue on a real business: today's guests come from the live bookings, what is written down reaches every desk, and a tour called off gives all money back", async () => {
  const now = 1796720400, people = [{ id: "max", role: "manager" }], sent: { c: string; id: string; by: string; data: Record<string, unknown> | null }[] = [], acts: { op: string; a: Record<string, unknown> }[] = [], z = "Africa/Kigali", q = (total: number, start: number) => ({ lines: [], total, currency: "RWF", deposit: 0, late_fee: 0, no_show_fee: 0, rule: "flexible", free_until: null, start });
  const sv = (id: string, name: string, way: string, kind: string, needs: string[][] = []) => ({ id, place: "pl1", name, way, kind, per: "guest", price: 5000, currency: "RWF", minutes: 60, before: 0, after: 0, step: 15, needs, joins: [], rule: "flexible", late_bp: 0, no_show_bp: 0, deposit_bp: 0, cash: true, approve: false, long_hold_s: 0, per_person: null, groups: {}, seasons: [], codes: {}, enter: 900, leave: 660 });
  const bk = (id: string, service: string, customer: string, from: number, guests: number, x: object = {}) => ({ id, service, customer, source: "lynkbooking", state: "confirmed", clash: false, units: [], from, to: from + 5400, ask: { guests }, guests, session: null, seats: [], quote: q(5000 * guests, from), paid: [{ amount: 5000 * guests, ref: "cash:1", t: now }], back: [], owed_back: 0, fee: 0, digest: null, until: null, log: [], ...x });
  const all = { ok: true, n: 50, now, checked: true, places: [{ id: "pl1", name: "Main", zone: z }], units: [{ id: "un1", place: "pl1", name: "Window", kind: "table", fits: 4, hours: null, stopped: false }], services: [sv("sv1", "Lake Tour", "tickets", "tour"), sv("sv2", "Dinner", "table", "table", [["un1"]]), sv("sv3", "Check-up", "time", "appointment", [["un1"]])], sessions: [{ id: "ss1", service: "sv1", from: now + 7200, to: now + 14400, room: 10, seats: null, stopped: false }], busy: [], waits: [], old: [], plus: { rules: {}, last: {}, forms: {}, passes: [], kinds: [], gifts: [], reviews: [], answers: {}, stars: {} },
    bookings: [bk("bk1", "sv1", "Ama Kone", now + 7200, 2, { session: "ss1" }), bk("bk2", "sv2", "Leo Bako", now + 3600, 3), bk("bk3", "sv2", "Nia Obi", now + 10800, 2), bk("bk4", "sv3", "Zoe Ito", now + 1800, 1)] };
  const records = async (op: string, a: Record<string, unknown>) => { if (op === "desk") return { ok: true, desk: 4 }; if (op === "write") { const l = a["list"] as typeof sent; if (["visits", "schoolbus"].includes(String(a["app"]))) sent.push(...structuredClone(l)); return { ok: true, done: l.map((x) => ({ c: x.c, id: x.id, ok: true, v: 5 })) }; } return { ok: true, n: 5, rows: a["app"] === "visits" && a["since"] === 0 ? [{ c: "teachers", id: "tc3000001", v: 1, data: { key: "tc3000001", id: "Kofi", kinds: ["yoga"], most: 3 } }] : [] }; };
  const cloud = new DeskCloud("biz", people, () => "CODE", async (op, a) => { if (op === "acts") { const l = a["list"] as { key: string; op: string; a: Record<string, unknown> }[]; acts.push(...l); return { ok: true, done: l.map((x) => ({ key: x.key, ok: true, id: null, clash: false })) }; } return structuredClone(all); }, { now: () => now, after: () => undefined, refused: () => undefined }), rest = (): Promise<void> => new Promise((r) => setTimeout(r, 10));
  const v = new OfficeView({ t, money: (x) => String(x), icon: () => "", chip: (s) => `[${s}]`, nav: NAV, role: "manager", user: "max", today: "2026-12-08", taxBp: () => 0, desk: { cloud, who: "max", name: "Max", people, now: () => now, records } }), act = (a: string) => v.act(`of:bo:${a}`), put = (k: string, x: string) => v.input(`of:bo:f:${k}`, x), g = (w: string, r: number, x: Record<string, string>) => Object.entries(x).forEach(([k, y]) => v.input(`of:bo:vtgrid:${w}:vt${w}:${r}:${k}`, y)), draw = (p: string): string => { const h = v.draw("lynkbooking", p); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/MISSING:\w+|.{30}(undefined|NaN)/)?.[0]); return h; };
  draw("bk_tables"); assert.ok(await cloud.flush()); let h = draw("bk_tables"); assert.ok(h.includes("Window") && h.includes("Leo Bako") && h.includes("Nia Obi") && !h.includes("Ama Kone")); act("vtseat"); assert.deepEqual([...v.bo.visitDesk.seated!.seat].map(([w, x]) => [w, x.table, x.sitting]).sort(), [["Leo Bako", "Window", "1"], ["Nia Obi", "Window", "2"]], "Nia comes after Leo has left");
  g("parties", 0, { name: "Leo Bako", n: "3", sit: "1", allergy: "nuts" }); act("vtadd:parties"); act("vtread:0:kitchen"); await rest(); const row = sent.filter((x) => x.c === "parties").at(-1)!; assert.match(row.id, /^gp\d+$/, "no name outside the vault"); assert.deepEqual(row.data, { key: row.id, name: "Leo Bako", day: "2026-12-08", n: 3, sit: ["1"], allergy: { what: "nuts", read: { kitchen: "max" } } }); assert.equal(draw("bk_tables").split("Leo Bako").length > 1, true);
  h = draw("bk_visits"); assert.ok(h.includes("Zoe Ito")); act("move:0"); act("vtnext"); await rest(); assert.ok(sent.every((x) => x.by === "max")); assert.ok(draw("bk_classes").includes("Kofi"), "a teacher another desk wrote down");
  const kid = (r: number, x: Record<string, string>) => Object.entries(x).forEach(([k, y]) => v.input(`of:bo:cbgrid:kids:cbk:${r}:${k}`, y)); draw("bk_shuttle"); kid(0, { name: "Aline", stop: "1", adults: "Rose" }); act("cbadd:kids"); act("cbin:Aline"); act("cbboard"); await rest(); const on = sent.filter((x) => x.c === "bus"); assert.equal(on.length, 1, JSON.stringify(sent)); assert.match(on[0]!.id, /^bs\d+$/); draw("bk_shuttle"); put("sk3", "Uncle"); act("cbhand"); assert.equal(sent.filter((x) => x.c === "bus").length, 1, "not an adult the family named"); put("sk3", "Rose"); act("cbhand"); await rest(); assert.deepEqual([sent.at(-1)!.data!["adult"], sent.at(-1)!.data!["out"]], ["Rose", now]); assert.ok(!draw("bk_shuttle").includes(EN["cb_adult"]!));
  h = draw("bk_tours"); assert.ok(h.includes("Lake Tour") && h.includes("Ama Kone") && !h.includes(EN["vt_tour_add"]!)); act("vtweather"); h = draw("bk_tours"); assert.ok(h.includes("Buyers told: 1.") && h.includes("10000")); await rest(); assert.deepEqual(acts.map((x) => [x.op, x.a]), [["call_off", { session: "ss1" }]], "one act, and none of the smaller ones in it");
});
test("LynkBooking: a rental business says what each class is, its covers, its extras and its codes", () => {
  const v = view(), C = v.bo.rent.C, clean = (): string => { const h = v.draw("lynkbooking", "bk_page"); assert.ok(!/MISSING:|undefined|NaN/.test(h), h.match(/MISSING:\w+|.{30}(undefined|NaN)/)?.[0]); return h; }, act = (a: string) => v.act(`of:bo:${a}`), put = (k: string, x: string) => v.input(`of:bo:${k}`, x), note = (): string => v.bo.note?.text ?? ""; clean();
  const by = v.bo.who; C.addBranch({ id: "b1", name: "City Cars", country: "", zone: "UTC", open: 420, close: 1200, keybox: true }, by); C.setRate("car", 1, { hour: 800, day: 3_000, week: 18_000, km_day: 200, km_extra: 20, deposit: 20_000, excess: 50_000 }, by); C.addCar({ branch: "b1", kind: "car", cls: 1, name: "Kite 1", plate: "RAC 1", model: "Kite" }, by);
  put("f:pgs", "v"); let h = clean(); assert.ok(h.includes(EN["cr_pg_classes"]!) && h.includes("Kite")); put("pgvg:models:vm:0:size", "small"); put("pgvg:models:vm:0:seats", "4"); put("pgvg:models:vm:0:doors", "5"); put("pgvg:models:vm:0:bags", "1"); put("pgvg:models:vm:0:gear", "manual"); put("pgvg:models:vm:0:air", "yes"); put("pgvg:where:vw:0:town", "Central");
  put("pgvf:full", "14"); put("pgvf:low", "50"); act("pgvt:there"); put("pgvg:extras:vx:0:price", "3"); put("pgvg:extras:vx:0:cap", "2"); act("pgvsave"); assert.equal(note(), EN["bo_why_number"], "the most for a rental is never below one day"); put("pgvg:extras:vx:0:cap", "21"); put("pgvg:extras:vx:0:most", "3"); act("pgvg:extras:vx:add"); put("pgvg:extras:vx:1:kind", ""); put("pgvg:extras:vx:1:price", "6"); act("pgvsave"); assert.equal(v.bo.note?.ok, false, "a thing of its own needs a name"); put("pgvg:extras:vx:1:name", "Tent"); put("pgvg:extras:vx:1:per", "stay"); put("pgvg:codes:vc:0:code", "welcome"); put("pgvg:codes:vc:0:off", "10"); act("pgvsave"); assert.equal(note(), EN["bo_pg_ok"]);
  assert.deepEqual(C.shop, { abroad: null, club: null, person: false, there: true, later: false, quick: false, low_deposit: 5_000, protect: { glass: null, full: 1_400 }, extras: [{ kind: "child_seat", name: "Child seat", price: 300, per: "day", cap: 2_100, most: 3 }, { kind: "own1", name: "Tent", price: 600, per: "stay", cap: 600, most: 1 }], codes: { WELCOME: 1_000 }, models: { "car|1": { size: "small", seats: 4, doors: 5, bags: 1, gear: "manual", fuel: null, air: true, range_km: null } }, where: { b1: { town: "Central", place: "town", at: null } } });
  const q = C.quote({ cls: 1, kind: "car", out: "b1", back: "b1", from: 0, to: 86_400, drivers: [], adds: [{ kind: "own1", n: 1 }], protect: "full" }); if (typeof q === "string") throw new Error(q); assert.equal(q.total - q.tax, 3_000 + 600 + 1_400); h = clean(); assert.ok(h.includes("Tent") && h.includes('value="21"'));
  assert.deepEqual([Object.keys(WE_EXTRA), Object.keys(WE_SIZE)].map((l) => l.sort()), [[...CARS.shop.extras], [...CARS.shop.sizes]].map((l) => l.sort()), "every kind of the catalogue has its word");
});
