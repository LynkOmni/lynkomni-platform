/** The part gallery of the showcase (INTERFACE UPDATE 73.8, section 4 step B2c): every app-shell and page-template part, drawn
 *  by the real parts from the real registers, in English. web/build.mjs writes it to web/showcase/gallery.generated.html (icons
 *  filled from the brand module) and its --check fails when the gallery is out of date; tools/showcase.py shows it. */
import type { NavRegister } from "./navigation.js";
import { firstColumnHtml, launcherGroupsHtml, quickCreateHtml, serviceMenuHtml, tabsHtml } from "./appshell.js";
import { listToolbarHtml, recordHeaderHtml, saveBarHtml } from "./pagekit.js";
import type { DeviceRegister } from "./interfaces.js";
import { layoutFor } from "./interfaces.js";
import { CHAT } from "./chat.generated.js";
import { inboxRowHtml, setChatPictures, threadHtml, warningHtml } from "./chatview.js";
import type { IdentityPictures } from "./brand.js";
import type { ChatLook } from "./chatview.js";
import { TRUST } from "./assisttrust.generated.js";
import { guard, work } from "./assisttrust.js";
import { answerHtml, previewHtml, warningLineHtml } from "./assistview.js";
import type { LaLook } from "./assistview.js";

/** Icons are written as build markers, filled by the page build from the brand module. */
const mark = (id: string): string => `<span class="ic" aria-hidden="true">/*@I:${id}@*/</span>`;

export function galleryHtml(nav: NavRegister, devices: DeviceRegister, words: Record<string, string>, names: Record<string, string>, pictures?: IdentityPictures): string {
  setChatPictures(pictures);   // LynkAssist's and LynkSupport's profile pictures, from the brand module (CHAT IDENTITY 119)
  const t = (k: string): string => words[k] ?? k;
  const look = { t, icon: (id: string) => mark(id) };
  const shape = (w: number, h: number, i = "phone.touch") => layoutFor(devices, { interface: i, width: w, height: h });
  const tile = (title: string, note: string, html: string): string => `<figure class="gal-part"><div class="gal-stage">${html}</div><figcaption><strong>${title}</strong><span>${note}</span></figcaption></figure>`;
  const shopWord = (k: string): string => ({ home: "Home", sell: "Sell", stock: "Stock", chats: "Chats", business: "Business" } as Record<string, string>)[k] ?? t(`nv_${k}`);
  const shop = { ...look, label: shopWord, tabIcon: (k: string) => ({ sell: "ui-cart", stock: "product-stock", chats: "product-chat", business: "product-dash" } as Record<string, string>)[k] };
  return [
    tile("Bottom bar, a person", "Home, Track, Scan, Chats, Me; words always shown", tabsHtml(nav, look, { kind: "person", layout: shape(390, 844), screen: "home", current: "home" })),
    tile("Bottom bar, a shop", "The business type's five tabs", tabsHtml(nav, shop, { kind: "shop", layout: shape(390, 844), screen: "home", current: "sell" })),
    tile("Bottom bar, a small phone", "Four tabs under 340 px", tabsHtml(nav, shop, { kind: "shop", layout: shape(320, 568), screen: "home", current: "home" })),
    tile("Side rail", "A phone turned sideways or a tablet", tabsHtml(nav, shop, { kind: "shop", layout: shape(844, 390), screen: "home", current: "stock" })),
    tile("Focus screen", "During a payment, count, void, signature or ballot there is no bar at all", `<p class="gal-empty">${tabsHtml(nav, shop, { kind: "shop", layout: shape(390, 844), screen: "pay", current: "sell" }) || "No bar: only Back and the connection chip."}</p>`),
    tile("Side bar, first column", "On a computer; Settings and Help can never be hidden", firstColumnHtml(nav, look, { current: "home" })),
    tile("Side bar, service menu", "The same order in every service", serviceMenuHtml(nav, look, { service: "queue", current: "queue_tickets", title: (s) => { const w = s.replace(/^queue_?/, "").replace(/_/g, " ") || "overview"; return w.charAt(0).toUpperCase() + w.slice(1); } })),
    tile("Quick create (+)", "What an owner starts most", quickCreateHtml(nav, look, { role: "owner", close: "gal" })),
    tile("Launcher", "My services first, then the eight groups", launcherGroupsHtml(nav, look, { mine: ["lynkpos", "lynkstock"], name: (f) => names[f] ?? f, productIcon: () => "ui-grid" })),
    tile("Record header", "Name, state, one main button and the same four tabs", recordHeaderHtml(nav, t, { title: "Sample record", main: { label: "Main action", act: "gal" } })),
    tile("List toolbar", "Search with its label and filter chips", listToolbarHtml(t, { hint: "Sample: LOINV-0042", chips: [{ id: "all", label: "All", on: true }, { id: "open", label: "Open" }, { id: "late", label: "Late" }] })),
    tile("Save bar", "Stays in view at the bottom of a form", saveBarHtml({ label: "Save", act: "gal", secondary: { label: t("nv_back"), act: "gal" } })),
    ...chatTiles(t, tile),
    ...assistTiles(t, tile),
  ].join("\n");
}

