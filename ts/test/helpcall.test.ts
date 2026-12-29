import test from "node:test";
import assert from "node:assert/strict";
import { HelpCalls, HelpDesk, hcAskHtml, type HcStaff } from "../src/helpcall.js";

const t = (k: string, v?: Record<string, string | number>): string => (v && Object.keys(v).length ? `${k}(${Object.values(v).join(",")})` : k);
const STAFF: HcStaff[] = [{ id: "a", name: "Aline", manages: false }, { id: "b", name: "Eric", manages: true }];
function shop() { const o = { now: 1000, said: [] as string[] }; const c = new HelpCalls({ now: () => o.now, line: () => ["a", "b"], say: (x, p) => { o.said.push(`${x}:${Object.keys(p).join("+")}`); } }); return { o, c, d: new HelpDesk(c) }; }
const card = (d: HelpDesk, now: number, me = STAFF[0]!): string => d.html(t, me, STAFF, undefined, now, String);

test("one screen asking twice is one call, and the event says only what it was about", () => {
  const { o, c } = shop(), id = c.ask("betting", "Kiosk"); assert.equal(c.ask("betting", "Kiosk"), id); c.ask("buying", "Kiosk"); assert.equal(c.open().length, 2); assert.equal(c.open("betting").length, 1);
  assert.deepEqual(o.said, ["CounterHelpAsked:help_id+about", "CounterHelpAsked:help_id+about"]);
});
test("nobody answers: the next person is called after ten minutes", () => {
  const { o, c } = shop(); c.ask("betting", "Kiosk"); assert.deepEqual(c.state(c.all[0]!).call, ["a"]); o.now += 600; assert.deepEqual(c.state(c.all[0]!).call, ["b"]);
});
test("the card: going, then done only with a note; the person sees what is happening and never a promise", () => {
  const { o, c, d } = shop(), id = c.ask("betting", "Kiosk"), ask = { act: "hc:ask", icon: "" };
  assert.match(hcAskHtml(t, null, ask), /data-act="hc:ask"/); assert.match(hcAskHtml(t, c.state(c.all[0]!), ask), /al_c_told/);
  assert.match(card(d, o.now), /al_c_at\(Kiosk\)/); assert.ok(d.act(`al:going:${id}`, STAFF[0]!)); assert.match(hcAskHtml(t, c.state(c.all[0]!), ask), /al_c_coming/);
  d.act(`al:done:${id}`, STAFF[0]!); d.act(`al:save:${id}`, STAFF[0]!); assert.match(card(d, o.now), /al_need_note/); assert.equal(c.open().length, 1);
  d.input("Showed how to scan"); d.act(`al:save:${id}`, STAFF[0]!); assert.equal(c.open().length, 0); assert.equal(card(d, o.now), ""); assert.equal(o.said.at(-1), "CounterHelpDone:help_id");
  assert.match(hcAskHtml(t, c.state(c.all[0]!), ask), /hc:ask/);                                      // the next person can ask again
});
test("a colleague cannot close what someone else took, a manager can; and a person who left ends the call", () => {
  const { c } = shop(), id = c.ask("buying", "Kiosk"); c.step(id, "going", "b"); assert.equal(c.step(id, "done", "a", { text: "x" }), "not_yours"); assert.equal(c.step(id, "done", "b", { text: "x", manages: true }), "");
  const two = c.ask("buying", "Kiosk"); assert.notEqual(two, id); c.gone(two, "left"); assert.equal(c.open().length, 0); assert.equal(c.step(two, "going", "a"), "closed");
});
test("another screen's alert is not this desk's", () => { const { d } = shop(); assert.equal(d.act("al:going:zz", STAFF[0]!), false); assert.equal(d.act("go:home", STAFF[0]!), false); });
