/** LynkChat's CHAT pages for people (ts/src/cwreach.ts): real results from what people type and tap. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CwOwn } from "../src/cwown.js";
import { LiveInbox } from "../src/inboxlive.js";
const words = (place) => JSON.parse(readFileSync(new URL(`../../../web/${place}/strings.en.json`, import.meta.url).pathname, "utf8"));
const EN = { ...words("fields"), ...words("office") }, T0 = Date.UTC(2026, 11, 22, 10, 0) / 60_000;
let later = 0;
const make = () => {
    const I = new LiveInbox(), v = new CwOwn({ t: (k, o) => { const s = EN[k]; if (s === undefined)
            throw new Error(`no word ${k}`); return s.replace(/\{(\w+)\}/g, (_m, n) => String(o?.[n] ?? "")); }, icon: () => "", money: (n) => `$${(n / 100).toFixed(2)}`, today: "2026-12-22", lang: () => "en", inbox: () => I, now: () => T0 + later, business: () => "Kivu Fresh Market", currency: () => "USD" });
    const put = (k, x) => { v.input(`of:cw:f:${k}`, x); }, tap = (a) => { v.act(`of:cw:${a}`); return v.note ? v.note.ok : null; };
    return { I, v, put, tap };
};
test("a list from another tool: doubles join, bad lines are counted, nobody has said yes, and no address is kept", () => {
    const { v, put, tap } = make();
    assert.equal(tap("listin"), false);
    put("list", "Aline, aline@example.com\nBen; ben@example.com\nALINE N, Aline@Example.com\nno address here\n\n");
    assert.ok(tap("listin"));
    assert.equal(v.note.text, "Brought in: 2. Doubles: 1. Not readable: 1.");
    assert.ok(v.people.every((p) => p.offers === false));
    assert.ok(!JSON.stringify(v.people).includes("@"));
    assert.ok(v.draw("cht_movein").includes(EN["cw_no_yes"]));
    put("list", "Ben, ben@example.com\nCleo, cleo@example.com");
    tap("listin");
    assert.equal(v.note.text, "Brought in: 1. Doubles: 1. Not readable: 0.");
    assert.equal(v.people.length, 3);
});
test("a business is found open and near first; an advert never moves up and is marked", () => {
    const { v, put, tap } = make();
    put("need", "fa_mk_repair");
    tap("seek");
    assert.deepEqual(v.found.found.map((b) => b.id), ["Market Corner", "Hill Store", "Lake Shop"]);
    assert.deepEqual(v.found.adverts.map((b) => b.id), ["Lake Shop"]);
    const d = v.draw("cht_find");
    assert.ok(d.includes("1,600 m away") && d.includes("Opens in 45 min") && d.includes("<h2>Ad</h2>"));
    put("need", "cw_ab_trip");
    tap("seek");
    assert.deepEqual(v.found.found.map((b) => b.id), ["Hill Store"], "45 km is too far");
});
test("a gift: who receives it never sees the price, and who pays never sees the address", () => {
    const { v, put, tap } = make();
    assert.equal(tap("give"), false);
    put("gwhat", "Shirt");
    put("gprice", "19.90");
    put("gsizes", "S, M");
    tap("give");
    let d = v.draw("cht_gift"), [they, you] = d.split(EN["cw_you_see"]);
    assert.ok(!they.includes("19.90") && you.includes("$19.90") && you.includes(EN["cw_not_yet"]));
    assert.equal(tap("pickgift"), false);
    put("pick_size", "M");
    put("gplace", "5 Lake Road");
    assert.ok(tap("pickgift"));
    d = v.draw("cht_gift");
    assert.ok(!d.includes("Lake Road") && d.includes(EN["cw_chosen"]));
    assert.deepEqual(v.gift.picked, { size: "M" });
});
test("what was missed, and taking a message back only for a short time", () => {
    const { I, v, tap } = make(), c = I.open("chat", "Ama", "", "en", "Hours", T0 - 60).id;
    I.fromCustomer(c, "Hello", T0 - 60);
    assert.ok(I.write(c, "me", "public", "Wrong price, sorry", T0 - 15, true).ok);
    I.fromCustomer(c, "Open on Sunday?", T0 - 5);
    I.fromCustomer(c, "Thanks", T0 - 4);
    const d = v.draw("cht_mine");
    assert.ok(d.includes("Messages: 2") && d.includes("Open on Sunday?"));
    const m = I.messages.find((x) => !x.fromCustomer);
    assert.equal(tap(`undo:${I.messages[0].id}`), false, "never the customer's words");
    later = 1;
    assert.equal(tap(`undo:${m.id}`), false);
    assert.equal(v.note.text, EN["cw_why_late"]);
    assert.ok(!v.draw("cht_mine").includes("of:cw:undo:"));
    later = 0;
    assert.ok(tap(`undo:${m.id}`));
    assert.ok(!JSON.stringify(I.customerView(c)).includes("Wrong price"));
    assert.ok(v.draw("cht_mine").includes("Message removed"));
});
