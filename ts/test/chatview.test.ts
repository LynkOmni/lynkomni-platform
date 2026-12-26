import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { chatDigest, threadHtml, inboxRowHtml, prepareSend, signHtml, detailsHtml, muteHtml, chatAboutHtml, setChatPictures, chatPictureHtml, chatHeaderHtml, chatLineHtml } from "../src/chatview.js";
import type { ChatLook, ThreadView } from "../src/chatview.js";
import { CHAT } from "../src/chat.generated.js";

const words: Record<string, string> = { ch_code_words: "PIN, password, code", ch_sign_typing: "typing…", ch_assist_label: "LynkAssist (assistant)" };
const t = (k: string, v?: Record<string, string | number>): string => (words[k] ?? k) + (v && Object.keys(v).length ? JSON.stringify(v) : "");
const look = (reducedMotion = false): ChatLook => ({ t, icon: (id) => `<i data-ic="${id}"></i>`, chip: (s) => `<span class="chip st-${s}">${s}</span>`, clock: () => "10:00", reducedMotion,
  card: (k, l) => `<span data-card="${k}">${l}</span>` });
const has = (html: string, re: RegExp, m?: string): void => assert.ok(re.test(html), m ?? String(re));
const hasNot = (html: string, re: RegExp, m?: string): void => assert.ok(!re.test(html), m ?? `not ${String(re)}`);
const view = (o: Partial<ThreadView> = {}): ThreadView => ({ id: "c1", kind: "support", title: "Support", side: "internal", online: true, draft: "", draftHint: "Is it still available?", msgs: [], ...o });

