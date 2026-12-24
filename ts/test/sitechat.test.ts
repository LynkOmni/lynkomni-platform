import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SITE_CHAT_MAX, SiteChat, siteChatButton, siteChatPanel } from "../src/sitechat.js";
import type { SiteData, SiteLook } from "../src/site.js";
import { CHAT } from "../src/chat.generated.js";
import type { ChatLook } from "../src/chatview.js";

const read = (f: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../web/${f}/strings.en.json`, import.meta.url), "utf8")) as Record<string, string>;
const EN = { ...read("emulators/website"), ...read("chat"), ...read("fields"), ...read("names") };
const t = (k: string, v?: Record<string, string | number>): string => (EN[k] ?? `MISSING:${k}`).replace(/\{(\w+)\}/g, (_, n: string) => String(v?.[n] ?? ""));
const L = { t, locale: "en", icon: (id: string) => `[${id}]` } as unknown as SiteLook;
const look: ChatLook = { t, icon: (id) => `[${id}]`, chip: () => "CHIP", clock: () => "09:00", reducedMotion: true };
const D = { products: [{ family: "lynkinv", name: "LynkInv", page: "/invoicing", cents: [0, 700, 1900, 4800], tiers: [] }], sales: { larger_buyer: { people: 200, places: 20 }, hand_over_page: "/enterprise", next_pages: ["/pricing"] } } as unknown as SiteData;

test("the website's chat opens as LynkAssist, marked not a person, with a person one tap away", () => {
  const c = new SiteChat(() => 0); assert.equal(siteChatPanel(c, L, look, CHAT, true), "");
  assert.match(siteChatButton(c, L, CHAT), /aria-expanded="false"[^>]*aria-label="Ask LynkAssist"/);
  c.toggle(L); const h = siteChatPanel(c, L, look, CHAT, true);
  assert.ok(h.includes("LynkAssist") && h.includes("Assistant, not a person") && h.includes("Talk to a person") && !h.includes("MISSING:"));
  assert.ok(h.includes(EN["ws_cb_here"]!), "it says where the answer is made");
  assert.ok(!h.includes(":attach") && !h.includes(":record") && !h.includes("CHIP"), "no files, voice or sending states: nothing is sent");
  c.choose(L, "person"); assert.ok(siteChatPanel(c, L, look, CHAT, true).includes('"/support"'));
  c.toggle(L); c.toggle(L); assert.equal(c.msgs.length, 3, "closing and opening keeps the conversation");
});
test("a product question gets the product's price and page; an unknown one points to a person; an empty one is nothing", () => {
  const c = new SiteChat(() => 0); c.toggle(L); assert.equal(c.send(D, L, CHAT), false);
  c.draft = "How much is LynkInv?"; assert.ok(c.send(D, L, CHAT)); const h = siteChatPanel(c, L, look, CHAT, true);
  assert.ok(h.includes('"/invoicing"') && h.includes("$7"), "from billing's own cents"); assert.equal(c.draft, "");
  c.draft = "what is the weather"; c.send(D, L, CHAT); assert.ok(siteChatPanel(c, L, look, CHAT, true).includes('"/contact"'));
  c.draft = "we need enterprise"; c.send(D, L, CHAT); assert.ok(siteChatPanel(c, L, look, CHAT, true).includes('"/enterprise"'));
});
test("a card number is pointed out first and only ever shown masked; typed words are shown as words", () => {
  const c = new SiteChat(() => 0); c.toggle(L); c.draft = "my card 4242 4242 4242 4242"; c.send(D, L, CHAT);
  assert.equal(c.msgs.length, 1, "nothing is said yet"); assert.ok(siteChatPanel(c, L, look, CHAT, true).includes("sendmasked"));
  c.send(D, L, CHAT, true); assert.ok(!JSON.stringify(c.msgs).replace(/\D/g, "").includes("424242424242"));
  c.draft = "<b>hi</b>"; c.send(D, L, CHAT); assert.ok(!siteChatPanel(c, L, look, CHAT, true).includes("<b>hi"));
});
test("a long visit keeps the greeting and the newest messages; another language starts again", () => {
  const c = new SiteChat(() => 0); c.toggle(L); for (let i = 0; i < 60; i++) { c.draft = `question ${i}`; c.send(D, L, CHAT); }
  assert.equal(c.msgs.length, SITE_CHAT_MAX); assert.equal(c.msgs[0]!.text, EN["ws_cb_hello"]); c.restart(); assert.equal(c.msgs.length, 0);
});
