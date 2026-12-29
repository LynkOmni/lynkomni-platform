/** Events and cinema on the practice cloud (ts/src/showpractice.ts), as a customer's page sees them. Figures worked by hand from the sample prices. */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { MpHost } from "../src/bookmore.js";
import { zqOpen } from "../src/showpractice.js";

const T0 = Date.UTC(2026, 11, 29, 9) / 1000, tick = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));
async function town() {
  let t = T0, n = 0, on = true, no = false; const why: string[] = [], pays: { order: string; amount: number }[] = [], look = (() => ({ t: (k: string) => k, esc: (x: string) => x, num: String, money: (c: number, k: string) => `${k} ${c / 100}`, icon: () => "", locale: "en", lang: "en" })) as unknown as MpHost["look"];
  const base = { me: "me", by: "desk", online: () => on, now: () => t, zone: () => "UTC", currency: () => "USD", code: () => `C${++n}` };
  const X = zqOpen({ ...base, unit: 100, fails: () => no, digest: (x) => `#${x}`, friend_ms: 50, after: () => undefined, refused: (x) => why.push(x), heard: () => undefined }, { ...base, look, unit: () => 100 } as MpHost, (order, amount) => pays.push({ order, amount }), () => undefined); await X.Q.C.seek(); const C = X.Q.C, ev = (name: string, i = 0) => { for (const s of C.shops.values()) { const l = [...s.E.events.values()].filter((e) => e.name === name); if (l[i]) return { m: s.business, e: l[i]!, E: s.E, s }; } throw new Error(name); };
  return { ...X, C, why, pays, ev, go: (x: number) => { t += x; }, net: (x: boolean) => { on = x; }, fail: (x: boolean) => { no = x; } };
}
test("two seats and a child at the concert, booked only on the partner's answer, given back in time", async () => {
  const w = await town(), { C, Q, hub } = w, x = w.ev("Harbour Concert"); assert.deepEqual([...C.shops.values()].map((s) => s.name), ["Harbour Hall", "Star Cinema"]); hub.start("event"); assert.ok(hub.html().includes("Harbour Concert"));
  hub.act(`one:hall:${x.e.id}`); hub.part().input("n", "2", false); hub.part().input("kids", "1", false); hub.html(); hub.act("pay"); await tick(1500); assert.equal(w.pays.length, 1); assert.equal(w.pays[0]!.amount, 8000, "twice 32.00 and half of it for a child"); const id = w.pays[0]!.order; assert.equal(hub.order(id)!.by.name, "Harbour Hall"); w.fail(true); assert.equal(await Q.paid(id, 8000, "r0"), false); assert.equal(C.orders.get(id)!.state, "held"); w.fail(false);
  assert.equal(await Q.paid(id, 8000, "r1"), true); assert.equal(C.orders.get(id)!.state, "booked"); assert.equal(await C.show(id), true); assert.equal(C.codes.size, 3); await C.act(id, "cancel"); assert.equal(C.orders.get(id)!.owed, 8000); await Q.back(id); assert.equal(C.orders.get(id)!.owed, 0); assert.equal(x.E.free(x.e.id, "Hall"), 20, "the seats are free again");
  assert.equal(await C.hold("hall", { event: w.ev("Late Comedy Night").e.id, section: "Hall" }), null); assert.equal(w.why.at(-1), "adult"); w.net(false); assert.equal(await C.hold("hall", { event: x.e.id, section: "Hall" }), null); assert.equal(w.why.at(-1), "offline");
});
test("the fair line: nobody buys before their turn, and the turn ends", async () => {
  const w = await town(), { C } = w, x = w.ev("City Cup Final"), h = () => C.hold("hall", { event: x.e.id, section: "East", n: 1 }); assert.equal(await h(), null); assert.equal(w.why.at(-1), "not_open"); await C.line("hall", "join", x.e.id); assert.deepEqual(C.lines.get(`hall|${x.e.id}`), { event: x.e.id, place: 0, until: null });
  w.go(61); assert.equal(await h(), null); assert.equal(w.why.at(-1), "line"); await C.open("hall"); assert.equal(C.lines.get(`hall|${x.e.id}`)!.place, 3); w.go(45); await C.open("hall"); assert.ok(C.lines.get(`hall|${x.e.id}`)!.until); assert.equal((await h())!.amount, 2500); assert.equal(C.lines.size, 0);
});
test("film for three friends who each pay their own place, popcorn with the ticket, a taken seat stays taken", async () => {
  const w = await town(), { C, Q } = w, x = w.ev("The Paper River"), pop = x.E.house.snacks!.find((s) => s.name === "Popcorn")!.id; assert.equal(await C.hold("cinema", { event: x.e.id, section: "Hall 1", seats: ["C4"] }), null); assert.equal(w.why.at(-1), "taken");
  const a = (await C.hold("cinema", { event: x.e.id, section: "Hall 1", seats: ["D4"], snacks: { [pop]: 2 } }))!; assert.equal(a.amount, 700 + 600); await Q.paid(a.order, 1300, "r"); assert.equal(C.orders.get(a.order)!.snacks![0]!.n, 2);
  const b = (await C.hold("cinema", { event: x.e.id, section: "Hall 1", seats: ["E1", "E2", "E3"] }))!; assert.equal(await C.split(b.order), true); assert.equal((await C.pay(b.order))!.amount, 700, "only the own place"); await Q.paid(b.order, 700, "r2"); await tick(900); const f = C.orders.get(b.order)!; assert.deepEqual(f.with!.map((y) => y.state), ["booked", "booked"]); assert.equal(f.state, "booked");
});
test("five films for one price, a season's place, and a ticket passed on by a link", async () => {
  const w = await town(), { C, Q } = w, x = w.ev("The Paper River"), five = C.shops.get("cinema")!.plans[0]!, p = (await C.buyPass("cinema", { plan: five.id }))!; assert.equal(p.amount, 3000); w.part.coming(); assert.equal(w.hub.order(p.order)!.title, "Five films"); assert.equal(w.hub.trips(), "", "a pass is not a visit"); await Q.paid(p.order, 3000, "r"); assert.equal(C.passes.get(p.order)!.left, 5);
  const o = (await C.hold("cinema", { event: x.e.id, section: "Hall 1", n: 1, pass: p.order }))!; assert.equal(o.amount, 0); assert.equal(C.orders.get(o.order)!.state, "booked"); assert.equal(C.passes.get(p.order)!.left, 4);
  const home = C.shops.get("hall")!.plans[0]!, s = (await C.buyPass("hall", { plan: home.id, seat: "A7" }))!; assert.equal(s.amount, 3600); await Q.paid(s.order, 3600, "r2"); assert.equal([...C.orders.values()].filter((y) => y.pass === s.order && y.state === "booked").length, 3); await C.passBack(s.order); assert.equal(C.passes.get(s.order)!.owed, 3600); await Q.back(s.order); assert.equal(C.passes.has(s.order), false);
  const c = w.ev("Harbour Concert"), h = (await C.hold("hall", { event: c.e.id, section: "Floor", n: 2 }))!; assert.equal(h.amount, 3600); await Q.paid(h.order, 3600, "r3"); const k = C.orders.get(h.order)!.tickets[0]!.id, code = (await C.give(h.order, [k], 1800))!, l = (await C.link("hall", code))!; assert.equal(l.price, 1800); assert.equal(l.own, true); assert.equal(await C.act(h.order, "ungive", { give: C.orders.get(h.order)!.gives[0]!.id }) !== null, true); assert.equal(await C.link("hall", code), null);
});
