/** A day of two desks of one hotel on their shared records (ts/src/deskrecords.ts). tools/desk_records_vectors.py plays it against the real cloud and writes down every answer;
 *  ts/test/deskrecords.test.ts plays it again against what was written down. Every expected figure is worked by hand beside it. */
import assert from "node:assert/strict";
import type { BdAnswer } from "../src/bookcloud.js";
import { DeskCloud } from "../src/deskcloud.js";
import { DeskRecords } from "../src/deskrecords.js";
import { LiveHomes } from "../src/homelive.js";
import { LiveHotel } from "../src/hotellive.js";

export interface DpSetup { business: string; t: number; people: { id: string; role: string }[]; place: string; rooms: string[]; room: string; flat: string }
export type DpAsk = (door: "book" | "records" | "provider", who: string, op: string, a: Record<string, unknown>, t: number) => Promise<BdAnswer>;
const H = 3600, D = 86400;

export async function play(s: DpSetup, ask: DpAsk): Promise<void> {
  let now = s.t; const boxes = new Map<string, string | null>(), no: string[] = [], net = new Map<string, boolean>([["A", true], ["B", true]]); let k = 0;
  const desk = (dev: string, by: string, run = 1) => {
    const call = (door: "book" | "records") => async (op: string, a: Record<string, unknown>): Promise<BdAnswer> => { if (!net.get(dev)) throw new Error("no net"); return ask(door, C.book.by, op, JSON.parse(JSON.stringify(a)) as Record<string, unknown>, now); };
    const box = (n: string) => ({ keep: (x: string | null): void => void boxes.set(`${dev}${n}`, x), kept: (): string | null => boxes.get(`${dev}${n}`) ?? null });
    const C: DeskCloud = new DeskCloud(s.business, s.people, () => `${dev}${run}TK${String(++k).padStart(5, "0")}`, call("book"), { now: () => now, after: () => undefined, refused: (op, why) => no.push(`${dev}:${op}:${why}`), key: () => `${dev}${run}k${++k}`, ...box("") }); C.book.by = by;
    const T = new LiveHotel(C.book), L = new LiveHomes(C.book, T, { digest: (x) => x, commission: (_b, n) => Math.round(n / 10) }), rec = (app: string, e: object): DeskRecords => new DeskRecords(app, e, C.book, { refused: (c, why) => no.push(`${dev}:${c}:${why}`), device: () => `device-${dev}`, ...box(app) }), R = [rec("hotel", T), rec("homes", L)]; C.beside = R.map((r) => ({ send: () => r.send(call("records")) }));
    const quiet = async (): Promise<void> => { for (let i = 0; i < 200; i++) await new Promise((r) => setTimeout(r, 0)); };
    return { C, B: C.book, T, L, R, did: (): void => R.forEach((r) => r.note()), sync: async (): Promise<void> => { while (!(await C.flush())) await quiet(); }, off: async (): Promise<void> => { net.set(dev, false); await quiet(); }, on: (): void => void net.set(dev, true) };
  };
  const A = desk("A", "dee"), B = desk("B", "max"), nights = { date: "2026-12-08", nights: 2, guests: 2 }; await A.sync(); await B.sync();

  // the manager's desk sets the town's tax and puts a flat on the list; the front desk has both after its next turn
  assert.ok(B.T.setTaxes(s.place, [{ name: "City tax", how: "guest_night", amount: 250, from: "2026-01-01", to: null, free_under: 16, most_nights: 7, counts: "night" }], "max").ok);
  assert.ok(B.L.addHome({ service: s.flat, owner: "hal", manager: "max", kind: "flat", at: { lat: 48856600, lon: 2352200 } as never, street: "Rue A", has: ["kitchen"], limit: { nights: 120, per: "year" }, licence: "P-1" }, "max").ok); assert.ok(B.L.setLong(s.flat, 1000, 2500, "max").ok);
  B.did(); assert.equal(B.R[0]!.waits, 1); assert.equal(B.R[1]!.waits, 2); await B.sync(); assert.equal(B.R[0]!.waits + B.R[1]!.waits, 0); await A.sync(); assert.equal(A.T.taxes.get(s.place)![0]!.name, "City tax"); assert.equal(A.L.homes.get(s.flat)!.street, "Rue A");

  // no internet at the front desk: a guest walks in, sleeps two nights, eats, and pays a part in cash and the rest by card
  await A.off(); now += 7 * H; const h = A.B.hold(s.room, nights, { customer: "Rosa Diaz", source: "front_desk" }); assert.equal(h.quote!.total, 21000, "two nights at 100.00 and 2 guests x 2 nights x 2.50"); const id = h.id!; assert.ok(A.B.book(id).ok); assert.equal(A.B.arrive(id, s.place, "dee").answer, "ok");
  assert.ok(A.T.open(id, "dee").ok); assert.ok(A.T.add({ key: "a-1", booking: id, kind: "food", name: "Breakfast", n: 2, each: 1500, by: "dee" }).ok); assert.ok(A.T.pay({ key: "a-2", booking: id, who: "guest", way: "cash", amount: 4000, by: "dee" }).ok); assert.ok(A.T.pay({ key: "a-3", booking: id, who: "guest", way: "card", amount: 20000, by: "dee" }).ok);
  assert.ok(A.T.room(s.rooms[2]!, "dirty", "dee").ok); A.did(); assert.equal(A.R[0]!.waits, 7, "two nights, a tax, breakfast, two payments and a room"); assert.equal(A.T.bill(id).left, 20000, "210.00 and 30.00 less 40.00 in cash: the card waits for its provider");
  // the other desk closes the same room meanwhile
  now += 60; assert.ok(B.T.room(s.rooms[2]!, "closed", "max").ok); B.did(); await B.sync();
  A.on(); now += 60; await A.sync(); assert.deepEqual(no, ["A:rooms:changed"], "the room was changed by somebody else: theirs stays, and the desk is told"); assert.equal(A.T.rooms.get(s.rooms[2]!)!.state, "closed"); assert.equal(A.R[0]!.waits, 0);
  await B.sync(); const b = B.B.bookings.find((x) => x.customer === "Rosa Diaz")!, bill = B.T.bill(b.id); assert.equal(b.id.length, 36); assert.deepEqual([bill.items.length, bill.total, bill.left], [4, 24000, 20000], "both desks have one bill"); assert.equal(A.B.get(id)!.id, b.id); assert.equal(A.T.bill(b.id).total, 24000);

  // only the cloud writes the provider's yes
  assert.ok((await ask("provider", "", "paid", { app: "hotel", c: "paid", id: "a-3", ref: "pay_1" }, now)).ok); await A.sync(); await B.sync(); assert.equal(A.T.bill(b.id).left, 0); assert.equal(B.T.bill(b.id).left, 0);
  assert.ok(B.T.pay({ key: "b-1", booking: b.id, who: "guest", way: "card", amount: 100, by: "max", ref: "made-up" }).ok); B.did(); await B.sync(); assert.equal(no.at(-1), "B:paid:provider"); assert.equal(B.T.bill(b.id).left, 0);

  // two groups made at two desks without internet never share a name, and a closed browser loses nothing
  await A.off(); await B.off(); const g = (x: typeof A, name: string, day: string): string => { const r = x.T.group({ name, company: name, rooms: [{ service: s.room, ask: { date: day, nights: 1, guests: 1 }, count: 1 }], route: { room: "company" }, source: "front_desk", by: x.B.by }); assert.ok(r.ok, r.why); x.did(); return r.id!; };
  const ga = g(A, "Acme", "2026-12-20"), gb = g(B, "Bolt", "2026-12-21"); assert.notEqual(ga, gb); assert.ok(A.T.name(ga, A.T.groups[0]!.bookings[0]!, "Ada Eze", "dee").ok); A.did(); await new Promise((r) => setTimeout(r, 5));
  A.on(); B.on(); now += 60; const A2 = desk("A", "dee", 2); assert.equal(A2.R[0]!.waits, 1); await A2.sync(); await B.sync(); await A2.sync(); assert.deepEqual(A2.T.groups.map((x) => x.name).sort(), ["Acme", "Bolt"]); await B.sync();
  const acme = B.T.groups.find((x) => x.name === "Acme")!; assert.equal(acme.bookings[0]!.length, 36); assert.equal(acme.names.get(acme.bookings[0]!), "Ada Eze"); assert.equal(B.B.get(acme.bookings[0]!)!.customer, "Acme"); assert.equal(no.length, 2, no.join());

  // a stay that is cut short changes the bill everywhere, also what is taken off it
  now = s.t + D + 2 * H; const p = A2.T.earlyPrice(b.id, "2026-12-09")!; assert.deepEqual([p.slept, p.back], [1, 10500], "one night of 100.00 and its tax of 5.00 are not used"); assert.ok(A2.T.leaveEarly(b.id, "2026-12-09", 10500, "dee").ok); A2.did(); await A2.sync(); await B.sync(); assert.deepEqual([B.T.bill(b.id).items.length, B.T.bill(b.id).total], [3, 13500]); assert.equal(no.length, 2, no.join());
}
