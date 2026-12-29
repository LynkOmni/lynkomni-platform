/** An SOS from any device and official warnings (section 7B): every expected figure is worked by hand beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveSentry } from "../src/sentrylive.js";
import { LiveHazards, LiveSos, soMeant, soWays } from "../src/sentryin.js";
const T = 1_800_000_000;
function make() {
    const c = { t: T }, told = [];
    const s = new LiveSentry([{ id: "omar", role: "owner" }, { id: "mia", role: "manager" }, { id: "paul", role: "driver" }, { id: "rose", role: "driver" }], () => c.t, (to) => told.push(to));
    s.chain = ["mia", "omar"];
    return { c, s, told, o: new LiveSos(s) };
}
test("a knock never calls anyone; a hold or three quick presses do", () => {
    assert.equal(soMeant([{ at_ms: 0, held_ms: 2999 }]), false);
    assert.equal(soMeant([{ at_ms: 0, held_ms: 3000 }]), true);
    assert.equal(soMeant([{ at_ms: 0, held_ms: 90 }, { at_ms: 900, held_ms: 90 }, { at_ms: 2000, held_ms: 90 }]), true); // three inside 2 000 ms
    assert.equal(soMeant([{ at_ms: 0, held_ms: 90 }, { at_ms: 900, held_ms: 90 }, { at_ms: 2001, held_ms: 90 }]), false);
    assert.equal(soMeant([{ at_ms: 0, held_ms: 9 }, { at_ms: 5000, held_ms: 9 }, { at_ms: 5500, held_ms: 9 }, { at_ms: 6000, held_ms: 9 }]), true); // the last three
    assert.deepEqual(soWays({ satellite: true, text: true, internet: false }), ["text", "satellite"]);
    assert.deepEqual(soWays({}), []);
});
test("the same press by two ways is one SOS that tells everyone at once; a second press later joins the incident", () => {
    const { c, s, told, o } = make();
    const a = o.press({ source: "phone", from: "paul", t: T - 5, way: "internet" });
    assert.ok(a.ok);
    assert.deepEqual(told, ["mia", "omar"]);
    c.t = T + 40;
    assert.equal(o.press({ source: "phone", from: "paul", t: T - 5, way: "text" }).id, a.id);
    assert.equal(o.calls.length, 1);
    assert.deepEqual(o.calls[0].ways, ["internet", "text"]);
    assert.equal(s.incidents.length, 1);
    assert.equal(told.length, 2);
    assert.deepEqual(o.seen("paul"), { told: 2, has: false });
    s.hasIt(o.calls[0].incident, "mia");
    assert.deepEqual(o.seen("paul"), { told: 2, has: true });
    c.t = T + 300;
    o.press({ source: "phone", from: "paul", t: T + 300, way: "internet" });
    assert.equal(o.calls.length, 2);
    assert.equal(s.incidents.length, 1);
    assert.equal(told.length, 4);
});
test("an SOS made with no network is raised when it arrives, with the time it was pressed", () => {
    const { s, o } = make();
    o.press({ source: "phone", from: "paul", t: T - 7200, way: "nearby" }); // two hours ago
    assert.equal(o.calls[0].late_s, 7200);
    assert.equal(o.calls[0].pressed, T - 7200);
    assert.equal(s.incidents[0].kind, "sos");
    assert.equal(s.incidents[0].opened, T);
    o.press({ source: "phone", from: "rose", t: T + 9999, way: "internet" }); // a clock that runs ahead
    assert.equal(o.calls[1].pressed, T);
    assert.equal(o.calls[1].late_s, 0);
    assert.equal(o.press({ source: "phone", from: "nobody", t: T, way: "internet" }).why, "no_person");
});
test("a button answers for the one adult it was given to, who agreed", () => {
    const { o } = make();
    assert.equal(o.press({ source: "button", from: "BTN 7", t: T, way: "internet" }).why, "no_person");
    assert.equal(o.give("BTN 7", "paul", "paul", true, true).why, "not_allowed");
    assert.equal(o.give("BTN 7", "paul", "mia", false, true).why, "adult_only");
    assert.equal(o.give("BTN 7", "paul", "mia", true, false).why, "not_agreed");
    assert.ok(o.give("BTN 7", "paul", "mia", true, true).ok);
    assert.ok(o.press({ source: "button", from: "BTN 7", t: T, way: "internet" }).ok);
    assert.equal(o.calls[0].about, "paul");
    o.give("BTN 7", "rose", "mia", true, true);
    o.press({ source: "button", from: "BTN 7", t: T, way: "internet" });
    assert.equal(o.calls[1].about, "rose");
    assert.ok(o.press({ source: "someone_else", from: "rose", about: "omar", t: T, way: "internet" }).ok);
    assert.deepEqual([o.calls[2].about, o.calls[2].by], ["omar", "rose"]);
});
test("a text says SOS in any case; a person's own quiet word is kept only as a digest", () => {
    const { o } = make();
    for (const x of ["SOS", " sos ", "S.O.S", "ＳＯＳ", "Sos!!"])
        assert.equal(o.textAsks("paul", x), "sos", x);
    assert.equal(o.textAsks("paul", "sosa"), null);
    assert.equal(o.textAsks("paul", ""), null);
    assert.equal(o.quietWord("paul", "sos").why, "word");
    assert.equal(o.quietWord("paul", "abc").why, "word");
    assert.ok(o.quietWord("paul", "Buy Milk").ok);
    assert.equal(o.textAsks("paul", "buy  milk."), "quiet");
    assert.equal(o.textAsks("rose", "buy milk"), null);
    assert.ok(!JSON.stringify([...o.words]).includes("milk"));
});
test("a quiet SOS shows nothing on its own device, and quiet wins over loud", () => {
    const { s, o } = make();
    o.press({ source: "phone", from: "paul", t: T, way: "internet" });
    assert.notEqual(o.seen("paul"), null);
    o.press({ source: "phone", from: "paul", t: T, way: "text", quiet: true });
    assert.equal(o.seen("paul"), null);
    assert.equal(o.about(s.incidents[0].id).quiet, true);
});
test("I am safe needs the own PIN; the duress PIN gets the same answer and everyone is told again", () => {
    const { c, s, told, o } = make();
    o.press({ source: "phone", from: "paul", t: T, way: "internet" });
    const i = s.incidents[0];
    s.hasIt(i.id, "mia");
    assert.equal(o.safe("paul", "wrong").why, "pin");
    assert.equal(i.person_safe, false);
    c.t = T + 3000;
    const forced = o.safe("paul", "duress");
    assert.equal(i.person_safe, false);
    assert.equal(i.has, null);
    assert.equal(told.length, 4);
    assert.equal(s.incidents.length, 1);
    assert.equal(o.about(i.id).forced, true);
    assert.deepEqual(o.safe("paul", "own"), forced, "both answers look the same");
    assert.equal(i.person_safe, false, "a later own PIN may be forced too: a person decides");
    const m = make();
    m.o.press({ source: "phone", from: "paul", t: T, way: "internet" });
    assert.deepEqual(m.o.safe("paul", "own"), { ok: true });
    assert.equal(m.s.incidents[0].person_safe, true);
    assert.equal(m.o.safe("rose", "own").why, "no_incident");
});
test("official warnings: the worst first, their source named, inside and near worked out, never called safe", () => {
    const c = { t: T }, h = new LiveHazards(() => c.t), w = (id, x = {}) => ({ id, event: "flood", severity: "severe", title: "Flood warning", advice: "Move to higher ground.", source: "Met Office of the country", made: T - 600, from: T - 60, until: T + 3600, area: [{ shape: "circle", lat: 0, lon: 0, radius_m: 1000 }], ...x });
    assert.equal(h.stale(), true);
    const r = h.take([w("a"), w("b", { severity: "extreme", from: T + 600 }), w("c", { source: " " }), w("d", { until: T - 60 }), w("e", { area: [] }), w("f", { severity: "minor" })]);
    assert.deepEqual(r, { ok: 3, refused: [{ id: "c", why: "source" }, { id: "d", why: "time" }, { id: "e", why: "area" }] });
    assert.equal(h.stale(), false);
    assert.deepEqual(h.live().map((x) => x.id), ["b", "a", "f"]);
    // 1 000 micro-degrees are about 111 m: 5 000 is 556 m (inside 1 000 m), 20 000 is 2 224 m (near: within 1 000 + 5 000 m), 90 000 is 10 007 m (neither)
    const at = (n) => [n, 0], hits = h.touch([{ what: "Depot 1", place: at(5000) }, { what: "Van 7", place: at(20_000) }, { what: "Depot 2", place: at(90_000) }]);
    assert.deepEqual(hits.filter((x) => x.warning === "a"), [{ warning: "a", what: "Depot 1", how: "inside" }, { warning: "a", what: "Van 7", how: "near" }]);
    assert.ok(!JSON.stringify(h).includes("90000"));
    assert.deepEqual(h.tell(), [{ warning: "a", what: "Depot 1", how: "inside" }], "b has not begun and f is minor");
    c.t = T + 600;
    assert.equal(h.tell().length, 2);
    assert.equal(h.take([w("a", { made: T - 700, title: "Old" })]).ok, 0);
    assert.equal(h.take([w("a", { made: T, title: "Newer" })]).ok, 1);
    assert.equal(h.end("a", "Somebody else"), false);
    assert.equal(h.end("a", "Met Office of the country"), true);
    c.t = T + 3600;
    assert.deepEqual(h.live(), []);
    c.t = T + 600 + 21_600;
    assert.equal(h.stale(), false);
    c.t++;
    assert.equal(h.stale(), true);
});
