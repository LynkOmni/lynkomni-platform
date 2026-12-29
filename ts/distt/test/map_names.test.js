/** LynkMap's names (MAP; owner, 24 December 2026: "LynkMap should automatically adapt to changing names of countries, town, neighbourhood,
 *  street, road ... so it is updated always and not give wrong data"). Real renamings where the day is known; streets and people are invented. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveNames } from "../src/mapnames.js";
const T0 = Date.UTC(2026, 0, 10, 12) / 1000, D = 86_400, key = (s) => { let h = 2166136261; for (const c of s)
    h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0; return h.toString(36); };
function world() {
    let t = T0;
    const N = new LiveNames(() => t, key), p = (id, kind, local, names) => { assert.ok(N.add({ id, kind, local, names }).ok); };
    p("NR", "country", "en", [{ lang: "en", text: "Nauru" }, { lang: "fr", text: "Nauru" }]);
    p("CD", "country", "fr", [{ lang: "en", text: "Zaire", from: "1971", to: "1997" }, { lang: "en", text: "DR Congo", from: "1997" }, { lang: "fr", text: "RD Congo", from: "1997" }]);
    p("el", "town", "en", [{ lang: "en", text: "East London" }, { lang: "xh", text: "eMonti" }]);
    p("huye", "town", "rw", [{ lang: "rw", text: "Butare", to: "2006" }, { lang: "rw", text: "Huye", from: "2006" }]);
    p("s1", "street", "en", [{ lang: "en", text: "Station Road" }]);
    p("s2", "street", "en", [{ lang: "en", text: "Hill Road" }]);
    p("s3", "street", "en", [{ lang: "en", text: "Lake Road" }]);
    p("shop", "place", "en", [{ lang: "en", text: "Grace Foods" }]);
    return { N, at: (d) => { t = T0 + d * D; } };
}
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r; }, why = (r) => (r.ok ? "ok" : r.why);
test("a country: only an official source, two checkers, and on its day", () => {
    const { N, at } = world(), say = { id: "NR", lang: "en", text: "Naoero", day: "2026-06-26" };
    assert.deepEqual([why(N.propose({ ...say, source: "person", by: "ana" })), why(N.propose({ ...say, source: "open_map", by: "map" })), why(N.propose({ ...say, source: "official", by: "un" }))], ["source", "source", "proof"]);
    const { n } = ok(N.propose({ ...say, source: "official", proof: "UN name list", by: "un" }));
    assert.equal(why(N.decide(n, true, "un")), "own_change");
    assert.equal(ok(N.decide(n, true, "mary")).state, "checking");
    assert.equal(why(N.decide(n, true, "mary")), "asked_twice");
    assert.equal(ok(N.decide(n, true, "jo")).state, "waiting");
    assert.equal(N.name("NR").text, "Nauru", "not before its day");
    at(166);
    N.tick();
    assert.equal(N.name("NR").text, "Nauru", "25 June");
    at(167);
    assert.equal(N.tick(), 1);
    assert.deepEqual([N.name("NR").text, N.name("NR").was, N.name("NR", { day: "2026-05-01" }).text, N.name("NR", { lang: "fr" }).text], ["Naoero", "Nauru", "Nauru", "Nauru"], "26 June; French waits for its own source");
    at(167 + 366);
    assert.equal(N.name("NR").was, null, "after a year the old name is no longer said each time");
    assert.equal(N.find("Nauru")[0].id, "NR", "but it still finds it");
});
test("old names find the place and say what it is called now, misspelt too", () => {
    const { N } = world();
    assert.deepEqual(N.find("Zaire")[0], { id: "CD", now: "DR Congo", by: "Zaire", old: true, until: "1997", score: 100 });
    assert.deepEqual([N.find("butarre")[0].now, N.find("huye")[0].old, N.find("emonti")[0].now], ["Huye", false, "East London"]);
    assert.deepEqual(N.find("x"), []);
    assert.deepEqual(N.find("nowhere"), []);
    assert.equal(N.name("CD", { lang: "fr-CM" }).text, "RD Congo");
    assert.equal(N.name("huye", { lang: "en" }).text, "Huye", "no English name: the local one");
});
test("a street from the open map waits three days, so a joke never shows", () => {
    const { N, at } = world(), a = ok(N.propose({ id: "s1", lang: "en", text: "Unity Avenue", source: "open_map", by: "map" })), b = ok(N.propose({ id: "s2", lang: "en", text: "Silly Street", source: "open_map", by: "map" }));
    at(1);
    assert.equal(N.tick(), 0);
    ok(N.withdrawn(b.n));
    at(2.9);
    assert.equal(N.tick(), 0);
    at(3);
    assert.equal(N.tick(), 1);
    assert.deepEqual([a.state, N.name("s1").text, N.name("s1").was, N.name("s2").text], ["said", "Unity Avenue", "Station Road", "Hill Road"]);
});
test("people on the street: five different ones, or a checker; until then it is only said", () => {
    const { N, at } = world(), say = (by, id = "s3") => N.propose({ id, lang: "en", text: "Freedom Road", source: "person", by });
    ok(say("a"));
    assert.equal(N.name("s3").maybe, null, "one person is not enough even to mention it");
    assert.equal(why(say("a")), "asked_twice");
    ok(say("b"));
    assert.deepEqual([N.name("s3").text, N.name("s3").maybe], ["Lake Road", "Freedom Road"]);
    ok(say("c"));
    ok(say("d"));
    at(91);
    ok(say("e"));
    assert.equal(N.name("s3").text, "Lake Road", "four of them spoke more than 90 days ago");
    for (const x of ["f", "g", "h"])
        ok(say(x));
    assert.equal(N.name("s3").text, "Lake Road");
    ok(say("i"));
    assert.equal(N.name("s3").text, "Freedom Road");
    const { n } = ok(N.propose({ id: "el", lang: "en", text: "KuGompo City", source: "person", by: "a" }));
    for (const x of ["b", "c", "d", "e", "f"])
        ok(N.propose({ id: "el", lang: "en", text: "Kugompo city", source: "person", by: x }));
    assert.equal(N.name("el").text, "East London", "a town always needs a checker");
    ok(N.decide(n, true, "z"));
    assert.equal(N.name("el").text, "KuGompo City");
});
test("a business names itself; a burst of changes is held; nonsense is refused", () => {
    const { N } = world();
    ok(N.propose({ id: "shop", lang: "en", text: "Grace Market", source: "owner", by: "grace" }));
    assert.equal(N.name("shop").text, "Grace Market");
    assert.deepEqual([why(N.propose({ id: "shop", lang: "en", text: "Grace Market", source: "owner", by: "grace" })), why(N.propose({ id: "s1", lang: "en", text: "www.buy-now.example", source: "person", by: "x" })), why(N.propose({ id: "s1", lang: "en", text: "Call 0712345678", source: "person", by: "x" })), why(N.propose({ id: "s1", lang: "en", text: "A", day: "2026-02-30", source: "person", by: "x" })), why(N.propose({ id: "s1", lang: "en", text: "A", source: "owner", by: "x" }))], ["already_right", "name", "name", "day", "source"]);
    for (let i = 0; i < 21; i++) {
        assert.ok(N.add({ id: `r${i}`, kind: "street", local: "en", names: [{ lang: "en", text: `Road ${i}` }] }).ok);
        ok(N.propose({ id: `r${i}`, lang: "en", text: `Bad ${i}`, source: "open_map", by: "bot" }));
    }
    assert.ok(N.changes.filter((c) => c.by === "bot").every((c) => c.state === "held"));
    const c = N.changes.at(-1);
    assert.equal(why(N.decide(c.n, false, "m")), "reason");
    ok(N.decide(c.n, false, "m", "harmful"));
    assert.equal(c.state, "refused");
});
test("an issued paper keeps the name of its day; everything open follows by itself", () => {
    const { N, at } = world(), { n } = ok(N.propose({ id: "el", lang: "en", text: "KuGompo City", day: "2026-02-01", source: "official", proof: "Government notice", by: "gov" }));
    ok(N.decide(n, true, "m"));
    at(60);
    N.tick();
    assert.deepEqual(N.onPaper("el", "2026-01-15"), { text: "East London", now: "KuGompo City" });
    assert.deepEqual(N.follow("el", [{ service: "LynkInv", record: "INV-7", kind: "invoice", place: "el", day: "2026-01-15" }, { service: "LynkTrace", record: "trip", kind: "delivery", place: "el", day: "2026-01-15" }, { service: "LynkCRM", record: "c1", kind: "customer", place: "s1", day: "2026-01-15" }]), [{ service: "LynkInv", record: "INV-7", text: "East London", changed: false, beside: "KuGompo City" }, { service: "LynkTrace", record: "trip", text: "KuGompo City", changed: true, beside: null }]);
});
test("undone at any time, the newest first, and nothing is lost", () => {
    const { N, at } = world(), a = ok(N.propose({ id: "shop", lang: "en", text: "One", source: "owner", by: "g" }));
    at(1);
    const b = ok(N.propose({ id: "shop", lang: "en", text: "Two", source: "owner", by: "g" }));
    assert.deepEqual(N.history("shop").map((x) => x.text), ["Two", "One", "Grace Foods"]);
    assert.equal(why(N.undo(a.n, "m", "wrong")), "not_now");
    assert.equal(why(N.undo(b.n, "m", " ")), "reason");
    ok(N.undo(b.n, "m", "wrong"));
    assert.equal(N.name("shop").text, "One");
    ok(N.undo(a.n, "m", "wrong"));
    assert.equal(N.name("shop").text, "Grace Foods");
    at(2);
    ok(N.propose({ id: "shop", lang: "en", text: "One", source: "owner", by: "g" }));
    at(3);
    ok(N.propose({ id: "shop", lang: "en", text: "Grace Foods", source: "owner", by: "g" }));
    assert.deepEqual([N.name("shop").text, N.name("shop").was], ["Grace Foods", "One"], "a name that came back");
});
test("a phone that was away takes only what changed, and never half or altered news", () => {
    const { N } = world(), phone = world().N;
    ok(N.propose({ id: "shop", lang: "en", text: "A Shop", source: "owner", by: "g" }));
    ok(N.propose({ id: "s1", lang: "en", text: "Unity Avenue", source: "official", proof: "City council", by: "city" }));
    const all = N.since(0);
    assert.equal(all.length, 2);
    assert.equal(why(phone.take(all.slice(1))), "gap");
    const bad = structuredClone(all);
    bad[1].place.names[0].text = "Evil Road";
    assert.equal(why(phone.take(bad)), "changed_on_the_way");
    assert.equal(phone.name("shop").text, "Grace Foods", "nothing of it was taken");
    assert.equal(ok(phone.take(all)).taken, 2);
    assert.deepEqual([phone.name("s1").text, phone.name("shop").text], ["Unity Avenue", "A Shop"]);
    assert.equal(ok(phone.take(all)).taken, 0);
    assert.deepEqual(phone.since(1).map((f) => f.id), ["s1"]);
});
test("a disputed name shows the reader's own, or both", () => {
    const { N } = world();
    assert.ok(N.add({ id: "sea", kind: "water", local: "en", names: [{ lang: "en", text: "East Bay", view: ["AA"] }, { lang: "en", text: "West Bay", view: ["BB"] }] }).ok);
    assert.deepEqual([N.name("sea", { reader: "AA" }).text, N.name("sea", { reader: "BB" }).text, N.name("sea").text, N.name("sea").both], ["East Bay", "West Bay", "East Bay / West Bay", ["East Bay", "West Bay"]]);
});
test("countries part and streets join: the old one points to what it became", () => {
    const { N } = world();
    assert.equal(why(N.became("s1", "split", ["s2"], "2026-01-09", "a", "b")), "not_there");
    assert.equal(why(N.became("s1", "split", ["s2", "s3"], "2026-01-09", "a", "a")), "own_change");
    ok(N.became("s1", "split", ["s2", "s3"], "2026-01-09", "a", "b"));
    assert.deepEqual(N.name("s1").gone, { how: "split", day: "2026-01-09", now: ["s2", "s3"] });
    assert.equal(N.name("s1", { day: "2025-01-01" }).gone, null);
    assert.equal(N.find("Station Road")[0].id, "s1");
    assert.equal(why(N.propose({ id: "s1", lang: "en", text: "X", source: "person", by: "q" })), "place");
});
test("a name nobody checked for long says so, and is checked again", () => {
    const { N, at } = world();
    at(8);
    assert.deepEqual(N.stale(), ["NR", "CD"], "countries every week");
    N.confirm(["NR"], "daily check");
    assert.deepEqual([N.name("NR").stale, N.name("CD").stale], [false, true]);
    at(91);
    assert.ok(N.stale().includes("huye") && !N.stale().includes("s1"));
    at(181);
    assert.ok(N.name("s1").stale);
});
test("a person may say that a place was cut in two, joined another or is gone; someone else decides", () => {
    const { N } = world();
    assert.equal(why(N.tell({ id: "NR", how: "removed", by: "ama" })), "source", "a country never changes on one person's word");
    assert.equal(why(N.tell({ id: "s1", how: "split", now: "North Street", by: "ama" })), "not_there", "two names at least");
    assert.equal(why(N.tell({ id: "s1", how: "split", now: "North Street, https://x.y", by: "ama" })), "not_there");
    const n = ok(N.tell({ id: "s1", how: "split", now: " North Street ، South  Street ", by: "ama" })).n;
    assert.deepEqual(N.tells[0].now, ["North Street", "South Street"]);
    assert.equal(why(N.tell({ id: "s1", how: "split", now: "A1, B1", by: "ama" })), "asked_twice");
    assert.equal(N.name("s1").gone, null, "nothing changed yet");
    assert.equal(why(N.settle(n, "ama", { now: ["s2", "s3"], day: "2026-01-09" })), "own_change");
    assert.equal(why(N.settle(n, "kofi", { refuse: "bored" })), "reason");
    ok(N.settle(n, "kofi", { now: ["s2", "s3"], day: "2026-01-09" }));
    assert.equal(why(N.settle(n, "kofi", { refuse: "not_true" })), "not_now");
    assert.deepEqual(N.before("s2").map((b) => [b.id, b.how, b.day]), [["s1", "split", "2026-01-09"]]);
    assert.deepEqual(N.before("s1"), []);
});
