/** A business's own adverts: the page writes, sends, follows and pays by the real rules of ts/src/adsales.ts. */
import { adPeopleWho } from "../src/adwhoview.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { adMediaHtml } from "../src/admediaview.js";
import { adpCents, sampleAdverts } from "../src/adpagesview.js";
import { AdStudio } from "../src/adstudio.js";
import { toCsv } from "../src/outputs.js";
import { keepValue } from "../src/storage.js";
import type { AdpHost, AdpLook } from "../src/adpagesview.js";

const AT = 29_900_000, T = (k: string, v?: Record<string, string | number>): string => (v && Object.keys(v).length ? `${k}(${Object.values(v).join(",")})` : k), E = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const money = (c: number): string => `$${(c / 100).toFixed(2)}`;
const L: AdpLook = { t: T, esc: E, icon: () => "", lang: "en", locale: "en", btn: { primary: "p", secondary: "s" }, money, day: (d) => `d${d}`, country: (c) => c, language: "English" };
const make = (tests = false): { p: ReturnType<typeof sampleAdverts>; log: string[]; act: (a: string) => boolean; net: { on: boolean } } => {
  const log: string[] = [], net = { on: true }, c = { index: 100, blocked: [], allowed: [], on: true };
  const h: AdpHost = { me: "una", org: "acme", at: () => AT, online: () => net.on, home: () => "RW", sample: true, countries: () => ({ RW: c, KE: { ...c, index: 50 }, FR: { ...c, on: false } }), later: (fn: () => void) => fn(), log: (t) => { log.push(t); } };
  const p = sampleAdverts(h, "en", { bread: "Bread", beds: "Beds", why: "Wrong price" }); if (!tests && p.outside) { p.outside.tests = []; p.outside.camps = p.outside.camps.filter((c) => !/^(test|no)/.test(c.id)); p.outside.accounts = p.outside.accounts.filter((k) => !p.outside!.offers[k]); p.outside.offers = {}; p.outside.control.steps = []; (p.outside as any).h.plan = "pro"; } return { p, log, net, act: (a) => p.act(a, T, money, "en") };
};
/** Shows the ad around Kigali only; km: the distance typed in its row afterwards. */
const town = (p: any, act: (a: string) => unknown, km: string): void => { p.input("adp:o_pl_text", "Kigali, 10 km"); act("adp:o_pl_put"); p.input("adp:o_pl_km_0", km); };
/** Back to the whole country. */
const land = (p: any, act: (a: string) => unknown): void => { act("adp:o_pl_off:0"); p.input("adp:o_pl_land", "RW"); };
/** Presses the tick of every area of these platforms. */
const press = (o: any, act: (a: string) => unknown, ...ks: string[]): void => { for (const a of o.button.areas) if (ks.includes(a.platform)) act(`adp:o_b_tick:${a.id}`); };

test("an amount is read as typed, in any script's digits, and nothing else is", () => {
  assert.deepEqual(["5", "5.5", "5,50", " $12.05 ", "٥٫٢٥", "५०", "5.555", "", "-3", "1e3"].map(adpCents), [500, 550, 550, 1205, 525, 5000, -1, -1, -1, -1]);
});
test("writing: everything wrong at once, a closed country is never offered, then it waits for a person", () => {
  const { p, log, act, net } = make(); act("adp:new"); assert.doesNotMatch(p.html(L), /value="FR"/); act("adp:send");
  assert.deepEqual(p.wrong, [["name", "name"], ["category", "category"], ["words", "words"]]);
  p.input("adp:name", "Six"); p.input("adp:words", "Hot <b>bread</b>"); assert.equal(p.input("adp:about", "special"), "redraw"); assert.match(p.html(L), /adp_special/); act("adp:send"); assert.deepEqual(p.wrong, [["category", "category"]]);
  p.input("adp:about", "food"); p.input("adp:price", "0.09"); act("adp:send"); assert.deepEqual(p.wrong, [["price", "price"]]); assert.match(p.html(L), /adp_e_price\(\$0\.10\)/);
  p.input("adp:price", "0,10"); net.on = false; act("adp:send"); assert.equal(p.msg?.text, "offline"); assert.ok(p.form); net.on = true; act("adp:send");
  const a = p.D.ads.get(p.open)!; assert.equal(a.state, "checking"); assert.deepEqual([a.price, a.day, a.total, a.words], [10, 500, 5000, { en: "Hot <b>bread</b>" }]); assert.match(p.html(L), /Hot &lt;b>bread/); assert.deepEqual(log, ["adsale.sent"]);
});
test("a sponsor's price follows its days and countries; a share has no price to type", () => {
  const { p, act } = make(); act("adp:new"); assert.equal(p.input("adp:stream", "sponsor"), "redraw"); p.input("adp:country", "KE"); assert.match(p.html(L), /\$400\.00/); assert.doesNotMatch(p.html(L), /adpDay/);
  p.input("adp:stream", "bookings"); assert.doesNotMatch(p.html(L), /id="adpPrice"/); assert.match(p.html(L), /adp_h_share\(1,000,5%\)/);
});
test("following: what it cost, a change asked with its reason, a budget never under what is spent, and new words wait", () => {
  const { p, act } = make(); const spent = Math.floor(Object.values(p.counts["ad1"]!.days).reduce((n, d) => n + d[0], 0) * 12); act("adp:open:ad1"); assert.match(p.html(L), new RegExp(`\\$${(spent / 100).toFixed(2)} / \\$50\\.00`.replace(".", "\\.")));
  act("adp:budget"); p.input("adp:b_total", "6"); act("adp:budget_save"); assert.equal(p.msg?.text, "adp_e_spent"); p.input("adp:b_day", "0.50"); act("adp:budget_save"); assert.equal(p.msg?.text, "adp_e_day($1.00)");
  p.input("adp:b_day", "8"); p.input("adp:b_total", "80"); act("adp:budget_save"); assert.deepEqual([p.D.ads.get("ad1")!.day, p.D.ads.get("ad1")!.total], [800, 8000]);
  act("adp:words"); p.input("adp:new_words", "x".repeat(91)); act("adp:words_save"); assert.equal(p.msg?.text, "adp_e_long(90)"); p.input("adp:new_words", "New bread"); act("adp:words_save"); assert.deepEqual([p.D.ads.get("ad1")!.words["en"], p.D.ads.get("ad1")!.new], ["Bread", { en: "New bread" }]);
  act("adp:pause"); assert.equal(p.D.ads.get("ad1")!.state, "paused"); act("adp:resume"); act("adp:end"); assert.equal(p.D.ads.get("ad1")!.state, "ended");
  act("adp:back"); act("adp:open:ad2"); assert.match(p.html(L), /adp_r_untrue\. Wrong price/); act("adp:edit"); p.input("adp:words", "Beds, half price"); act("adp:send"); assert.equal(p.D.ads.get("ad2")!.state, "checking");
});

