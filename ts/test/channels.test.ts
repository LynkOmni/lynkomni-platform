import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { USSD_MAX, chPPage, chPStart, chPStep, chHeard as heardNames, chPage as page, chQPage, chQStart, chQStep, chSPage, chSStart, chSStep, parseQueueSms, parseSms, chStart as start, chStep as step } from "../src/channels.js";
import type { ChPCtx, ChPState, ChQCtx, ChQState, ChSState } from "../src/channels.js";
import type { ChState } from "../src/channels.js";

const root = new URL("../../..", import.meta.url).pathname;
const V = JSON.parse(readFileSync(`${root}/contract/vectors/channels.v1.json`, "utf8"));

test("every USSD, text and voice session gives the same pages and the same sale as the Python reference", () => {
  assert.equal(USSD_MAX, V.ussd_max);
  const ctx = { ...V.ctx, pinOk: (t: string) => t === V.pin, pinDuress: (t: string) => t === V.duress };
  for (const steps of V.sessions) {
    let s: ChState = start();
    assert.deepEqual(page(s, V.ctx), steps[0].page);
    for (const want of steps.slice(1)) {
      const [n, ends, action] = step(s, want.input, ctx);
      s = n;
      assert.deepEqual(page(s, V.ctx), want.page, want.input);
      assert.equal(ends, want.ends); assert.deepEqual(action, want.action);
    }
  }
});

test("text-message commands parse the same way", () => {
  for (const c of V.sms) assert.deepEqual(parseSms(c.text), c.parsed, c.text);
});

test("joining a queue by basic phone gives the same pages and actions as the Python reference", () => {
  const Q = V.queue;
  for (const steps of Q.sessions) {
    const ctx: ChQCtx = { ...Q.ctx, ticket: null }; let s: ChQState = chQStart();
    assert.deepEqual(chQPage(s, ctx), steps[0].page);
    for (const want of steps.slice(1)) {
      const [n, ends, action] = chQStep(s, want.input, ctx);
      s = n; ctx.ticket = want.ctx_ticket;                       // the caller's part: the cloud gave the ticket or moved it
      assert.deepEqual(chQPage(s, ctx), want.page, want.input);
      assert.equal(ends, want.ends); assert.deepEqual(action, want.action);
    }
  }
  assert.deepEqual(chQPage(chQStart(true), { ...Q.ctx, ticket: { ...Q.ticket, state: "called", counter: "Counter 1" } }), Q.called_page);
  for (const c of Q.sms) assert.deepEqual(parseQueueSms(c.text, Q.ctx.sections.length), c.parsed, c.text);
});

test("answering a survey by basic phone gives the same pages, ends and answers as the Python reference", () => {
  const S = V.survey;
  for (const steps of S.sessions) {
    let s: ChSState = chSStart();
    assert.deepEqual(chSPage(s, S.ctx), steps[0].page);
    for (const want of steps.slice(1)) {
      const [n, ends, action] = chSStep(s, want.input, S.ctx);
      s = n; assert.deepEqual(chSPage(s, S.ctx), want.page, want.input);
      assert.equal(ends, want.ends); assert.deepEqual(action, want.action);
    }
  }
});

test("a medicine plan by phone call gives the same pages, ends and actions as the Python reference (MED-31)", () => {
  const P = V.plan;
  for (const run of P.sessions) {
    const ctx: ChPCtx = { ...P.ctx, ...run.more, year: (t: string) => t === P.year }; let s: ChPState = chPStart(run.kind); assert.deepEqual(chPPage(s, ctx), run.steps[0].page);
    for (const want of run.steps.slice(1)) { const [n, ends, action] = chPStep(s, want.input, ctx); s = n; assert.deepEqual(chPPage(s, ctx), want.page, want.input); assert.equal(ends, want.ends); assert.deepEqual(action, want.action); }
  }
});

test("00 goes to the Main menu from every menu and the voice word back is 0 (NAVIGATION UPDATE 102.3)", async () => {
  const { CH_MAIN_MENU, chHeard } = await import("../src/channels.js");
  assert.equal(CH_MAIN_MENU, V.main_menu);
  for (const c of V.heard) assert.equal(chHeard(c.text), c.digits, c.text);
});

