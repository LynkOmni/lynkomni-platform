/** Johnny's joined run for LynkChat for people: the group's trip is booked in LynkBooking's own engine, and the parcel is LynkTrace's own.
 *  The chat keeps only their numbers; each service keeps its rules. Figures worked by hand beside each step. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBooking, bkAt } from "../src/booklive.js";
import { PhDevice, PhPost } from "../src/peoplechat.js";
import { pkPractice } from "../src/peoplecards.js";
import { pdBook, pdBooking, pdParcel } from "../src/peopledoors.js";
import { tgrEven, tgrView } from "../src/peopletogether.js";
import { LiveTrace } from "../src/tracelive.js";
const START = bkAt("2027-05-01", 540, "Africa/Kigali"), T = Math.floor(START / 60);
const group = async (N) => { const P = new PhPost(), D = {}; for (const n of N) {
    P.person(n);
    D[n] = (await PhDevice.open(n, `${n}-1`, P, () => T));
} const turn = async () => { for (let i = 0; i < 4; i++)
    for (const d of Object.values(D))
        await d.receive(); }, a = D[N[0]]; for (const n of N.slice(1)) {
    await a.write(n, "Hello");
    await turn();
    await D[n].answer(a.user, true);
    await turn();
} const g = (await a.group("Family")).id; for (const n of N.slice(1)) {
    await a.invite(g, n);
    await turn();
    await D[n].join(g, true);
    await turn();
} return { D, a, g, turn }; };
test("PPL-17 joined: a family of eight books LynkBooking's boat tour from the group; one says no, the family splits what LynkBooking charges", async () => {
    let n = 0;
    const B = new LiveBooking([{ id: "o", role: "owner" }], () => START, { code: () => `CODE${++n}`, digest: (c) => `#${c}` }), pl = B.addPlace("Lake pier", "Africa/Kigali", "o").id, boat = B.addUnit({ place: pl, name: "Boat", kind: "room", fits: 10, by: "o" }).id, tour = B.addService({ place: pl, name: "Lake tour", way: "class", kind: "class", price: 1200, currency: "USD", minutes: 120, needs: [[boat]], by: "o" }).id, session = B.addSession({ service: tour, from: bkAt("2027-05-14", 600, "Africa/Kigali"), room: 10, by: "o" });
    assert.ok(session.ok, session.why);
    const N = ["ada", "ben", "cy", "dov", "eli", "fay", "gus", "hal"], { D, a, g, turn } = await group(N), door = { ...pkPractice(100), booking: pdBooking(B), book: pdBook(B, tour, { session: session.id }, "ada") }, id = (await a.put(g, { kind: "plan", what: "Lake tour", day: "2027-05-14", currency: "USD" })).id;
    await turn();
    for (const x of N.slice(1))
        await D[x].doOn(g, id, { do: "answer", yes: true }, door);
    await turn();
    const see = (d) => { const c = d.chats.get(g), l = c.lines.find((x) => x.id === id); return tgrView(l.card, l.deeds, c.members.map((m) => m.who), door); }, b = (await door.book(see(a)));
    assert.ok(b);
    assert.equal(b.total, 9600, "8 people at 12.00");
    assert.ok((await a.doOn(g, id, { do: "booked", ref: b.ref, total: b.total, people: see(a).yes }, door)).ok);
    await D["fay"].doOn(g, id, { do: "answer", yes: false }, door);
    await turn();
    assert.equal(B.get(b.ref).guests, 8);
    assert.equal(B.left(session.id).room, 2, "10 places less 8");
    for (const x of N)
        assert.deepEqual(see(D[x]).dropped, ["fay"]);
    assert.equal(await door.book(see(a)), null, "no room for seven more: nobody is told it is booked");
    // 96.00 among seven: 9,600 / 7 = 1,371 and 3 left over: three pay 13.72, four pay 13.71; 3 x 1,372 + 4 x 1,371 = 4,116 + 5,484 = 9,600
    const v = see(a), s = tgrEven(v.total, v.booked.filter((w) => !v.dropped.includes(w)));
    assert.deepEqual(Object.values(s).sort((x, y) => y - x), [1372, 1372, 1372, 1371, 1371, 1371, 1371]);
    assert.ok((await a.put(g, { kind: "split", what: "Lake tour", currency: "USD", total: v.total, shares: s })).ok);
    B.cancel(b.ref, "customer", "ada");
    assert.equal(see(D["hal"]).state, "failed", "ended with the business, and every phone sees it");
});
test("a parcel shared in the chat follows LynkTrace step by step, and shows no more than the receiver may see", async () => {
    let now = START;
    const l = new LiveTrace([{ id: "m", role: "manager" }, { id: "d", role: "driver" }], () => now), leg = { mode: "road", carrier: "Own", from: "shop", to: "home", leave: START, arrive: START + 7200, cost: 0, currency: "USD" }, sent = l.send({ ref: "V-9", weights: [2000], legs: [leg], by: "m" }).id, { D, a, g, turn } = await group(["ana", "bea"]), door = { ...pkPractice(100), parcel: pdParcel(l) };
    const id = (await a.put(g, { kind: "parcel", what: "The blue chair", ref: sent })).id;
    await turn();
    const see = () => { const x = D["bea"].chats.get(g).lines.find((y) => y.id === id); return tgrView(x.card, x.deeds, ["ana", "bea"], door); };
    assert.deepEqual([see().step, see().state], ["prepared", "sent"]);
    now += 600;
    assert.ok(l.scan(sent, { id: "s1", piece: 1, step: "picked_up", place: null, t: now, by: "d" }).ok);
    assert.deepEqual([see().step, see().state], ["picked_up", "accepted"]);
    assert.ok(!JSON.stringify(see()).includes("Own"));
    assert.equal(door.parcel("nothing"), null);
});
