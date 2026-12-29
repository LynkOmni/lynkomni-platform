/** LynkSupport's page (SUPPORT): a buyer's order goes to the shop first. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveSupport } from "../src/supportlive.js";
import { newSupMore, supportAct, supportPageHtml, supportInput } from "../src/supportview.js";
import { copyGives } from "../src/copyfield.js";
import type { SupLook, SupState } from "../src/supportview.js";
import { CHAT } from "../src/chat.generated.js";
import type { ChatRegister } from "../src/chat.js";

const AT = Date.UTC(2027, 0, 5, 9) / 60_000, t = (k: string, v: Record<string, string | number> = {}): string => [k, ...Object.values(v)].join(" "), esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const L: SupLook = { t, esc, lang: "en", when: String, first: (x) => x, reg: CHAT as unknown as ChatRegister, chat: { t, icon: () => "", chip: () => "", clock: String, reducedMotion: true } as SupLook["chat"] };
const start = (): SupState => ({ who: { account: "ama", side: "internal", asks: "person", service: "", level: "help", lang: "en", country: "RW" }, now: AT, topic: "general", text: "Late", open: "", draft: "", warn: [], details: "", online: true, queued: 0, stops: "", same: "", words: "", show: "all", typing: false, offer: null, why: false, missing: false, facts: {}, ...newSupMore() });
test("the shop first, its time in plain words, then LynkOmni; other questions are never held", () => {
  const H = new LiveSupport([]), st = start(), page = (): string => supportPageHtml(H, L, st); assert.ok(page().includes("supText")); assert.equal(page().includes("supShop"), false);
  assert.equal(supportInput(H, st, "sup:topic", "orders"), "chosen"); assert.ok(page().includes("sup_shop_first 3")); assert.ok(page().includes('data-act="sup:shop"')); assert.equal(page().includes("supText"), false); supportAct(H, st, "sup:start"); assert.equal(H.cases.length, 0);
  supportInput(H, st, "sup:shop", "1"); assert.ok(page().includes(`sup_shop_wait ${AT + 2 * 1440}`)); assert.equal(page().includes("supText"), false); supportAct(H, st, "sup:start"); assert.equal(H.cases.length, 0);
  supportInput(H, st, "sup:shop", "3"); assert.ok(page().includes("supText")); assert.equal(page().includes("sup_shop_wait"), false); supportAct(H, st, "sup:start"); assert.equal(H.cases.length, 1); assert.equal(H.cases[0]!.topic, "orders");
  const s2 = start(); s2.who.asks = "organisation"; supportInput(H, s2, "sup:topic", "orders"); assert.ok(supportPageHtml(H, L, s2).includes("supText")); const s3 = start(); supportInput(H, s3, "sup:topic", "fraud"); assert.ok(supportPageHtml(H, L, s3).includes("supText"));
});
test("READY TO SEND and COPY: every form names what it needs beforehand, and the ticket's number can be taken over exactly", () => {
  const H = new LiveSupport([]), st = start(); const form = supportPageHtml(H, L, st), at = form.indexOf("data-form"); assert.ok(at >= 0 && form.indexOf('id="supText"') > at && form.includes("data-must") && /data-act="sup:start"[^>]* data-send/.test(form));
  supportAct(H, st, "sup:start"); const c = H.cases[0]!; st.open = c.id; const page = supportPageHtml(H, L, st); assert.equal(copyGives(page.slice(page.indexOf("sup-numb"))), c.ref); assert.equal(page.split(`sud_no ${c.ref}</span>`).length, 2);
});
