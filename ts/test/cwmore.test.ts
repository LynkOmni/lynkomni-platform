import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CwMore } from "../src/cwmore.js";
import { LiveInbox } from "../src/inboxlive.js";

const words = (place: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../web/${place}/strings.en.json`, import.meta.url).pathname, "utf8")) as Record<string, string>;
const EN = { ...words("fields"), ...words("office") };
const T0 = Date.UTC(2026, 11, 22, 21, 0) / 60_000;   // a Tuesday evening: 23:00 in Kigali, 16:00 in New York, 06:00 the next morning in Tokyo
const make = () => {
  const I = new LiveInbox(), v = new CwMore({ t: (k, o) => { const s = EN[k]; if (s === undefined) throw new Error(`no word ${k}`); return s.replace(/\{(\w+)\}/g, (_m, n: string) => String(o?.[n] ?? "")); }, icon: () => "", money: (n) => `$${n}`, today: "2026-12-22", lang: () => "en", inbox: () => I, now: () => T0, business: () => "Kivu Fresh Market", currency: () => "USD" });
  const put = (k: string, x: string): void => { v.input(`of:cw:f:${k}`, x); }, tap = (a: string): boolean | null => { v.act(`of:cw:${a}`); return v.note ? v.note.ok : null; }; return { I, v, put, tap };
};

test("a side chat never reaches the customer, and an empty one is refused", () => {
  const { I, v, put, tap } = make(); assert.ok(!v.draw("cht_side").includes("of:cw:side:")); const c = I.open("chat", "Aline", "Kivu", "en", "Shoes", T0 - 30).id!; I.fromCustomer(c, "Size 42?", T0 - 30);
  assert.equal(tap(`side:${c}`), false); put("with", "supplier"); put("line", "Is size 42 back tomorrow?"); assert.ok(tap(`side:${c}`)); assert.ok(tap("sideback:sd-1"));
  assert.equal(v.side.forSupplier("supplier")[0]!.lines.length, 2); assert.equal(v.side.search("size 42", "customer").length, 0); assert.equal(I.customerView(c).length, 1); assert.ok(v.draw("cht_side").includes("Is size 42 back tomorrow?"));
  const g = I.open("chat", "gu-7", "", "en", "", T0).id!; I.fromCustomer(g, "Are you open?", T0); const h = v.draw("cht_side"); assert.ok(!h.includes("gu-7") && h.includes("Customer 2 · Are you open?"), h.slice(0, 900));
  put("line", "Second word"); tap(`side:${c}`); assert.equal(v.side.all.size, 1);
});

test("a supplier without an account is asked by email: a whole address first, and their own side chat", () => {
  const { I, v, put, tap } = make(), c = I.open("chat", "Aline", "Kivu", "en", "Shoes", T0 - 30).id!; I.fromCustomer(c, "Size 42?", T0 - 30);
  put("with", "email"); put("line", "Is size 42 back?"); let h = v.draw("cht_side"); assert.ok(h.includes('type="email"') && h.includes(EN["cw_side_only_this"]!));
  put("sidemail", "mill@"); assert.equal(tap(`side:${c}`), false); assert.equal(v.note!.text, EN["ld_why_email"]); assert.equal(v.side.all.size, 0);
  put("sidemail", "Mill@example.com"); assert.ok(tap(`side:${c}`)); put("line", "By Friday?"); assert.ok(tap(`side:${c}`)); put("sidemail", "farm@example.com"); put("line", "And you?"); assert.ok(tap(`side:${c}`)); assert.equal(v.side.all.size, 2);
  assert.ok(tap("sideback:sd-1")); assert.deepEqual(v.side.forSupplier("mill@example.com"), [], "an address is not an account"); h = v.draw("cht_side"); assert.ok(h.includes("mill@example.com") && h.includes("By Friday?")); assert.equal(I.customerView(c).length, 1);
});

test("a path is built step by step, refused while a step leads nowhere or no person is near, and switched on only after a try", () => {
  const { v, put, tap } = make(); const add = (kind: string, says: string, choice = ""): boolean | null => { put("kind", kind); put("says", says); put("choice", choice); return tap("step"); };
  assert.equal(add("say", ""), false); assert.ok(add("say", "Hello")); assert.equal(tap("trypath"), false); assert.equal(v.note!.text, EN["cw_why_next"]);
  v.draw("cht_paths"); assert.ok(add("choose", "What do you need?")); v.draw("cht_paths"); assert.equal(add("end", "", ""), false, "a choice needs its words"); assert.ok(add("end", "We open at 08:00.", "Hours"));
  v.draw("cht_paths"); assert.equal(add("end", "", "Hours"), false); assert.equal(v.note!.text, EN["cw_why_choice"]); assert.ok(add("end", "", "Nothing")); assert.equal(tap("trypath"), false); assert.equal(v.note!.text, EN["cw_why_person"]);
  v.draw("cht_paths"); assert.ok(add("person", "", "Someone")); assert.equal(tap("pathon"), false); assert.equal(v.note!.text, EN["cw_why_try"]); assert.ok(tap("trypath")); assert.ok(tap("pathon")); assert.equal(v.paths.all[0]!.approvedBy, "other");
  let d = v.draw("cht_paths"); assert.ok(d.includes("of:cw:walk:0") && d.includes("Hours")); tap("walk:0"); d = v.draw("cht_paths"); assert.ok(d.includes("We open at 08:00.") && d.includes(EN["cw_st_end"]!));
  assert.ok(add("say", "More", "More")); assert.equal(v.paths.all[0]!.tried, null, "a changed path is tried again");
});

test("news and offers reach only a yes, never at night, and at most twice a week", () => {
  const { v, put, tap } = make(); put("what_send", "offers"); put("post", "Ten percent off rice"); tap("post"); assert.ok(v.draw("cht_news").includes(EN["cw_no_yes"]!));
  for (const p of ["Aline", "Jonas", "Mei"]) assert.ok(tap(`says:${p}:offers`)); put("post", "Ten percent off rice"); tap("post"); const d = v.draw("cht_news"); assert.equal(v.note!.text, "Sent to people: 3");
  assert.ok(d.includes("2026-12-22 16:00"), "Jonas now"); assert.ok(d.includes("2026-12-23 08:00"), "Aline and Mei in the morning"); assert.ok(!d.includes("23:00"));
  for (let i = 0; i < 9; i++) { put("post", "Again"); tap("post"); } assert.ok(v.draw("cht_news").includes(EN["cw_weekly"]!)); assert.equal(tap("post"), false);
  put("what_send", "news"); put("post", "New shelf"); tap("post"); assert.equal(v.note!.text, "Sent to people: 0"); assert.deepEqual(v.senders.newsFor("Aline"), []); tap("says:Aline:news"); assert.equal(v.senders.newsFor("Aline")[0]!.text, "New shelf"); tap("says:Aline:news"); assert.deepEqual(v.senders.newsFor("Aline"), []);
});

test("today: who waits, the honest time, and topics from five people", () => {
  const { I, v } = make(); assert.ok(v.draw("cht_day").includes(EN["sd_none"]!)); I.addAgent({ id: "grace", name: "Grace" }); I.agents[0]!.status = "online";
  const ids = ["Ama", "Ben", "Chi", "Dia"].map((n, i) => { const c = I.open("chat", n, "", "en", "Opening hours", T0 - 60 + i).id!; I.fromCustomer(c, "When?", T0 - 60 + i); return c; });
  assert.ok(!v.draw("cht_day").includes("<td data-label=\"Subject\">Opening hours</td><td class")); assert.ok(I.write(ids[0]!, "grace", "public", "At eight.", T0 - 50, true).ok);
  let d = v.draw("cht_day"); assert.ok(d.includes("Ben") && !d.includes("Ama")); assert.ok(d.includes("About 2026-12-22 21:")); const c = I.open("chat", "Eli", "", "en", "Opening hours", T0 - 5).id!; I.fromCustomer(c, "When?", T0 - 5); d = v.draw("cht_day"); assert.ok(d.includes(">5</td>"));
});
