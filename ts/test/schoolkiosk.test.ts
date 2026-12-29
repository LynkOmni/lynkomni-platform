/** LynkKiosk at the gate and in the library: each case is worked out by hand. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveSchool } from "../src/schoollive.js";
import { LiveSchoolCare } from "../src/schoolcare.js";
import { LiveFamilies } from "../src/schoolfamilies.js";
import { LiveSchoolKiosk } from "../src/schoolkiosk.js";

const make = () => {
  const c = { day: "2026-09-08", t: 1_000_000 }, sent: unknown[] = []; let n = 40_000_000, k = 0;
  const s = new LiveSchool([["head", "head"], ["off", "office"], ["ta", "teacher"], ["lib", "teacher"], ["dri", "driver"]].map(([id, role]) => ({ id: id!, name: id!, role: role as "head" })), () => c.day, () => c.t);
  s.addTerm("head", "Term 1", "2026-09-07", "2026-12-18"); const cls = s.addClass("off", "P1", "ta", [{ subject: "Reading", teacher: "ta" }]).id!;
  const kid = (x: string): string => { const l = s.enrol("off", { name: x, adult: false, cls }).id!; s.addGuardian("off", l, `${x}-mum`, x, "Mother"); return l; }, ana = kid("Ana"), bo = kid("Bo");
  const care = new LiveSchoolCare(s), fam = new LiveFamilies(s, () => `CARD${++k}X9`), K = new LiveSchoolKiosk(care, fam, () => c.t, () => ++n, "salt", (t, p) => sent.push([t, p]));
  const card = (l: string): string => fam.issue("off", l, "2026-12-18").code!; return { c, s, cls, ana, bo, care, fam, K, sent, cards: { ana: card(ana), bo: card(bo) } };
};

test("a guardian's code brings the learner only when the office says yes, once and today", () => {
  const { K, ana, care, c, sent } = make(); assert.equal(K.pass("Bo-mum", ana, "aunt").why, "not_allowed"); assert.equal(K.pass("Ana-mum", ana, "aunt").why, "name");
  care.name("Ana-mum", ana, "aunt"); const code = K.pass("Ana-mum", ana, "aunt").code!; assert.match(code, /^\d{8}$/); assert.ok(!JSON.stringify(K).includes(code));
  assert.equal(K.collect(code).why, "closed"); assert.equal(K.open("ta", "gate").why, "not_allowed"); assert.ok(K.open("off", "gate").ok);
  const id = K.collect(`${code.slice(0, 4)} ${code.slice(4)}`).id!; assert.equal(K.state(id), "waiting"); assert.equal(K.collect(code).why, "code");          // used once
  assert.deepEqual(K.waiting("ta"), []); assert.deepEqual(K.waiting("off").map((a) => [a.kind, a.learner, a.person, a.may]), [["collect", ana, "aunt", true]]);
  assert.equal(K.answer("ta", id, true).why, "not_allowed"); assert.ok(K.answer("off", id, true).ok); assert.equal(K.state(id), "yes"); assert.deepEqual(care.gone.map((g) => [g.learner, g.to, g.by]), [[ana, "aunt", "off"]]);
  assert.equal(K.answer("off", id, false).why, "state"); assert.doesNotMatch(JSON.stringify(sent), /aunt|Ana|\d{8}/);
  const old = K.pass("Ana-mum", ana, "aunt").code!; c.day = "2026-09-09"; assert.equal(K.collect(old).why, "closed"); K.open("off", "gate"); assert.equal(K.collect(old).why, "code");
});

test("somebody kept away after the code was made hears nothing but Please wait, and the learner stays", () => {
  const { K, s, ana, care } = make(); K.open("off", "gate"); care.name("Ana-mum", ana, "dad"); const code = K.pass("Ana-mum", ana, "dad").code!; s.addGuardian("off", ana, "dad", "home2", "Father"); s.limit("head", ana, "dad", "no_contact", "Court order 12");
  const r = K.collect(code); assert.deepEqual(Object.keys(r).sort(), ["id", "ok"]); assert.equal(K.state(r.id!), "waiting"); assert.equal(K.waiting("off")[0]!.may, false);
  assert.equal(K.answer("off", r.id!, true).why, "may_not_collect"); assert.equal(care.gone.length, 0); assert.ok(K.answer("off", r.id!, false).ok); assert.equal(K.state(r.id!), "no");
});

test("five wrong codes make it wait a minute, and help still works", () => {
  const { K, c, cards } = make(); K.open("off", "gate"); assert.deepEqual([1, 2, 3, 4, 5].map(() => K.collect("11112222").why), ["code", "code", "code", "code", "wait"]);
  assert.equal(K.waits(), 60); assert.equal(K.late(cards.ana).why, "wait"); assert.ok(K.help().ok); assert.equal(K.help().id, K.help().id); c.t += 60_000; assert.equal(K.waits(), 0); assert.ok(K.late(cards.ana).ok);
});

test("a late learner is in the register only once the office has seen them", () => {
  const { K, s, cls, ana, bo, cards, c } = make(); K.open("off", "gate"); s.tick("ta", cls, c.day, ana, "absent"); const a = K.late(cards.ana).id!; assert.equal(K.late(cards.ana).id, a);
  assert.equal(s.session(cls, c.day)!.ticks[ana]!.at(-1)!.mark, "absent"); assert.ok(K.answer("off", a, true).ok); assert.deepEqual(s.session(cls, c.day)!.ticks[ana]!.map((x) => x.mark), ["absent", "late"]);
  s.tick("ta", cls, c.day, bo, "present"); assert.ok(K.answer("off", K.late(cards.bo).id!, true).ok); assert.equal(s.session(cls, c.day)!.ticks[bo]!.length, 1);          // the teacher had already seen them
});

test("the library: a card opens only its own books, five at most, and a late one keeps nobody from borrowing", () => {
  const { K, c, ana, bo, cards, care } = make(); assert.equal(K.reader(cards.ana).why, "closed"); assert.ok(K.open("lib", "library").ok); assert.equal(K.open("dri", "library").why, "not_allowed");
  for (const [i, t] of ["The river", "Stars", "Maps", "Seeds", "Songs", "Boats"].entries()) assert.ok(K.addBook("lib", `bk-${i + 1}`, t).ok); assert.equal(K.addBook("lib", "BK-1", "Twice").why, "already");
  const me = K.reader(cards.ana).id!; assert.equal(me, ana); assert.deepEqual(K.borrow(me, " bk-1 "), { ok: true, id: "BK-1", due: "2026-09-22" }); assert.ok(K.borrow(me, "BK-1").ok); assert.equal(care.loans.length, 1);
  assert.equal(K.borrow(bo, "BK-1").why, "already_out"); assert.equal(K.borrow(me, "BK-99").why, "no_book"); c.day = "2026-09-23"; K.open("lib", "library"); assert.deepEqual(K.has(me), [{ code: "BK-1", title: "The river", due: "2026-09-22", late: true }]);
  for (const i of [2, 3, 4, 5]) assert.ok(K.borrow(me, `BK-${i}`).ok); assert.equal(K.borrow(me, "BK-6").why, "most"); assert.deepEqual(K.has(bo), []);
  assert.deepEqual(K.back("bk-1"), { ok: true, id: "BK-1" }); assert.equal(K.back("BK-1").why, "not_out"); assert.ok(K.borrow(me, "BK-6").ok); assert.ok(K.borrow(bo, "BK-1").ok);
});
