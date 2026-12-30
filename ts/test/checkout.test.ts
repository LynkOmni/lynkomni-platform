import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ckBasketTotal, ckDownloadState, ckEqualShares, ckFixAdvice, ckFixOpen, ckLinkDays, ckMayAsk, ckOwnShares, ckReceiptKind, ckReminderDue, ckShown, ckState } from "../src/checkout.js";
import { clAnswerProblems, clAsked, clHandPrice, clPriceProblems, clButton, clChangeProblems, clCopyProblem, clMayRestart, clOrderTotal, clReceiveProblems, clRemindDue, clFirst, clFull, clKept, clPoliciesProblems, clRange, clSaleTotal, clSetupProblems, clShareFree } from "../src/checkoutlink.js";
import { CHECKOUT } from "../src/checkout.generated.js";

const root = new URL("../../..", import.meta.url).pathname;
const V = JSON.parse(readFileSync(`${root}/contract/vectors/checkout.v1.json`, "utf8"));
const same = (got: unknown, c: { in: unknown[]; out: unknown }): void => assert.deepEqual(got, c.out, JSON.stringify(c.in).slice(0, 200));

test("LynkCart's sums agree with the Python reference: baskets, shares and how long a link lasts", () => {
  for (const c of V.basket) same(ckBasketTotal(c.in[0]), c);
  for (const c of V.equal) same(ckEqualShares(c.in[0], c.in[1]), c);
  for (const c of V.own) same(ckOwnShares(c.in[0], c.in[1]), c);
  for (const c of V.days) same(ckLinkDays(c.in[0]), c);
});
test("states, what may be asked and reminders agree", () => {
  for (const c of V.state) same(ckState(c.in[0], c.in[1], c.in[2], c.in[3], c.in[4], c.in[5], c.in[6]), c);
  for (const c of V.ask) same(ckMayAsk(c.in[0], c.in[1], c.in[2], c.in[3]), c);
  for (const c of V.reminder) same(ckReminderDue(c.in[0], c.in[1], c.in[2], c.in[3], c.in[4]), c);
});
test("Fix my payment, receipts and downloads agree", () => {
  for (const c of V.advice) same(ckFixAdvice(c.in[0]), c);
  for (const c of V.fix) same(ckFixOpen(c.in[0], c.in[1], c.in[2], c.in[3]), c);
  for (const c of V.receipt) same(ckReceiptKind(c.in[0]), c);
  for (const c of V.download) same(ckDownloadState(c.in[0], c.in[1], c.in[2]), c);
});
test("a link shows only the five states", () => {
  for (const s of CHECKOUT.states) assert.ok(["queued", "sent", "accepted", "confirmed", "failed"].includes(ckShown(s)), s);
});
test("what a seller sets on a link and what a buyer tells the shop agree", () => {
  const run: Record<string, (...a: any[]) => unknown> = { setup: clSetupProblems, asked: clAsked, hand: clHandPrice, prices: clPriceProblems, answers: clAnswerProblems, kept: clKept, sale: clSaleTotal, first: clFirst, range: clRange, full: clFull, share: clShareFree, policies: clPoliciesProblems, button: clButton, receive: clReceiveProblems, order: clOrderTotal, change: clChangeProblems, restart: clMayRestart, copy: clCopyProblem, remind: clRemindDue };
  for (const [name, fn] of Object.entries(run)) for (const c of V[`link_${name}`]) same(fn(...c.in), c);
});
