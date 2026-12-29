import { test } from "node:test";
import assert from "node:assert/strict";
import { PhDevice, PhPost } from "../src/peoplechat.js";
import { tgrEven, tgrOrderShares, tgrView } from "../src/peopletogether.js";
let T = 29_700_000;
/** The payment partner of these tests: one payment for one key, and it says so when asked. */
const partner = () => { const by = new Map(), all = new Map(); let calls = 0; const door = { payment: (r) => all.get(r) ?? null, pay: async (x) => { calls += 1; const had = by.get(x.key); if (had)
        return { ok: true, ref: had }; const ref = `P${all.size + 1}`; by.set(x.key, ref); all.set(ref, { state: "sent", from: x.from, to: x.to, minor: x.minor, currency: x.currency, card: x.card }); return { ok: true, ref }; }, parcel: (r) => (r === "LOSHP-1" ? { state: "sent", step: "on_the_way" } : null), order: () => ({ state: "confirmed" }), booking: () => ({ state: "confirmed" }) }; return { door, all, calls: () => calls, say: (ref, s) => { all.get(ref).state = s; } }; };
const turn = async (D, n = 3) => { for (let i = 0; i < n; i++)
    for (const d of Object.values(D))
        await d.receive(); };
const group = async (names) => { T += 1000; const P = new PhPost(), D = {}; for (const n of names) {
    P.person(n);
    D[n] = (await PhDevice.open(n, `${n}-1`, P, () => T));
} const a = D[names[0]]; for (const n of names.slice(1)) {
    await a.write(n, "Hello");
    await D[n].receive();
    await D[n].answer(a.user, true);
    await a.receive();
} const g = (await a.group("Friends")).id; for (const n of names.slice(1))
    await a.invite(g, n); await turn(D, 1); for (const n of names.slice(1))
    await D[n].join(g, true); await turn(D); return { P, D, g, a }; };
