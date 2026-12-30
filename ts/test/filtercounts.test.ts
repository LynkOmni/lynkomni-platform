/** The number beside every choice of a list's filters (ts/src/bookmore.ts mpCounted): ticks, drop-downs without their first choice, and names with odd signs. */
import test from "node:test";
import assert from "node:assert/strict";
import { mpCounted } from "../src/bookmore.js";

test("every tick and every choice but the first says what it leaves, asked by its plain name", () => {
  const asked: string[] = [], left = (id: string, v: string): number => { asked.push(`${id}=${v}`); return asked.length; };
  const out = mpCounted('<div class="bc-needs"><label><input type="checkbox" data-in="mp:fact.wifi" checked><span>Internet</span></label></div><label for="mpf.firm"><select id="mpf.firm" data-in="mp:f.firm" data-order="alpha"><option value="" selected>All</option><option value="Rail &amp; Road">Rail &amp; Road</option></select></label><select id="mpf.most" data-in="mp:f.most"><option value="0">All</option><option value="1000" selected>$10</option></select>', left, (n) => `#${n}`);
  assert.deepEqual(asked, ["fact.wifi=", "f.firm=Rail & Road", "f.most=1000"]); assert.match(out, /<span>Internet<\/span><small>#1<\/small><\/label>/); assert.match(out, /<option value="" selected>All<\/option><option value="Rail &amp; Road">Rail &amp; Road \(#2\)<\/option>/); assert.match(out, /<option value="1000" selected>\$10 \(#3\)<\/option>/); assert.match(out, /class="bc-needs fv-pickn"/);
});