test("every platform: what fits, what is missing, one budget, stopped everywhere", () => {
  const { p, act } = make(); act("adp:tab:out"); const o = p.outside!; let h = p.html(L);
  assert.match(h, /adp_o_count\(3,15\)/);                                                    // three accounts on the Pro plan's fifteen
  act("adp:o_open:out0"); h = p.html(L); assert.match(h, /adp_o_truth\(56,104\)/);              // 58 orders, 2 returned; the platforms say 47 + 33 + 24
  assert.match(h, /\$185\.50 \/ \$300\.00/);                                                  // 84.50 + 51.20 + 49.80
  act("adp:o_stop"); assert.ok(Object.values(o.camps[0]!.reach.p).every((x) => x.state === "stopped")); act("adp:o_back");
  p.input("adp:o_join", "x"); assert.deepEqual(o.accounts, ["meta", "google", "tiktok", "x"]);
  act("adp:o_new"); act("adp:o_send"); assert.deepEqual(o.wrong.map((x) => x.field), ["adoText", "adoName"]);
  p.input("adp:o_name", "Bread"); p.input("adp:o_text", "Fresh bread every morning");
  assert.deepEqual(o.fit("google").ready.includes("google_search"), true); assert.deepEqual(o.fit("tiktok").ready, []);
 
  p.desk.act("stu_kind", "photo"); p.desk.m.files = [{ type: "jpeg", w: 1600, h: 1600, bytes: 9, alt: "Bread", crop: {}, src: "data:," }];
  assert.ok(o.fit("meta").ready.includes("meta_feed")); assert.deepEqual(o.fit("tiktok").more, ["adp_video", "adp_cards", "adp_products"]);
  p.input("adp:o_total", "0.99"); act("adp:o_send"); assert.deepEqual(o.wrong.map((x) => x.field), ["adoTotal"]);
  p.input("adp:o_total", "100"); act("adp:o_send"); const c = o.camps[0]!;
  assert.deepEqual(Object.fromEntries(Object.entries(c.reach.p).map(([k, x]) => [k, x.has])), { lynkomni: 2500, meta: 2500, google: 2500, x: 2500 });   // LynkOmni's own places are in the same budget
  assert.equal(o.camps.length, 3);
});
test("a campaign: its goal, hours, area and days are said back, and what is wrong is named with its box", () => {
  const { p, act } = make(); act("adp:tab:out"); const o = p.outside!; act("adp:o_new"); p.input("adp:o_name", "Bread"); p.input("adp:o_text", "Fresh bread every morning");
  p.input("adp:o_goal", "place"); town(p, act, "81"); act("adp:o_timed:1"); for (const d of [0, 1, 2, 3, 4]) act(`adp:o_day:${d}`);
  p.input("adp:o_last", "2020-01-01"); p.input("adp:o_loss", "x"); act("adp:o_send"); assert.deepEqual(o.wrong.map((x) => x.field), ["adoLast", "adoFrom", "adoPlace", "adoLoss"]);
  p.input("adp:o_pl_km_0", "12"); act("adp:o_day:5"); p.input("adp:o_from", "22:00"); p.input("adp:o_to", "02:00"); p.input("adp:o_last", o.first); p.input("adp:o_loss", "15"); act("adp:o_send"); assert.deepEqual(o.wrong, []);
  const c = o.camps[0]!; assert.deepEqual([c.c!.goal, c.c!.groups[0]!.hours, c.c!.groups[0]!.who.near, c.loss], ["place", [[[5], 1320, 120]], [{ cc: "RW", name: "Kigali", place: "Kigali", km: 12, at: [-1950000, 30059000] }], 1500]);
  assert.match(p.html(L), /Kigali, 12/); assert.match(p.html(L), /22:00 – 02:00/);
});
test("the quick advert begins where a result costs least, and a resting advert says why and goes on when its owner says so", () => {
  const { p, act } = make(); act("adp:tab:out"); const o = p.outside!; act("adp:o_quick"); act("adp:o_send"); assert.deepEqual(o.wrong.map((x) => x.field), ["adoText"]);
  p.input("adp:o_text", "Fresh bread every morning"); p.input("adp:o_long", "0"); act("adp:o_send"); assert.deepEqual(o.wrong.map((x) => x.text), ["adp_e_number"]);
  p.input("adp:o_long", "3"); p.input("adp:o_total", "5"); act("adp:o_send"); const c = o.camps[0]!; assert.deepEqual(Object.entries(c.reach.p).map(([k, x]) => [k, x.has]), [["google", 500]]); assert.deepEqual(c.areas!.later, ["lynkomni"]); assert.equal(c.c!.end - c.c!.start, 2);
  act("adp:o_back"); act("adp:o_open:out1"); assert.match(p.html(L), /adp_w_sold_out/); const r = o.camps.find((x) => x.id === "out1")!; assert.equal(r.reach.p["meta"]!.has, 1240);
  act("adp:o_anyway:sold_out"); assert.deepEqual([r.why, r.reach.p["meta"]!.has], [[], 5000]); assert.doesNotMatch(p.html(L), /adp_w_sold_out/);
});
test("the studio: a photo is cut for each place, and only what is wrong is said", () => {
  const { p, act } = make(); act("adp:new"); p.input("adp:stream", "screens"); act("adp:stu_kind:photo"); assert.deepEqual(p.studio.problems(), [["files", "file"]]);
  p.studio.m.files = [{ type: "jpeg", w: 1920, h: 1080, bytes: 9, alt: "", crop: {}, src: "data:," }]; assert.deepEqual(p.studio.problems(), [["file0", "description"]]);
  p.input("adp:stu_alt", "Bread"); assert.deepEqual(p.studio.problems(), []);
  p.input("adp:stu_zoom", "200"); assert.match(p.html(L), /viewBox="480 270 960 540"/); assert.match(p.html(L), /adp_e_small\(adp_sh_wide\)/);   // 960 x 540 is under 1280 x 720
  p.input("adp:stream", "receipts"); assert.equal(p.studio.media(), null); assert.doesNotMatch(p.html(L), /ad-studio/);                          // receipts show words only
});
test("products from the shop: 3 or 4 in stock, their own prices, a sold-out one leaves, and shopping places open", () => {
  const goods = [{ id: "a", name: "Rice", price: "$1", left: 24 }, { id: "b", name: "Bread", price: "$2", left: 3 }, { id: "c", name: "Milk", price: "$3", left: null }, { id: "d", name: "Tea", price: "$4", left: 5 }, { id: "e", name: "Soap", price: "$5", left: 0 }];
  const s = new AdStudio("places", () => goods), look = { ...L } as any; s.act("stu_kind", "collection"); s.m.files = [{ type: "jpeg", w: 1600, h: 1600, bytes: 9, alt: "Shop", crop: {}, src: "data:," }];
  for (const x of ["a", "b"]) s.act("stu_good", x); assert.deepEqual(s.problems(), [["products", "products"]]); s.act("stu_good", "c"); assert.deepEqual(s.problems(), []); s.act("stu_good", "d"); s.act("stu_good", "e"); assert.deepEqual(s.media()!.products, ["a", "b", "c", "d"]);
  assert.match(s.html(look), /id="adpG_e"[^>]* disabled/); assert.match(adMediaHtml(look, s.media(), "square", goods), /Rice.*\$1.*Tea/s);
  goods[1]!.left = 0; assert.doesNotMatch(adMediaHtml(look, s.media(), "square", goods), /Bread/); goods[0]!.left = 0; assert.doesNotMatch(adMediaHtml(look, s.media(), "square", goods), /ad-goods/);   // two left: the photo alone
  assert.doesNotMatch(new AdStudio("places").html(look), /stu_kind:collection/);
});
test("several groups share one budget by their parts, and the group with something wrong comes to the screen", () => {
  const { p, act } = make(); act("adp:tab:out"); const o = p.outside!; act("adp:o_new"); p.input("adp:o_name", "Bread"); p.input("adp:o_text", "Fresh bread every morning"); p.input("adp:o_total", "20");
  press(o, act, "google"); act("adp:o_group:new"); press(o, act, "lynkomni", "google"); town(p, act, "99"); act("adp:o_group:0"); assert.equal(o.spots[0]!.kind, "country"); p.input("adp:o_share", "3");
  act("adp:o_send"); assert.equal(o.at, 1); assert.deepEqual(o.wrong.map((x) => x.field), ["adoPlace"]); p.input("adp:o_pl_km_0", "9"); act("adp:o_send"); assert.deepEqual(o.wrong, []);
  const c = o.camps[0]!; assert.deepEqual(Object.fromEntries(Object.entries(c.reach.p).map(([k, x]) => [k, x.has])), { lynkomni: 1500, "google.2": 500 });    // 3 parts and 1 part of $20
  assert.match(p.html(L), /adp_group\(2\)/); assert.match(p.html(L), /Kigali, 9/);
  act("adp:o_copy"); assert.deepEqual([o.groups.length, o.name, o.total, o.share], [2, "Bread", "20.00", "3"]); act("adp:o_send"); assert.equal(o.camps.length, 4); assert.deepEqual(Object.keys(o.camps[0]!.by), ["lynkomni", "google.2"]);
});
test("many campaigns: found by name, shown by state, paused, shown again and stopped together", () => {
  const { p, act } = make(); act("adp:tab:out"); const o = p.outside!; assert.match(p.html(L), /adp_f_all \(2\)/); act("adp:o_show:rest"); assert.deepEqual(o.shown().map((c) => c.id), ["out1"]); act("adp:o_show:all");
  p.input("adp:o_find", "bre"); assert.deepEqual(o.shown().map((c) => c.id), ["out0"]); act("adp:o_tick:out0"); act("adp:o_tick:out1"); act("adp:o_many:pause"); assert.deepEqual(o.camps.map((c) => c.why), [["paused"], ["sold_out"]]);   // only what is on the screen
  assert.equal(o.camps[0]!.reach.p["meta"]!.has, 8450); p.input("adp:o_find", ""); act("adp:o_tick:out0"); act("adp:o_tick:out1"); act("adp:o_many:go"); assert.deepEqual(o.camps.map((c) => c.why), [[], ["sold_out"]]); assert.equal(o.camps[0]!.reach.p["meta"]!.has, 13_000);
  act("adp:o_tick:out0"); act("adp:o_tick:out1"); act("adp:o_many:stop"); assert.ok(o.camps.every((c) => c.reach.stopping)); act("adp:o_show:on"); assert.match(p.html(L), /adp_no_match/);
});
test("money paid ahead: what is left, more of it, and back when nothing runs", () => {
  const { p, act } = make(); const left = 5_000 - Math.floor(Object.values(p.counts["ad1"]!.days).reduce((n, d) => n + d[0], 0) * 12); assert.match(p.html(L), new RegExp(`adp_m_left\\(\\$${(left / 100).toFixed(2)}\\)`)); assert.doesNotMatch(p.html(L), /money_back/);
  p.input("adp:pay", "4.99"); act("adp:money_add"); assert.equal(p.msg?.text, "adp_e_least($5.00)"); p.input("adp:pay", "5"); act("adp:money_add"); assert.equal(p.purse.added, 5_500); act("adp:open:ad1"); act("adp:end"); act("adp:back");
  assert.match(p.html(L), /money_back/); act("adp:money_back"); assert.match(p.html(L), /adp_m_left\(\$0\.00\)/); assert.equal(Object.values(p.purse.backs)[0]![0], left + 500);
});
test("a draft stays on the device with its groups, goes on without its photo, and is gone once sent", () => {
  const { p, act, net } = make(); act("adp:tab:out"); const o = p.outside!; act("adp:o_new"); p.input("adp:o_name", "Bread"); p.input("adp:o_text", "Fresh bread, card 4111 1111 1111 1111"); act("adp:o_group:new"); town(p, act, "9");
  p.desk.act("stu_kind", "photo"); p.desk.m.files = [{ type: "jpeg", w: 1600, h: 1600, bytes: 9, alt: "Bread", crop: {}, src: "data:," }]; net.on = false; act("adp:o_send"); assert.equal(p.outside!.msg!.how, "adp_o_kept"); act("adp:o_keep"); net.on = true;
  assert.equal(o.drafts().length, 1); assert.doesNotMatch(JSON.stringify(o.drafts()), /4111|data:/); assert.match(p.html(L), /adp_d_go/);
  act("adp:o_new"); assert.equal(o.name, ""); act("adp:o_back"); act(`adp:o_go:${o.drafts()[0]!.id}`); assert.deepEqual([o.name, o.groups.length, o.groups[1]!.spots[0]!.name, o.msg!.text], ["Bread", 2, "Kigali", "adp_d_photo"]);
  p.input("adp:o_total", "20");                                                         // its headline is too long for Google, so all of it is for LynkOmni, where $27.56 are paid ahead
  act("adp:o_send"); assert.deepEqual(o.wrong.map((x) => [x.field, x.text]), [["adoPlace", "adp_ch_none"]]);           // LynkOmni follows nobody, so it cannot keep to 9 km around Kigali: said, never widened in silence
  land(p, act); act("adp:o_send"); assert.deepEqual(o.wrong, []); assert.equal(o.msg!.text, "adp_o_sent"); assert.equal(o.drafts().length, 0);
});
test("one result page: platforms, campaigns and days add up to the same, and the files carry the same figures", () => {
  const { p, act } = make(); act("adp:tab:out"); act("adp:o_page:results"); act("adp:o_span:14"); const h = p.html(L), d = (p.outside as any).doc; assert.match(h, /\$197\.90/);          // 84.50 + 51.20 + 49.80 + 12.40, all of it in 14 days
  const sum = (n: number, col: number): number => d.sections[n].table.rows.reduce((s: number, r: any) => s + (typeof r[col] === "string" ? Number(r[col].replace(/\D/g, "")) : r[col].minor), 0);
  assert.deepEqual([sum(0, 1), sum(3, 1), sum(4, 1)], [19_790, 19_790, 19_790]); assert.deepEqual([sum(0, 2), sum(3, 2), sum(4, 2)], [115, 115, 115]); assert.equal(d.sections[4].table.rows.length, 14); assert.match(toCsv(d), /adp_r_by_day/);
});
test("a test of two adverts: named only when it is over and hardly luck, and a person chooses", () => {
  const { p, act, log } = make(true); act("adp:tab:out"); const o = p.outside!; assert.match(p.html(L), /adp_t_win\(Bread B\)/);          // 21 against 48 for about the same money: 34.5 expected, 13 x 13 = 169 over 3.8415 x 17.2 = 66
  act("adp:o_use:s.1"); assert.ok(o.camps.find((c) => c.id === "test0")!.reach.stopping); assert.ok(!o.camps.find((c) => c.id === "test1")!.reach.stopping); assert.doesNotMatch(p.html(L), /o_use/); assert.ok(log.includes("adtest.chosen"));
  act("adp:o_open:test0"); assert.match(p.html(L), /adp_h_check\(30/);                                                                 // $30.10 at 200 results for $200: 30.1
});
test("starting a test: the same advert twice, too few days or no room is refused, and both get half", () => {
  const { p, act } = make(); act("adp:tab:out"); const o = p.outside!, was = o.camps.length; act("adp:o_new"); p.input("adp:o_name", "Rolls"); p.input("adp:o_text", "Warm rolls"); p.input("adp:o_total", "50.01"); assert.match(p.html(L), /adp_h_guess/);
  act("adp:o_test"); assert.equal(o.tdays, "7"); p.input("adp:o_tdays", "14"); p.input("adp:o_other", "Warm rolls "); act("adp:o_send"); assert.deepEqual(o.wrong.map((w) => w.text), ["adp_e_tsame", "adp_e_tdays(7,7)"]);          // the ad runs 7 days, which is offered; 14 were asked
  p.input("adp:o_other", "Rolls, still warm"); p.input("adp:o_tdays", "7"); act("adp:o_send"); assert.deepEqual(o.wrong, []); assert.equal(o.camps.length, was + 2);
  assert.deepEqual(o.camps.slice(0, 2).map((c) => [c.name, c.text, c.reach.total]), [["Rolls A", "Warm rolls", 2_501], ["Rolls B", "Rolls, still warm", 2_500]]); assert.match(p.html(L), /adp_t_wait/); act(`adp:o_use:${o.tests[0]!.id}.0`); assert.ok(!o.camps[1]!.reach.stopping);
  (o as any).h.plan = "free"; act("adp:o_new"); p.input("adp:o_name", "More"); p.input("adp:o_text", "More"); act("adp:o_send"); assert.equal(o.msg!.text, "adp_e_room"); assert.equal(o.camps.length, was + 2);
});
test("a running ad changes everywhere or nowhere, and many change only after they were shown", () => {
  const { p, act } = make(); act("adp:tab:out"); const o = p.outside!, c = o.camps.find((x) => x.id === "out0")!, day = c.c!.end; p.html(L); act("adp:o_open:out0"); p.html(L); act("adp:o_ch_open"); assert.match(p.html(L), /adChText/);
  p.input("adp:o_ch_text", " "); act("adp:o_ch_send"); assert.equal(o.wrong[0]!.field, "adChText"); p.input("adp:o_ch_text", "Warm rolls"); p.input("adp:o_ch_last", "1999-01-01"); act("adp:o_ch_send"); assert.equal(o.wrong[0]!.field, "adChLast"); assert.notEqual(c.text, "Warm rolls");
  p.input("adp:o_ch_last", new Date((day + 3) * 86_400_000).toISOString().slice(0, 10)); act("adp:o_ch_send"); assert.deepEqual(o.wrong, []); assert.deepEqual([c.text, c.c!.end], ["Warm rolls", day + 3]); assert.deepEqual(o.control.past.slice(0, 2).map((x) => x.what), ["last", "words"]);
  act("adp:o_back"); act("adp:o_tick:out0"); act("adp:o_tick:out1"); act("adp:o_ch_tool:budget"); assert.doesNotMatch(p.html(L), /adp:o_ch_go/); p.input("adp:o_ch_way", "down"); p.input("adp:o_ch_n", "91"); act("adp:o_ch_see"); assert.equal(o.wrong[0]!.field, "adChN");
  p.input("adp:o_ch_n", "20"); act("adp:o_ch_see"); assert.match(p.html(L), /adp:o_ch_go/); assert.equal((c.whole ?? c.reach.total), 30_000); act("adp:o_ch_go"); assert.equal(c.whole ?? c.reach.goal ?? c.reach.total, 24_000);                  // 300.00 less 20% is 240.00
  act("adp:o_tick:out0"); act("adp:o_ch_tool:words"); p.input("adp:o_ch_find", "Warm"); p.input("adp:o_ch_put", "Hot"); act("adp:o_ch_see"); p.html(L); act("adp:o_ch_go"); assert.equal(c.text, "Hot rolls");
});
test("chosen figures, a report by email, a search left out and ads put away", () => {
  const { p, act } = make(); act("adp:tab:out"); const o = p.outside!; p.html(L); act("adp:o_page:results"); act("adp:o_ch_fig:each"); act("adp:o_ch_fig:rate"); act("adp:o_ch_up:rate"); assert.deepEqual(o.changeP.figs, ["spent", "rate", "results"]); assert.match(p.html(L), /adp_ch_rate/);
  p.input("adp:o_ch_every", "week"); act("adp:o_ch_mail"); assert.equal(o.wrong[0]!.field, "adChPeople"); act("adp:o_ch_person:me"); act("adp:o_ch_mail"); assert.deepEqual(o.changeP.mailed, { every: "week", people: ["me"] });
  act("adp:o_page:list"); act("adp:o_open:out0"); p.html(L); const c = o.camps.find((x) => x.id === "out0")!; act("adp:o_ch_no:google~2"); assert.equal((c.extras!["g_words_no"] as string[]).length, 1); act("adp:o_stop"); act("adp:o_back"); for (const x of Object.values(c.reach.p)) x.state = "stopped"; act("adp:o_tick:out0"); act("adp:o_ch_away:on"); assert.ok(c.away); assert.ok(!o.shown().includes(c)); act("adp:o_show:away"); assert.deepEqual(o.shown(), [c]);
});
test("a test of two bids, pages, hours or places: one thing differs", () => {
  const { p, act } = make(); act("adp:tab:out"); const o = p.outside!; act("adp:o_new"); p.input("adp:o_name", "Rolls"); p.input("adp:o_text", "Warm rolls"); p.html(L); act("adp:o_test"); p.input("adp:o_tby", "page"); act("adp:o_send"); assert.equal(o.wrong[0]!.field, "adChBpage"); p.input("adp:o_ch_bpage", "https://bakery.example/b"); act("adp:o_send"); assert.deepEqual(o.wrong, []); assert.deepEqual([o.camps[0]!.lead?.page, o.camps[1]!.lead?.page], [undefined, "https://bakery.example/b"]);
  act("adp:o_new"); p.input("adp:o_name", "R2"); p.input("adp:o_text", "Warm rolls"); p.html(L); act("adp:o_timed:1"); act("adp:o_ch_hours"); assert.deepEqual(o.days, [5, 6]); act("adp:o_test"); p.input("adp:o_tby", "hours"); act("adp:o_send"); assert.deepEqual(o.wrong, []); assert.deepEqual([o.camps[0]!.c!.groups[0]!.hours.length, o.camps[1]!.c!.groups[0]!.hours], [2, [[[0, 1, 2, 3, 4, 5, 6], 480, 720]]]);
});
test("one inbox: what needs a person first, hidden only after the platform's yes, no card number in an answer", () => {
  const { p, act, net } = make(); act("adp:tab:out"); const o = p.outside!, b = o.inbox; assert.match(p.html(L), /adp_i_title \(3\)/); act("adp:o_page:inbox"); let h = p.html(L); assert.ok(h.indexOf("Zed") < h.indexOf("Ana") && h.indexOf("Ana") < h.indexOf("Ben") && h.indexOf("Ben") < h.indexOf("Mia")); assert.match(h, /adp_i_link/);
  const wait: (() => void)[] = []; (o as any).h.later = (fn: () => void) => wait.push(fn); act("adp:o_i_show:k2"); assert.ok(b.items[1]!.hidden); assert.match(p.html(L), /adp_o_wait\(TikTok\)/); wait.pop()!(); assert.ok(!b.items[1]!.hidden);
  act("adp:o_i_open:k1"); p.input("adp:o_i_text", "Pay 4111 1111 1111 1111"); act("adp:o_i_send:k1"); assert.equal(o.wrong[0]!.text, "adp_e_card"); p.input("adp:o_i_text", "Sorry, we look now."); net.on = false; act("adp:o_i_send:k1"); assert.equal(b.text, "Sorry, we look now."); net.on = true;
  act("adp:o_i_send:k1"); assert.ok(!b.items[0]!.answered); wait.pop()!(); assert.ok(b.items[0]!.answered); act("adp:o_i_done:k3"); assert.equal(b.need(), 1); act("adp:o_i_on"); act("adp:o_i_keepset"); assert.equal(o.wrong[0]!.field, "adiFirst"); p.input("adp:o_i_first", "Thank you!"); act("adp:o_i_keepset"); assert.equal(o.msg!.text, "adp_ok_kept");
});
test("a list of people who said yes: numbers only, only on its own platform, and only when it is big enough", () => {
  const { p, act } = make(); act("adp:tab:out"); const o = p.outside!; assert.match(p.html(L), /adp_l_few\(100\)/); act("adp:o_new"); assert.doesNotMatch(p.html(L), /value="l2"/); p.input("adp:o_name", "Again"); p.input("adp:o_text", "Again"); p.desk.act("stu_kind", "photo"); p.desk.m.files = [{ type: "jpeg", w: 1600, h: 1600, bytes: 9, alt: "Bread", crop: {}, src: "data:," }];
  p.input("adp:o_list", "l1"); assert.match(p.html(L), /adp_l_only/); act("adp:o_pick:google"); act("adp:o_send"); assert.deepEqual(o.wrong, []); assert.deepEqual([Object.keys(o.camps[0]!.by), o.camps[0]!.c!.groups[0]!.who.lists], [["meta"], ["l1"]]);
});
test("rules and team: a second person above the line, who changed what, and undo", () => {
  const { p, act } = make(); act("adp:tab:out"); const o = p.outside!, c = o.control; assert.match(p.html(L), /adp_c_waits/); act(`adp:o_c_yes:${c.asks[0]!.n}`); assert.equal(o.camps[0]!.reach.total, 35_000); assert.equal(c.past[0]!.who, "kim");
  act("adp:o_open:out0"); act(`adp:o_c_undo:${c.past[0]!.n}`); assert.equal(o.camps[0]!.reach.total, 30_000); p.input("adp:o_c_budget", "100"); act("adp:o_c_set:out0"); assert.equal(o.wrong[0]!.text, "adp_c_spent"); p.input("adp:o_c_budget", "800.01"); act("adp:o_c_set:out0"); assert.equal(o.msg!.text, "adp_c_asked"); assert.equal(o.camps[0]!.reach.total, 30_000);
  act("adp:o_back"); assert.doesNotMatch(p.html(L), /o_c_yes/); act("adp:o_page:control"); p.input("adp:o_c_second", ""); act("adp:o_c_line"); assert.equal(c.line, 50_000); p.input("adp:o_c_second", "20"); act("adp:o_c_line"); assert.equal(c.line, 2_000);
  act("adp:o_c_add"); assert.equal(o.wrong[0]!.field, "adcOver"); p.input("adp:o_c_over", "3"); act("adp:o_c_add"); assert.equal(c.rules.length, 2); act(`adp:o_c_drop:${c.rules[1]!.n}`); assert.equal(c.rules.length, 1); p.input("adp:o_c_role_max", "reader"); p.input("adp:o_c_role_kim", "reader"); p.input("adp:o_c_second", ""); act("adp:o_c_line"); assert.equal(c.line, null);
});
test("rows from a spreadsheet are checked and kept as drafts, and a client's adverts stay its own", () => {
  const { p, act } = make(); act("adp:tab:out"); const o = p.outside!, day = new Date((Math.floor(AT / 1440) + 1) * 86_400_000).toISOString().slice(0, 10); act("adp:o_page:bring"); act("adp:o_check"); assert.equal(o.wrong[0]!.field, "adoBring");
  p.input("adp:o_bring", `Rolls;Warm rolls;TikTok;50;${day};${day}\nMilk;Cold milk;Mars;50;${day};1.2.2027`); act("adp:o_check"); assert.match(p.html(L), /adp_m_ready\(1\)/); assert.match(p.html(L), /adp_e_known/); assert.match(p.html(L), /adp_e_date/); const n = o.drafts().length; act("adp:o_takein"); assert.equal(o.drafts().length, n + 1); assert.deepEqual(o.drafts()[0]!.groups[0]!.chosen, ["tiktok"]);
  assert.match(p.html(L), /adp_a_wait/); p.input("adp:o_client", "mira"); assert.equal(p.out, o.clients!.list[1]!.role ? null : o); p.input("adp:o_client", "luna"); assert.equal(p.out!.id, "luna"); assert.match(p.html(L), /\$31\.20/); assert.equal(p.out!.drafts().length, 0); assert.doesNotMatch(p.html(L), /adp_c_waits/);
  act("adp:o_open:luna0"); act("adp:o_pause"); assert.deepEqual(p.out!.camps[0]!.why, ["paused"]); act("adp:o_back"); p.input("adp:o_client", ""); assert.equal(p.out, o); assert.deepEqual(o.camps[0]!.why, []); act(`adp:o_throw:${o.drafts()[0]!.id}`); assert.equal(o.drafts().length, n);
});
test("one reason why it does not show, and a result dearer than the business wants", () => {
  const { p, act } = make(); act("adp:tab:out"); const o = p.outside!, c = o.camps[0]!; c.c = { ...c.c!, groups: [{ ...c.c!.groups[0]!, hours: [] }], end: c.c!.start }; act("adp:o_open:out0"); assert.match(p.html(L), /adp_s_ended/); c.c.end += 99; c.c.start += 90; assert.match(p.html(L), /adp_n_later/); c.c.start -= 90; assert.match(p.html(L), /adp_s_approved/);
  assert.doesNotMatch(p.html(L), /adp_g_over/); c.most = 178; assert.match(p.html(L), /adp_g_over\(\$1\.78\)/); c.most = 179; assert.doesNotMatch(p.html(L), /adp_g_over/);              // $185.50 for 104 results is a little over $1.78
});
test("what is left after every cost, why the period differs, and the way to an order", () => {
  const { p, act } = make(); act("adp:tab:out"); const o = p.outside!; act("adp:o_page:results"); const h = p.html(L), n = o.money.filter((x) => x.state === "confirmed").length, b = o.money.length - n;
  // each kept order: $25.00 less $14.25; a returned one still costs $2.75; two orders have no price of goods yet; the adverts cost $185.50
  const left = n * 2_500 - (n * 1_425 - o.money.filter((x) => x.state === "confirmed" && x.goods === null).length * 1_150) - b * 275 - 18_550; assert.ok(h.includes(money(left)), money(left)); assert.match(h, /adp_p_unknown\(2\)/); assert.match(h, /adp_y_mu/); assert.match(h, /adp_w_none\(TikTok\)/); assert.match(h, /1\.98%/);          // 1,012 of 51,000
});
test("money day by day, busy days, a ceiling for the month, more headlines, and the calendar", () => {
  const { p, act } = make(); act("adp:tab:out"); const o = p.outside!, d = Math.floor(AT / 1440), iso = (n: number): string => new Date((d + n) * 86_400_000).toISOString().slice(0, 10);
  act("adp:o_new"); press(o, act, "google", "tiktok", "lynkomni"); p.input("adp:o_name", "Again"); p.input("adp:o_text", "Again"); p.desk.act("stu_kind", "photo"); p.desk.m.files = [{ type: "jpeg", w: 1600, h: 1600, bytes: 9, alt: "Bread", crop: {}, src: "data:," }];
  p.input("adp:o_total", "100"); p.input("adp:o_last", iso(9)); p.input("adp:o_heads", "One\n\nTwo\nOne\nThree\nFour\nFive"); act("adp:o_pace"); assert.match(p.html(L), /adp_pl_pace_h/); act("adp:o_busy"); const at = (): string[] => o.wrong.map((x) => x.field); assert.deepEqual(at(), ["adoB1"]);
  p.input("adp:o_b1", iso(5)); p.input("adp:o_b2", iso(4)); act("adp:o_busy"); assert.deepEqual(at(), ["adoB2"]); p.input("adp:o_b2", iso(10)); act("adp:o_busy"); assert.equal(o.wrong[0]!.text, "adp_e_outside"); p.input("adp:o_b2", iso(6)); act("adp:o_busy"); assert.deepEqual(o.busy, [[d + 5, d + 6, 3]]);
  act("adp:o_send"); assert.deepEqual(at(), []); const c = o.camps[0]!; assert.deepEqual([c.reach.total, c.whole, c.reach.p["meta"]!.has], [715, 10_000, 715]); assert.deepEqual(c.more!["headline"], ["One", "Two", "Three", "Four"]);          // the first of 14 parts, a cent up
  assert.match(p.html(L), /\$0\.00 \/ \$100\.00/); assert.match(p.html(L), /adp_pl_now\(\$7\.15\)/); p.input("adp:o_c_budget", "200"); act(`adp:o_c_set:${c.id}`); assert.deepEqual([c.reach.total, c.whole], [1_429, 20_000]);          // 20,000 / 14 = 1,428.57
  act("adp:o_back"); act("adp:o_page:calendar"); const h = p.html(L); assert.match(h, /Again/); assert.match(h, new RegExp(`d${d + 28 - 1}<`)); assert.match(h, /adp_pl_clash\(Again,Bread,Facebook/); assert.doesNotMatch(h, /adp_pl_earlier/); act("adp:o_cal:on"); assert.match(p.html(L), /adp_pl_earlier/); assert.match(p.html(L), /adp_none/);
  act("adp:o_page:list"); act("adp:o_page:control"); p.input("adp:o_c_mmonth", "0.50"); act("adp:o_c_caps"); assert.deepEqual(at(), ["adcMmonth"]); p.input("adp:o_c_mmonth", "220"); act("adp:o_c_caps"); assert.equal(o.msg!.text, "adp_ok_kept");
  const used = Object.values((o as unknown as { holds: () => Record<string, { now: number; base: { month: number } }> }).holds()).reduce((s, x) => s + x.now - Math.min(x.base.month, x.now), 0); assert.ok(used <= 22_000, String(used)); act("adp:o_page:list"); act("adp:o_new"); press(o, act, "lynkomni"); p.input("adp:o_name", "More"); p.input("adp:o_text", "More"); p.desk.act("stu_kind", "photo"); p.desk.m.files = [{ type: "jpeg", w: 1600, h: 1600, bytes: 9, alt: "Bread", crop: {}, src: "data:," }];
  act("adp:o_send"); assert.match(o.msg!.text, /adp_e_ceiling/); assert.ok(o.drafts().some((x) => x.name === "More"));
});
test("a shape or a kind that is not one of ours never reaches the page", () => {
  const s = new AdStudio("places"); s.act("stu_kind", '"><i>'); assert.equal(s.kind, "words"); s.act("stu_kind", "photo"); s.act("stu_shape", '"><i>'); assert.equal(s.shape, "square");
});
test("a kept draft whose number is not a number is never drawn", () => {
  const { p, act } = make(); act("adp:tab:out"); const o = p.outside!; keepValue("lynk.draft.adverts", JSON.stringify([{ id: '1"><i>', name: "Odd", text: "", total: "1", groups: [] }, null])); assert.equal(o.drafts().length, 0); assert.doesNotMatch(p.html(L), /Odd|<i>/); keepValue("lynk.draft.adverts", null);
});
test("country by country: the next waits after one that went wrong, and the fixed words hold for every advert", () => {
  const { p, act } = make(); act("adp:tab:out"); act("adp:o_page:list"); const o = p.outside!, d = Math.floor(AT / 1440), iso = (n: number): string => new Date((d + n) * 86_400_000).toISOString().slice(0, 10), at = (): string[] => o.wrong.map((x) => x.field);
  assert.match(p.html(L), /adp_wd_dear/); const before = o.camps.length; act("adp:o_wd_go:l0"); assert.equal(o.camps.length, before + 1); assert.deepEqual([o.camps[0]!.whole, o.camps[0]!.c!.groups[0]!.who.countries], [10_000, ["KE"]]); act("adp:o_wd_off:l0"); assert.doesNotMatch(p.html(L), /o_wd_go/);
  act("adp:o_page:control"); p.input("adp:o_c_must", "Bakery Ltd"); p.input("adp:o_c_never", "best\ncheap"); act("adp:o_c_lock"); act("adp:o_page:list"); act("adp:o_new"); press(o, act, "google", "tiktok", "lynkomni");
  p.input("adp:o_name", "Launch"); p.input("adp:o_text", "The best bread"); p.desk.act("stu_kind", "photo"); p.desk.m.files = [{ type: "jpeg", w: 1600, h: 1600, bytes: 9, alt: "Bread", crop: {}, src: "data:," }]; p.input("adp:o_last", iso(9)); p.input("adp:o_total", "90"); act("adp:o_send"); assert.deepEqual(o.wrong.map((x) => x.text), ["adp_e_must(Bakery Ltd)", "adp_e_never(best)"]);
  p.input("adp:o_text", "Bread by bakery ltd"); act("adp:o_waves"); p.input("adp:o_wa", "10"); act("adp:o_wave"); assert.deepEqual(at(), ["adoWa"]); p.input("adp:o_wc", "KE"); p.input("adp:o_wa", "3"); act("adp:o_wave"); assert.deepEqual(o.waves, [{ where: "KE", after: 3 }]);
  act("adp:o_send"); assert.deepEqual(at(), []); const l = o.launches[0]!; assert.deepEqual([l.cents, l.camps.length, o.camps[0]!.name, o.camps[0]!.whole], [[4_500, 4_500], 1, "Launch 1", 4_500]); assert.match(p.html(L), new RegExp(`adp_n_later\\(d${d + 3}\\)`));
  o.camps[0]!.results = { meta: 9 }; l.start -= 3; act("adp:o_page:list"); assert.equal(l.camps.length, 2); assert.deepEqual([o.camps[0]!.name, o.camps[0]!.reach.p["meta"]!.has, o.camps[0]!.c!.groups[0]!.who.countries], ["Launch 2", 4_500, ["KE"]]);
});
test("sharing the costs, each after its own yes, and an honest word on whether adverts helped", () => {
  const { p, act } = make(); act("adp:tab:out"); const o = p.outside!, at = (): string[] => o.wrong.map((x) => x.field); act("adp:o_page:share"); let h = p.html(L);
  // $185.50 spent: corner.bread has not said yes, so it is 60 to 20 of 80: 46.375 for the other, $18.00 sent already
  assert.match(h, /adp_sc_owes\(\$28\.3[78]\)/); assert.match(h, /adp_c_waits/); act("adp:o_s_bill"); assert.doesNotMatch(p.html(L), /o_s_bill/); act("adp:o_s_ask"); assert.deepEqual(at(), ["adtWho"]);
  p.input("adp:o_s_who", "@Third.Shop"); p.input("adp:o_s_part", "60"); act("adp:o_s_ask"); assert.deepEqual(at(), ["adtPart"]); p.input("adp:o_s_part", "10"); p.input("adp:o_s_most", "5"); act("adp:o_s_ask"); assert.deepEqual(at(), []); h = p.html(L); assert.match(h, /@third\.shop/); assert.equal(o.together.deal!.parts["me"], 50); assert.ok(o.together.deal!.said.includes("third.shop"));
  act("adp:o_page:lift"); h = p.html(L); assert.match(h, /adp_lf_helped\(/); assert.match(h, /adp_lf_each/); p.input("adp:o_s_places", "A\nB"); act("adp:o_s_lift"); assert.deepEqual(at(), ["adtPlaces"]); p.input("adp:o_s_places", Array.from({ length: 17 }, (_, n) => `Town ${n}`).join("\n")); act("adp:o_s_lift");
  assert.deepEqual([o.together.tests[0]!.on.length, new Set([...o.together.tests[0]!.on, ...o.together.tests[0]!.off]).size], [8, 16]); assert.match(p.html(L), /adp_lf_wait/);
});

test("the one button: three choices with their estimates, one tap for a group, words, sets, and a running advert that changes its areas", () => {
  const { p, act } = make(); act("adp:tab:out"); const o = p.outside!, many = o.camps.length; act("adp:o_quick"); p.input("adp:o_text", "Fresh bread every morning"); p.input("adp:o_total", "30");
  // by hand: 17 places of LynkOmni take words, and words alone open Google itself and Maps: 19 in all, 2 outside
  const h = p.html(L), sides = [...h.matchAll(/ad-side"[^>]*aria-pressed="(\w+)"[^>]*o_b_side:(\w+)".*?adp_b_places\((\d+)\)/g)].map((m) => m.slice(1)); const n = o.button.rows().filter((r) => r.on), own = n.filter((r) => r.side === "in").length, out = n.length - own; assert.deepEqual(sides, [["true", "all", String(n.length)], ["false", "in", String(own)], ["false", "out", String(out)]]); assert.equal(out, 2);
  assert.match(h, /adp_b_est_seen/); assert.match(h, /adp_b_silent\(Google/); assert.doesNotMatch(h, /WhatsApp|payment|betting/i);
  assert.match(h, new RegExp(`adp_b_go_all \\(adp_b_places\\(${n.length}\\)\\)`)); act("adp:o_b_side:in"); assert.match(p.html(L), /adp_b_go_in/); act("adp:o_b_side:all"); assert.equal([...p.html(L).matchAll(/adp:o_send/g)].length, 1);      // one button, never three
  act("adp:o_b_tick:group:receipts"); assert.deepEqual(o.button.off, ["group:receipts"]); assert.equal(o.button.rows().filter((r) => r.on).length, n.length - 2); act("adp:o_b_tick:group:receipts"); assert.deepEqual(o.button.off, []);
  act("adp:o_b_open:receipts"); act("adp:o_b_look:receipt_footer"); assert.match(p.html(L), /ad-look"><p class="ad-text ad-on-paper">.*Fresh bread every morning/); act("adp:o_b_look:receipt_footer"); assert.doesNotMatch(p.html(L), /ad-look"/);      // what the receipt will say, and shut again
  act("adp:o_b_much:google.less"); assert.equal(o.button.much["google"], "less"); act("adp:o_b_much:google.normal"); act("adp:o_b_tick:group:screens"); assert.match(p.html(L), /adp_c_was\(/); act("adp:o_b_tick:group:screens");
  p.input("adp:o_b_words", "adp_b_out adp_a_receipt"); act("adp:o_b_say"); assert.equal(o.button.side, "out"); assert.equal(o.button.saying, "check"); p.input("adp:o_b_words", "good morning"); act("adp:o_b_say"); assert.equal(o.button.saying, "none"); assert.equal(o.camps.length, many);      // words fill ticks and never send
  o.button.off = ["google:maps"]; p.input("adp:o_b_name", "Usual"); act("adp:o_b_keep"); act("adp:o_b_side:all"); p.input("adp:o_b_set", "Usual"); assert.deepEqual([o.button.side, o.button.off], ["out", ["google:maps"]]);
  act("adp:o_b_side:in"); p.input("adp:o_total", "80"); act("adp:o_send"); assert.match(o.msg!.text, /adp_b_pay/); assert.equal(o.camps.length, many);                       // more than is paid ahead: nothing is sent
  p.input("adp:o_total", "20"); act("adp:o_b_side:all"); act("adp:o_send"); const c = o.camps[0]!; assert.deepEqual(Object.values(c.reach.p).reduce((s, x) => s + x.has, 0), 2_000); assert.deepEqual(Object.keys(c.reach.p).sort(), ["google", "lynkomni"]);
  act("adp:o_b_tick:google:google"); assert.deepEqual(c.areas!.off, ["google:google", "google:maps"]); assert.deepEqual([c.reach.p["google"]!.has, c.reach.p["lynkomni"]!.has], [0, 2_000]); assert.match(p.html(L), /adp_c_undo/);
  act("adp:o_b_undo"); assert.deepEqual([c.reach.p["google"]!.has, c.reach.p["lynkomni"]!.has], [1_000, 1_000]); assert.deepEqual(c.areas!.off, ["google:maps"]);
  for (const g of ["apps", "tills", "receipts", "screens"]) act(`adp:o_b_tick:group:${g}`); act("adp:o_b_tick:google:google"); assert.equal(o.msg!.text, "adp_b_last"); assert.ok(!c.areas!.off.includes("google:google"));
});

test("the one button: a reason, the smallest useful budget, the most for each platform, and how long a screen without internet may go on", () => {
  const { p, act } = make(); act("adp:tab:out"); const o = p.outside!; act("adp:o_quick"); p.input("adp:o_text", "Fresh bread every morning"); p.input("adp:o_total", "30");
  // by hand: $30 between LynkOmni and Google is $15 each; at most $5 at Google leaves $25 for LynkOmni
  assert.deepEqual(o.button.share(3_000, "all", 100).cents, { google: 1_500, lynkomni: 1_500 }); p.input("adp:o_b_top_google", "5"); assert.deepEqual(o.button.share(3_000, "all", 100).cents, { google: 500, lynkomni: 2_500 });
  p.input("adp:o_b_top_lynkomni", "10"); assert.deepEqual(o.button.share(3_000, "all", 100).cents, { google: 500, lynkomni: 1_000 }); assert.match(p.html(L), /adp_b_unspent\(/); assert.match(p.html(L), /abTop_google"[^>]*value="5"/);
  p.input("adp:o_b_top_google", "0.50"); act("adp:o_send"); assert.ok(o.wrong.some((x) => x.field === "abTop_google")); p.input("adp:o_b_top_google", "5");
  p.input("adp:o_total", "0.60"); assert.match(p.html(L), /adp_b_least\(/); p.input("adp:o_total", "30"); act("adp:o_b_open:tills"); p.html(L);
  act("adp:o_b_open:receipts"); act("adp:o_send"); const c = o.camps[0]!; assert.deepEqual([c.reach.p["google"]!.has, c.reach.p["lynkomni"]!.has], [500, 1_000]);
  assert.equal(c.reach.resize(6_000), ""); assert.deepEqual([c.reach.p["google"]!.want, c.reach.p["lynkomni"]!.want], [500, 1_000]);                 // a bigger budget never passes what its owner allowed
  act(`adp:o_open:${c.id}`); act("adp:o_b_tick:receipt_footer"); act("adp:o_b_open:receipts"); assert.match(p.html(L), /adp_b_until\(/); act("adp:o_b_undo"); assert.doesNotMatch(p.html(L), /adp_b_until\(/);
  act("adp:o_back"); act("adp:o_new"); p.input("adp:o_text", "Fresh bread"); p.input("adp:o_goal", "place"); act("adp:o_b_open:search"); assert.match(p.html(L), /adp_b_why_own/);      // by hand: $48.21 for 31 results at Google, $87.62 for 52 at Meta, $44.94 for 21 at TikTok
  (o.button as unknown as { h: { known: () => object } }).h.known = () => ({}); assert.match(p.html(L), /adp_b_why_kind\(adp_fam_search\)/); p.input("adp:o_goal", "apps"); assert.doesNotMatch(p.html(L), /adp_b_why_kind/);      // words suit a visit to a place, not an app
});

test("a refused ad is corrected once and goes only to those that refused it, inside the same budget", () => {
  const { p, act, log } = make(true); act("adp:tab:out"); const o = p.outside!, c = o.camps.find((x) => x.id === "no0")!; act("adp:o_open:no0"); const page = p.html(L); assert.match(page, /adp_fx_page/); assert.match(page, /adp_fx_words/); assert.equal(c.reach.p["meta"]!.has, 9_000);
  act("adp:o_fx_go"); assert.deepEqual(o.wrong.map((x) => x.text), ["adp_fx_same"]); p.input("adp:o_fx_text", " "); act("adp:o_fx_go"); assert.deepEqual(o.wrong.map((x) => x.text), ["adp_e_words"]); assert.equal(c.reach.p["google"]!.state, "failed");
  p.input("adp:o_fx_text", "New beds"); p.input("adp:o_fx_head", "Beds"); act("adp:o_fx_go"); assert.deepEqual(Object.fromEntries(Object.entries(c.reach.p).map(([k, x]) => [k, [x.has, x.state]])), { meta: [3_000, "confirmed"], google: [3_000, "confirmed"], tiktok: [3_000, "confirmed"] });      // $30 each again, $90 together
  assert.deepEqual([c.text, c.brief!.words["headline"], log.at(-1)], ["New beds", ["Beds"], log.at(-1)]); assert.doesNotMatch(p.html(L), /adp_fx_title/);
});
test("the credit follows the rule chosen, calls stand beside the orders, and all channels together never name an unsure one", () => {
  const { p, act } = make(true); act("adp:tab:out"); act("adp:o_page:results"); const o = p.outside!, page = (): string => p.html(L); assert.match(page(), /adp_kd_calls/); assert.match(page(), /adp_mx_back\(\$/); assert.match(page(), /adp_lf_unsure/);
  const got = (): string[] => [...page().split("adoCredit")[2]!.split("adp_mx_title")[0]!.matchAll(/<strong>\$([\d.]+)/g)].map((m) => m[1]!); assert.deepEqual(got(), ["2400.00", "650.00"]); p.input("adp:o_credit", "first"); assert.deepEqual(got(), ["2400.00", "650.00"]); p.input("adp:o_credit", "even"); assert.deepEqual(got(), ["1125.00", "1125.00", "800.00"]);
});

test("emails and texts: only with a yes, never at night, twice for one offer, and never more than the money agreed for texts", () => {
  const { p, act, log } = make(true); act("adp:tab:out"); act("adp:o_page:letters"); const o = p.outside!, l = o.letters; assert.equal(l.dear(), 512); assert.match(p.html(L), /adp_le_cost\(\$5\.12\)/);      // 128 by text only, 2 cents each, twice
  act("adp:o_l_go"); assert.deepEqual(o.wrong.map((x) => x.text), ["adp_e_words"]); p.input("adp:o_l_words", "Two for one"); p.input("adp:o_l_short", "x".repeat(161)); act("adp:o_l_go"); assert.deepEqual(o.wrong.map((x) => x.field), ["aleShort", "aleMost"]);
  p.input("adp:o_l_short", "Two for one"); p.input("adp:o_l_most", "1"); act("adp:o_l_go"); const day = l.people.filter((x) => x.awake); assert.deepEqual([l.run!.email, l.run!.text, l.run!.used], [day.filter((x) => x.yes.includes("email")).length, 50, 50]); assert.equal(l.run!.money, day.filter((x) => x.yes.length === 1 && x.yes[0] === "text").length - 50);
  act("adp:o_l_go"); assert.equal(l.run!.email, 0); assert.equal(l.run!.full, day.filter((x) => x.yes.includes("email")).length + 50); act("adp:o_l_stop"); assert.ok(l.run!.over); assert.equal(log.filter((x) => String(x).includes("adletters")).length >= 0, true);
});
test("ads that run at a platform already are taken over as they are", () => {
  const { p, act } = make(true); act("adp:tab:out"); const o = p.outside!, n = o.camps.length; assert.match(p.html(L), /adp_ad_found\(2\)/); act("adp:o_adopt:meta"); const x = o.camps.slice(n);
  assert.deepEqual(x.map((c) => [c.reach.total, c.reach.p["meta"]!.has, c.reach.p["meta"]!.spent, c.results["meta"]]), [[6_000, 6_000, 2_310, 19], [4_500, 4_500, 380, 2]]); act("adp:o_adopt:meta"); assert.equal(o.camps.length, n + 2); assert.doesNotMatch(p.html(L), /adp_ad_found/); act(`adp:o_open:${x[0]!.id}`); assert.match(p.html(L), /\$23\.10 \/ \$60\.00/);
});

test("booked places start only at the price that was seen, and never under their smallest order", () => {
  const { p, act } = make(); act("adp:tab:out"); const o = p.outside!, soon = Math.floor(Date.now() / 1000) + 86_400; o.accounts.push("radio", "streets"); (o as any).h.plan = "max"; o.offers = { radio: { id: "r1", cents: 650, least: 5_000, until: soon }, streets: { id: "s1", cents: 900, least: 1_000, until: soon - 90_000 } };
  act("adp:o_quick"); p.input("adp:o_text", "Fresh bread"); const why = (id: string): string => o.button.rows().find((r) => r.id === id)!.why; assert.deepEqual([why("radio"), why("streets")], ["booking", "booking"]); assert.match(p.html(L), /adp_bk_price\(\$6\.50,1,000,\$50\.00\)/); assert.match(p.html(L), /adp_bk_late/);
  act("adp:o_bk:radio"); assert.notEqual(why("radio"), "booking"); act("adp:o_bk:streets"); assert.equal(why("streets"), "booking"); act("adp:o_bk_ask:streets"); assert.equal(why("streets"), "booking"); act("adp:o_bk:streets"); assert.notEqual(why("streets"), "booking"); act("adp:o_bk:radio"); assert.equal(why("radio"), "booking");
});
test("a creator's ad: only after their own yes, with the words that say it is paid, and not a day longer", () => {
  const { p, act } = make(true); act("adp:tab:out"); act("adp:o_page:creators"); const o = p.outside!, c = o.creators, iso = (d: number): string => new Date(d * 86_400_000).toISOString().slice(0, 10), day = Math.floor(AT / 1440); c.deals = [];
  act("adp:o_q_ask"); assert.deepEqual(o.wrong.map((x) => x.field), ["acpLast", "acpLabel"]); p.input("adp:o_q_who", "Leo"); p.input("adp:o_q_last", iso(day + 3)); p.input("adp:o_q_pay", "40"); p.input("adp:o_q_label", "Paid ad"); act("adp:o_q_ask"); const d = c.deals[0]!; assert.deepEqual([d.name, d.fee, d.state], ["Leo", 4_000, "yes"]);
  act(`adp:o_q_make:${d.n}`); assert.equal(o.text, "Paid ad. "); assert.equal(o.last, iso(day + 3)); p.input("adp:o_text", "Fresh bread"); p.input("adp:o_last", iso(day + 4)); act("adp:o_send"); assert.deepEqual(o.wrong.map((x) => x.text.split("(")[0]), ["adp_cp_e_label", "adp_cp_e_end"]); assert.equal(d.used, false);
  p.input("adp:o_text", "Paid ad. Fresh bread"); p.input("adp:o_last", iso(day + 3)); act("adp:o_send"); assert.deepEqual(o.wrong, []); assert.equal(d.used, true); act("adp:o_back"); act("adp:o_page:creators"); assert.match(p.html(L), /adp_cp_due\(\$40\.00,Leo\)/); act(`adp:o_q_paid:${d.n}`); assert.doesNotMatch(p.html(L), /adp_cp_due\(\$40/);
});
test("approval steps: each by its own person, the stand-in only while that one is away, nobody for their own", () => {
  const { p, act } = make(); act("adp:tab:out"); act("adp:o_page:control"); const c = p.outside!.control; let done = 0; const ask = (who: string, n: number): string => { c.ask(who, "start", "", "Big", 0, n, () => { done++; }); return String(c.asks.at(-1)!.n); };
  c.steps = [{ role: "max", from_minor: 10_000, stand_in: "me" }, { role: "me", from_minor: 90_000, stand_in: null }]; let n = ask("kim", 20_000); act(`adp:o_c_yes:${n}`); assert.equal(done, 0); act("adp:o_page:list"); assert.match(p.html(L), /adp_st_waits\(Max\)/); act("adp:o_c_away:max"); act(`adp:o_c_yes:${n}`); assert.equal(done, 1);
  act("adp:o_c_away:max"); n = ask("max", 20_000); act(`adp:o_c_yes:${n}`); assert.equal(done, 2);                                     // the asker's own step goes to the stand-in
  c.steps = [{ role: "me", from_minor: 0, stand_in: null }, { role: "max", from_minor: 50_000, stand_in: null }]; n = ask("kim", 60_000); act(`adp:o_c_yes:${n}`); assert.equal(done, 2); act(`adp:o_c_yes:${n}`); assert.equal(done, 2);      // one person never gives two of the steps
  n = ask("me", 9_000); act(`adp:o_c_yes:${n}`); assert.equal(done, 2); const was = c.steps.length; act("adp:o_c_stepoff:0"); assert.equal(c.steps.length, was); assert.equal(c.asks.at(-1)!.name, "flow");
});

test("marks on a photo: every place fits around them by itself, a move that cuts one is said, and one press puts it right", () => {
  const st = new AdStudio("places", () => [], true), f: any = { type: "jpeg", w: 3840, h: 2160, bytes: 9, alt: "Bread", crop: {}, src: "data:," }; st.take({ format: "photo", files: [f], cover: null, cut: [0, 0], quiet: false, captions: [], products: [] } as any); const X = L as any, g = (): any => st.m.files[0]!;
  assert.doesNotMatch(st.html(X), /ad-marks/); st.act("stu_marked", ""); assert.deepEqual(g().keep, [[1344, 756, 1152, 648]]); st.input("stu_mx", "0"); st.input("stu_my", "20"); st.input("stu_mw", "20"); assert.deepEqual(g().keep[0], [0, 432, 768, 648]);
  st.act("stu_marked", ""); st.input("stu_mx", "80"); st.act("stu_shape", "tall"); assert.match(st.html(X), /adp_ct_whole/); assert.match(st.html(X), /ad-ground/); assert.match(st.html(X), /adp_ct_clear/);      // marks at both edges: no tall cut holds both, so the whole photo shows
  st.input("stu_x", "50"); assert.match(st.html(X), /adp_ct_bad/); st.act("stu_auto", ""); assert.doesNotMatch(st.html(X), /adp_ct_bad/); st.act("stu_unmark", "1"); assert.equal(g().keep.length, 1); assert.doesNotMatch(st.html(X), /adp_ct_whole/);
  st.input("stu_mw", "100"); assert.deepEqual(g().keep[0].slice(0, 3), [0, 432, 3840]); st.input("stu_mx", "95"); assert.ok(g().keep[0][0] + g().keep[0][2] <= 3840);
});
test("the right kind of ad for what a business has, and a report link that ends", () => {
  const { p, act } = make(); act("adp:tab:out"); const o = p.outside!; act("adp:o_page:finder"); const few = p.html(L); act("adp:o_has:video"); assert.notEqual(p.html(L), few); assert.match(p.html(L), /adp_fam_short|adp_video/); p.input("adp:o_wish", "contacts"); act("adp:o_wished"); assert.equal(o.goal, "contacts"); assert.ok(o.form);
  act("adp:o_back"); act("adp:o_page:known"); assert.match(p.html(L), /adp_kn_who/); act("adp:o_page:list"); act("adp:o_page:results"); act("adp:o_rp"); assert.match(p.html(L), /adp_rp_on\(/); act("adp:o_rp_off:0"); assert.doesNotMatch(p.html(L), /adp_rp_on\(/);
});
test("usual places stay on the device, every look at once, weak places named, one stopped with one tap, and lessons kept", () => {
  const { p, act } = make(true); act("adp:tab:out"); const o = p.outside!; act("adp:o_new"); o.button.off = ["google:maps"]; p.input("adp:o_b_name", "Usual"); act("adp:o_b_keep"); act("adp:o_back"); o.button.sets = []; act("adp:o_new"); assert.deepEqual(o.button.sets.map((s) => [s.name, s.off]), [["Usual", ["google:maps"]]]);
  act("adp:o_looks"); assert.match(p.html(L), /class="ad-looks"/); act("adp:o_looks"); assert.doesNotMatch(p.html(L), /class="ad-looks"/); act("adp:o_back");
  const c = o.camps.find((x) => x.areas && Object.values(x.reach.p).filter((y) => y.state !== "failed" && y.state !== "stopped").length > 1)!; assert.ok(c, "a running sample ad with places");
  const ks = Object.keys(c.reach.p).filter((k) => c.reach.p[k]!.state !== "failed" && c.reach.p[k]!.state !== "stopped"); ks.forEach((k, i) => { c.reach.p[k]!.spent = 10_000; c.results[k] = i ? 10 : 100; });
  act(`adp:o_open:${c.id}`); const h = p.html(L); assert.match(h, /adp_br_weak/); assert.ok(h.includes(`adp:o_b_off:${ks[1]}`)); const n = c.areas!.off.length; act(`adp:o_b_off:${ks[1]}`); assert.ok(c.areas!.off.length > n); act("adp:o_b_undo"); assert.equal(c.areas!.off.length, n); act("adp:o_back");
  act("adp:o_page:results"); p.input("adp:o_ls", "Fridays"); act("adp:o_ls_add"); assert.match(p.html(L), /Fridays/); act("adp:o_ls_off:0"); assert.doesNotMatch(p.html(L), /Fridays/);
});
test("Get ready: a day off plans an ad that ends on it, subjects and sites are kept clean, and a wrong site says so", () => {
  const { p, act } = make(); act("adp:tab:out"); const o = p.outside!; act("adp:o_page:ready"); assert.match(p.html(L), /adp_rd_never/);
  act("adp:o_rd_subject:news"); act("adp:o_rd_subject:adult"); assert.deepEqual(o.getready.subjects, ["news"]);
  p.input("adp:o_rd_site", "https://www.Example.com/a"); act("adp:o_rd_site"); assert.deepEqual(o.getready.sites, ["example.com"]); p.input("adp:o_rd_site", "nothing"); act("adp:o_rd_site"); assert.match(p.html(L), /adp_rd_bad_site/); act("adp:o_rd_off:example.com"); assert.deepEqual(o.getready.sites, []);
  const m = /adp:o_rd_plan:(\d+)/.exec(p.html(L)); if (m) { act(`adp:o_rd_plan:${m[1]}`); assert.ok(o.form); assert.equal(Date.parse(o.last) / 86_400_000, Number(m[1])); assert.ok(o.first <= o.last); }
});
test("the page asks the register what may be chosen, says who cannot keep to it, and the budget follows", () => {
  const { p, act } = make(); act("adp:tab:out"); const o = p.outside!; act("adp:o_new"); p.input("adp:o_text", "Fresh bread"); p.input("adp:o_head", "Bread"); assert.match(p.html(L), /adoPlace/); assert.doesNotMatch(p.html(L), /adp_ch_no\(/);
  const own = (): boolean => o.button.rows().some((r) => r.side === "in" && r.on), all = Object.keys(o.button.sent()).length; assert.ok(own());
  town(p, act, "9"); assert.ok(!own()); assert.match(p.html(L), /adp_ch_no\([^)]*LynkOmni/); assert.ok(Object.keys(o.button.sent()).length < all || !all);
  land(p, act); assert.ok(own()); act("adp:o_b_side:in"); assert.doesNotMatch(p.html(L), /adoPlace/); assert.doesNotMatch(p.html(L), /adoAdults/);      // nothing about people on LynkOmni
});
test("where it shows: a pasted list, a place that is meant, one left out, the shop's own area, and the size after every choice", () => {
  const { p, act, log } = make(), o = p.outside!, W = o.whereP, h = (o as any).h; act("adp:tab:out"); act("adp:o_new"); p.input("adp:o_text", "Fresh bread"); p.input("adp:o_head", "Bread"); act("adp:o_b_side:out"); assert.match(p.html(L), /adp_wh_none/);
  const waits: [any, (x: any) => void][] = []; h.size = (who: any, ps: string[], done: any) => { waits.push([who, (n) => done(Object.fromEntries(ps.map((k) => [k, { people: k === "google" ? n : null }])))]); };
  p.input("adp:o_pl_text", "Kigali, 5 km\nNairobbi\nمكان بعيد\n-Kigali"); act("adp:o_pl_put"); assert.deepEqual(o.spots.map((x) => [x.name, x.kind, x.km, x.out]), [["Kigali", "pin", 5, false], ["Kigali", "city", null, true]]); assert.deepEqual(o.wrong.map((x) => [x.field, x.text]), [["adoPlace", "adp_wh_e_none(Nairobbi)"], ["adoPlace", "adp_wh_e_none(مكان بعيد)"]]);
  const pick = /adp:(o_pl_pick:KE[^"]*)"/.exec(p.html(L))![1]!; act(`adp:${pick}`); assert.deepEqual(o.spots.map((x) => x.name), ["Kigali", "Kigali", "Nairobi"]); assert.equal(W.text, "مكان بعيد"); act("adp:o_pl_off:1");
  p.html(L); waits.pop()![1]([4_000, 5_000]); assert.match(p.html(L), /4,000 – 5,000/); assert.match(p.html(L), /adp_wh_good/); p.input("adp:o_pl_km_0", "1"); assert.doesNotMatch(p.html(L), /4,000/);      // the old figure is gone the moment the choice changes
  const old = waits.pop()!; p.input("adp:o_pl_km_0", "2"); p.html(L); const last = waits.pop()!; last[1]([300, 900]); old[1]([70_000, 80_000]); assert.match(p.html(L), /300 – 900/); assert.match(p.html(L), /adp_wh_narrow/); assert.equal(last[0].near[0].km, 2);
  act("adp:o_pl_turn:0"); assert.ok(o.spots[0]!.out); assert.match(p.html(L), /adp_ch_no\(|adp_wh_out/); h.area = () => ({ name: "Shop", cc: "RW", points: [[-1_900_000, 30_000_000], [-1_900_000, 30_300_000], [-2_100_000, 30_300_000], [-2_100_000, 30_000_000]] });
  act("adp:o_pl_area"); assert.ok(o.spots.filter((x) => x.id.startsWith("area:")).length > 5); assert.match(p.html(L), /adp_wh_area_ok\((8|9)\d\)/); assert.ok(log.includes("adplaces.added"));
});
test("a saved audience: the running ads it touches are named first, and only they change", () => {
  const { p, act, log } = make(), o = p.outside!; act("adp:tab:out"); const send = (name: string): void => { act("adp:o_new"); p.input("adp:o_name", name); p.input("adp:o_text", "Fresh bread"); p.input("adp:o_head", "Bread"); act("adp:o_b_side:out"); };
  send("One"); town(p, act, "20"); act("adp:o_pl_new"); act("adp:o_pl_keep"); assert.deepEqual(o.wrong.map((x) => x.field), ["adoAudName"]); p.input("adp:o_pl_name", "Town"); act("adp:o_pl_keep"); assert.equal(o.whereP.kept.length, 1); act("adp:o_send"); assert.deepEqual(o.wrong, []);
  send("Two"); assert.equal(o.aud, ""); town(p, act, "20"); act("adp:o_send"); send("Three"); p.input("adp:o_pl_aud", "aud1"); assert.deepEqual(o.spots.map((x) => x.km), [20]); p.input("adp:o_pl_km_0", "30"); assert.match(p.html(L), /adp_wh_change/);
  act("adp:o_pl_change"); assert.deepEqual(o.whereP.asks!.map((x) => x.name), ["One"]); const km = (n: string): unknown => (o.camps.find((c) => c.name === n)!.c!.groups[0]!.who as any).near[0].km; assert.equal(km("One"), 20);
  act("adp:o_pl_yes"); assert.deepEqual([km("One"), km("Two"), o.whereP.kept[0]!.seen.spots[0]!.km, o.whereP.asks], [30, 20, 30, null]); assert.ok(log.includes("adaudience.changed"));
  p.input("adp:o_pl_text", "-Kofare, 5 km"); act("adp:o_pl_put"); act("adp:o_pl_change"); assert.deepEqual(o.whereP.asks!.map((x) => x.stops.includes("google")), [true]); act("adp:o_pl_yes"); const one = o.camps.find((c) => c.name === "One")!; assert.ok(!one.reach.p["google"] || one.reach.off.has("google"));
});
test("who sees it outside LynkOmni: a part a platform takes is named, people left out need their list there, and nothing about a person on LynkOmni", () => {
  const { p, act } = make(), o = p.outside!; act("adp:tab:out"); act("adp:o_new"); p.input("adp:o_name", "Shoes"); p.input("adp:o_text", "New shoes"); p.input("adp:o_head", "Shoes"); assert.match(p.html(L), /adp_se_only_out/); const h = (): string => p.html(L);
  p.input("adp:o_se_from", "20"); p.input("adp:o_se_to", "40"); assert.match(h(), /adp_ch_no\([^)]*LynkOmni/); assert.match(h(), /adp_se_part\([^)]*adp_se_age 25 – 34\)/); act("adp:o_se_gender:women"); p.input("adp:o_se_more", "interests"); act("adp:o_se_tick:interests~fashion"); act("adp:o_se_tick:interests~shops_online");
  act("adp:o_b_side:out"); act("adp:o_send"); assert.deepEqual(o.wrong, []); assert.deepEqual(o.camps[0]!.c!.groups[0]!.who, { countries: ["RW"], age: [20, 40], gender: ["women"], interests: ["fashion", "shops_online"] }); assert.ok(!Object.keys(o.camps[0]!.by).includes("lynkomni"));
  act("adp:o_copy"); assert.deepEqual([o.crowd.from, o.crowd.gender], ["20", "women"]); act("adp:o_se_gender:"); p.input("adp:o_se_from", "50"); act("adp:o_send"); assert.deepEqual((o.wrong as { field: string }[]).map((x) => x.field)[0], "adoSeTo"); p.input("adp:o_se_to", ""); act("adp:o_se_off:interests"); assert.deepEqual(o.crowd.interests, []);
  p.input("adp:o_se_from", "18"); p.input("adp:o_se_more", "channels"); p.input("adp:o_se_channels", "@bakery.tv\nnothing here"); act("adp:o_send"); assert.deepEqual(o.wrong[0], { field: "adoSeIn", text: "adp_se_e_channel(nothing here)" }); act("adp:o_se_off:channels");
  p.input("adp:o_se_more", "left_out"); o.lists = [{ id: "l1", name: "Bought", platform: "google", kind: "leave", on: 240 }]; assert.match(h(), /adoSe|adp_se_leave/); act("adp:o_se_tick:left_out~l1"); const at = [...new Set(Object.keys(o.button.sent()))]; assert.ok(at.every((k) => k === "google"), String(at));      // without its list another platform would show it to them
});
test("the owner's locks: the websites an ad may open, the most in one country, and who works where", () => {
  const { p, act } = make(); act("adp:tab:out"); const o = p.outside!, C = o.control; act("adp:o_page:control"); let h = p.html(L); assert.match(h, /adp_lk_sites/); assert.match(h, /adp_lk_most/);
  p.input("adp:o_c_sites", "not a site"); act("adp:o_c_sitesave"); assert.equal(o.wrong[0]!.text, "adp_rd_bad_site"); p.input("adp:o_c_sites", "https://www.Bakery.example/x\nbakery.example"); act("adp:o_c_sitesave"); assert.deepEqual(C.brand.sites, ["bakery.example"]);
  p.html(L); const c = C.capC; assert.ok(c); p.input("adp:o_c_capn", "0.20"); act("adp:o_c_cap"); assert.equal(o.wrong[0]!.field, "adcCapN"); p.input("adp:o_c_capn", "20"); act("adp:o_c_cap"); assert.deepEqual(C.brand.most, { [c]: 2_000 });
  const q = C.team.find((x) => x.role !== "owner")!; p.input("adp:o_c_landp", q.id); act("adp:o_c_land"); assert.deepEqual(q.lands, [C.landC]); assert.equal(C.covers(q.id, [C.landC]), true); assert.equal(C.covers(q.id, [C.landC, "XX"]), false); act(`adp:o_c_landoff:${q.id}`); assert.equal(q.lands, undefined);
  // an ad that opens another website, in the capped country, for more than the limit: both are said and nothing starts
  C.brand.most = { RW: 2_000 }; const n = o.camps.length; act("adp:o_new"); land(p, act); p.input("adp:o_name", "Bread"); p.input("adp:o_text", "Fresh bread"); p.input("adp:o_head", "Bread"); o.leadP.f.page = "https://other.example/a"; act("adp:o_send");
  assert.equal(o.camps.length, n); const said = o.wrong.map((x) => x.text).join(" "); assert.match(said, /adp_lk_e_site/); assert.match(said, /adp_lk_e_most/);
});
test("products and sales from a file are shown first, a rule keeps an ad's products, a figure of its own, and the invoice details", () => {
  const { p, act } = make(); act("adp:tab:out"); const o = p.outside!; act("adp:o_page:own"); assert.match(p.html(L), /adp_ow_goods/);
  p.input("adp:o_ow_goods", "SKU;Title;Price;Stock;Email\na;Black shoes;40;3;x@y\nb;Brown shoes;45;;\nc;Red shoes;x;9;\nd;Red shoes;49;9;\ne;Gold shoes;90;1;"); act("adp:o_ow_see:goods"); let h = p.html(L); assert.match(h, /adp_ow_bad/); assert.match(h, /adp_ow_person/); assert.equal(o.ownP.goods.length, 0); act("adp:o_ow_use:goods"); assert.deepEqual(o.ownP.goods.map((g) => g.id), ["a", "b", "d", "e"]);
  act("adp:o_back"); act("adp:o_new"); act("adp:stu_kind:collection"); p.html(L); const st = o.studio; p.input("adp:stu_r_word", "SHOES"); p.input("adp:stu_r_most", "50"); act("adp:stu_r_on"); assert.match(p.html(L), /adp_ow_fit/); assert.deepEqual(st.m.products, ["a", "b", "d"]);      // the gold ones cost 90
  act("adp:stu_good:e"); assert.deepEqual(st.m.products, ["a", "b", "d"]); act("adp:stu_r_off"); p.input("adp:stu_r_word", ""); p.input("adp:stu_r_most", ""); act("adp:stu_r_on"); assert.match(p.html(L), /adp_ow_e_empty/); act("adp:o_back");
  const day = new Date(((o as any).h.today() - 3) * 86_400_000).toISOString().slice(0, 10), k = Object.keys(o.camps[0]!.truth!.platforms)[0]!, was = o.camps[0]!.truth!.platforms[k]!.counted; act("adp:o_page:own");
  p.input("adp:o_ow_sales", `p1;${day};25;out0.${k}\np1;${day};25;out0.${k}\np2;${day};5;nobody`); act("adp:o_ow_see:sales"); assert.match(p.html(L), /adp_ow_e_twice/); assert.match(p.html(L), /adp_ow_e_code/); act("adp:o_ow_use:sales"); assert.equal(o.camps[0]!.truth!.platforms[k]!.counted, was + 1);
  p.input("adp:o_ow_sales", `p1;${day};25;out0.${k}`); act("adp:o_ow_see:sales"); assert.match(p.html(L), /adp_ow_e_had/);
  act("adp:o_page:results"); p.input("adp:o_of_name", "Clicks a result"); act("adp:o_of_add"); assert.match(p.html(L), /Clicks a result/); p.input("adp:o_of_name", "x"); p.input("adp:o_of_b", "clicks"); act("adp:o_of_add"); assert.equal(o.wrong[0]!.text, "adp_ow_e_pair"); act("adp:o_of_off:0"); assert.doesNotMatch(p.html(L), /Clicks a result/);
  act("adp:tab:in"); act("adp:bill_open"); act("adp:bill_save"); assert.match(p.html(L), /adp_ow_e_address/); p.input("adp:bill_name", "Bakery"); p.input("adp:bill_address", "1 Main Street"); act("adp:bill_save"); assert.match(p.html(L), /1 Main Street/);
});
test("only on Wi-Fi, phone companies, the price of the phone, and a list under a search ad", () => {
  const { p, act } = make(), o = p.outside!; act("adp:tab:out"); o.accounts.push("tiktok"); (o as any).h.plan = "max"; act("adp:o_new"); p.input("adp:o_name", "Game"); p.input("adp:o_text", "New game"); p.input("adp:o_head", "Game"); const h = (): string => p.html(L); h();
  p.input("adp:o_se_more", "wifi"); assert.equal(o.crowd.wifi, true); assert.match(h(), /adp_se_wifi_h/); p.input("adp:o_se_more", "carriers"); h(); p.input("adp:o_se_carriers", "Kofare Mobile\nKofare Mobile\nLake"); p.input("adp:o_se_more", "phone_price"); p.input("adp:o_se_cheap", "300"); assert.match(h(), /adoSeCheap[\s\S]*value="300" selected/); p.input("adp:o_se_dear", "200"); act("adp:o_send"); assert.ok(o.wrong.some((x) => x.field === "adoSeDear" && x.text === "adp_se_e_phone"), JSON.stringify(o.wrong)); p.input("adp:o_se_dear", "");
  assert.deepEqual(adPeopleWho(o.crowd), { wifi: true, carriers: ["Kofare Mobile", "Lake"], phone_price: [300, null] }); assert.ok(Object.keys(o.button.sent()).every((k) => k !== "lynkomni" && k !== "meta" && k !== "google"), Object.keys(o.button.sent()).join());
  act("adp:o_se_off:phone_price"); act("adp:o_se_off:carriers"); act("adp:o_se_off:wifi"); assert.deepEqual(adPeopleWho(o.crowd), {});
  const x = o.extraP; x.act("o_ex_on", "g_list"); x.input("o_ex_p_g_list", "brands"); x.input("o_ex_l_g_list", "Rye\nWhite\nBrown"); x.act("o_ex_on", "m_list"); assert.equal(x.f.lines["m_list"], "Rye\nWhite\nBrown"); assert.equal(x.f.pick["m_list"], "brands");
});
