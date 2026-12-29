/** Check-in (MED, section 121.12). Every expected figure is worked by hand beside it (TST-001). Samples, never medical advice. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveMed } from "../src/medcare.js";
import { LiveCheckIn } from "../src/medcheckin.js";
import { medEvent, medPrivate } from "../src/medreach.js";
const D = 1440, DAY0 = 20_000 * D, TEAM = [{ id: "kio", role: "kiosk" }, { id: "rex", role: "reception" }, { id: "nia", role: "nurse" }, { id: "ama", role: "doctor" }, { id: "leo", role: "laboratory" }];
const ok = (x) => { assert.ok(x.ok, JSON.stringify(x)); return x; };
const why = (x) => { assert.equal(x.ok, false, "it should have been refused"); return x.why; };
const desk = (rooms = 2) => { const c = { t: DAY0 + 480 }, names = new Map(), M = new LiveMed("k", TEAM, () => c.t), C = new LiveCheckIn(M, "kio", { section: "CLN", after: "A2K9P2", minutes: 12, rooms: () => rooms, midnight: (at) => Math.floor(at / D) * D }); const known = (n, b) => { const p = ok(M.register("rex", { ref: n })).p; names.set(p, `${n}/${b}`); return p; }; const match = (n, b) => [...names].filter(([, v]) => v === `${n}/${b}`).map(([p]) => p); return { c, M, C, known, match }; };
const EN = { lang: "en" };
test("a number, how many are before, and about how long", () => {
    const { c, C } = desk(), a = ok(C.withoutName(EN)).ticket;
    assert.deepEqual(a, { number: "CLN-A2K9P3", before: 0, wait: 0, again: false, visit_at: null });
    c.t++;
    ok(C.withoutName(EN));
    c.t++;
    ok(C.withoutName(EN));
    c.t++;
    assert.deepEqual([ok(C.withoutName(EN)).ticket].map((t) => [t.number, t.before, t.wait]), [["CLN-A2K9P6", 3, 18]]); // 3 people x 12 minutes / 2 rooms = 18
    const none = desk(0);
    ok(none.C.withoutName(EN));
    none.c.t++;
    assert.equal(ok(none.C.withoutName(EN)).ticket.wait, null, "no room open: no time is promised");
});
test("the screen answers the same for somebody known, unknown or known twice", () => {
    const { c, C, known, match, M } = desk(), alma = known("Alma", "1990-02-03");
    known("Jean", "1961");
    known("Jean", "1961");
    const keys = (n, b) => { c.t++; const r = ok(C.withName(match, n, b, "v", EN)); return Object.keys(r.ticket).join() + r.ticket.again; };
    const a = keys("Alma", "1990-02-03");
    assert.equal(keys("Nobody", "1990-02-03"), a);
    assert.equal(keys("Jean", "1961"), a);
    assert.deepEqual(C.arrivals().map((x) => x.known), [true, false, false]);
    assert.equal(C.arrivals()[0].p, alma);
    assert.equal(M.patients().length, 5); // 3 known before, 2 new: the unknown one and the one known twice, for the desk to settle
    assert.equal(why(C.withName(match, " ", "1961", "v", EN)), "name");
    for (const b of ["", "1990-02-31", "2999", "61"])
        assert.equal(why(C.withName(match, "Alma", b, "v", EN)), "born", b);
});
test("a code works on its own day only, and a few wrong ones send the person to the desk", () => {
    const { c, C, known } = desk(), p = known("Alma", "1990"), q = known("Omar", "1980");
    assert.equal(why(C.giveCode("nia", p, DAY0 + 600, "BAD")), "code");
    ok(C.giveCode("rex", p, DAY0 + 600, "K7P2M9"));
    assert.equal(why(C.giveCode("rex", q, DAY0 + 600, "K7P2M9")), "code");
    ok(C.giveCode("rex", q, DAY0 + D + 600, "M4T8W3"));
    assert.equal(why(C.withCode("M4T8W3", EN)), "code", "tomorrow's");
    const t = ok(C.withCode(" k7p2m9 ", { ...EN, needs: ["wheelchair", "nonsense"] })).ticket;
    assert.equal(t.visit_at, DAY0 + 600);
    assert.deepEqual(C.arrivals()[0].needs, ["wheelchair"]);
    const again = ok(C.withCode("K7P2M9", EN)).ticket;
    assert.deepEqual([again.number, again.again], [t.number, true], "the same number, never two");
    for (let i = 1; i <= 4; i++)
        assert.equal(why(C.codeOk("AAAAAA")), "code");
    assert.equal(why(C.codeOk("AAAAAA")), "desk");
    assert.equal(why(C.withCode("K7P2M9", EN)), "desk", "five wrong: even a right one waits");
    C.clear();
    ok(C.codeOk("K7P2M9"));
    c.t += D;
    assert.equal(why(C.codeOk("K7P2M9")), "code", "the day after");
});
test("help is one touch, comes before everybody, and stays open until a person has gone", () => {
    const { c, M, C } = desk(), a = ok(C.withoutName(EN)).ticket;
    c.t++;
    const s = ok(C.withoutName({ ...EN, sign: true })).ticket;
    c.t++;
    const h = ok(C.help("fr")).ticket;
    assert.equal(h.before, 0);
    assert.equal(C.ticket(s.number, false).before, 1);
    assert.equal(C.ticket(a.number, false).before, 2);
    assert.deepEqual(C.calls().map((x) => x.number), [h.number, s.number]);
    assert.equal(C.calls()[0].lang, "fr");
    assert.equal(M.line().every((l) => l.colour === "green"), true, "the screen never gives a colour");
    assert.equal(why(C.answer("leo", h.number)), "role");
    assert.equal(why(C.answer("kio", h.number)), "role");
    ok(C.answer("nia", h.number));
    assert.deepEqual(C.calls().map((x) => x.st.state), ["going", "open"], "taken, not finished");
    assert.equal(why(C.answer("nia", h.number, "done")), "note_missing");
    assert.equal(why(C.answer("rex", h.number, "done", { text: "x" })), "not_yours");
    ok(C.answer("nia", h.number, "done", { text: "Brought to room 2" }));
    assert.equal(why(C.answer("rex", h.number)), "unknown");
    assert.deepEqual(C.calls().map((x) => x.number), [s.number]);
    ok(M.signs("nia", M.line().find((l) => C.arrivals().find((x) => x.number === h.number).p === l.p).p, { pulse: 140 }, "red"));
    assert.equal(C.ticket(h.number, false).before, 1); // the unanswered sign, then the red one
});
test("somebody seen leaves the line, and tomorrow starts empty", () => { const { c, M, C } = desk(), a = ok(C.withoutName(EN)).ticket, p = C.arrivals()[0].p; c.t++; const b = ok(C.withoutName(EN)).ticket; assert.equal(b.before, 1); ok(M.seen("ama", p)); assert.equal(C.ticket(a.number, false), null); assert.equal(C.ticket(b.number, false).before, 0); c.t += D; assert.equal(C.arrivals().length, 0); assert.equal(ok(C.withoutName(EN)).ticket.number, "CLN-A2K9P5", "numbers are never used twice"); });
test("the kiosk may do nothing else, and what leaves it names nobody", () => {
    const { M, C, known, match } = desk(), p = known("Alma", "1990");
    ok(C.withName(match, "Alma", "1990", "v", EN));
    assert.deepEqual(ok(M.view("kio", p)).parts, {}, "it sees nothing of the record");
    assert.equal(why(M.signs("kio", p, { pulse: 1 })), "role");
    assert.equal(why(M.allergy("kio", p, "x")), "role");
    for (const o of M.log.all()) {
        const e = medEvent(o, () => "T1");
        assert.deepEqual(medPrivate(e), []);
        assert.equal(JSON.stringify(e).includes("Alma"), false);
    }
});
test("midnight never drops somebody who waits", () => { const { c, C } = desk(); c.t = DAY0 + 1430; ok(C.withoutName(EN)); c.t = DAY0 + 1450; assert.equal(C.arrivals().length, 1); c.t = DAY0 + 1430 + 720; assert.equal(C.arrivals().length, 0); });
test("a likely match is a question for the desk: the same person joins two records, another person is never asked about again", () => {
    const { c, C, known, M } = desk(), alma = known("Alma", "1990-02-03"), n = ok(C.withName(() => [], "Alma", "1990", "v2", EN)).ticket, p = C.arrivals()[0].p;
    c.t++;
    assert.deepEqual(C.maybe(p), []);
    M.put("machine", p, "maybe_same", { with: [alma] });
    assert.deepEqual(C.maybe(p), [alma]);
    assert.equal(why(C.same("nia", p, alma)), "role");
    assert.equal(why(C.same("rex", p, "k-P99")), "unknown");
    assert.equal(why(C.other("nia", p, alma)), "role");
    ok(M.allergy("nia", alma, "penicillin"));
    ok(C.same("rex", p, alma));
    assert.deepEqual([C.arrivals()[0].p, C.arrivals()[0].number, M.allergies(p)], [alma, n.number, ["penicillin"]], "the same number, the record that was here first");
    assert.deepEqual(C.maybe(alma), []);
    c.t++;
    ok(C.withName(() => [], "Alma", "1990", "v3", EN));
    const q = C.arrivals().find((x) => x.p !== alma).p;
    M.put("machine", q, "maybe_same", { with: [alma] });
    ok(C.other("rex", q, alma));
    assert.deepEqual(C.maybe(q), []);
    assert.equal(why(C.same("rex", q, alma)), "unknown");
});
test("whoever came before midnight still waits after it, and a call for help goes on", () => {
    const { c, C } = desk();
    c.t = DAY0 + D - 10;
    const a = ok(C.withoutName(EN)).ticket, h = ok(C.help("fr")).ticket;
    c.t += 20; // 23:50, then 00:10
    assert.deepEqual(C.arrivals().map((x) => x.number).sort(), [a.number, h.number].sort());
    assert.equal(C.calls().length, 1);
    assert.equal(C.ticket(a.number, false).before, 1);
    c.t = DAY0 + D - 10 + 719;
    assert.equal(C.arrivals().length, 2);
    c.t++;
    assert.equal(C.arrivals().length, 0, "twelve hours after it came");
});
