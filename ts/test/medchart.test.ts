/** Details, signs, the note in parts, letters and a yes to a treatment (MED, section 121; ts/src/medchart.ts). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveMed } from "../src/medcare.js";
import { LiveMedDetails, medLetter, medLetterOff, medLetters, medLinePoints, medNoteParts, medReady, medReadyAdd, medReadyOff, medSaid, medSaidNow, medSick, medSignLine, medSignText, medSignsRead, medWasHere } from "../src/medchart.js";
import type { MedDetails } from "../src/medchart.js";
import { MED_SAMPLE_SIGNS } from "../src/medsample.js";

const TEAM = [{ id: "rex", role: "reception" }, { id: "nia", role: "nurse" }, { id: "ama", role: "doctor" }, { id: "pia", role: "pharmacist" }, { id: "lea", role: "clinical_lead" }] as const;
const day = (dev = "d1") => { const t = { n: 1000 }, M = new LiveMed(dev, TEAM, () => t.n++, { codes: [{ code: "S-1", what: "Asthma" }] }); const reg = () => { const r = M.register("rex", { ref: "v" }); assert.ok(r.ok); return r.p; }; return { t, M, reg }; };
/** The cloud's side, as services/health.py keeps it: the newest of each detail wins. */
const cloud = () => { const c = { online: true, all: {} as Record<string, MedDetails>, puts: 0, async handDetails(_: string, p: string, d: MedDetails) { if (!c.online) throw new Error("offline"); c.puts++; const h = (c.all[p] ??= {}); for (const [f, x] of Object.entries(d)) { const k = f as keyof MedDetails; if ((h[k]?.at ?? -1) <= x!.at) h[k] = x!; } }, async details() { if (!c.online) throw new Error("offline"); return structuredClone(c.all); } }; return c; };

test("details stand beside the record and never in its log", async () => {
  const { M, reg } = day(), p = reg(), C = cloud(), at = { n: 5 }, D = new LiveMedDetails(M, C, () => true, () => at.n); C.online = false;
  assert.deepEqual(D.set("pia", p, { phone: "+250720123456" }), { ok: false, why: "role" });
  assert.deepEqual(D.set("rex", p, { phone: "+250 720 123 456", address: "  12  Market Street ", call_name: "Bea" }), { ok: true, changed: 3 });
  assert.deepEqual(D.set("rex", p, { address: "12 Market Street" }), { ok: true, changed: 0 }); assert.equal(D.of(p).address, "12 Market Street");
  assert.equal(JSON.stringify(M.log.all()).includes("Market"), false); assert.equal(JSON.stringify(M.log.all()).includes("720"), false);
  assert.equal(await D.round("rex"), false); assert.ok(D.waits(p)); C.online = true; assert.equal(await D.round("rex"), true); assert.equal(D.waits(p), false); assert.equal(C.all[p]!.call_name!.v, "Bea");
});
test("they wait until the cloud knows the person, and a role that may not see them never asks", async () => {
  const { M, reg } = day(), p = reg(), C = cloud(); let there = false; const D = new LiveMedDetails(M, C, () => there, () => 5); D.set("rex", p, { own_no: "C-1" });
  await D.round("rex"); assert.equal(C.puts, 0); assert.ok(D.waits()); there = true; await D.round("pia"); assert.equal(C.puts, 1); assert.equal(C.all[p]!.own_no!.v, "C-1");
});
test("the newest of each detail wins, also from a tablet that was away, and an empty one takes it away", async () => {
  const { M, reg } = day(), p = reg(), C = cloud(), a = new LiveMedDetails(M, C, () => true, () => 10), b = new LiveMedDetails(M, C, () => true, () => 20);
  a.set("rex", p, { phone: "+1", address: "Old" }); b.set("nia", p, { phone: "+2" }); await b.round("nia"); await a.round("rex"); await b.round("nia");
  assert.deepEqual([a.of(p).phone, b.of(p).phone, b.of(p).address], ["+2", "+2", "Old"]); b.set("nia", p, { address: "" }); await b.round("nia"); await a.round("rex"); assert.equal(a.of(p).address, "");
});
test("a clock that stands behind never loses what was typed last", () => { const { M, reg } = day(), p = reg(), at = { n: 50 }, D = new LiveMedDetails(M, cloud(), () => true, () => at.n); D.set("rex", p, { phone: "+1" }); at.n = 3; D.set("rex", p, { phone: "+2" }); assert.equal(D.of(p).phone, "+2"); });
test("found by phone or number, however it was typed; the same number is only a question, a shared phone is none", () => {
  const { M, reg } = day(), a = reg(), b = reg(), D = new LiveMedDetails(M, cloud(), () => true, () => 5); D.set("rex", a, { phone: "+250720123456", own_no: "C-1024" }); D.set("rex", b, { phone: "+250720123456" });
  assert.deepEqual(D.find("0720 123 456"), [a, b]); assert.deepEqual(D.find("c1024"), [a]); assert.deepEqual(D.find("72"), []); assert.deepEqual(D.same(a), []); D.set("rex", b, { own_no: "C-1024" }); assert.deepEqual(D.same(a), [b]);
  assert.ok(M.joinPatients("rex", a, b, "one").ok); assert.deepEqual(D.same(a), []); assert.equal(D.of(a).own_no, "C-1024");
});

