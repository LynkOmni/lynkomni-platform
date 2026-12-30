/** Messages, all places, screens and reports on the desk (LynkQueue, EVERY OPTION piece 3); the cloud's tests are tests/test_queue_manage.py. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { QueueDesk, quCounterView, quDevicesView, quKioskView, quPhoneView, quReportsView, quScreenView, quTicketsView, quReadIn } from "../src/queuedesk.js";
import { QueueManagePage } from "../src/queuemanageview.js";

const PLAN = { price_usd: 0, places_included: 3, extra_place_cents: 1000, max_places: 10, tickets_per_place_month: 3000, sections_per_place: null, counters_per_place: 15, staff_accounts: 15, basic_phone: true, lynkchat_way: true, appointments: true, send_to: true, own_hardware: true, busy_forecast: true, own_logo: true, reports: "full", history_months: 24 } as any, PLANS = { free: PLAN, plus: PLAN, pro: PLAN, max: PLAN } as any;
function make() {
  let now = new Date(2027, 0, 14, 9, 0).getTime(); const d = new QueueDesk(() => undefined, PLANS, () => now), ctx = { online: true, partner: true, pairCode: () => "x", redraw: () => undefined }, L: any = { t: (k: string, v?: Record<string, unknown>) => `${k}${v ? JSON.stringify(v) : ""}`, icon: () => "", clock: () => "09:00", money: () => "", online: true, partner: true, mayManage: true, place: "P", powered: "" };
  const p = new QueueManagePage(d, { look: () => L, locale: () => "en", plans: PLANS, chip: (s) => `[${s}]`, redraw: () => undefined }); L.manage = { live: () => p.live(), screens: () => p.screens(), report: () => p.report() };
  return { d, p, L, act: (a: string) => d.act(a, ctx), min: (n: number) => { now += n * 60_000; } };
}
test("a message to everybody: checked, seen on the phone, kiosk and screen by the right people, and gone by itself", () => {
  const { d, L, act, min } = make(); act("qu:m:kind:own"); act("qu:m:nset"); assert.equal(d.notice, null); assert.match(quTicketsView(d, L), /ppl_qm_e_text/); d.input("qu:m:text", "Gate B"); d.input("qu:m:for", "10"); act("qu:m:nsec:PAY"); act("qu:m:nset"); assert.ok(d.noticeFor("PAY")); assert.equal(d.noticeFor("SRV"), null);
  d.phone.ticket = d.issue("PAY", false, "smartphone")!.id; assert.match(quPhoneView(d, L), /Gate B/); assert.match(quKioskView(d, L), /ppl_sec_pay:<\/strong> <span dir="auto" data-names="off">Gate B/); assert.match(quScreenView(d, L), /Gate B/); d.phone.ticket = d.issue("SRV", false, "smartphone")!.id; assert.doesNotMatch(quPhoneView(d, L), /Gate B/); min(10); assert.equal(d.noticeFor(), null);
  act("qu:m:kind:late"); d.input("qu:m:minutes", "٢٠"); act("qu:m:nsec:PAY"); act("qu:m:nset"); assert.match(quPhoneView(d, L), /ppl_qu_n_late\{&quot;m&quot;:20\}/); act("qu:m:nend"); assert.equal(d.notice, null);
});
test("the screens: their own sections, the last numbers, minutes, a clock and large letters; where the counter is", () => {
  const { d, L, act } = make(), s = d.screens()[0]!, c = d.counters[0]!; c.where = "First floor"; const one = d.issue("CLT", false, "smartphone")!; c.sections = ["CLT"]; d.phone.ticket = one.id; act(`qu:call:${c.id}`); assert.match(quPhoneView(d, L), /called flash.*First floor/s); act(`qu:served:${c.id}`);
  act(`qu:m:ssec:${s.id}~CLT`); for (const k of ["minutes", "clock", "size"]) act(`qu:m:sset:${s.id}~${k}`); d.input(`qu:m:last~${s.id}`, "3"); const h = quScreenView(d, L); assert.match(h, /qs-large/); assert.match(h, /qs-clock">09:00/); assert.ok(h.includes(`ppl_qu_last</strong> <span dir="ltr">${d.number(one)}`)); assert.doesNotMatch(h, /ppl_sec_pay/); assert.match(h, /ppl_wait/); assert.match(quDevicesView(d, L), /ppl_qm_s_large/);
});
test("somebody waits longer than the owner's limit: the people at the counter see it", () => { const { d, L, min } = make(); d.sec("SRV")!.rule = { goal: 10 }; min(10); assert.equal(d.tooLong().length, 0); min(1); assert.deepEqual(d.tooLong().map((x) => [x.section, x.longest, x.limit]), [["SRV", 11, 10]]); assert.match(quCounterView(d, L), /ppl_qu_suggest_open\{&quot;section&quot;:&quot;ppl_sec_srv&quot;,&quot;m&quot;:10\}/); });
test("another place: asked, then done by its own device; without internet it is refused", async () => {
  const { d, L, act } = make(); d.setup = "many_places"; let h = quTicketsView(d, L); const id = [...h.matchAll(/data-act="qu:m:place:([^"]+)"/g)].map((x) => x[1]!)[1]!; act(`qu:m:place:${id}`); h = quTicketsView(d, L); assert.match(h, /ppl_qm_sample/); const a = /data-act="(qu:m:cstate:[^"]+~closed)" >/.exec(h)![1]!; act(a); assert.match(quTicketsView(d, L), /\[sent\]/); await new Promise((r) => setTimeout(r, 1000)); assert.match(quTicketsView(d, L), /\[confirmed\]/);
  L.online = false; const b = /data-act="(qu:m:move:[^"]+)" >/.exec(quTicketsView(d, L))![1]!; act(b); assert.match(quTicketsView(d, L), /\[failed\]/);
});
test("reports: today is the page's own, past days are labelled Sample, and they never count people", () => {
  const { d, L, act } = make(); let h = quReportsView(d, L); assert.match(h, /<td data-label="ppl_qm_c_tickets">2<\/td>/); assert.doesNotMatch(h, /ppl_qm_sample/); d.done = { "SRV|New card": 2 }; assert.match(quReportsView(d, L), /New card/); act("qu:m:span:d7"); act("qu:m:by:day"); h = quReportsView(d, L); assert.equal(h.match(/<tr><td/g)!.length, 8); assert.match(h, /ppl_qm_sample/); assert.doesNotMatch(h, /by_staff/);          // 7 days and the one line of what was done
  act("qu:m:mail"); act("qu:m:send"); assert.match(quReportsView(d, L), /of_send_why_email/); d.input("qu:m:mail", "ama@example.com"); act("qu:m:send"); assert.match(quReportsView(d, L), /\[sent\]/);
});
test("how many come together, names in the reader's language and other places", () => {
  const { d, L, act } = make(); d.sec("SRV")!.rule = { party: 4, names: { fr: "Accueil" } }; act("qu:kiosk:SRV"); assert.equal(d.kioskDone, null); assert.match(quKioskView(d, L), /qu:party:4/); act("qu:party:5"); assert.equal(d.kioskDone, null); act("qu:party:3"); const tk = d.tk(d.kioskDone)!; assert.equal(tk.party, 3); act("qu:kioskdone"); act("qu:kiosk:PAY"); assert.ok(d.kioskDone);
  act("qu:join:SRV"); assert.match(quPhoneView(d, L), /ppl_qu_party/); act("qu:partyno"); assert.equal(d.phone.ticket, null); act("qu:join:SRV"); act("qu:party:2"); assert.equal(d.tk(d.phone.ticket)!.party, 2);
  quReadIn(() => "fr"); act("qu:kioskdone"); assert.match(quKioskView(d, L), /Accueil/); quReadIn(() => "de"); assert.doesNotMatch(quKioskView(d, L), /Accueil/); d.phone.ticket = null; L.places = [{ name: "North", waiting: 2, minutes: 8, act: "other" }]; assert.match(quPhoneView(d, L), /North.*data-act="other"/s);
});
