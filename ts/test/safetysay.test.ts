/** LynkSentry's messages, duty list and drills: every expected figure is worked by hand beside it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveSafetySay } from "../src/safetysay.js";
import type { SyGive, SyPlan } from "../src/safetysay.js";
import { LiveSentry } from "../src/sentrylive.js";

const D = 86_400, W = { en: { text: "Leave by the back door.", answers: ["I am out", "I am not here"] }, fr: { text: "Sortez par la porte arrière.", answers: ["Je suis dehors", "Je ne suis pas là"] } };
const NOW: SyPlan = { places: [], practice: false, screens: true, paid: false, at: null, every: [] };
const make = (dead: string[] = []) => {
  const c = { t: 10 * D }, got: SyGive[] = [], told: string[] = [];   // day 10 after 1 January 1970, a Sunday
  const desk = new LiveSentry([{ id: "olga", role: "owner" }, { id: "marc", role: "manager" }, { id: "omar", role: "operator" }, { id: "dora", role: "driver" }], () => c.t, (p) => told.push(p));
  let n = 0; const y = new LiveSafetySay(desk, () => ({ Depot: ["dora", "ben", "cleo"], Office: ["omar", "ben"] }), (p) => (p === "cleo" ? "fr" : p === "omar" ? "sw" : "en"), (g) => { if (g.way === "app" && dead.includes(g.person)) return false; got.push(g); return true; }, () => `s${++n}`);
  return { c, got, told, desk, y };
};

test("a text written ahead is checked by somebody else, and goes to each person in their own language", () => {
  const { y, got } = make(), id = y.write("omar", { name: "Fire", kind: "fire", main: "en", words: W }).id!;
  assert.equal(y.write("dora", { name: "Fire", kind: "fire", main: "en", words: W }).why, "not_allowed");
  assert.equal(y.write("omar", { name: "x", kind: "fire", main: "en", words: { ...W, fr: { text: "Sortez.", answers: ["Oui"] } } }).why, "answers_differ"); assert.equal(y.write("omar", { name: "x", kind: "fire", main: "en", words: { en: { text: "Go", answers: ["Yes", "yes"] } } }).why, "answers");
  assert.equal(y.send("omar", id, NOW).why, "not_checked"); assert.equal(y.check("omar", id).why, "not_allowed"); assert.ok(y.check("marc", id).ok); assert.deepEqual(y.unwritten(id), ["sw"]);
  assert.equal(y.send("omar", { main: "en", words: W }, NOW).why, "not_allowed", "an operator sends checked texts only");
  const m = y.send("omar", id, NOW).id!; assert.equal(got.length, 4, "dora, ben, cleo and omar: ben once although he is in two places");
  assert.equal(got.find((g) => g.person === "cleo")!.words.text, W.fr.text); assert.equal(got.find((g) => g.person === "omar")!.words.text, W.en.text, "Swahili is not written yet, so the main language");
  const slip = (p: string) => got.find((g) => g.person === p)!.slip; y.back(m, slip("dora"), 0); y.back(m, slip("ben"), 0); y.back(m, slip("ben"), 1); y.back(m, slip("cleo")); assert.equal(y.back(m, "s99").why, "not_open"); assert.equal(y.back(m, slip("cleo"), 2).why, "answers");
  assert.deepEqual(y.count(m), { asked: 4, reached: 4, read: 3, answers: [1, 1] }); assert.ok(!JSON.stringify(y.sent).includes("dora"), "nothing kept says who");
  y.end("omar", m); assert.deepEqual(y.count(m), { asked: 4, reached: 4, read: 3, answers: [1, 1] }); assert.equal(y.back(m, slip("cleo"), 0).why, "not_open");
  const v2 = y.write("marc", { name: "Fire", kind: "fire", main: "en", words: { en: W.en } }).id!; assert.equal(y.check("marc", v2).why, "own_work"); assert.ok(y.check("olga", v2).ok); assert.deepEqual(y.texts.map((x) => [x.version, x.state]), [[1, "replaced"], [2, "checked"]]);
});

test("free ways come first, the next way is only for a phone that did not take it, and paid ways only when chosen", () => {
  const a = make(["ben", "dora"]); let m = a.y.send("marc", { main: "en", words: W }, NOW).id!; assert.equal(a.y.count(m)!.reached, 2); a.c.t += 299; a.y.tick(); assert.equal(a.y.count(m)!.reached, 2); a.c.t += 1; a.y.tick();
  assert.deepEqual(a.y.sent[0]!.took, { app: 2, email: 2, text: 0, call: 0 });
  const b = make(); b.y.give = (g) => g.way === (g.person === "ben" ? "call" : "app"); m = b.y.send("marc", { main: "en", words: W }, NOW).id!; for (let i = 0; i < 4; i++) { b.c.t += 300; b.y.tick(); } assert.equal(b.y.count(m)!.reached, 3, "no paid way without a yes");
  m = b.y.send("marc", { main: "en", words: W }, { ...NOW, paid: true }).id!; b.c.t += 300; b.y.tick(); b.c.t += 300; b.y.tick(); assert.equal(b.y.count(m)!.reached, 3); b.c.t += 300; b.y.tick(); assert.equal(b.y.count(m)!.reached, 4, "email after 5 minutes, text after 10, a call after 15");
});

test("sent again: a phone that has it gets no new slip, one that missed it gets its first", () => {
  const { y, c, got } = make(["ben"]); const m = y.send("marc", { main: "en", words: W }, { ...NOW, places: ["Depot"] }).id!; assert.equal(got.length, 2); assert.equal(y.again("marc", m).why, "wait"); c.t += 300; y.give = (g) => { got.push(g); return true; }; assert.ok(y.again("marc", m).ok);
  assert.deepEqual(got.slice(2).map((g) => [g.person, g.again, g.slip !== ""]), [["dora", true, false], ["ben", false, true], ["cleo", true, false]]); assert.equal(y.count(m)!.reached, 3);
  for (let i = 0; i < 2; i++) { c.t += 300; assert.ok(y.again("marc", m).ok); } c.t += 300; assert.equal(y.again("marc", m).why, "often");
});

test("later, again on set days as practice only, late ones left out, screens for four hours, and words gone after 30 days", () => {
  const { y, c } = make(), w = { main: "en", words: W }; assert.equal(y.send("marc", w, { ...NOW, every: [1], at: c.t + 60 }).why, "only_practice"); assert.equal(y.send("marc", w, { ...NOW, at: c.t }).why, "time"); assert.equal(y.send("marc", w, { ...NOW, places: ["Moon"] }).why, "nobody");
  y.send("marc", w, { ...NOW, practice: true, every: [1, 4], at: c.t + D }); c.t += D; assert.equal(y.tick(), 1); assert.equal(y.later[0]!.next, 14 * D, "Monday is day 11, the next is Thursday, day 14: day 10 was a Sunday");
  c.t = 14 * D + 601; assert.equal(y.tick(), 0); assert.equal(y.later[0]!.missed, 1); assert.equal(y.later[0]!.next, 18 * D, "601 seconds late, so it waits for Monday, day 18");
  assert.ok(y.cancel("marc", y.later[0]!.id).ok); const m = y.send("marc", w, { ...NOW, places: ["Office"] }).id!; assert.equal(y.onScreens("Office").length, 1); assert.equal(y.onScreens("Depot").length, 0); c.t += 14_400; assert.equal(y.onScreens("Office").length, 0);
  c.t += 30 * D; y.tick(); const x = y.sent.find((s) => s.id === m)!; assert.equal(x.words["en"]!.text, ""); assert.equal(y.count(m)!.asked, 2);
});

test("who is on duty is called first, and hours with nobody are shown", () => {
  const { y, desk, c, told } = make(), t0 = c.t; assert.deepEqual(y.gaps(), [], "no list, no gaps"); assert.equal(y.addDuty("omar", "omar", t0, 8).why, "not_allowed"); assert.ok(y.addDuty("marc", "omar", t0, 8).ok); assert.equal(y.addDuty("marc", "omar", t0 + 3600, 2).why, "twice"); assert.equal(y.addDuty("marc", "marc", t0, 25).why, "hours");
  assert.equal(y.fromHr([{ who: "marc", from: t0 + 10 * 3600, to: t0 + 7 * D }, { who: "nobody", from: t0, to: t0 + 9 }]), 1); assert.equal(y.fromHr([{ who: "marc", from: t0 + 10 * 3600, to: t0 + 7 * D }]), 1); assert.equal(y.duties.length, 2);
  assert.deepEqual(y.gaps(), [{ from: t0 + 8 * 3600, to: t0 + 10 * 3600 }], "8 to 10 hours from now");
  desk.raise({ id: "a", about: "van", alarm: "towed", level: "urgent", t: t0 }); assert.deepEqual(told, ["omar"]); c.t += 120; desk.tick(); assert.deepEqual(told, ["omar", "olga"], "then the owner, as always");
});

test("a drill counts people as a number, says it is practice and compares with the last one", () => {
  const { y, c } = make(), id = y.write("omar", { name: "Drill", kind: "drill", main: "en", words: W }).id!; y.check("marc", id); y.setEvery("marc", "Depot", 90); assert.equal(y.due("Depot"), 0);
  const t0 = c.t, a = y.startDrill("marc", "Depot", 30, id).id!; assert.ok(y.sent[0]!.practice && y.sent[0]!.screens); assert.equal(y.startDrill("marc", "Depot", 30).why, "running"); assert.equal(y.counted("omar", a, 31).why, "people"); c.t += 200; y.counted("omar", a, 28); c.t += 40; y.counted("omar", a, 30);
  assert.deepEqual(y.took(a), { s: 240, before: null }, "200 and 40 seconds"); assert.equal(y.due("Depot"), t0 + 90 * D); c.t += 5 * D; const b = y.startDrill("marc", "Depot", 30).id!; c.t += 180; y.counted("marc", b, 30); assert.deepEqual(y.took(b), { s: 180, before: 240 });
  const s = y.startDrill("marc", "Office", 5).id!; y.stopDrill("marc", s); assert.equal(y.took(s), null, "a drill that was stopped has no time");
});
