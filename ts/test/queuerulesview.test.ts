/** The owner's rules on the desk and its pages (LynkQueue, EVERY OPTION piece 1). Worked by hand; the shared cases are in queuerules.test.ts. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { QueueDesk, quKioskView } from "../src/queuedesk.js";
import { QueueRulesPage } from "../src/queuerulesview.js";

const PLAN = { price_usd: 0, places_included: 3, extra_place_cents: 1000, max_places: 10, tickets_per_place_month: 3000, sections_per_place: null, counters_per_place: 15, staff_accounts: 15, basic_phone: true, lynkchat_way: true, appointments: true, send_to: true, own_hardware: true, busy_forecast: true, own_logo: true, reports: "full", history_months: 24 } as any;
const make = () => { let now = new Date(2027, 0, 4, 9, 0).getTime();                       // a Monday, 09:00
  const d = new QueueDesk(() => undefined, { free: PLAN, plus: PLAN, pro: PLAN, max: PLAN } as any, () => now), p = new QueueRulesPage(d, () => "en"), ctx = { online: true, partner: true, pairCode: () => "x", redraw: () => undefined };
  const L = { t: (k: string, v?: Record<string, unknown>) => `${k}${v ? JSON.stringify(v) : ""}`, icon: () => "", clock: () => "", money: () => "", online: true, partner: true, mayManage: true, place: "P", powered: "" } as any;
  return { d, p, L, act: (a: string) => d.act(a, ctx), go: (h: number) => { now += h * 3_600_000; } }; };
test("typed, checked and kept: a wrong number is named, and nothing of it is kept", () => {
  const { d, p, L, act } = make(); act("qu:r:open:SRV"); d.input("qu:r:most~SRV", "0"); d.input("qu:r:note~SRV", " Bring your card "); act("qu:r:save:SRV"); assert.equal(d.sec("SRV")!.rule, undefined); assert.match(p.section("SRV", L), /ppl_ql_e_num\{&quot;a&quot;:&quot;1&quot;,&quot;b&quot;:&quot;5,000&quot;\}/);
  d.input("qu:r:most~SRV", "٤"); d.input("qu:r:usual~SRV", "12"); act("qu:r:save:SRV"); assert.deepEqual(d.sec("SRV")!.rule, { most: 4, usual: 12, note: "Bring your card" }); assert.equal(d.sec("SRV")!.avg, 12); assert.match(p.section("SRV", L), /ppl_ql_saved/);
  assert.ok(d.issue("SRV", false, "reception")); assert.equal(d.given("SRV"), 3); assert.ok(d.issue("SRV", false, "reception")); assert.equal(d.closedWhy("SRV"), "day_full"); assert.equal(d.issue("SRV", false, "kiosk"), null);      // two were there from the start
});
test("no new tickets, off the kiosk, and a group", () => {
  const { d, L, act } = make(); act("qu:r:stop:PAY"); assert.equal(d.closedWhy("PAY"), "no_new_tickets"); assert.match(quKioskView(d, L), /ppl_qu_stopped/); act("qu:r:stop:PAY"); assert.equal(d.closedWhy("PAY"), ""); act("qu:r:kiosk:PAY"); assert.doesNotMatch(quKioskView(d, L), /qu:kiosk:PAY/);
  act("qu:r:open:CLT"); d.input("qu:r:group~CLT", "Papers"); act("qu:r:save:CLT"); const k = quKioskView(d, L); assert.ok(k.indexOf("Papers") > k.indexOf("qu:kiosk:SRV") && k.indexOf("Papers") < k.indexOf("qu:kiosk:CLT")); d.mayManage = false; act("qu:r:stop:SRV"); assert.equal(d.closedWhy("SRV"), "");
});
test("closed on Tuesday, open late on Wednesday", () => {
  const { d, act, L, go } = make(); act("qu:r:open:SRV"); act("qu:r:days:SRV"); act("qu:r:day:SRV~1"); d.input("qu:r:day~SRV~2~0", "1200"); d.input("qu:r:day~SRV~2~1", "120"); act("qu:r:save:SRV"); assert.equal(d.closedWhy("SRV"), ""); const one = d.issue("SRV", false, "reception")!;
  go(24); assert.equal(d.closedWhy("SRV"), "section_closed"); assert.match(quKioskView(d, L), /ppl_qu_closed_today/); go(24); assert.match(quKioskView(d, L), /ppl_qu_closed\{[^}]*20:00/); go(12); assert.equal(d.closedWhy("SRV"), ""); go(4); assert.equal(d.left(d.sec("SRV")!), 60); assert.equal(one.until! - Math.floor(one.at / 60_000), 24 * 60 - 9 * 60 + 24 * 60 + 1200);
});
test("whoever has waited longest, and only the counter's own names", () => {
  const { d, act, p, L } = make(), c = d.counters[1]!; act("qu:cstate:" + d.counters[0]!.id + ":closed"); for (const x of d.tickets) x.state = "left";                          // the ready samples leave
  const a = d.issue("SRV", false, "reception")!; a.at -= 600_000; const b = d.issue("PAY", false, "reception")!; assert.deepEqual(d.order(c.sections), [b.id, a.id]); act("qu:r:way:longest"); assert.deepEqual(d.order(c.sections), [a.id, b.id]); assert.match(p.calling(L), /aria-pressed="true"[^>]*><strong>ppl_ql_w_longest/);
  act("qu:r:hadd"); assert.deepEqual(d.calling.hours, [[540, 720, "longest"]]); act("qu:r:way:list"); assert.deepEqual(d.order(c.sections), [a.id, b.id]); act("qu:r:hoff:0"); assert.deepEqual(d.order(c.sections), [b.id, a.id]);
  d.input(`qu:r:cname~${c.id}`, "Room  4"); assert.equal(c.name, "Room 4"); d.input(`qu:r:cname~${c.id}`, " "); assert.equal(c.name, undefined);
});
