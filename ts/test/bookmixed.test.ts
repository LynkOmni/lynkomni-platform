/** One order of many services on the customer page (ts/src/bookmixed.ts) and the sentence that opens it, in every language of the register. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { bcWords } from "../src/bookcust.js";
import { BOOKFIND } from "../src/bookfind.generated.js";
import { mxRead } from "../src/bookmix.js";
import type { BfListing, BfSvc } from "../src/bookfind.js";
import { LiveFind } from "../src/bookfind.js";
import { LiveBooking, bkAt, bkDay } from "../src/booklive.js";
import { MixPart } from "../src/bookmixed.js";

const root = new URL("../../../web/bookcust/", import.meta.url), en = JSON.parse(readFileSync(new URL("strings.en.json", root), "utf8")) as Record<string, string>;
const T = (w: Record<string, string>) => (k: string, v?: Record<string, string | number>): string => (w[k] ?? k).replace(/\{(\w+)\}/g, (_, x: string) => String(v?.[x] ?? ""));
const DAY = "2027-06-03", zone = "Africa/Kigali", start = bkAt(DAY, 480, zone);
function world(online = { on: true }): { m: MixPart; F: LiveFind; codes: Map<string, string>; now: { t: number } } {
  const now = { t: start }, B = new LiveBooking([{ id: "o", role: "owner" }], () => now.t, { code: () => `C${codes.size + Math.random()}`, digest: (x) => x }), F = new LiveFind(B), codes = new Map<string, string>(), place = B.addPlace("Town", zone, "o").id!;
  const add = (id: string, svc: BfSvc, kind: string, price: number, at: [number, number], x: object = {}, checked = true): void => {
    const units = ["a", "b"].map((n) => B.addUnit({ place, name: n, kind: kind === "stay" ? "room" : "person", fits: 4, hours: null, by: "o" } as never).id!), s = B.addService({ place, name: id, kind: kind as never, way: kind === "stay" ? "nights" : kind === "transfer" ? "thing" : "time", price, currency: "USD", by: "o", needs: [units], ...x } as never); assert.ok(s.ok, JSON.stringify(s));
    F.listings.push({ id, svc, service: s.id!, name: id, handle: id, metres: 100, stars: { n: 0, tenths: null }, source: "direct", checked, needs: [], at } as BfListing);
  };
  add("far_inn", "hotel", "stay", 3000, [0, 90000]); add("near_inn", "hotel", "stay", 5000, [0, 2000]); add("near_cheap", "hotel", "stay", 4000, [0, 3000]); add("fake", "hotel", "stay", 100, [0, 0], {}, false);
  add("clinic", "appointment", "appointment", 2000, [0, 0], { minutes: 30, step: 30 }); add("cab", "local", "transfer", 400, [0, 0], { minutes: 30, step: 30 }); add("cab2", "local", "transfer", 700, [0, 0], { minutes: 30, step: 30 });
  const m = new MixPart({ look: () => ({ t: T(en), esc: (s: string) => s, icon: () => "", lang: "en", locale: "en", money: (n: number) => `$${n / 100}`, num: (n: number) => String(n) }) as never, me: "me", by: "o", online: () => online.on, now: () => now.t, zone: () => zone, currency: () => "USD", unit: () => 100, code: () => "X", find: () => F, keep: (id, c) => { codes.set(id, c); } });
  return { m, F, codes, now };
}
test("a sentence with two services is one order: the cheap room near the clinic, and a taxi that overlaps nothing", () => {
  const { m, F, codes } = world(); assert.equal(m.read("a room tomorrow"), false); assert.ok(m.read("cheap room near the clinic tomorrow and a taxi for 2"));
  assert.deepEqual(m.S.rows.map((r) => [r.svc, r.date, r.near, r.cheap, r.guests]), [["hotel", bkDay(DAY, 1), "appointment", true, 2], ["local", bkDay(DAY, 1), "", false, 2]]); assert.match(m.html(), /near_cheap/); assert.doesNotMatch(m.html(), /far_inn|fake/);
  const p = m.act("pay"); if (p?.do !== "pay") throw new Error("no pay"); assert.equal(p.amount, 4400); assert.ok(m.paid(p.order, 4400, "r1")); assert.equal(m.paid(p.order, 4400, "r1"), false); assert.equal(codes.size, 2); assert.equal(m.owing(p.order), 0); assert.equal(m.orders.get(p.order)!.parts!.length, 2);
  assert.ok(F.book.bookings.every((b) => b.state === "confirmed")); assert.deepEqual(m.act("back"), { do: "mine" }); assert.deepEqual(m.act(`ticket:${F.book.bookings[0]!.id}`), { do: "ticket", id: F.book.bookings[0]!.id });
});
test("one part is lost after paying: only its money goes back, and the other place is booked only after a yes", () => {
  const { m, F } = world(); m.read("room near doctor tomorrow and a taxi"); const p = m.act("pay"); if (p?.do !== "pay") throw new Error("no pay"); const o = m.orders.get(p.order)!; assert.equal(p.amount, 5400);   // 50.00 and 4.00
  F.book.cancel(o.parts![0]!.id, "business", "o"); assert.ok(m.paid(o.id, 5400, "r")); assert.equal(m.owing(o.id), 5000); assert.equal(m.owing(o.id), 0); assert.equal(o.back, 5000); assert.deepEqual(o.parts!.map((x) => x.svc), ["local"]); const lost = F.book.bookings[0]!.id;
  const n = F.book.bookings.length; assert.match(m.html(), /near_cheap/); const y = m.act(`yes:${lost}`); if (y?.do !== "pay") throw new Error("no pay"); assert.equal(y.amount, 4000); assert.equal(F.book.bookings.length, n + 1); assert.equal(m.act(`yes:${lost}`), null);
});
test("nothing is kept half: a part taken meanwhile frees the others, a late payment goes back, and leaving frees the places", () => {
  const { m, F, now } = world(); m.read("room tomorrow and a taxi"); let p = m.act("pay"); if (p?.do !== "pay") throw new Error("no pay"); m.act("back"); assert.ok(F.book.bookings.every((b) => b.state === "released")); assert.equal(m.S.at, "list");
  p = m.act("pay"); if (p?.do !== "pay") throw new Error("no pay"); now.t += 4000; F.book.tick(); assert.equal(m.act("payagain"), null); assert.equal(m.S.why, "bo_why_over"); assert.equal(m.paid(p.order, p.amount, "late"), false);
});
test("changing, taking out, adding and working without internet", () => {
  const net = { on: true }, { m } = world(net); m.read("room tomorrow and a taxi"); const pay = (): number => { const p = m.act("pay"); if (p?.do !== "pay") return -1; m.act("back"); return p.amount; }; assert.equal(pay(), 5400 - 2000);   // the cheapest is not asked for: the best for you, 30.00 and 4.00
  m.act("open:row:1"); const key = /pick:1:(cab2~\d+)/.exec(m.html())![1]!; m.act(`pick:1:${key}`); assert.equal(pay(), 3700); m.input("nights0", "2"); assert.equal(pay(), 6700); m.input("add", "appointment"); assert.equal(pay(), 8700); m.input("add", "flight"); assert.equal(m.S.rows.length, 3); m.act("out:0"); assert.equal(pay(), 2700);
  net.on = false; assert.equal(pay(), -1); assert.match(m.html(), /disabled/); net.on = true; m.input("guests0", "50"); assert.equal(pay(), -1); m.act("out:0"); assert.deepEqual(m.act("out:0"), { do: "home" });
});
test("a suggested trip that was kept is paid once, and leaving the page gives nothing up", () => {
  const { m, F, now } = world(), hold = (s: string, date: string): string => { const l = F.listing(s)!, x = F.on(l, date, { guests: 1, nights: 1 })!; return F.book.hold(l.service, x.ask, { customer: "me", source: "lynkbooking" }).id!; }, ids = [hold("near_inn", bkDay(DAY, 1)), hold("cab", bkDay(DAY, 1))];
  assert.equal(m.adopt([ids[0]!]), false); assert.equal(m.adopt([...ids, "x"]), false); assert.ok(m.adopt(ids)); assert.deepEqual(m.act("back"), { do: "mine" }); assert.ok(F.book.bookings.every((b) => b.state === "held")); const p = m.act("payagain"); if (p?.do !== "pay") throw new Error("no pay"); assert.equal(p.amount, 5400); assert.ok(m.paid(p.order, 5400, "r")); assert.ok(F.book.bookings.every((b) => b.state === "confirmed"));
  assert.ok(m.adopt([hold("near_inn", bkDay(DAY, 3)), hold("cab", bkDay(DAY, 3))])); now.t += 4000; F.book.tick(); assert.deepEqual(m.act("payagain"), { do: "mine" });
});
test("every language: its own words for near, cheap and and are read in one sentence", () => {
  const bad: string[] = [], AFTER = BOOKFIND.mix.near_after as readonly string[];
  for (const f of readdirSync(new URL("i18n/", root))) {
    const lang = f.replace(".json", ""), raw = JSON.parse(readFileSync(new URL(`i18n/${f}`, root), "utf8")) as Record<string, Record<string, string>> & Record<string, string>, w = (raw["texts"] ?? raw) as Record<string, string>; if (!w["bc_w_near"]) { bad.push(`${lang}: no words`); continue; }
    const t = T(w), l = (k: string): string[] => t(k).split(/[,،、，፣]/).map((x) => x.trim()), one = (k: string): string => l(k)[0]!, base = lang.split("-")[0]!, sp = (BOOKFIND.mix.no_spaces as readonly string[]).includes(base) ? "" : " ";
    const near = AFTER.includes(base) ? [one("bc_w_appointment"), one("bc_w_near"), one("bc_w_hotel")] : [one("bc_w_hotel"), one("bc_w_near"), one("bc_w_appointment")], text = [one("bc_w_cheap"), ...near, one("bc_w_joins"), one("bc_w_local")].join(sp);
    const r = mxRead(text, { ...bcWords({ t, lang }, DAY, "USD", 2), near: l("bc_w_near"), cheap: l("bc_w_cheap"), joins: l("bc_w_joins") }); if (JSON.stringify(r.map((x) => [x.svc, x.near, x.cheapest])) !== '[["hotel","appointment",true],["local","",false]]') bad.push(`${lang}: ${text} → ${JSON.stringify(r)}`);
  } assert.deepEqual(bad, []);
});
