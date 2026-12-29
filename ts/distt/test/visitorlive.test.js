import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LiveVisits, vpAct, vpDoor, vpInput, vpKioskHtml, vpManageHtml, vpOnList, vpPaperMark, vpPlainName, vpProblems, vpState, vpStep } from "../src/visitorlive.js";
const C = JSON.parse(readFileSync(new URL("../../../contract/vectors/visitors.v1.json", import.meta.url), "utf8"));
test("the same answers as the Python reference", () => {
    for (const [d, want] of C.problems)
        assert.deepEqual(vpProblems(d, C.today), want, JSON.stringify(d));
    for (const [n, plain, hit] of C.names)
        assert.deepEqual([vpPlainName(n), vpOnList(n, C.rows, C.today)?.name ?? null], [plain, hit], n);
    for (const [v, day, m, st, dr] of C.doors)
        assert.deepEqual([vpState(v, day), vpDoor(v, day, m)], [st, dr]);
    for (const [v, p, d, l, want] of C.steps)
        assert.equal(vpStep(v, p, d, l), want);
    assert.equal(vpPaperMark(C.paper[0], C.paper[1]), C.paper[2]);
});
const T = Date.UTC(2027, 0, 10, 10), BOSS = { id: "grace", boss: true }, STAFF = { id: "musa", boss: false }, PEOPLE = [{ id: "h", name: "Eric" }], L = { t: (k, v = {}) => `${k} ${Object.values(v).join(" ")}`, icon: () => "", day: (d) => d, time: String, boss: true };
function make() {
    const said = [], ins = [], at = { now: T };
    let n = 0, c = 0;
    return { said, ins, at, s: new LiveVisits({ now: () => at.now, tz: () => "UTC", id: () => `i${++n}`, digits: () => String(100000 + ++c), people: () => PEOPLE, signIn: (v, d, w) => { ins.push([d, w]); return `x${ins.length}`; }, emit: (t, p) => { said.push([t, p]); } }) };
}
const D = { host: "h", from: "2027-01-10", until: "2027-01-10", start: 540, end: 1020, paper: true };
const type = (s, code) => { for (const d of code)
    vpAct(`vp:d:${d}`, s, STAFF); };
test("from the invitation to welcome, with the paper signed", () => {
    const { s, said, ins } = make();
    assert.ok(s.setPaper("House rules", "No photos."));
    assert.deepEqual(s.invite({ ...D, names: ["Ama Mensah", " ", "Kofi"] }, STAFF), []);
    const [a, b] = s.visits;
    assert.equal(s.visits.length, 2);
    type(s, a.code);
    assert.equal(s.kiosk.say, "ask", "not approved yet");
    vpAct(`vp:yes:${a.id}`, s, STAFF);
    assert.equal(vpState(a, "2027-01-10"), "waiting", "staff cannot");
    vpAct(`vp:yes:${a.id}`, s, BOSS);
    vpAct(`vp:no:${b.id}`, s, BOSS);
    assert.equal(vpState(b, "2027-01-10"), "refused");
    type(s, a.code);
    assert.equal(s.kiosk.step, "paper");
    vpAct("vp:signed", s, STAFF);
    assert.equal(s.kiosk.step, "paper", "nothing signed yet");
    vpAct("vp:agree", s, STAFF);
    vpInput("vp:sign", "Ama Mensah", s);
    vpAct("vp:signed", s, STAFF);
    assert.equal(s.kiosk.step, "doc");
    vpAct("vp:doc:official", s, STAFF);
    assert.deepEqual([ins, s.kiosk.step, s.kiosk.waits], [[["official", false]], "done", false]);
    assert.match(vpKioskHtml(s, PEOPLE, L), /vp_k_done Eric/);
    assert.doesNotMatch(JSON.stringify(said), /Mensah|10000/);
    s.left("x1");
    assert.equal(vpState(a, "2027-01-10"), "expected");
});
test("a name to check waits, and the screen never says why", () => {
    const { s, ins } = make();
    s.invite({ ...D, names: ["Ama Mensah"], paper: false }, BOSS);
    assert.equal(s.checkName("Mensah AMA", ""), false);
    assert.ok(s.checkName("Mensah AMA", "Kept a badge"));
    type(s, s.visits[0].code);
    vpAct("vp:doc:official", s, STAFF);
    assert.deepEqual(ins, [["official", true]]);
    const h = vpKioskHtml(s, PEOPLE, L);
    assert.match(h, /vp_k_hold/);
    assert.doesNotMatch(h, /badge|vp_list/);
    assert.doesNotMatch(vpManageHtml(s, PEOPLE, { ...L, boss: false }), /badge|vp_list/);
});
test("five wrong codes pause the kiosk for a minute", () => {
    const { s, at } = make();
    s.invite({ ...D, names: ["Ama"], paper: false }, BOSS);
    for (let i = 0; i < 5; i++)
        type(s, "999999");
    assert.equal(s.kiosk.say, "pause");
    type(s, s.visits[0].code);
    assert.equal(s.kiosk.say, "pause");
    at.now += 60_000;
    type(s, s.visits[0].code);
    assert.equal(s.kiosk.say, "ok");
});
test("the screens hold no markup that was typed, and the code shows once", () => {
    const { s } = make();
    s.invite({ ...D, names: ["<img src=x>"], paper: false }, BOSS);
    let h = vpManageHtml(s, PEOPLE, L);
    assert.doesNotMatch(h, /<img/);
    assert.match(h, /100001/);
    s.invite({ ...D, names: ["B"], paper: false }, BOSS);
    h = vpManageHtml(s, PEOPLE, L);
    assert.doesNotMatch(h, /100001/);
    vpAct("vp:save", s, BOSS);
    assert.deepEqual(s.note, ["names", "host", "days"]);
});
