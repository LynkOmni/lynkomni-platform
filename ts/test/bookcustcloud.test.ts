/** The customer's page on a real business (ts/src/bookcust.ts with ts/src/bookcloud.ts): each press asks the cloud and shows its answer. The cloud here is the same engine behind the calls of
 *  services/bookings.py; contract/vectors/booking-door.v1.json holds those calls to the real one. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { BookCloud } from "../src/bookcloud.js";
import { bcAct, bcHtml, bcStart } from "../src/bookcust.js";
import type { BcLook, BcWorld } from "../src/bookcust.js";
import { LiveFind } from "../src/bookfind.js";
import { LiveBooking } from "../src/booklive.js";
import type { BkAsk } from "../src/booklive.js";

const T = Date.UTC(2026, 11, 1, 9) / 1000, M = "biz", wait = (): Promise<void> => new Promise((r) => setTimeout(r, 5));
function page() {
  let n = 0; const E = new LiveBooking([{ id: "o", role: "owner" }], () => T, { code: () => `CODE${++n}`, digest: (x) => `#${x}` }), place = E.addPlace("P", "UTC", "o").id!, room = E.addUnit({ place, name: "1", kind: "room", fits: 4, hours: null, by: "o" }).id!;
  const sv = E.addService({ place, name: "H", way: "nights", kind: "stay", price: 6500, currency: "USD", needs: [[room]], long_hold_s: 7200, by: "o" }).id!, did: string[] = [], why: string[] = [], codes = new Map<string, string>(), P = new LiveBooking([], () => T, { code: () => "", digest: (x) => x });
  const own = (): unknown[] => E.bookings.filter((b) => b.customer === "me").map((b) => ({ ...b, customer: undefined }));
  const C = new BookCloud(async (_, op, a) => {
    const id = a["booking"] as string, ask = a["ask"] as BkAsk;
    if (op === "look") return { ok: true, places: E.places, units: E.units, services: E.services, sessions: [], busy: E.bookings.filter((b) => b.customer !== "me" && b.state === "confirmed").flatMap((b) => b.units.map((unit) => ({ unit, from: b.from, to: b.to }))) };
    if (op === "mine") return { ok: true, bookings: structuredClone(own()) }; if (op === "hold") return { ...E.hold(a["service"] as string, ask, { customer: "me", source: "own_link" }) }; if (op === "book") return { ...E.book(id) }; if (op === "change") return { ...E.change(id, ask, "me") }; if (op === "cancel") return { ...E.cancel(id, "customer", "me") };
    if (op === "share") return { ok: true, id, pay: "secret", until: T + 7200, parts: [{ who: "1", amount: 3250, paid: false }, { who: "2", amount: 3250, paid: false }] }; return { ok: false, why: "none" };
  }, { me: "me", after: () => undefined, refused: (x) => why.push(x), code: (b, c) => void codes.set(b, c) }, P);
  const F = new LiveFind(P); F.listings.push({ id: "h", svc: "hotel", service: `${M}.${sv}`, name: "H", handle: "h", metres: null, stars: { n: 0, tenths: null }, source: "direct", checked: true, needs: [] });
  const w: BcWorld = { cloud: { C, did: (r) => did.push(`${r.do}:${"booking" in r ? r.booking : ""}`) }, F, me: "me", online: true, decimals: 2, currency: "USD", codes, alerts: true, open: () => true, map: null, trips: "", linkCode: () => "", stay: null }, S = bcStart(), L = { t: (k: string) => k, lang: "en", locale: "en", esc: (x: string) => x, icon: () => "", logo: () => "", money: (n: number) => String(n), num: (n: number) => String(n), amountHint: "" } as unknown as BcLook;
  return { L, E, S, w, C, did, why, codes, sv, act: async (a: string) => { const r = bcAct(S, w, a, L, codes, Number); await wait(); return r; } };
}
test("booked at the place, moved to another day and cancelled: every time only as the cloud answered", async () => {
  const p = page(); await p.C.open(M); await p.act("item:h~2026-12-10"); assert.equal(await p.act("there"), null, "the press itself promises nothing"); const id = p.E.bookings[0]!.id;
  assert.deepEqual(p.S.place, { at: "ticket", id }); assert.deepEqual(p.did, [`booked:${id}`]); assert.equal(p.codes.get(id), "CODE1"); await p.act(`move:${id}~2026-12-12`); assert.equal(p.E.get(id)!.ask.date, "2026-12-12"); assert.equal(p.w.F.book.get(id)!.ask.date, "2026-12-12"); assert.equal(p.S.told!.text, "bc_moved");
  await p.act(`cancel:${id}`); assert.equal(p.E.get(id)!.state, "cancelled"); assert.deepEqual(p.did.at(-1), `cancelled:${id}`);
});
test("somebody was faster: nothing is booked, the page says so and shows what is free now", async () => {
  const p = page(); await p.C.open(M); await p.act("item:h~2026-12-10"); p.E.book(p.E.hold(p.sv, { date: "2026-12-10", nights: 1, guests: 1 }, { customer: "x", source: "own_link" }).id!); await p.act("there"); assert.deepEqual(p.why, ["full"]); assert.equal(p.S.place.at, "item"); assert.deepEqual(p.did, []); assert.equal(p.w.F.book.can(`${M}.${p.sv}`, { date: "2026-12-10", nights: 1, guests: 1 }, "me"), "full");
});
test("paying goes to LynkCart's page, and several people see their own part", async () => { const p = page(); await p.C.open(M); await p.act("item:h~2026-12-10"); await p.act("pay"); const id = p.E.bookings[0]!.id; assert.deepEqual(p.did, [`pay:${id}`]); assert.equal(p.E.get(id)!.state, "held"); p.S.shareN = 2; await p.act(`share:${id}`); assert.deepEqual(p.S.shares[id]!.parts.map((x) => [x.amount, x.ref]), [[3250, ""], [3250, ""]]); assert.equal(p.S.shares[id]!.code, "secret"); });
test("without internet a press on a booking does nothing at all", async () => { const p = page(); await p.C.open(M); await p.act("item:h~2026-12-10"); p.w.online = false; await p.act("there"); assert.equal(p.E.bookings.length, 0); });
test("the search asks what is on LynkBooking: waiting is shown, then what it found, and not reached is never 'nothing found'", async () => {
  const p = page(), F = p.w.F, L = p.L; F.listings.length = 0; let reached = false; const row = { listing: `${M}/${p.sv}`, business: M, service: p.sv, svc: "hotel", needs: [], name: "Inn", handle: "inn", what: "H", stars: { n: 3, tenths: 47 } };
  const inner = (p.C as unknown as { call: (m: string, op: string, a: Record<string, unknown>) => Promise<unknown> }).call; (p.C as unknown as { call: unknown }).call = async (m: string, op: string, a: Record<string, unknown>) => { if (op !== "shelf") return inner(m, op, a); if (!reached) throw new Error("no line"); return { ok: true, rows: [row], more: false }; };
  const html = (): string => bcHtml(p.S, p.w, L);
  bcAct(p.S, p.w, "svc:hotel", L, p.codes, Number); await wait(); assert.ok(html().includes("bc:seek") && !html().includes("bc_none"), "not reached: try again");
  reached = true; bcAct(p.S, p.w, "seek", L, p.codes, Number); await Promise.resolve(); assert.ok(html().includes("data-wait-area")); await wait(); assert.equal(F.listings.length, 1); assert.equal(F.listings[0]!.name, "Inn"); assert.ok(html().includes("Inn"));
  assert.equal(F.listings[0]!.service, `${M}.${p.sv}`); reached = false; await p.C.seek("hotel", F.listings); assert.equal(F.listings.length, 1, "what was found stays"); assert.equal(p.why.at(-1), "offline");
});
test("a gift bought on the business's page: the cloud gives LynkCart's page and the code, and an empty amount is asked for", async () => {
  const p = page(); await p.C.open(M); const inner = (p.C as unknown as { call: (m: string, op: string, a: Record<string, unknown>) => Promise<unknown> }).call, asked: unknown[] = []; (p.C as unknown as { call: unknown }).call = async (m: string, op: string, a: Record<string, unknown>) => (op === "gift_buy" ? (asked.push([m, a]), { ok: true, pay: "cart", until: T, gift_code: "ABCDE12345" }) : inner(m, op, a));
  const got: unknown[] = []; p.w.cloud!.did = (r) => void got.push(r); bcAct(p.S, p.w, "shop:h", p.L, p.codes, Number); await wait(); p.S.place = { at: "shop", id: "h" }; if (!p.w.F.listings.length) p.w.F.listings.push({ id: "h", svc: "hotel", service: `${M}.${p.sv}`, name: "H", handle: "h", metres: null, stars: { n: 0, tenths: null }, source: "direct", checked: true, needs: [] });
  bcAct(p.S, p.w, "buygift", p.L, p.codes, (s) => Number(s) || null); assert.ok(p.S.giftForWhy); assert.deepEqual(asked, []); p.S.giftFor = "5000"; bcAct(p.S, p.w, "buygift", p.L, p.codes, Number); await wait(); assert.deepEqual(asked, [[M, { amount: 5000 }]]);
  assert.deepEqual(got, [{ do: "buy", what: "gift", id: "", pay: "cart", code: "ABCDE12345", amount: 5000, name: "bo_gift_code", handle: "h" }]); assert.ok(bcHtml(p.S, p.w, p.L).includes("ABCDE 12345"));
});
test("a deposit on the guest's own card: told before booking, set aside on the partner's page, and every state only as the cloud said", async () => {
  const p = page(), sent: string[] = []; let now: unknown = null, ready = true; const E = p.E, C = new BookCloud(async (_, op, a) => {
    if (op === "look") return { ok: true, places: E.places, units: E.units, services: E.services, sessions: [], busy: [], more: { rules: {}, last: {}, forms: {}, stars: { [p.sv]: { n: 0, tenths: null } }, passes: [], deposits: { [p.sv]: 20000 } } }; if (op === "mine") return { ok: true, bookings: E.bookings.map((b) => ({ ...structuredClone(b), customer: undefined, deposit: { amount: 20000, ready, now } })) };
    if (op === "hold") return { ...E.hold(a["service"] as string, a["ask"] as BkAsk, { customer: "me", source: "own_link" }) }; if (op === "book") return { ...E.book(a["booking"] as string) }; if (op === "deposit_ask") return { ok: true, hold: "code9", amount: 20000 }; return { ok: false, why: "none" };
  }, { me: "me", after: () => undefined, refused: (x) => p.why.push(x), code: (b, c) => void p.codes.set(b, c) }, p.w.F.book);
  p.w.cloud = { C, did: () => undefined, setAside: (b, n, c) => void sent.push(`${b}:${n}:${c}`) }; await C.open(M); await p.act("item:h~2026-12-10"); assert.match(bcHtml(p.S, p.w, p.L), /bc_c_deposit/); await p.act("there"); const id = E.bookings[0]!.id; await C.open(M);
  assert.match(bcHtml(p.S, p.w, p.L), new RegExp(`keep:${id}`)); await p.act(`keep:${id}`); assert.deepEqual(sent, [`${id}:20000:code9`]); p.w.online = false; await p.act(`keep:${id}`); assert.equal(sent.length, 1, "nothing without internet"); p.w.online = true;
  for (const [state, word] of [["held", "bc_c_dep_held"], ["freeing", "bc_k_freeing"], ["freed", "bc_k_freed"], ["taken", "bc_k_taken"], ["refused", "bc_k_refused"]] as const) { now = { amount: 20000, state, taken: 5000 }; await C.open(M); const h = bcHtml(p.S, p.w, p.L); assert.ok(h.includes(word), state); assert.equal(h.includes(`keep:${id}`), state === "refused", state); }
  ready = false; now = null; await C.open(M); assert.match(bcHtml(p.S, p.w, p.L), /bc_k_soon/);
});