const see = (d, g, id, door) => { const c = d.chats.get(g), l = c.lines.find((x) => x.id === id); return tgrView(l.card, l.deeds, c.kind === "group" ? c.members.map((m) => m.who) : [d.user, c.id], door); };
test("PPL-16: twelve friends split a dinner in a currency without cents; two pay late, one leaves, and it fits exactly", async () => {
    const N = ["ada", "ben", "cy", "dov", "eli", "fay", "gus", "hal", "ivy", "jon", "kay", "leo"], { D, g, a } = await group(N), pay = partner();
    // 50,000 / 12 = 4,166 and 8 left over: the first eight names 4,167 (33,336), the last four 4,166 (16,664); together 50,000
    const shares = tgrEven(50_000, N);
    assert.equal(shares["ada"], 4167);
    assert.equal(shares["hal"], 4167);
    assert.equal(shares["ivy"], 4166);
    assert.equal(Object.values(shares).reduce((x, y) => x + y, 0), 50_000);
    assert.equal((await a.put(g, { kind: "split", what: "Dinner", currency: "JPY", total: 50_000, shares: { ...shares, ada: 4166 } })).why, "shares");
    const id = (await a.put(g, { kind: "split", what: "Dinner", currency: "JPY", total: 50_000, shares })).id;
    await turn(D);
    for (const n of N.slice(1, 10))
        assert.ok((await D[n].payPart(g, id, pay.door)).ok);
    await turn(D);
    assert.equal(see(a, g, id, pay.door).parts.filter((p) => p.paid).length, 1, "nothing counts before the partner says so");
    for (const r of pay.all.keys())
        pay.say(r, "confirmed");
    let v = see(D["leo"], g, id, pay.door);
    assert.deepEqual(v.parts.filter((p) => p.owes).map((p) => [p.who, p.owes]), [["kay", 4166], ["leo", 4166]]);
    assert.equal(v.done, false);
    // Leo leaves without paying: his 4,166 stays visible as owed; Ada takes it on herself: 4,167 + 4,166 = 8,333
    await D["leo"].leave(g);
    await turn(D);
    v = see(a, g, id, pay.door);
    assert.deepEqual(v.parts.find((p) => p.who === "leo"), { who: "leo", share: 4166, paid: 0, waiting: 0, owes: 4166, here: false });
    const { leo: _l, ...rest } = shares;
    void _l;
    assert.equal((await a.doOn(g, id, { do: "shares", total: 50_000, shares: { ...rest, ben: 1, ada: 50_000 - 33_336 - 12_498 + 4167 + 4166 } }, pay.door)).ok, false, "never below what Ben paid");
    assert.ok((await a.doOn(g, id, { do: "shares", total: 50_000, shares: { ...rest, ada: 8333 } }, pay.door)).ok);
    // Kay pays late in cash, and only Ada can say she got it
    assert.equal((await D["kay"].doOn(g, id, { do: "cash", from: "kay", minor: 4166 }, pay.door)).why, "not_yours");
    assert.ok((await a.doOn(g, id, { do: "cash", from: "kay", minor: 4166 }, pay.door)).ok);
    await turn(D);
    for (const n of N.slice(0, 11)) {
        const x = see(D[n], g, id, pay.door);
        assert.ok(x.done, n);
        assert.equal(x.parts.reduce((s, p) => s + p.paid, 0), 50_000);
    }
    assert.equal(pay.calls(), 9);
});
test("PPL-18: money in the chat: pressing twice and the partner answering twice is one payment, and only on its yes", async () => {
    const { D, g, a } = await group(["ana", "bea", "cy"]), pay = partner(), id = (await a.put(g, { kind: "split", what: "Taxi", currency: "EUR", total: 3100, shares: { ana: 1034, bea: 1033, cy: 1033 } })).id;
    await turn(D);
    const b = D["bea"];
    assert.ok((await b.payPart(g, id, pay.door)).ok);
    assert.equal((await b.payPart(g, id, pay.door)).why, "nothing");
    pay.say("P1", "failed");
    assert.ok((await b.payPart(g, id, pay.door)).ok);
    assert.equal(see(b, g, id, pay.door).parts[1].paid, 0);
    pay.say("P1", "confirmed");
    pay.say("P1", "confirmed");
    await turn(D);
    for (const d of Object.values(D))
        assert.deepEqual(see(d, g, id, pay.door).parts.find((p) => p.who === "bea"), { who: "bea", share: 1033, paid: 1033, waiting: 0, owes: 0, here: true });
    // Cy says somebody else's payment is his, and one for another card: neither counts
    await D["cy"].doOn(g, id, { do: "paid", ref: "P1" }, pay.door);
    pay.all.set("P9", { state: "confirmed", from: "cy", to: "ana", minor: 1033, currency: "EUR", card: "another" });
    await D["cy"].doOn(g, id, { do: "paid", ref: "P9" }, pay.door);
    await turn(D);
    assert.equal(see(a, g, id, pay.door).parts.find((p) => p.who === "cy").paid, 0);
    // Straight to one person: the card shows only what the partner says
    const c = await a.group("x");
    assert.ok(c.ok);
    const money = await a.put("bea", { kind: "money", what: "For the tickets", currency: "EUR", total: 2500, to: "bea", ref: "P20" });
    assert.ok(money.ok);
    await turn(D);
    assert.equal(see(b, "ana", money.id, pay.door).state, null);
    pay.all.set("P20", { state: "confirmed", from: "ana", to: "bea", minor: 2500, currency: "EUR", card: money.id });
    assert.equal(see(b, "ana", money.id, pay.door).state, "confirmed");
    a.online = false;
    assert.equal((await a.put("bea", { kind: "money", what: "x", currency: "EUR", total: 1, to: "bea", ref: "P1" })).why, "offline");
    assert.equal((await b.put(g, { kind: "split", what: "x", currency: "EUR", total: 0, shares: {} })).why, "amount");
});
test("PPL-17: a family of eight plans a trip, and one says no after it was booked", async () => {
    const N = ["ada", "ben", "cy", "dov", "eli", "fay", "gus", "hal"], { D, g, a } = await group(N), pay = partner(), id = (await a.put(g, { kind: "plan", what: "Lake weekend", day: "2027-05-14" })).id;
    await turn(D);
    D["hal"].online = false;
    for (const n of N.slice(1))
        assert.ok((await D[n].doOn(g, id, { do: "answer", yes: n !== "gus" }, pay.door)).ok);
    await turn(D);
    let v = see(a, g, id, pay.door);
    assert.deepEqual([v.yes.length, v.no, v.silent], [6, ["gus"], ["hal"]]);
    await D["hal"].back();
    await D["gus"].doOn(g, id, { do: "answer", yes: true }, pay.door);
    await turn(D);
    v = see(a, g, id, pay.door);
    assert.equal(v.yes.length, 8);
    assert.equal((await D["ben"].doOn(g, id, { do: "booked", ref: "B1", people: N, total: 96_000 }, pay.door)).why, "not_yours");
    assert.ok((await a.doOn(g, id, { do: "booked", ref: "B1", people: N, total: 96_000 }, pay.door)).ok);
    await turn(D);
    assert.ok((await D["fay"].doOn(g, id, { do: "answer", yes: false }, pay.door)).ok);
    await turn(D);
    for (const d of Object.values(D)) {
        v = see(d, g, id, pay.door);
        assert.deepEqual(v.dropped, ["fay"]);
        assert.equal(v.total, 96_000);
        assert.equal(v.state, "confirmed");
    }
    assert.equal((await a.doOn(g, id, { do: "stop" }, pay.door)).why, "paid", "a booking is ended with the business, not by hiding the card");
    // 960.00 for eight is 120.00 each; the family decides Fay's part is shared by the other seven: 96,000 / 7 = 13,714 and 2 left over
    const s = tgrEven(96_000, v.booked.filter((w) => !v.dropped.includes(w)));
    assert.deepEqual([s["ada"], s["ben"], s["cy"], s["hal"]], [13_715, 13_715, 13_714, 13_714]);
    assert.equal(Object.values(s).reduce((x, y) => x + y, 0), 96_000);
});
test("ordering together: each adds their own, the last second is shown and not ordered, and everybody owes their own plus an even part of the delivery", async () => {
    const { D, g, a } = await group(["ana", "bea", "cy"]), pay = partner(), id = (await a.put(g, { kind: "order", what: "Lunch from Mamas Kitchen", currency: "USD" })).id;
    await turn(D);
    const item = (n, i, name, each, count) => D[n].doOn(g, id, { do: "item", item: { id: i, name, each, count } }, pay.door);
    await item("ana", "1", "Rice and fish", 650, 1);
    await item("bea", "1", "Beans", 400, 3);
    await item("bea", "1", "Beans", 400, 2);
    await item("cy", "1", "Juice", 250, 1);
    await item("cy", "1", "Juice", 250, 0);
    await turn(D);
    assert.equal(see(a, g, id, pay.door).total, 650 + 800);
    const close = see(a, g, id, pay.door).items.map((i) => i.deed);
    await item("cy", "2", "Cake", 300, 1);
    assert.ok((await a.doOn(g, id, { do: "close", items: close }, pay.door)).ok);
    await turn(D);
    assert.equal((await item("bea", "2", "Tea", 100, 1)).why, "closed");
    assert.ok((await a.doOn(g, id, { do: "ordered", ref: "LOORD-1", fee: 151 }, pay.door)).ok);
    await turn(D);
    // Ana 6.50 + 0.76, Bea 8.00 + 0.75, fee 1.51; Cy's cake came too late
    for (const d of Object.values(D)) {
        const v = see(d, g, id, pay.door);
        assert.equal(v.total, 1601);
        assert.deepEqual(v.late.map((i) => i.name), ["Cake"]);
        assert.deepEqual(tgrOrderShares(v), { ana: 726, bea: 875 });
        assert.equal(v.state, "confirmed");
    }
});
test("a parcel is only its code, a card arrives sealed, what is done twice counts once, and the order of arrival changes nothing", async () => {
    const { P, D, g, a } = await group(["ana", "bea", "cy"]), pay = partner(), id = (await a.put(g, { kind: "parcel", what: "The blue chair", ref: "LOSHP-1" })).id;
    assert.ok(!JSON.stringify(P.boxes).includes("blue chair"));
    await turn(D);
    assert.equal(see(D["cy"], g, id, pay.door).step, "on_the_way");
    assert.equal((await D["bea"].doOn(g, id, { do: "answer", yes: true }, pay.door)).why, "kind");
    const s = (await a.put(g, { kind: "split", what: "Gift", currency: "USD", total: 1000, shares: tgrEven(1000, ["ana", "bea", "cy"]) })).id;
    await turn(D);
    await D["bea"].payPart(g, s, pay.door);
    await D["cy"].payPart(g, s, pay.door);
    for (const r of pay.all.keys())
        pay.say(r, "confirmed");
    await turn(D);
    const l = a.chats.get(g).lines.find((x) => x.id === s), d = l.deeds, who = ["ana", "bea", "cy"], one = JSON.stringify(tgrView(l.card, d, who, pay.door));
    assert.equal(JSON.stringify(tgrView(l.card, [...d, ...d].reverse(), who, pay.door)), one);
    assert.ok(JSON.parse(one).done);
});