test("MENU ORDER: a long numbered list keeps its numbers and continues on 9 More pages; a name said on a voice call is its number", () => {
  const ctx = { ...V.long_ctx, pinOk: (t: string) => t === V.pin };
  for (const steps of V.long_sessions) {
    let s: ChState = start();
    assert.deepEqual(page(s, V.long_ctx), steps[0].page);
    for (const want of steps.slice(1)) {
      const [n, ends, action] = step(s, want.input, ctx);
      s = n;
      assert.deepEqual(page(s, V.long_ctx), want.page, want.input);
      assert.equal(ends, want.ends); assert.deepEqual(action, want.action);
    }
  }
  for (const c of V.said) assert.equal(heardNames(c.text, c.names), c.digits, c.text);
});

test("LynkMap on a basic phone gives the same pages as the Python reference, and never needs a position", async () => {
  const { mfStart, mfPage, mfStep } = await import("../src/mapphone.js"), M = V.map, ctx = { names: M.names, place: (t: string) => M.places[t.toLowerCase()] ?? null, find: (_p: string, n: string) => M.found[n] };
  for (const steps of M.sessions) { let s = mfStart(); assert.deepEqual(mfPage(s, ctx), steps[0].page); for (const w of steps.slice(1)) { const [n, ends] = mfStep(s, w.input, ctx); s = n; assert.deepEqual(mfPage(s, ctx), w.page, w.input); assert.equal(ends, w.ends); } }
});

test("LynkGate on a basic phone gives the same pages as the Python reference: a PIN before anything opens, a charge only asked for", async () => {
  const { gbStart, gbPage, gbStep } = await import("../src/gatephone.js"), G = V.gate, ctx = { place: "Sample estate", names: G.names, balance: "10.00", opened: true, code: ["12345678", "18:00"] as const, owed: (p: string) => G.owed[p] ?? null, pinOk: (x: string) => x === V.pin, pinDuress: (x: string) => x === V.duress };
  for (const steps of G.sessions) { let s = gbStart(); assert.deepEqual(gbPage(s, ctx), steps[0].page); for (const w of steps.slice(1)) { const [n, ends, action] = gbStep(s, w.input, ctx); s = n; assert.deepEqual(gbPage(s, ctx), w.page, w.input); assert.equal(ends, w.ends); assert.deepEqual(action, w.action); } }
  (["open", "visitor", "balance"] as const).forEach((x, i) => assert.deepEqual(gbPage({ ...gbStart(), screen: x }, { ...ctx, opened: false, code: null, balance: null }), G.refused[i]));
});

test("LynkExchange on a basic phone gives the same pages as the Python reference: rates and alerts, never a payment", async () => {
  const { xqStart, xqPage, xqStep } = await import("../src/exchangephone.js"), E = V.exchange, ctx = { ...E.ctx, rate: (c: string) => E.rates[c] ?? null, number: (x: string) => /^\d+(\.\d*)?$/.test(x) && Number(x) > 0 };
  for (const steps of E.sessions) { let s = xqStart(); assert.deepEqual(xqPage(s, ctx), steps[0].page); for (const w of steps.slice(1)) { const [n, ends, action] = xqStep(s, w.input, ctx); s = n; assert.deepEqual(xqPage(s, ctx), w.page, w.input); assert.equal(ends, w.ends); assert.deepEqual(action, w.action); } }
  assert.deepEqual(xqPage(xqStep(xqStart(), "2", { ...ctx, full: true })[0], ctx), E.full); assert.deepEqual(xqPage({ ...xqStart(), screen: "alerts" }, { ...ctx, alerts: [] }), E.no_alerts);
});

test("LynkCheck on a basic phone gives the same pages as the Python reference: a code typed, its answer, never a holder's name", async () => {
  const { cyStart, cyPage, cyStep } = await import("../src/checkphone.js"), K = V.check, ctx = { find: (x: string) => K.found[x] ?? null };
  for (const steps of K.sessions) { let s = cyStart(); assert.deepEqual(cyPage(s, ctx), steps[0].page); for (const w of steps.slice(1)) { const [n, ends] = cyStep(s, w.input); s = n; assert.deepEqual(cyPage(s, ctx), w.page, w.input); assert.equal(ends, w.ends); } }
});

test("the seats menu (LynkLayout by basic phone) runs the reference's sessions step by step", async () => {
  const { spStart, spPage, spStep } = await import("../src/seatphone.js"), B = V.seats, ctx = { ...B.ctx, offers: (_: number, n: number) => B.offers[String(n)] ?? [] };
  for (const steps of B.sessions) { let st = spStart(); assert.deepEqual(spPage(st, ctx), steps[0].page); for (const x of steps.slice(1)) { const [next, ends, action] = spStep(st, x.input, ctx); st = next; assert.deepEqual([spPage(st, ctx), ends, action], [x.page, x.ends, x.action], x.input); } }
});