test("signs are read as whole steps; what cannot be is refused with its box", () => {
  const r = medSignsRead({ temp: "38,5", upper: "120", lower: "80", weight: "62.4", oxygen: "97", height: "" }, MED_SAMPLE_SIGNS); assert.deepEqual(r, { ok: true, s: { temp: 385, upper: 120, lower: 80, oxygen: 97, weight: 624 } });
  for (const [x, why, at] of [[{ temp: "385" }, "not_possible", "temp"], [{ temp: "38.55" }, "not_possible", "temp"], [{ upper: "120" }, "both", "lower"], [{ lower: "80" }, "both", "upper"], [{ upper: "80", lower: "120" }, "not_possible", "lower"], [{ pulse: "x" }, "not_possible", "pulse"]] as const) assert.deepEqual(medSignsRead(x, MED_SAMPLE_SIGNS), { ok: false, why, at });
  assert.deepEqual([medSignText("temp", 385, ","), medSignText("oxygen", 97), medSignText("pulse", 80)], ["38,5 °C", "97 %", "80"]);
});
test("one sign over time, and its small line", () => {
  const { M, reg } = day(), p = reg(); for (const temp of [385, 379, 368]) M.signs("nia", p, { temp }); M.signs("nia", p, { pulse: 80 });
  const l = medSignLine(M, p, "temp"); assert.deepEqual(l.map((x) => x.v), [385, 379, 368]); const q = medLinePoints(l.map((x) => x.v), 300, 100, 10); assert.deepEqual([q[0], q[2]], [{ x: 10, y: 10 }, { x: 290, y: 90 }]); assert.equal(medLinePoints([5, 6], 300, 100, 10, true)[0]!.x, 290); assert.deepEqual(medLinePoints([7], 300, 100, 10), [{ x: 150, y: 50 }]);
});
test("a note in parts reads as one note everywhere, and an empty one is none", () => {
  const { M, reg } = day(), p = reg(); assert.equal(medNoteParts(M, "ama", p, { said: " " }).ok, false); assert.equal(medNoteParts(M, "rex", p, { said: "x" }).ok, false); assert.ok(medNoteParts(M, "ama", p, { plan: "Rest", said: "Cough" }).ok);
  assert.equal(M.notes(p)[0]!.text, "Cough\nRest"); assert.deepEqual(M.of(p, "note")[0]!.d["parts"], { said: "Cough", plan: "Rest" });
});
test("a ready sentence is kept once, taken out again, and never names a person of this place", () => {
  const { M } = day(), r = medReadyAdd(M, "ama", "plan", "Drink a lot of  water", ["Omar Bah"]); assert.ok(r.ok); const again = medReadyAdd(M, "nia", "plan", "Drink a lot of water"); assert.ok(again.ok); assert.equal(again.id, r.id); assert.equal(medReady(M, "plan").length, 1); assert.equal(medReady(M, "said").length, 0);
  assert.deepEqual(medReadyAdd(M, "ama", "plan", "Call Omar tomorrow", ["Omar Bah"]), { ok: false, why: "name" }); assert.equal(medReadyAdd(M, "rex", "plan", "x").ok, false); assert.ok(medReadyOff(M, "nia", r.id).ok); assert.equal(medReady(M, "plan").length, 0); assert.equal(medReadyOff(M, "nia", r.id).ok, false);
});
test("an illness code only from the list that was handed in", () => { const { M, reg } = day(), p = reg(); assert.deepEqual(M.problem("ama", p, "Asthma", undefined, "Z-9"), { ok: false, why: "not_on_list" }); assert.ok(M.problem("ama", p, "Asthma", undefined, "S-1").ok); assert.equal(M.problems(p)[0]!.code, "S-1"); assert.ok(M.problem("ama", p, "Bad back").ok); assert.equal(M.problems(p)[1]!.code, null); });

