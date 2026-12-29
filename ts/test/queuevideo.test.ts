/** LynkQueue by video on the screens (QUE-21, QUE-22; the rules themselves are proved in tests/test_queue_video.py). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { qvOffered, qvPhoneHtml, qvCounterHtml } from "../src/queuevideo.js";
import { QueueDesk } from "../src/queuedesk.js";
import type { QuLook, QuPlan } from "../src/queuedesk.js";

const plan = { price_usd: 0, places_included: 5, extra_place_cents: 1000, max_places: 10, tickets_per_place_month: 3000, sections_per_place: null, counters_per_place: 15, staff_accounts: 15, basic_phone: true, lynkchat_way: true, send_to: true, own_hardware: true, busy_forecast: true } as unknown as QuPlan;

test("a person keeps the place, agrees first, and may come in after all", () => {
  const d = new QueueDesk(() => {}, { free: plan, plus: plan, pro: plan, max: plan } as never, () => 1_798_000_000_000), L = { t: (k: string) => k, partner: true, online: true, mayManage: true } as unknown as QuLook, act = (a: string): boolean => d.act(`qu:${a}`, { online: true, partner: true, pairCode: () => "", redraw: () => {} }), say = (): string => qvPhoneHtml(d, d.tk(d.phone.ticket)!, L);
  act("join:CLT"); const tk = d.tk(d.phone.ticket)!, place = d.placeOf(tk); assert.equal(say(), "");
  act("vsec:CLT"); assert.equal(qvOffered(d, "CLT", true), "counters"); assert.equal(say(), ""); const c = d.counters.find((x) => x.sections.includes("CLT"))!;
  act(`vcam:${c.id}`); assert.equal(qvOffered(d, "CLT", true), "yes"); assert.equal(qvOffered(d, "CLT", false), "coming_soon");
  act("vyes"); assert.equal(tk.video, undefined);                       // nobody agrees to what was not shown
  act("vask"); assert.match(say(), /ppl_qu_v_how/); act("vyes"); assert.equal(d.placeOf(tk), place); assert.equal(tk.video, "yes"); act("vin"); assert.equal(tk.inRoom, undefined);
  while (c.serving !== tk.id) { if (c.serving) d.finish(c.id, "served"); d.callNext(c.id); }
  act("vin"); assert.match(say(), /ppl_qu_v_wait"?/); assert.match(qvCounterHtml(d, c, tk, L), /vdesk/); act(`vdesk:${c.id}`); assert.match(say(), /ppl_qu_v_both/); assert.match(qvCounterHtml(d, c, tk, L), /ppl_qu_v_both/);
  act("vno"); assert.equal(qvCounterHtml(d, c, tk, L), ""); assert.equal(tk.state, "called"); d.finish(c.id, "served"); assert.equal(say(), "");
});
