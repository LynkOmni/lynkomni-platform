/** Days of an organiser: a manager's desk, a counter that is without internet for a while, and buyers on their phones (ts/src/showcloud.ts, ts/src/showpage.ts). tools/shows_play_vectors.py
 *  plays it against the real cloud and writes down every answer; ts/test/showcloud.test.ts plays it again against what was written down. Every expected figure is worked by hand beside it. */
import assert from "node:assert/strict";
import type { BdAnswer } from "../src/bookcloud.js";
import type { BcLook } from "../src/bookcust.js";
import type { EvSection } from "../src/eventlive.js";
import { ShowDesk, ShowRide } from "../src/showcloud.js";
import { spHouse } from "../src/showpage.js";

export interface SyScene { business: string; t: number; people: { id: string; role: string }[] }
export type SyAsk = (who: string, m: string, op: string, a: Record<string, unknown>, t: number) => Promise<BdAnswer>;
const H = 3600, secs = (): EvSection[] => [{ id: "A", level: 1, kind: "seat", side: "any", rows: [{ id: "A", seats: 6 }, { id: "B", seats: 6 }], room: 0, phases: [{ n: 2, price: 5000 }, { n: 0, price: 6000 }] }, { id: "Lawn", level: 2, kind: "stand", side: "any", rows: [], room: 30, phases: [{ n: 0, price: 2000 }] }];