test("LynkCCTV on a basic phone gives the same pages as the Python reference: a PIN before anything protects less", async () => {
  const { cbStart, cbPage, cbStep } = await import("../src/cambasic.js"), K = V.cctv, ctx = { ...K.ctx, pinOk: (x: string) => x === V.pin, pinDuress: (x: string) => x === V.duress };
  for (const steps of K.sessions) { let s = cbStart(); assert.deepEqual(cbPage(s, ctx), steps[0].page); for (const w of steps.slice(1)) { const [n, ends, action] = cbStep(s, w.input, ctx); s = n; assert.deepEqual(cbPage(s, ctx), w.page, w.input); assert.equal(ends, w.ends); assert.deepEqual(action, w.action); } }
  assert.deepEqual(cbPage({ ...cbStart(), screen: "alarms" }, { ...ctx, alarms: [] }), K.calm);
});

test("Pay a provider on a basic phone gives the same pages as the Python reference, and pays only after Yes on the full total", async () => {
  const { pvStart, pvPage, pvStep, PV_LATEST } = await import("../src/providerphone.js"), P = V.provider; assert.equal(PV_LATEST, P.latest);
  const ctx = { say: (w: string) => P.say[w], own: P.own, services: () => P.services, providers: (s: string) => P.providers[s] ?? [], offers: (_s: string, p: string) => P.offers[p] ?? [], kind: (s: string) => P.kind[s] ?? "offer", detail: (s: string) => P.detail[s] ?? "account", limits: () => P.limits, minor: (t: string) => (/^[0-9]+$/.test(t) ? Number(t) * 100 : null), quote: (s: { detail: string }) => P.quotes[s.detail] ?? { refused: "es_n_not_known" }, asked: () => "waiting", mine: () => P.mine };
  for (const steps of P.sessions) { let s = pvStart(); assert.deepEqual(pvPage(s, ctx), steps[0].page); for (const w of steps.slice(1)) { const [n, ends, action] = pvStep(s, w.input, ctx); s = n; assert.deepEqual(pvPage(s, ctx), w.page, w.input); assert.equal(ends, w.ends); assert.deepEqual(action, w.action); } }
});
test("a seller's requests from layouts run the reference's sessions step by step", async () => {
  const { hpStart, hpPage, hpStep } = await import("../src/hirephone.js"), B = V.hire, ctx = { ...B.ctx, pin_ok: (t: string) => t === B.pin }; assert.deepEqual(hpPage(hpStart(), { requests: [] }), B.empty);
  for (const steps of B.sessions) { let st = hpStart(); assert.deepEqual(hpPage(st, ctx), steps[0].page); for (const x of steps.slice(1)) { const [next, ends, action] = hpStep(st, x.input, ctx); st = next; assert.deepEqual([hpPage(st, ctx), ends, action], [x.page, x.ends, x.action], x.input); } }
});

test("Where is my vehicle? on a basic phone gives the reference's pages, ends and actions", async () => {
  const { owStart, owPage, owStep } = await import("../src/ownphone.js"), B = V.own;
  const ctx = { ...B.ctx, where: (id: string) => B.ctx.where[id], pin: (t: string) => (t === B.pin ? "ok" : t === B.duress ? "duress" : t === B.locked ? "locked" : "wrong") };
  for (const steps of B.sessions) {
    let s = owStart(); assert.deepEqual(owPage(s, ctx), steps[0].page);
    for (const x of steps.slice(1)) { const [n, ends, act] = owStep(s, x.input, ctx); s = n; assert.deepEqual([owPage(s, ctx), ends, act], [x.page, x.ends, x.action], x.input); }
  }
});

test("My family and my home on a basic phone gives the reference's pages, ends and actions", async () => {
  const { fpStart, fpPage, fpStep } = await import("../src/familyphone.js"), B = V.fam;
  const ctx = { ...B.ctx, facts: (id: string) => B.ctx.facts[id], pin: (t: string) => (t === B.pin ? "ok" : t === B.duress ? "duress" : t === B.locked ? "locked" : "wrong") };
  for (const steps of B.sessions) {
    let s = fpStart(); assert.deepEqual(fpPage(s, ctx), steps[0].page);
    for (const x of steps.slice(1)) { const [n, ends, act] = fpStep(s, x.input, ctx); s = n; assert.deepEqual([fpPage(s, ctx), ends, act], [x.page, x.ends, x.action], x.input); }
  }
});
