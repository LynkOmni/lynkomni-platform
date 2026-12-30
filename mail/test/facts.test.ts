/** LynkOmni's own automatic emails carry the facts of the receipt, the bill or the booking (services/mail_facts.py); the mail reads them. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cardsIn } from "../src/card.js";

interface Case { html: string; card: Record<string, unknown> }
const { cases } = JSON.parse(readFileSync("contract/vectors/mail-facts.v1.json", "utf8")) as { cases: Case[] };

test("every shared example becomes the card it should", () => {
  assert.equal(cases.length, 4);
  for (const x of cases) {
    const got = cardsIn(`<html><head>${x.html}</head><body>Thank you</body></html>`);
    assert.equal(got.length, 1);
    const card = got[0] as unknown as Record<string, unknown>;
    for (const [k, want] of Object.entries(x.card)) assert.deepEqual(card[k], want, `${String(x.card["number"])} ${k}`);
  }
});
