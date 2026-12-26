/** X on the page (ADS piece 11): both kinds of words, events, accounts, the publishers its video runs before, and what it stands beside. Worked by hand. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { AdWhoPage, adNobody, adPeopleWho } from "../src/adwhoview.js";
import { AdExtrasPage } from "../src/adextrasview.js";
import { AdReadyPage } from "../src/adreadyview.js";
import { AdFairPage } from "../src/adfairview.js";
import { adCalendarHtml } from "../src/adplanview.js";
import { adFormatStatus } from "../src/adformats.js";
import { adOpenDays, adTurn } from "../src/adchoices.js";

const L = { t: (k: string, v?: Record<string, unknown>) => `${k}${v ? JSON.stringify(v) : ""}`, esc: (s: string) => s, locale: "en", day: (d: number) => String(d), money: (c: number) => String(c), country: (c: string) => c, btn: { primary: "p", secondary: "s" } } as any;
const CUP = { id: "cup", name: "City Cup", start: 130, end: 132 };
test("both kinds of words, accounts and events go as they were chosen, with X's advice of 25", () => {
  let p = adNobody(); const w = new AdWhoPage({ get: () => p, set: (x) => { p = { ...p, ...x }; }, platforms: () => ["x"], goal: () => "seen", lands: () => ["RW"], who: () => ({ countries: ["RW"], ...adPeopleWho(p) }), name: () => "X", lists: () => [], events: () => [CUP] });
  w.input("o_se_said", "bread\ncake\nbread"); w.input("o_se_words_out", "free"); w.input("o_se_fans", "kofare\nhttps://x.com/Nyota"); w.act("o_se_event", "cup"); assert.deepEqual(adPeopleWho(p), { said: ["bread", "cake"], words_out: ["free"], fans: ["@kofare", "@Nyota"], events: [CUP] }); assert.deepEqual(w.wrong(L.t), []);
  const h = w.html(L); assert.match(h, /adp_se_good{"name":"X","n":"25"}/); assert.match(h, /adp_ev_open{"a":"116","b":"153"}/); assert.match(h, /adp_ev_in{"name":"X"}/);
  w.input("o_se_said", Array.from({ length: 25 }, (_, i) => `w${i}`).join("\n")); assert.doesNotMatch(w.html(L), /adp_se_good/); w.input("o_se_said", Array.from({ length: 201 }, (_, i) => `w${i}`).join("\n")); w.input("o_se_fans", "not a name"); assert.deepEqual(w.wrong(L.t).map((x) => [x.field, x.text]), [["adoSeSaid", "adp_se_e_words{\"n\":200,\"a\":80}"], ["adoSeFans", "adp_se_e_handle{\"name\":\"not a name\"}"]]);
  w.act("o_se_event", "cup"); w.act("o_se_off", "said"); w.act("o_se_off", "fans"); assert.deepEqual(adPeopleWho(p), { words_out: ["free"] });
});
test("an event is open from two weeks before to three weeks after, and the calendar says both days", () => {
  assert.deepEqual(adOpenDays("x", [CUP], 0, 999), [116, 153]); const t = (a: number, b: number): unknown => adTurn("x", { countries: ["RW"], events: [CUP], run: [a, b] })[2]; assert.deepEqual([t(100, 115), t(100, 116), t(153, 160), t(154, 160)], [[["events", "closed"]], [], [], [["events", "closed"]]]);
  const c = (first: number): string => adCalendarHtml(L, [], {}, () => "X", first, 100, [["x", "City Cup", 116, 153]]); assert.match(c(100), /City Cup[\s\S]*"a":"116","b":"153"/); assert.doesNotMatch(c(154), /City Cup/);
});
test("before chosen publishers' videos: all subjects until one is taken off, and accounts it never runs with", () => {
  const p = new AdExtrasPage({ formats: () => ["x_amplify", "x_sponsor", "x_post"], goal: () => "", name: () => "X", goods: () => [], offers: () => ({}), first: () => 100, last: () => 106 }); p.act("o_ex_on", "x_amp"); assert.equal((p.ask()["x_amp"] as string[]).length, 14); p.act("o_ex_pick", "x_amp~games"); assert.equal((p.ask()["x_amp"] as string[]).includes("games"), false); assert.deepEqual(p.wrong(L), []);
  p.act("o_ex_on", "x_amp_no"); p.input("o_ex_l_x_amp_no", "badnews\nRumours"); assert.deepEqual(p.ask()["x_amp_no"], ["@badnews", "@Rumours"]); p.act("o_ex_on", "x_with"); p.input("o_ex_l_x_with", "@one\n@two"); assert.deepEqual(p.wrong(L).map((x) => x.text), ["adp_ex_e_handles{\"n\":\"1\"}"]);
  p.act("o_ex_on", "x_post"); assert.deepEqual(p.ask()["x_post"], { own: true }); assert.doesNotMatch(p.html(L), /adp_ex_theirs/);
});
test("what an ad stands beside: words, accounts and how strict, and what a platform cannot keep to", () => {
  const told: number[][] = [], r = new AdReadyPage({ today: () => 100, days: () => [], goods: () => [], may: () => true, plan: () => {}, changed: (a, b) => { told.push([a, b]); }, mine: () => [{ id: "x", name: "X" }, { id: "tiktok", name: "TikTok" }] });
  r.act("o_rd_level", "strict"); r.input("o_rd_words", "war\n war \ncrash"); r.input("o_rd_accounts", "badnews"); assert.deepEqual(r.avoid(), { words: ["war", "crash"], accounts: ["@badnews"], level: "strict" });
  const h = r.html(L, (x) => `!${x}`); assert.match(h, /adp_sf_no{"name":"TikTok","n":"adp_sf_words and adp_sf_accounts"}/); assert.doesNotMatch(h, /adp_sf_no{"name":"X"/); r.input("o_rd_accounts", "two words"); assert.match(r.html(L, (x) => `!${x}`), /!adp_se_e_handle/);
});
test("X says yes itself to homes and loans, and Grok waits until X offers it", () => {
  let said = ""; const f = new AdFairPage({ about: () => "homes", texts: () => [], who: () => ({ countries: ["US"], ...(said === "yes" ? { permits: ["x"] } : {}) }), lands: () => ["US"], platforms: () => ["x"], name: () => "X", permit: () => said });
  assert.match(f.html(L), /o_fa_permit:x/); said = "asked"; assert.match(f.html(L), /adp_fa_ask_sent/); said = "yes"; assert.doesNotMatch(f.html(L), /adp_fa_ask/);
  assert.equal(adFormatStatus("x_grok", "max", ["x"], ["x"]), "coming"); assert.equal(adFormatStatus("x_grok", "max", ["x", "x_grok"], ["x"]), "open");
});
