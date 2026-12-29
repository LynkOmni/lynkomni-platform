import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SPC_TOPICS, spcPage, spcPages, spcParseSms, spcStart, spcStep, type SpcCtx, type SpcTicket } from "../src/supportphone.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/support-phone.v1.json", import.meta.url), "utf8")), J = (x: unknown): unknown => JSON.parse(JSON.stringify(x));
function same(session: { input: string | null; page: unknown; ends: boolean; action: unknown }[], ctx: SpcCtx, tickets: SpcTicket[]): void {
  const c: SpcCtx = { ...ctx, tickets: () => tickets, pin: (t: string) => V.pins[t] ?? "wrong" }; let st = spcStart(); assert.deepEqual(J(spcPage(st, c)), session[0]!.page);
  for (const x of session.slice(1)) { const [to, ends, action] = spcStep(st, x.input!, c); st = to; assert.deepEqual([J(spcPage(st, c)), ends, J(action)], [x.page, x.ends, x.action], String(x.input)); }
}
test("the same menu as the reference, for LynkOmni and for a business", () => {
  assert.deepEqual([...SPC_TOPICS], V.topics); for (const s of V.sessions) same(s, V.ctx, V.tickets); for (const s of V.empty) same(s, V.ctx, []); for (const s of V.own_sessions) same(s, V.own, V.tickets.slice(0, 1));
});
test("long answers and text messages are read the same", () => { for (const [t, p] of V.pages) assert.deepEqual(spcPages(t), p); for (const [t, r] of V.sms) assert.deepEqual(spcParseSms(t), r, t); });
