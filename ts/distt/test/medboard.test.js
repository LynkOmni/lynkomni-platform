/** The waiting room screen (MED, section 121.12). Every expected figure is worked by hand beside it (TST-001). Samples, never medical advice. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBoard, medBoardOld, medVoices } from "../src/medboard.js";
import { LiveMed } from "../src/medcare.js";
import { LiveCheckIn } from "../src/medcheckin.js";
import { medEvent, medPrivate } from "../src/medreach.js";
const D = 1440, DAY0 = 20_000 * D, TEAM = [{ id: "kio", role: "kiosk" }, { id: "rex", role: "reception" }, { id: "nia", role: "nurse" }, { id: "ama", role: "doctor" }, { id: "leo", role: "laboratory" }], EN = { lang: "en" };
const ok = (x) => { assert.ok(x.ok, JSON.stringify(x)); return x; };
const why = (x) => { assert.equal(x.ok, false, "it should have been refused"); return x.why; };
/** Numbers run CLN-A2K9P3, P4, P5 ... (P2 was the last one before). Two rooms, 12 minutes a person. */
const room = (people = 0) => {
    const c = { t: DAY0 + 480 }, M = new LiveMed("b", TEAM, () => c.t), box = {}, C = new LiveCheckIn(M, "kio", { section: "CLN", after: "A2K9P2", minutes: 12, rooms: () => box.B.openRooms(), midnight: (at) => Math.floor(at / D) * D }), B = new LiveBoard(M, C, { rooms: ["1", "2", "3"], minutes: 12 });
    box.B = B;
    ok(B.setRoom("ama", "1", "open"));
    ok(B.setRoom("nia", "2", "open"));
    for (let i = 0; i < people; i++) {
        ok(C.withoutName(EN));
        c.t++;
    }
    const call = (by, r) => ok(B.next(by, r)).called.number;
    const p = (n) => C.arrivals().find((a) => a.number === n).p;
    return { c, M, C, B, call, p };
};
const N = (x) => `CLN-A2K9P${x}`;
test("the next number goes to the room that asked, and the screen counts who still waits", () => {
    const { B, call } = room(5);
    assert.deepEqual([B.board().waiting, B.board().wait], [5, 30]); // 5 x 12 / 2 rooms = 30
    assert.equal(call("ama", "1"), N("3"));
    assert.equal(call("nia", "2"), N("4"));
    assert.deepEqual(B.board().calls.map((x) => [x.number, x.room, x.calls]), [[N("4"), "2", 1], [N("3"), "1", 1]], "the newest first, also within one minute");
    assert.deepEqual([B.board().waiting, B.board().wait], [3, 18]); // 3 x 12 / 2
    assert.equal(why(B.next("ama", "1")), "somebody_here");
    assert.equal(why(B.next("ama", "3")), "room_closed");
    assert.equal(why(B.next("rex", "1")), "role");
    assert.equal(why(B.setRoom("ama", "9", "open")), "unknown");
    ok(B.came("ama", "1"));
    assert.deepEqual(B.board().calls.map((x) => x.number), [N("4")], "in the room: no longer called");
});
test("three calls, then the number is looked for and never dropped; put back, it comes after the next three", () => {
    const { c, B, C, call } = room(6);
    call("ama", "1");
    assert.equal(why(B.missed("ama", "1")), "call_again");
    ok(B.again("ama", "1"));
    ok(B.again("ama", "1"));
    assert.equal(B.board().calls[0].calls, 3);
    assert.equal(why(B.again("ama", "1")), "enough");
    ok(B.missed("ama", "1"));
    assert.deepEqual(B.lookFor().map((x) => x.number), [N("3")]);
    assert.equal(B.board().calls.length, 0);
    assert.equal(C.arrivals().length, 6, "still a person who waits");
    assert.equal(why(B.back("leo", N("3"))), "role");
    c.t++;
    ok(B.back("rex", N("3")));
    assert.equal(B.lookFor().length, 0);
    const got = [];
    for (let i = 0; i < 5; i++) {
        c.t++;
        got.push(call("ama", "1"));
        ok(B.came("ama", "1"));
        ok(B.later("ama", "1"));
    }
    assert.deepEqual(got, [N("4"), N("5"), N("6"), N("3"), N("7")]);
    assert.equal(why(B.back("rex", N("3x"))), "unknown");
});
test("put back when fewer than three wait: called as soon as nobody else is left", () => { const { B, call } = room(2); call("ama", "1"); ok(B.again("ama", "1")); ok(B.again("ama", "1")); ok(B.missed("ama", "1")); ok(B.back("rex", N("3"))); assert.equal(call("ama", "1"), N("4")); assert.equal(call("nia", "2"), N("3")); assert.equal(why(B.next("nia", "2")), "somebody_here"); });
test("a screen never calls somebody in danger: staff go, and no room calls anybody before that", () => {
    const { M, B, C, call, p } = room(3);
    ok(M.signs("nia", p(N("5")), { pulse: 140 }, "red"));
    assert.deepEqual(B.next("ama", "1"), { ok: false, why: "go_to", number: N("5") });
    assert.deepEqual(B.next("nia", "2"), { ok: false, why: "go_to", number: N("5") });
    assert.equal(B.board().calls.length, 0);
    ok(B.bring("nia", "2", N("5")));
    assert.equal(B.board().calls.length, 0, "fetched, not called on the wall");
    assert.equal(call("ama", "1"), N("3"));
    ok(B.came("nia", "2"));
    const h = ok(C.help("fr")).ticket.number;
    ok(M.seen("ama", p(N("3"))));
    assert.deepEqual(B.next("ama", "1"), { ok: false, why: "go_to", number: h });
    ok(C.answer("rex", h, "going"));
    assert.equal(call("ama", "1"), N("4"), "somebody is with them: the others go on");
    assert.equal(B.waiting().length, 0);
    ok(C.answer("rex", h, "done", { text: "Sat down, water" }));
    assert.deepEqual(B.waiting().map((x) => x.number), [h], "helped, and still to be seen");
});
test("help that was promised and then forgotten comes first again", () => { const { c, B, C } = room(1), h = ok(C.help("en")).ticket.number; ok(C.answer("rex", h, "going")); assert.equal(B.waiting()[0].number, N("3")); c.t += 20; /* 10 quiet minutes, twice */ /* 10 quiet minutes, twice */ assert.deepEqual(B.next("ama", "1"), { ok: false, why: "go_to", number: h }); });
test("away for a test and back: before the others, and the room was free meanwhile", () => { const { B, call } = room(3); call("ama", "1"); assert.equal(why(B.later("ama", "1")), "nobody"); ok(B.came("ama", "1")); ok(B.later("ama", "1")); assert.deepEqual(B.away().map((x) => x.number), [N("3")]); assert.equal(call("ama", "1"), N("4")); ok(B.back("nia", N("3"))); assert.equal(call("nia", "2"), N("3")); });
test("a room says it is back soon, or leaves the wall; not while somebody is in it", () => { const { B, call } = room(2); call("ama", "1"); assert.equal(why(B.setRoom("ama", "1", "soon")), "somebody_here"); ok(B.setRoom("nia", "2", "soon")); assert.deepEqual(B.board().rooms, [{ room: "1", state: "open" }, { room: "2", state: "soon" }]); assert.equal(why(B.next("nia", "2")), "room_closed"); assert.equal(B.board().wait, 12); /* 1 x 12 / 1 room */ /* 1 x 12 / 1 room */ ok(B.setRoom("nia", "2", "closed")); assert.equal(B.board().rooms.length, 1); const e = room(2); ok(e.B.setRoom("ama", "1", "closed")); ok(e.B.setRoom("nia", "2", "closed")); assert.equal(e.B.board().wait, null, "no room open: no time is promised"); });
test("seen by the doctor: the person leaves the wall, the room is free, and tomorrow starts empty", () => { const { c, M, B, call, p } = room(2); const n = call("ama", "1"); ok(B.came("ama", "1")); ok(M.seen("ama", p(n))); assert.equal(B.rooms()[0].now, null); call("ama", "1"); c.t += D; assert.equal(B.board().calls.length, 0); assert.equal(B.board().waiting, 0); });
test("the screen says nothing private, a desk number joins the same line, and old news is called old", () => {
    const { M, B, C, call } = room(1);
    const a = ok(M.register("rex", { ref: "vault-Alma" })).p;
    const d = ok(C.atDesk("rex", a, { lang: "sw", needs: ["sign_language"] })).ticket;
    assert.equal(d.number, N("4"));
    assert.equal(why(C.atDesk("leo", a, EN)), "role");
    assert.equal(ok(C.atDesk("nia", a, EN)).ticket.number, d.number, "never two numbers");
    call("ama", "1");
    call("nia", "2");
    assert.deepEqual(B.rooms()[1].now.needs, ["sign_language"], "staff know it, the wall does not");
    assert.deepEqual(Object.keys(B.board()).sort(), ["calls", "rooms", "wait", "waiting"]);
    for (const x of B.board().calls)
        assert.deepEqual(Object.keys(x).sort(), ["at", "calls", "lang", "number", "room"]);
    for (const o of M.log.all()) {
        const e = medEvent(o, () => "T1");
        assert.deepEqual(medPrivate(e), []);
        assert.equal(JSON.stringify(e).includes("Alma"), false);
    }
    assert.equal(medBoardOld(1000, 1090), false);
    assert.equal(medBoardOld(1000, 1091), true);
    assert.deepEqual(medVoices(["en", "fr"], "sw"), ["en", "sw"]);
    assert.deepEqual(medVoices(["en", "fr"], "en"), ["en", "fr"]);
    assert.deepEqual(medVoices(["en"], "en"), ["en"]);
});