test("a sick note has only its days; the last one is never before the first", () => {
  const { M, reg } = day(), p = reg(); M.problem("ama", p, "Asthma");
  for (const [a, b, why] of [["2026-13-01", "2026-12-02", "from"], ["2026-12-01", "2026-02-30", "until"], ["2026-12-05", "2026-12-01", "order"]] as const) assert.deepEqual(medSick(M, "ama", p, a, b), { ok: false, why }); assert.equal(medSick(M, "nia", p, "2026-12-01", "2026-12-02").ok, false);
  const r = medSick(M, "ama", p, "2026-12-01", "2026-12-03"); assert.ok(r.ok); assert.equal(JSON.stringify(medLetters(M, p)).includes("Asthma"), false); assert.ok(medLetterOff(M, "lea", r.id).ok); assert.equal(medLetters(M, p)[0]!.off, true); assert.equal(medLetterOff(M, "lea", r.id).ok, false);
});
test("a letter needs somebody to read it and words, and 'was here' only for somebody who came", () => {
  const { M, reg } = day(), p = reg(), r2 = M.register("rex", { ref: "w" }); assert.ok(r2.ok); assert.deepEqual([medLetter(M, "ama", p, "", "x"), medLetter(M, "ama", p, "Lake", " ")].map((x) => !x.ok && x.why), ["to", "text"]); assert.ok(medLetter(M, "ama", p, "Lake", "Please look at the knee").ok);
  const q = M.of(p, "arrived").length ? p : ""; if (!q) { assert.deepEqual(medWasHere(M, "rex", p), { ok: false, why: "never_here" }); M.arrive("rex", p); } const at = M.of(p, "arrived").at(-1)!.at; assert.ok(medWasHere(M, "rex", p).ok); assert.deepEqual([medLetters(M, p)[0]!.what, medLetters(M, p)[0]!.at], ["was_here", at]); assert.equal(medWasHere(M, "pia", p).ok, false);
});
test("a yes is written only after it was explained, and can be taken back", () => {
  const { M, reg } = day(), p = reg(), x = { what: "Small operation", who: "guardian" as const, paper: true, explained: true }; assert.deepEqual(medSaid(M, "ama", p, { ...x, yes: true, explained: false }), { ok: false, why: "explained" }); assert.ok(medSaid(M, "ama", p, { ...x, yes: true }).ok); assert.equal(medSaidNow(M, p)[0]!.yes, true);
  assert.ok(medSaid(M, "nia", p, { ...x, what: "small operation", yes: false, explained: false }).ok); const l = medSaidNow(M, p); assert.deepEqual([l.length, l[0]!.yes, l[0]!.by, M.of(p, "consent").length], [1, false, "nia", 2]);
});