export async function showPlay(s: SyScene, ask: SyAsk): Promise<void> {
  let now = s.t, k = 0, c = 0; const no: string[] = [], net = new Map<string, boolean>(), box = new Map<string, string | null>(), quiet = async (): Promise<void> => { for (let i = 0; i < 60; i++) await new Promise((r) => setTimeout(r, 0)); }, copy = (a: unknown): Record<string, unknown> => JSON.parse(JSON.stringify(a)) as Record<string, unknown>;
  const desk = (dev: string, by: string, run = 1) => { net.set(dev, true); const X = new ShowDesk(s.business, s.people.map((p) => ({ ...p })), () => `D${1000 + ++c}`, async (op, a) => { if (!net.get(dev)) throw new Error("no net"); return ask(by, s.business, op, copy(a), now); }, { now: () => now, after: () => undefined, refused: (op, why) => no.push(`${dev}:${op}:${why}`), key: () => `${dev}${run}k${++k}`, device: () => `device-${dev}`, keep: (x) => void box.set(dev, x), kept: () => box.get(dev) ?? null }); X.who(by); return { X, S: X.S, sync: async (): Promise<void> => { while (!(await X.flush())) await quiet(); }, net: async (on: boolean): Promise<void> => { net.set(dev, on); await quiet(); } }; };
  const w = (x: string, v: Record<string, string | number> = {}): string => `${x}(${Object.values(v).join("|")})`, look = { t: w, esc: (x: string) => x, icon: () => "", lang: "en", locale: "en", money: (n: number, y: string) => `${y}${n}`, num: (n: number) => String(n) } as unknown as BcLook;
  const phone = (me: string) => {
    const paid: { order: string; amount: number; code: string }[] = []; let P: ReturnType<typeof spHouse>; const R = new ShowRide(async (m, op, a) => { if (net.get(me) === false) throw new Error("no net"); return ask(me, m, op, copy(a), now); }, { now: () => now, after: () => undefined, refused: (x) => P.refused(x), key: () => `${me}-${++k}` });
    P = spHouse({ look: () => look, me, by: "", online: () => net.get(me) ?? true, now: () => now, zone: () => "UTC", currency: () => "USD", unit: () => 100, code: () => "", live: { C: R, paying: (order, amount, code) => void paid.push({ order, amount, code }), draw: () => undefined } }); const html = (): string => { const x = P.html(); assert.ok(!/undefined|NaN/.test(x), x.match(/.{40}(undefined|NaN)/)?.[0]); return x; };
    return { P, R, paid, html, seen: async (): Promise<string> => { html(); await quiet(); return html(); }, again: async (): Promise<void> => { await R.open(s.business); }, go: async (a: string): Promise<void> => { P.act(a); await quiet(); }, pays: async (): Promise<void> => { const x = paid.at(-1)!; assert.ok((await ask("", s.business, "paid", { order: x.order, amount: x.amount, ref: `pay_${++k}` }, now)).ok); await R.open(s.business); } };
  };
  const A = desk("A", "dee"), B = desk("B", "max"); await B.sync();

  // the manager puts a concert and a film on sale; the counter has them after its next turn
  const show = B.S.addEvent({ name: "Harbour Concert", at: s.t + 34 * H, limit: 4, sections: secs() }, "max").id!, film = B.S.addEvent({ name: "The Paper River", kind: "cinema", at: s.t + 20 * H, back_h: 1, limit: 8, less: { kids: 5000, seniors: 8000 }, sections: [secs()[0]!] }, "max").id!; assert.ok(B.S.most(100, "max").ok); await B.sync(); assert.deepEqual(no, []); assert.ok(Number(show.slice(1)) > 1_000_000, "names from the desk's own block"); await A.sync(); assert.deepEqual([...A.S.events.values()].map((e) => e.name), ["Harbour Concert", "The Paper River"]); assert.equal(A.X.currency, "RWF");

  // Ann takes three seats side by side; the third is in the next price
  const ann = phone("ann"), bob = phone("bob"), cat = phone("cat"); ann.P.start("event"); assert.ok(ann.html().includes("data-wait-area")); await quiet(); let h = ann.html(); assert.ok(h.includes("Harbour Concert") && h.includes("Harbour Hall") && h.includes("RWF2000") && !h.includes("Paper River")); await ann.go(`one:${s.business}:${show}`); ann.P.input("n", "3", false); h = ann.html(); assert.ok(h.includes("A1, A2, A3") && h.includes("RWF16000"), "two at 5 000 and one at 6 000"); await ann.go("pay"); assert.equal(ann.paid[0]!.amount, 16000); h = ann.html(); assert.ok(h.includes("bc_held(") && !h.includes("bc-code")); const order = ann.paid[0]!.order; await ann.pays(); h = await ann.seen(); assert.equal(h.split("bc-code").length, 4, "one code for each ticket"); assert.ok(h.includes("bc_paid(RWF16000)")); assert.equal(ann.P.coming().length, 1);

  // the counter loses the internet, sells two for cash and lets one in; Bob buys the same seat on his phone meanwhile
  await A.sync(); await A.net(false); now += 300; const sold = A.S.sell(show, "A", "Rosa Diaz", { seats: ["B1", "B2"], key: "x" }, "dee"); assert.ok(sold.ok, sold.why); assert.equal(sold.total, 12000); assert.equal(A.S.sell(show, "A", "Noor Ali", { seats: ["B6"], key: "y" }, "dee").total, 6000); const mine = Object.values(sold.codes!); assert.ok(A.S.scan(A.S.digest(mine[0]!), show, "dee").ok); assert.equal(A.S.scan(A.S.digest(mine[0]!), show, "dee").why, "used"); assert.equal(A.X.waits, 3);
  bob.P.start("event"); await quiet(); await bob.go(`one:${s.business}:${show}`); bob.P.input("n", "1", false); bob.html(); bob.P.S.seats = ["B6"]; await bob.go("pay"); await bob.pays(); assert.equal([...bob.R.orders.values()][0]!.state, "booked");
  now += 300; await A.net(true); await A.sync(); assert.deepEqual(no, ["A:sell:taken"], "the desk is told that Noor's place was gone"); no.length = 0;
  const rosa = [...A.S.orders.values()].find((o) => o.customer === "Rosa Diaz")!; assert.equal(A.S.tickets.get(rosa.tickets[0]!)!.state, "in"); assert.ok(A.S.scan(A.S.digest(mine[1]!), show, "dee").ok, "her code is good after the cloud has it"); assert.equal(A.S.cancel(rosa.id, "dee").why, "state");

  // Ann passes one ticket on for less than she paid; Cat pays the partner, and that comes back to Ann
  await ann.go("open:pass"); ann.P.input("price", "half", false); assert.ok(ann.html().includes("RWF2500")); await ann.go("pass"); h = ann.html(); const link = /ticket#([^<]+)</.exec(h)![1]!; assert.ok(h.includes("bc_e_link()")); assert.ok(await cat.P.opened(`#${link}`)); h = cat.html(); assert.ok(h.includes("RWF2500") && h.includes("Harbour Concert") && !h.includes("ann")); await cat.go("take"); assert.equal(cat.paid[0]!.amount, 2500); await cat.pays(); h = await cat.seen(); assert.ok(h.includes("bc-code") && h.includes("A1")); await ann.again(); h = await ann.seen(); assert.ok(h.includes("bc_back_waits(RWF2500)") && h.includes("A2, A3") && !h.includes("bc_e_link()")); assert.ok(!(await cat.P.opened(`#${link}`)), "a link is good once"); assert.equal(cat.P.S.why, "bo_why_already");
  // a link that is kept back opens nothing
  await ann.go(`order:${order}`); await ann.go("open:pass"); ann.P.input("price", "free", false); await ann.go("pass"); const two = /ticket#([^<]+)</.exec(ann.html())![1]!; await ann.go(`unlink:${ann.R.orders.get(order)!.gives[0]!.id}`); assert.ok(!(await bob.P.opened(`#${two}`)));

  // the film can be given back until an hour before; the concert cannot
  bob.P.start("cinema"); await quiet(); await bob.go(`one:${s.business}:${film}`); bob.P.input("adults", "1", false); bob.P.input("kids", "1", false); h = bob.html(); assert.ok(h.includes("bo_free_until(") && h.includes("RWF7500") && h.includes("bc_m_seniors()"), "a child pays half of 5 000"); await bob.go("pay"); await bob.pays(); await bob.go("open:cancel"); assert.ok(bob.html().includes("bc_cancel_free(RWF7500)")); await bob.go("cancel"); h = bob.html(); assert.ok(h.includes("bo_s_cancelled()") && h.includes("bc_back_waits(RWF7500)")); await ann.go(`order:${order}`); assert.ok(!ann.html().includes("open:cancel"));

  // the concert moves: Ann comes, Bob takes his money; then it falls away and Ann has hers
  await B.sync(); assert.equal(B.S.moveTo(show, s.t + 100 * H, "max").told, 4, "Ann, Rosa, Bob and Cat"); await B.sync(); await ann.again(); assert.ok(ann.html().includes("bc_e_moved(")); await ann.go("choose:day"); assert.ok(!ann.html().includes("bc_e_moved(")); const his = [...bob.R.orders.values()].find((o) => o.event.id === show)!.id; await bob.again(); await bob.go(`order:${his}`); await bob.go("choose:money"); assert.ok(bob.html().includes("bc_back_waits(RWF6000)")); await B.sync(); assert.ok(B.S.off(show, "max").ok); await B.sync(); await ann.again(); h = ann.html(); assert.ok(h.includes("bc_e_off()") && h.includes("bc_back_waits(RWF16000)"), "13 500 still paid and 2 500 from Cat");
  // cash goes back at the counter; the number of the house is never passed
  await A.sync(); assert.ok(A.X.cashBack(rosa.id).ok); await A.sync(); assert.equal(A.X.money.get(rosa.id)?.owed ?? 0, 0); assert.ok(A.S.peopleIn(99, "dee").ok); assert.equal(A.S.peopleIn(2, "dee").why, "full"); await A.sync();
  // without internet a phone still shows what it had, and says so
  net.set("ann", false); ann.P.act("back"); ann.P.start("event"); h = await ann.seen(); assert.ok(h.includes("bc_none()") && ann.P.coming().length === 0);
  // a desk that is started again goes on where it was
  const more = desk("A", "dee", 2); await more.sync(); assert.deepEqual([more.S.orders.size, more.S.tickets.size, more.S.house.in], [A.S.orders.size, A.S.tickets.size, 99]); assert.equal(more.X.waits, 0); assert.deepEqual(no, []);
}
