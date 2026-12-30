/** At the counter and at reception on the desk (LynkQueue, EVERY OPTION piece 2); the keeper's twin tests are tests/test_queue_counter.py. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { QueueDesk, quCounterView, quKioskView, quPhoneView, quReceptionView, quTicketsView } from "../src/queuedesk.js";
import { QueueCounterPage } from "../src/queuecounterview.js";

const PLAN = { price_usd: 0, places_included: 3, extra_place_cents: 1000, max_places: 10, tickets_per_place_month: 3000, sections_per_place: null, counters_per_place: 15, staff_accounts: 15, basic_phone: true, lynkchat_way: true, appointments: true, send_to: true, own_hardware: true, busy_forecast: true, own_logo: true, reports: "full", history_months: 24 } as any;
function make() {
  let now = new Date(2027, 0, 4, 9, 0).getTime(); const log: string[] = [], d = new QueueDesk((x) => { log.push(x); }, { free: PLAN, plus: PLAN, pro: PLAN, max: PLAN } as any, () => now), p = new QueueCounterPage(d, (n) => `https://shop.lynkomni.com/x/queue#${n}`, "m1");
  for (const x of d.tickets) x.state = "left"; const ctx = { online: true, partner: true, pairCode: () => "x", redraw: () => undefined }, L: any = { t: (k: string, v?: Record<string, unknown>) => `${k}${v ? JSON.stringify(v) : ""}`, icon: () => "", clock: () => "", money: () => "", online: true, partner: true, mayManage: true, place: "P", powered: "" };
  L.more = { serving: (c: any, tk: any) => p.serving(c, tk, L), free: (c: any) => p.free(c, L), reception: () => p.reception(L), given: (tk: any) => p.given(tk, L) };
  return { d, p, L, log, c1: d.counters[0]!, c2: d.counters[1]!, act: (a: string) => d.act(a, ctx), min: (n: number) => { now += n * 60_000; }, give: (sc: string) => d.issue(sc, false, "reception")! };
}
test("several sections in one visit, chosen in order on the kiosk and on the phone: one ticket goes on by itself", () => {
  const { d, L, act, log, c2 } = make(); act("qu:visit"); act("qu:vadd:PAY"); act("qu:vadd:SRV"); assert.match(quKioskView(d, L), /qu:vadd:PAY" aria-pressed="true"/); act("qu:vgo:kiosk"); const tk = d.tk(d.kioskDone)!; assert.deepEqual([tk.section, tk.then], ["PAY", ["SRV"]]); assert.match(quKioskView(d, L), /ppl_qu_then/);
  act(`qu:call:${c2.id}`); act(`qu:served:${c2.id}`); assert.deepEqual([tk.section, tk.state, tk.then], ["SRV", "waiting", []]); assert.ok(!log.includes("TicketServed")); act(`qu:call:${c2.id}`); act(`qu:served:${c2.id}`); assert.equal(tk.state, "served"); assert.equal(log.filter((x) => x === "TicketServed").length, 1);
  act("qu:visit"); act("qu:vadd:CLT"); act("qu:vadd:PAY"); act("qu:vadd:CLT"); act("qu:vadd:CLT"); act("qu:vgo:phone"); assert.deepEqual([d.tk(d.phone.ticket)!.section, d.tk(d.phone.ticket)!.then], ["PAY", ["CLT"]]);
});
test("set aside for a form, back again, paperwork and serving someone at once", () => {
  const { d, L, act, c1, give, min } = make(), a = give("SRV"), b = give("SRV"); d.phone.ticket = a.id; act(`qu:call:${c1.id}`); act(`qu:aside:${c1.id}`); assert.equal(d.placeOf(a), null); assert.match(quPhoneView(d, L), /ppl_qu_aside_you/); act(`qu:call:${c1.id}`); assert.equal(c1.serving, b.id);
  act(`qu:back:${c1.id}:${a.id}`); assert.equal(a.state, "waiting"); d.sec("SRV")!.rule = { paperwork: 3 }; act(`qu:served:${c1.id}`); assert.equal(d.paperwork(c1.id), 180); assert.match(quCounterView(d, L), /ppl_qn_paper\{&quot;m&quot;:3\}/); act(`qu:back:${c1.id}:${a.id}`); assert.equal(c1.serving, a.id); act(`qu:served:${c1.id}`);
  give("SRV"); act(`qu:call:${c1.id}`); assert.equal(c1.serving, null); min(1); act(`qu:ready:${c1.id}`); act(`qu:call:${c1.id}`); assert.ok(c1.serving); act(`qu:served:${c1.id}`); act(`qu:ready:${c1.id}`); assert.ok(d.canServeNow(c1.id, "SRV")); assert.ok(!d.canServeNow(c1.id, "PAY")); act(`qu:now:${c1.id}:SRV`); assert.ok(c1.serving); act(`qu:served:${c1.id}`); give("SRV"); assert.ok(!d.canServeNow(c1.id, "SRV"));
});
test("sent on to one counter, as the last, for later; a wrong number is named", () => {
  const { d, L, act, c1, c2, give, min } = make(), a = give("SRV"), b = give("SRV"), c = give("SRV"); act(`qu:call:${c1.id}`); act("qu:n:more"); d.input(`qu:n:to`, `SRV@${c2.id}`); assert.match(quCounterView(d, L), /qn_place/); d.input("qu:n:after", "300"); act(`qu:n:send:${c1.id}`); assert.match(quCounterView(d, L), /ppl_qn_e_num/); assert.equal(c1.serving, a.id);
  d.input("qu:n:after", ""); act(`qu:n:send:${c1.id}`); assert.deepEqual(d.order(["SRV"], c1.id), [b.id, c.id]); assert.deepEqual(d.order(["SRV"], c2.id), [a.id, b.id, c.id]);
  act(`qu:call:${c1.id}`); act("qu:n:more"); d.input("qu:n:to", `SRV@${c2.id}`); d.input("qu:n:place", "last"); d.input("qu:n:after", "١٠"); act(`qu:n:send:${c1.id}`); assert.deepEqual(d.order(["SRV"], c2.id), [a.id, c.id]); min(10); assert.deepEqual(d.order(["SRV"], c2.id), [a.id, c.id, b.id]);
});
test("booked people, help from the kiosk, off the line with a reason, what was done and the QR", () => {
  const { d, L, act, c1, c2, give, log } = make(); c1.staff = "m1"; assert.match(quReceptionView(d, L), /09:05/); act("qu:arrived:sample1"); const k = d.tk(d.booked[0]!.ticket)!; assert.deepEqual([k.via, k.only], ["appointment", [c1.id]]); assert.deepEqual(d.order(c2.sections, c2.id), []); act("qu:own:" + c1.id); const w = give("SRV"); assert.deepEqual(d.order(c1.sections, c1.id), [k.id]); assert.deepEqual(d.order(c2.sections, c2.id), [w.id]); d.counterPick = c1.id; assert.match(quCounterView(d, L), /ppl_qn_here/);
  act("qu:askhelp"); assert.match(quKioskView(d, L), /ppl_qu_help_sent/); assert.match(quCounterView(d, L), /ppl_qn_help_go/); act("qu:helped"); assert.equal(d.help, null);
  act(`qu:n:off:${w.id}`); assert.match(quReceptionView(d, L), /ppl_qu_off_went_away/); act("qu:n:offwhy:went_away"); assert.equal(w.state, "left"); assert.equal(log.at(-1), "TicketLeft"); assert.match(quTicketsView(d, L), /ppl_qu_did_off.*ppl_qu_off_went_away/);
  d.sec("SRV")!.rule = { done: ["New card", "Asked: other"] }; act(`qu:call:${c1.id}`); act("qu:what:Asked: other"); assert.match(quCounterView(d, L), /aria-pressed="true"[^>]*>Asked: other/); act(`qu:served:${c1.id}`); assert.deepEqual(d.done, { "SRV|Asked: other": 1 }); assert.ok(!JSON.stringify(d.tickets).includes("Asked"));
  const g = give("SRV"); act(`qu:n:phone:${g.id}`); assert.match(quReceptionView(d, L), /<svg class="qr-code"/);
});
