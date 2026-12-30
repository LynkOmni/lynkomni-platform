// The team's side of LynkChat's second walk on its pages (ts/src/ccwork.ts): the big screen names nobody, hours are set by a lead, several people at
// once, proposed labels, orders beside the chat, and news planned for later (ts/src/cwmore.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CcView } from "../src/ccview.js";
import { CwOwn } from "../src/cwown.js";
import { LiveInbox } from "../src/inboxlive.js";

const words = (p: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../web/${p}/strings.en.json`, import.meta.url).pathname, "utf8")) as Record<string, string>;
const EN = { ...words("work"), ...words("shell"), ...words("fields"), ...words("chat"), ...words("office") }, t = (k: string, o?: Record<string, string | number>): string => { const s = EN[k]; if (s === undefined) throw new Error(`no word ${k}`); return s.replace(/\{(\w+)\}/g, (_m, n: string) => String(o?.[n] ?? "")); };
const make = (o: Partial<ConstructorParameters<typeof CcView>[0]> = {}) => { const v = new CcView({ t, icon: () => "", today: "2026-12-22", ...o }); const go = (a: string): boolean => v.act(`of:cc:${a}`), put = (k: string, x: string): void => { v.input(`of:cc:f:${k}`, x); }; go("sample"); return { v, go, put }; };
const lead = (m: ReturnType<typeof make>): void => { m.v.input("of:cc:who", m.v.X.agents.find((a) => a.role === "lead")!.id); };

test("the big screen shows numbers and nobody's name", () => {
  const m = make(); assert.ok(m.v.draw("cht_board").includes(EN["cc_big_open"]!)); m.go("ck:big"); const h = m.v.draw("cht_board"); assert.ok(h.includes('class="cc-big"') && h.includes(EN["cc_big_rule"]!));
  for (const a of m.v.X.agents) assert.ok(!h.includes(m.v.who2(a.id)), a.id); assert.ok(!/Contoso|Fabrikam/.test(h)); m.go("ck:big"); assert.ok(!m.v.draw("cht_board").includes('class="cc-big"'));
});
test("a lead sets hours and several people at once; each is told once", () => {
  const m = make(), a = m.v.X.agents.find((x) => x.role === "agent")!; m.v.input("of:cc:who", a.id); assert.ok(!m.v.draw("cht_people").includes("ck:person")); lead(m); m.go(`ck:person:${a.id}`); m.put("wkfrom", "18:00"); m.put("wkto", "09:00"); m.go("ck:hours"); assert.ok(m.v.draw("cht_people").includes(EN["cc_why_hours"]!));
  m.put("wkfrom", "09:00"); m.put("wkto", "10:30"); m.go("ck:day:6"); m.go("ck:hours"); let d = m.v.draw("cht_people"); assert.ok(d.includes("09:00–10:30") && d.includes(EN["fw_ok_saved"]!)); assert.deepEqual(a.hours!.days, [1, 2, 3, 4, 5, 6]);
  m.go("tick:1"); m.go("tick:60"); assert.ok(a.ending || a.status === "offline"); m.go("ck:who:" + a.id); m.put("manyto", "away"); m.go("ck:many"); assert.equal(a.status, "away"); m.v.input("of:cc:who", a.id); d = m.v.draw("cht_inbox"); assert.ok(d.includes("set your status to: Away")); m.go("ck:read"); assert.ok(!m.v.draw("cht_inbox").includes("set your status to"));
});
test("LynkHR's shifts stand before anybody's hours", () => {
  const m = make({ shifts: () => [{ day: "2026-12-22", start: 540, end: 720 }, { day: "2026-12-22", start: 1320, end: 300 }], ownZone: () => "Africa/Douala" }); m.go("tick:1"); const a = m.v.X.agents[0]!, d = Date.UTC(2026, 11, 22) / 60_000; assert.deepEqual(a.shifts, [[d + 480, d + 660], [d + 1260, d + 1680]]); assert.ok(m.v.draw("cht_people").includes(EN["cc_wk_hr"]!));
});
test("a label is proposed by the business's own words, added by a person, and refused for good in that chat", () => {
  const m = make(); lead(m); const X = m.v.X, c = X.convs.find((x) => x.state === "open" || x.state === "new")!; X.fromCustomer(c.id, "I want my money back", m.v.now); m.put("lwlabel", "Refund"); m.go("ck:words"); assert.ok(m.v.draw("cht_queues").includes(EN["sd_why_empty"]!)); m.put("lwwords", "refund, money back"); m.go("ck:words"); assert.ok(m.v.draw("cht_queues").includes("money back"));
  m.go(`open:${c.id}`); assert.ok(m.v.draw("cht_inbox").includes("ck:add:Refund")); assert.ok(!c.tags.includes("Refund")); m.go("ck:add:Refund"); assert.ok(c.tags.includes("Refund")); assert.ok(!m.v.draw("cht_inbox").includes("ck:add:Refund")); X.dropLabel(c.id, "Refund", m.v.who); m.go("ck:no:Refund"); assert.ok(!m.v.draw("cht_inbox").includes("ck:add:Refund"));
});
test("orders stand beside a known customer's chat with where and when they were read", () => {
  const m = make({ orders: (_c, name) => (name === "Contoso" ? { from: "LynkInv", rows: [{ no: "SO-1", state: "Delivered" }] } : null) }), X = m.v.X, one = X.convs.find((c) => c.org === "contoso")!, two = X.convs.find((c) => c.org === "fabrikam")!; lead(m);
  m.go(`open:${one.id}`); let d = m.v.draw("cht_inbox"); assert.ok(d.includes("SO-1") && d.includes("Read from LynkInv")); m.go(`open:${two.id}`); d = m.v.draw("cht_inbox"); assert.ok(!d.includes("Read from LynkInv"));
});
test("news planned for later waits, reaches each place at its own hour and can be taken back", () => {
  let now = Date.UTC(2026, 11, 22, 10, 0) / 60_000; const I = new LiveInbox(), v = new CwOwn({ t, icon: () => "", money: String, today: "2026-12-22", lang: () => "en", inbox: () => I, now: () => now, business: () => "Kivu", currency: () => "USD" }), put = (k: string, x: string): void => { v.input(`of:cw:f:${k}`, x); };
  v.draw("cht_news"); for (const p of ["Aline", "Jonas", "Mei"]) v.act(`of:cw:says:${p}:offers`); put("what_send", "offers"); put("post", "Bread"); put("pl_when", "later"); v.act("of:cw:post"); assert.equal(v.note!.ok, false); assert.ok(v.draw("cht_news").includes('type="date"')); put("pl_day", "2026-12-23"); put("pl_at", "09:00"); v.act("of:cw:post"); assert.equal(v.note!.ok, true);
  const p = v.senders.plans[0]!; assert.ok(v.draw("cht_news").includes(EN["sd_visit_planned"]!)); assert.equal(p.sent, 0); now = Date.UTC(2026, 11, 23, 0, 0) / 60_000; v.draw("cht_news"); assert.deepEqual([p.sent, p.state, p.done], [1, "going", ["Asia/Tokyo"]]); now += 420; v.draw("cht_news"); assert.equal(p.sent, 2); v.act(`of:cw:plstop:${p.id}`); now += 2000; v.draw("cht_news"); assert.deepEqual([p.sent, p.state], [2, "stopped"]);
});
test("a shorter or friendlier answer stands beside the person's own words and changes them only when they say so", () => {
  const eg = make(); lead(eg); const c0 = eg.v.X.convs.find((x) => x.state === "open" || x.state === "new")!; eg.go(`open:${c0.id}`); eg.put("text", "My own words stay as they are."); eg.go("rw:friendlier"); let h = eg.v.draw("cht_inbox");
  assert.ok(h.includes(EN["cc_rw_eg"]!) && h.includes(EN["cc_rw_eg_friendlier"]!) && !h.includes("of:cc:rwuse")); eg.go("rwuse"); assert.equal(eg.v.f["text"], "My own words stay as they are.");
  const was = "Hello, your parcel A-1042 is on its way to you and arrives on Friday.", now = "Parcel A-1042 arrives on Friday."; let say: string | null = now; const m = make({ reword: () => say }); lead(m); const X = m.v.X, c = X.convs.find((x) => x.state === "open" || x.state === "new")!, d = X.convs.find((x) => x !== c && x.state !== "closed")!;
  m.go(`open:${c.id}`); m.put("text", was); m.go("rw:shorter"); h = m.v.draw("cht_inbox"); assert.ok(h.includes(EN["cc_rw_say"]!) && h.includes(now)); assert.equal(m.v.f["text"], was); m.go("rwoff"); assert.equal(m.v.f["text"], was); m.go("rw:shorter"); m.go("rwuse"); assert.equal(m.v.f["text"], now);
  for (const bad of ["Parcel A-1024 arrives on Friday.", null]) { say = bad; m.put("text", was); m.go("rw:shorter"); h = m.v.draw("cht_inbox"); assert.ok(h.includes(EN["cc_rw_kept"]!) && !h.includes("A-1024")); m.go("rwuse"); assert.equal(m.v.f["text"], was); }
  say = now; m.go("rw:shorter"); const n = X.of(c.id).length; m.go(`open:${d.id}`); assert.ok(!m.v.draw("cht_inbox").includes(now)); assert.equal(X.of(c.id).length, n);
});
test("every example in every language passes its own check", async () => {
  const { rwKept } = await import("../src/chatreword.js"), { readdirSync } = await import("node:fs"), dir = new URL("../../../web/office/i18n/", import.meta.url).pathname;
  for (const f of readdirSync(dir) as string[]) { const T = JSON.parse(readFileSync(dir + f, "utf8")) as { texts?: Record<string, string | { text: string }> }, x = (k: string): string => { const v = (T.texts ?? T as unknown as Record<string, string>)[k]!; return typeof v === "string" ? v : v.text; }; for (const how of ["shorter", "friendlier"] as const) assert.equal(rwKept(x("cc_rw_eg_was"), x(`cc_rw_eg_${how}`), how, f.slice(0, -5), ["Kofi"]), "", `${f} ${how}`); }
});
