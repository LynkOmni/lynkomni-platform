/** Choosing a time instead of waiting (SUPPORT 14.5), on LynkOmni's own support and on a business's own desk. Every expected minute is worked by hand. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveSupport } from "../src/supportlive.js";
import type { SuHelper } from "../src/supportlive.js";
import { OwnHelpDesk } from "../src/ownhelp.js";
import { srFreeTimes } from "../src/supportroute.js";

const AT = Date.UTC(2027, 0, 5, 9) / 60_000;          // Tuesday 5 January 2027, 09:00 UTC
const min = (d: number, h: number, m = 0): number => Date.UTC(2027, 0, d, h, m) / 60_000;
test("free times: inside open hours, an hour ahead, the talk fits before closing, and only while somebody is free", () => {
  const cal = { id: "x", offset: 60, days: [1, 2, 3, 4, 5], open: 540, close: 720, holidays: ["2027-01-06"] };          // 09:00 to 12:00 local is 08:00 to 11:00 UTC
  const t = srFreeTimes(cal, AT, ["ana"]); assert.deepEqual(t.slice(0, 3), [min(5, 10), min(5, 10, 30), min(7, 8)]);     // from 10:00 (an hour ahead); 10:30 ends 10:50; the 6th is a holiday
  assert.equal(t.length, 2 + 6 * 4);                                                                                       // six a day on the 7th, 8th, 11th and 12th; Saturday and Sunday closed
  assert.deepEqual(srFreeTimes(cal, AT, ["ana"], [{ who: "ana", at: min(5, 10) }]).slice(0, 2), [min(5, 10, 30), min(7, 8)]); assert.equal(srFreeTimes(cal, AT, ["ana", "ben"], [{ who: "ana", at: min(5, 10) }])[0], min(5, 10));
  assert.equal(srFreeTimes(cal, AT, ["ana"], [], [{ who: "ana", from: min(5, 9), to: min(5, 10, 31) }])[0], min(7, 8)); assert.deepEqual(srFreeTimes(cal, AT, []), []);
});
const H = (id: string, langs = ["en"]): SuHelper => ({ id, desk: "technical", langs, lead: false, online: true, last: 0 });
test("LynkOmni's own support: the time is kept for one person, the ticket is given at that minute before other work, and a time given back keeps the place", () => {
  const S = new LiveSupport([H("ana"), H("ben", ["en", "fr"])]), ask = (account: string, at: number, lang = "en", topic: "technical" | "fraud" = "technical"): string => { const r = S.open({ account, topic, side: "internal", asks: "person", service: "", level: "help", lang, country: "", text: "The screen is black", at }); S.person(r.id!, at); return r.id!; };
  for (const h of S.helpers) h.online = false; const a = ask("jean", AT), b = ask("kofi", AT + 1), c = ask("grace", AT + 2), at = AT + 120;
  assert.ok(S.freeTimes(a, AT + 3).includes(at)); assert.equal(S.chooseTime(a, at + 1, AT + 3).why, "time"); assert.equal(S.chooseTime(a, at, AT + 3).ok, true); assert.equal(S.chooseTime(b, at, AT + 3).ok, true); assert.equal(S.chooseTime(c, at, AT + 3).why, "time");      // two people, two talks
  assert.equal(S.find(a)!.promise, at + 20); assert.equal(S.place(a, AT + 4), null); assert.equal(S.place(c, AT + 4)!.position, 1); for (const h of S.helpers) h.online = true;
  assert.deepEqual(S.assign(AT + 5).map((x) => x.case), [c]); assert.deepEqual(S.assign(at - 1), []); assert.deepEqual(S.raise(at - 1).map((x) => x.case).includes(a), false);
  const got = S.assign(at); assert.deepEqual(got.map((x) => x.case), [a, b]); assert.notEqual(got[0]!.helper, got[1]!.helper);
  const f = ask("luc", at, "en", "fraud"); assert.deepEqual(S.freeTimes(f, at), []); assert.equal(S.chooseTime(f, at + 60, at).why, "step");                                                  // urgent is helped now
  for (const h of S.helpers) h.online = false; const d = ask("zoe", at + 1); S.chooseTime(d, at + 90, at + 1); assert.equal(S.giveBackTime(d, at + 5).ok, true); assert.equal(S.giveBackTime(d, at + 5).why, "step"); assert.equal(S.place(d, at + 5)!.position, 1); assert.ok(S.find(d)!.promise! > at + 5);
});
test("a helper who is not there at the chosen minute: the ticket is first for a colleague who can solve it", () => {
  const S = new LiveSupport([H("ana"), H("ben")]), ask = (account: string, at: number): string => { const r = S.open({ account, topic: "technical", side: "internal", asks: "person", service: "", level: "help", lang: "en", country: "", text: "The screen is black", at }); S.person(r.id!, at); return r.id!; };
  const a = ask("jean", AT), at = AT + 60; S.chooseTime(a, at, AT); const who = S.find(a)!.time!.who; S.helpers.find((h) => h.id === who)!.online = false; const other = ask("kofi", AT + 59); const got = S.assign(at); assert.equal(got.find((x) => x.case === a)!.helper, who === "ana" ? "ben" : "ana"); assert.equal(got.length, 2); assert.ok(other);
});
test("a business's own desk: who is at work is chosen before an owner who is away, and French goes to who speaks it", () => {
  const D = new OwnHelpDesk("pro", { id: "ama", name: "Ama", langs: ["en"] }, { team: "Help", hours: "Shop", offset: 0 }); D.setOnline("ama", false, AT);
  D.addPerson("ama", { id: "ben", name: "Ben", role: "helper", teams: ["t1"], langs: ["fr", "en"] }, AT); D.setOnline("ben", true, AT);
  const ask = (customer: string, lang: string): string => D.open({ customer, name: customer, way: "chat", text: "The printer", lang, at: AT }).id!, a = ask("jean", "en"), b = ask("luc", "fr"), at = AT + 60;
  assert.equal(D.chooseTime("jean", a, at, AT).ok, true); assert.equal(D.find(a)!.time!.who, "ben"); assert.equal(D.chooseTime("luc", b, at, AT).why, "time"); assert.equal(D.chooseTime("luc", b, at + 30, AT).ok, true); assert.equal(D.find(b)!.time!.who, "ben");
  assert.deepEqual(D.assign(at - 1), []); assert.deepEqual(D.assign(at), [{ ticket: a, helper: "ben" }]); assert.equal(D.forCustomer("luc", b)!.time, at + 30); assert.equal(D.clock(a, at)!.due, at + 20);
});