/** The shared chat part (CHAT UPDATE 74, section 4 step C2), drawn by the real part from the chat register, still (motion off). */
function chatTiles(t: (k: string) => string, tile: (title: string, note: string, html: string) => string): string[] {
  const words = (k: string, v?: Record<string, string | number>): string => Object.entries(v ?? {}).reduce((s, [a, b]) => s.split(`{${a}}`).join(String(b)), t(k));
  const look: ChatLook = { t: words, icon: (id) => mark(id), clock: () => "10:42", reducedMotion: true,
    chip: (s) => `<span class="chip st-${s}">${mark(`status-${s}`)}<span>${s}</span></span>` };
  const base = { id: "g", kind: "support", title: "Support", side: "internal" as const, online: true, draft: "", draftHint: t("ch_hint_message"), act: "gal" };
  return [
    tile("Chat: a support conversation", "LynkAssist always named, its stage with Stop, a person one tap away, the five states",
      threadHtml(CHAT, look, { ...base, assistFirst: true, msgs: [
        { id: "a", author: "business", out: true, text: "A question about a payment", at: 0, state: "confirmed" },
        { id: "b", author: "assistant", out: false, text: "Payments show as paid only", at: 0, state: "accepted", stream: { stage: "assist_writing" } }] })),
    tile("Chat: live sign and states", "Typing shows as words; your message moves from sent to seen",
      threadHtml(CHAT, look, { ...base, kind: "customer_business", sign: { sign: "typing", author: "customer" }, msgs: [
        { id: "c", author: "customer", out: false, text: "Do you have cooking oil today?", at: 0, state: "accepted" },
        { id: "d", author: "business", out: true, text: "Yes, 1 L and 5 L", at: 0, state: "accepted" }] })),
    tile("Chat: who is speaking", "LynkAssist's picture and the LynkSupport emblem at one size; every agent named; joining, passing on and leaving shown as lines",
      threadHtml(CHAT, look, { ...base, identity: { who: "support", name: "Daniel" }, msgs: [
        { id: "i1", author: "assistant", out: false, text: "I can help with that. Which order is it about?", at: 0, state: "accepted" },
        { id: "i2", author: "business", out: true, text: "Talk to a person", at: 0, state: "confirmed" },
        { id: "i3", author: "system", out: false, text: "", at: 0, state: "accepted", line: { kind: "waiting", values: { place: 1, minutes: 2 } } },
        { id: "i4", author: "system", out: false, text: "", at: 0, state: "accepted", line: { kind: "joined", values: { name: "Ama" } } },
        { id: "i5", author: "support", out: false, text: "Hello, I have read your conversation. How can I help?", at: 0, state: "accepted", from: { name: "Ama" } },
        { id: "i6", author: "system", out: false, text: "", at: 0, state: "accepted", line: { kind: "passed", values: { from: "Ama", to: "Daniel", team: "Payments" } } },
        { id: "i7", author: "support", out: false, text: "I can see the payment. One moment.", at: 0, state: "accepted", from: { name: "Daniel" } },
        { id: "i8", author: "system", out: false, text: "", at: 0, state: "accepted", line: { kind: "supervisor_joined", values: { name: "Grace" } } },
        { id: "i9", author: "support", out: false, text: "It is fixed now.", at: 0, state: "accepted", from: { name: "Grace", supervisor: true } },
        { id: "i10", author: "system", out: false, text: "", at: 0, state: "accepted", line: { kind: "shift_end", values: { name: "Daniel", next: "Grace" } } },
        { id: "i11", author: "system", out: false, text: "", at: 0, state: "accepted", line: { kind: "left", values: { name: "Grace" } } }] })),
    tile("Chat: the two pictures in the list", "LynkSupport and LynkAssist are always the same circle size in the same place",
      `<ul class="list card">${inboxRowHtml(CHAT, look, { id: "s", name: "LynkSupport", last: "It is fixed now.", at: 0, unread: 0, support: true }, { online: true, act: "gal" })}${inboxRowHtml(CHAT, look, { id: "la", name: "LynkAssist", last: "I can help with that.", at: 0, unread: 1, assistant: true }, { online: true, act: "gal" })}</ul>`),
    tile("Chat: a card number is never sent", "Masked before it is queued, with the warning", warningHtml(look, ["card"], "gal")),
    tile("Chat: inbox row", "The live sign replaces the last message for a moment",
      `<ul class="list card">${inboxRowHtml(CHAT, look, { id: "x", name: "Sample customer", last: "Thank you!", at: 0, unread: 2, sign: { sign: "typing", author: "customer" } }, { online: true, act: "gal" })}</ul>`),
  ];
}