test("the fingerprint is sha256 of the text, the same as the cloud's", () => {
  for (const s of ["", "abc", "Muraho! Ndashaka amavuta 2.", "密码是••••", "x".repeat(1000)]) assert.equal(chatDigest(s), createHash("sha256").update(s).digest("hex"), s.slice(0, 20));
});
test("a draft is masked before it is queued, with the warning", () => {
  const r = prepareSend(CHAT, t, "  card 4111 1111 1111 1111 and PIN 4821 ");
  assert.equal(r.text, "card •••• 1111 and PIN ••••"); assert.deepEqual(r.found, ["card", "code"]);
  const html = threadHtml(CHAT, look(), view({ warning: r.found }));
  has(html, /data-level="warning"/); has(html, /ch_warn_never_ask/); has(html, /ch:sendmasked/);
});
test("LynkAssist is always named, its answer has a stage and Stop, and a person is one tap away", () => {
  const html = threadHtml(CHAT, look(), view({ assistFirst: true, msgs: [{ id: "m1", author: "assistant", out: false, text: "Let me check", at: 0, state: "accepted", stream: { stage: "assist_checking" } }] }));
  has(html, /LynkAssist \(assistant\)/); has(html, /ch_sign_assist_checking/); has(html, /ch:stop:m1/); has(html, /ch:person/);
  const done = threadHtml(CHAT, look(), view({ msgs: [{ id: "m1", author: "assistant", out: false, text: "Done", at: 0, state: "accepted", stream: { stage: "assist_writing", stopped: true } }] }));
  has(done, /ch_stopped/); hasNot(done, /ch:stop:m1/);
});
test("live signs carry words, are still when motion is off and need both sides online", () => {
  const v = { sign: { sign: "typing", author: "customer" }, online: true };
  has(signHtml(CHAT, look(), v), /data-motion="dots".*typing…/s);
  has(signHtml(CHAT, look(true), v), /data-motion="none"/);
  assert.equal(signHtml(CHAT, look(), { ...v, online: false }), "");
  assert.equal(signHtml(CHAT, look(), { sign: { sign: "staff_replying", author: "business" }, online: true }), "", "team only");
  has(signHtml(CHAT, look(), { sign: { sign: "staff_replying", author: "business", vars: { first_name: "Ama" } }, online: true, teamView: true }), /Ama/);
});
test("a person who turned 'seen' off stops at accepted; the five states only", () => {
  const m = { id: "m1", author: "business", out: true, text: "Hi", at: 0, state: "confirmed" as const };
  has(threadHtml(CHAT, look(), view({ msgs: [m], reader: "customer", readerShowsSeen: false })), /st-accepted/);
  has(threadHtml(CHAT, look(), view({ msgs: [m], reader: "customer" })), /st-confirmed/);
  const failed = threadHtml(CHAT, look(), view({ msgs: [{ ...m, state: "failed" }] }));
  has(failed, /ch:retry:m1/);
});
test("choices, small forms, upload progress, details, mute and Chat about this", () => {
  const html = threadHtml(CHAT, look(), view({ msgs: [
    { id: "m1", author: "assistant", out: false, text: "Pick", at: 0, state: "accepted", choices: [1, 2, 3, 4, 5, 6, 7].map((i) => ({ id: `c${i}`, label: `C${i}` })) },
    { id: "m2", author: "assistant", out: false, text: "Order?", at: 0, state: "accepted", form: [{ id: "f1", kind: "short_text", label: "Order number" }] },
    { id: "m3", author: "business", out: true, text: "", at: 0, state: "queued", upload: { kind: "photo", pct: 40 } }], details: "m3" }));
  assert.equal((html.match(/ch:choice:m1:/g) ?? []).length, CHAT.tools.choices.max, "at most six choices");
  has(html, /<label for="chf-m2-f1"><span>Order number<\/span>/); has(html, /role="progressbar"[^>]*aria-valuenow="40"/); has(html, /ch:pause:m3/);
  has(html, /role="dialog"/);
  has(detailsHtml(CHAT, look(), { id: "x", author: "business", out: true, text: "", at: 0, state: "sent", times: { written: 1, sent: 2 } }), /ch_d_written.*ch_d_sent/s);
  has(muteHtml(CHAT, look(), "day"), /ch:mute:day" aria-pressed="true"/);
  has(chatAboutHtml(look(), "invoice", "LOINV-1"), /chatabout:invoice:LOINV-1/);
  has(threadHtml(CHAT, look(), view()), /<label class="ch-label" for="chIn">ch_write<\/label>.*placeholder="Is it still available\?"/s, "a visible label and an example as the hint");
});
test("the inbox row shows the live sign instead of the last message, and the Storefront side in words", () => {
  const row = inboxRowHtml(CHAT, look(), { id: "c1", name: "Aline", last: "Hello", at: 0, unread: 2, side: "external", sign: { sign: "typing", author: "customer" } }, { online: true });
  has(row, /typing…/); hasNot(row, /Hello/); has(row, /ch_side_word/); has(row, /pill ok">2/);
  has(inboxRowHtml(CHAT, look(), { id: "c1", name: "Aline", last: "Hello", at: 0, unread: 0, sign: { sign: "typing", author: "customer" } }, { online: false }), /Hello/);
});

// ---- CHAT IDENTITY (master blueprint 119) -----------------------------------------------------------------------------------
const PICS = { assistant: { full: '<svg data-p="a-full"><circle fill="url(#lynk-assist-disc)"/><defs><radialGradient id="lynk-assist-disc"/></defs></svg>', small: '<svg data-p="a-small"></svg>', smallAtOrBelowPx: 24, name: "LynkAssist" },
  support: { light: { full: '<svg data-p="s-light"></svg>', small: '<svg data-p="s-light-small"></svg>' }, dark: { full: '<svg data-p="s-dark"></svg>', small: '<svg data-p="s-dark-small"></svg>' }, smallAtOrBelowPx: 28, name: "LynkSupport" } };
const line = (id: string, kind: string, values: Record<string, string | number>) => ({ id, author: "system", out: false, text: "", at: 0, state: "accepted" as const, line: { kind, values } });

test("the two pictures: one size per place, each theme its own emblem, the small versions where the brand says", () => {
  setChatPictures(PICS);
  for (const place of ["list", "header", "message", "label"] as const) {
    const a = chatPictureHtml(CHAT, "assistant", place), s = chatPictureHtml(CHAT, "support", place);
    const size = (h: string): string => /data-size="(\d+)"/.exec(h)![1]!;
    assert.equal(size(a), size(s), place);
  }
  has(chatPictureHtml(CHAT, "assistant", "message"), /data-p="a-full"/); has(chatPictureHtml(CHAT, "assistant", "label"), /data-p="a-small"/);
  const s28 = chatPictureHtml(CHAT, "support", "message");
  has(s28, /class="on-light"><svg data-p="s-light-small"/); has(s28, /class="on-dark"><svg data-p="s-dark-small"/);
  has(chatPictureHtml(CHAT, "support", "list"), /data-p="s-light"/); has(chatPictureHtml(CHAT, "support", "list"), /data-brand-place="support-profile-picture"/);
  // a picture that carries a gradient gets a fresh id each time, so a hidden copy never leaves a visible one unfilled
  const one = chatPictureHtml(CHAT, "assistant", "list"), two = chatPictureHtml(CHAT, "assistant", "list");
  const id = (h: string): string => /id="(lynk-assist-disc-\d+)"/.exec(h)![1]!;
  assert.notEqual(id(one), id(two)); has(one, new RegExp(`url\\(#${id(one)}\\)`));
  setChatPictures(null);
  assert.equal(chatPictureHtml(CHAT, "support", "list"), "");
});
test("every agent message is named, a supervisor says so, and nobody has a photo", () => {
  setChatPictures(PICS);
  const html = threadHtml(CHAT, look(), view({ identity: { who: "support", name: "Daniel" }, msgs: [
    { id: "a", author: "assistant", out: false, text: "Hello", at: 0, state: "accepted" },
    { id: "b", author: "support", out: false, text: "Hi", at: 0, state: "accepted", from: { name: "Ama" } },
    { id: "c", author: "support", out: false, text: "Fixed", at: 0, state: "accepted", from: { name: "Grace", supervisor: true } },
    { id: "d", author: "customer", out: true, text: "Thanks", at: 0, state: "sent" }] }));
  has(html, /data-who="support"[^>]*>.*ch_id_support\{&quot;name&quot;:&quot;Ama&quot;\}/s); has(html, /ch_id_supervisor\{&quot;name&quot;:&quot;Grace&quot;\}/);
  has(html, /class="ch-head" data-who="support"/); has(html, /ch_id_live\{&quot;name&quot;:&quot;Daniel&quot;\}/); has(html, /class="ch-verified" role="img" aria-label="ch_id_verified"/);
  assert.equal((html.match(/class="ch-pic" data-who="support" data-place="message"/g) ?? []).length, 2);
  assert.equal((html.match(/class="ch-pic" data-who="assistant" data-place="message"/g) ?? []).length, 1);
  hasNot(html, /<img/); hasNot(html, /data-id="d"[^>]*>\s*<span class="ch-who"/, "the person's own message has no label");
  has(chatHeaderHtml(CHAT, look(), { who: "assistant" }), /ch_id_not_person/); hasNot(chatHeaderHtml(CHAT, look(), { who: "assistant" }), /ch-verified/);
  has(chatHeaderHtml(CHAT, look(), { who: "support", name: "Grace", supervisor: true }), /ch_id_live_supervisor\{&quot;name&quot;:&quot;Grace&quot;\}/);
  setChatPictures(null);
});
test("joining, passing on, waiting, a shift end and leaving are lines with their own icons, never bubbles", () => {
  const html = threadHtml(CHAT, look(), view({ msgs: [line("l1", "waiting", { place: 1, minutes: 2 }), line("l2", "joined", { name: "Ama" }), line("l3", "passed", { from: "Ama", to: "Daniel", team: "Payments" }),
    line("l4", "supervisor_joined", { name: "Grace" }), line("l5", "shift_end", { name: "Daniel", next: "Grace" }), line("l6", "left", { name: "Grace" }), line("l7", "joined", {})] }));
  for (const [kind, ic] of [["waiting", "ui-clock"], ["joined", "ui-user-plus"], ["passed", "ui-transfer"], ["supervisor_joined", "ui-user-plus"], ["shift_end", "ui-signout"], ["left", "ui-signout"]]) {
    has(html, new RegExp(`<p class="ch-line" data-line="${kind}"[^>]*><i data-ic="${ic}"></i>`), kind);
  }
  assert.equal((html.match(/class="ch-line"/g) ?? []).length, 6, "a line without the name it needs is never drawn");
  hasNot(html, /class="ch-msg /);
  has(html, /role="log"/);                                         // the lines sit in the log, so a screen reader hears each once
  assert.equal(chatLineHtml(CHAT, look(), "vanished", { name: "Ama" }), "");
});
test("a business's staff and its own assistant, and LynkAssist's help for the agent only", () => {
  setChatPictures(PICS);
  const msgs = [
    { id: "s", author: "business", out: false, text: "Yes, we have it", at: 0, state: "accepted" as const, from: { name: "Ama", business: "Kivu Fresh Market", logoHtml: "<b data-logo></b>" } },
    { id: "o", author: "assistant", out: false, text: "We open at 8", at: 0, state: "accepted" as const, from: { business: "Kivu Fresh Market", logoHtml: "<b data-logo></b>", ownAssistant: true } },
    { id: "h", author: "assistant", out: false, text: "Suggest: offer a refund", at: 0, state: "accepted" as const, agentOnly: true }];
  const customer = threadHtml(CHAT, look(), view({ kind: "customer_business", msgs }));
  has(customer, /ch_id_business\{&quot;name&quot;:&quot;Ama&quot;,&quot;business&quot;:&quot;Kivu Fresh Market&quot;\}/); has(customer, /class="ch-pic ch-logo" data-who="business"/);
  has(customer, /ch_id_business_assistant\{&quot;business&quot;:&quot;Kivu Fresh Market&quot;\}/); has(customer, /ch_id_not_person_short/); has(customer, /class="ch-badge"/);
  hasNot(customer, /Suggest: offer a refund/, "the customer sees only what the agent sends");
  const team = threadHtml(CHAT, look(), view({ kind: "customer_business", teamView: true, msgs }));
  has(team, /Suggest: offer a refund/); has(team, /ch_id_suggest_only/);
  setChatPictures(null);
});
test("a business's own chat has the same ring round its own logo, its own name and never LynkSupport's mark; nothing is said when a value is missing", () => {
  setChatPictures(PICS); const head = (x: Record<string, unknown>): string => chatHeaderHtml(CHAT, look(), { who: "business", business: "Kivu <b>Fresh", ...x } as never);
  let h = head({ state: "looking" }); has(h, /ring-turning/); has(h, /ch_find_looking/); has(h, /Kivu &lt;b&gt;Fresh/); hasNot(h, /ch-verified|data-who="support"|LynkSupport/); has(h, /ch-shop/); has(h, /role="status"/);
  h = head({ state: "online", values: { name: "Ama" }, logoHtml: '<i class="logo"></i>' }); has(h, /ring-closing/); has(h, /class="logo"/); has(h, /ch_id_live\{&quot;name&quot;:&quot;Ama&quot;\}/); hasNot(h, /ch-shop/);
  for (const x of [{ state: "online" }, {}]) { h = head(x); has(h, /ring-none/); hasNot(h, /ch_id_live|ch-dot|role="status"/); }
  assert.equal(chatHeaderHtml(CHAT, look(), { who: "business", state: "looking" }), ""); setChatPictures(null);
});