/** LynkAssist's trust part (ASSIST UPDATE 75, section 4 step C3b), drawn by the real part from the trust register. */
function assistTiles(t: (k: string) => string, tile: (title: string, note: string, html: string) => string): string[] {
  const words = (k: string, v?: Record<string, string | number>): string => Object.entries(v ?? {}).reduce((s, [a, b]) => s.split(`{${a}}`).join(String(b)), t(k));
  const look: LaLook = { t: words, icon: (id) => mark(id), money: (m) => (m / 100).toFixed(2) };
  const parts = [{ label: "Sample receipt 1", minor: 1500 }, { label: "Sample receipt 2", minor: 250 }];
  const w = work(parts.map((p) => ({ minor: p.minor, currency: "USD" })));
  const rows = Array.from({ length: 12 }, (_, i) => ({ label: `Sample product ${i + 1}`, before: `${i + 1}.40`, after: `${i + 1}.00` }));
  const big = guard(TRUST, { register_needs: "confirm", register_run: false, cls: "B", confirmed: true, items: 60, asker: "owner" });
  return [
    tile("LynkAssist: an answer", "How sure in words, the working behind the figure, added up twice",
      answerHtml(TRUST, look, { title: "Today's sales", value: "17.50", sure: "certain", working: { w, parts } }, "gal")),
    tile("LynkAssist: before you confirm", "A sample of 5 when many change; a big change goes to a second person",
      previewHtml(look, { action: words("at_round_all"), rows, items: 60, cost: words("at_no_cost"), told: words("at_told_team"), guard: big, approverRole: "manager" }, "gal")),
    tile("LynkAssist: a warning line", "Told once, with Fix or It is fine; never inside a payment",
      warningLineHtml(look, "at_w_price_below_cost", { cost: "3.20" }, "price_below_cost", "gal")),
  ];
}
