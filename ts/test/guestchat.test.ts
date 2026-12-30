// A visitor's chat (ts/src/guestchat.ts) on LynkChat's own engine: nothing is asked unless the shop chose it, a way to reach the visitor only
// while nobody can answer, and the team never sees that way.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CwOwn } from "../src/cwown.js";
import { LiveInbox } from "../src/inboxlive.js";
import { GuestChat } from "../src/guestchat.js";
import type { GcPort } from "../src/guestchat.js";
import type { GcSite } from "../src/chatreach.js";
import { CHAT } from "../src/chat.generated.js";
import type { ChatMsg } from "../src/chatview.js";

const words = (place: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../web/${place}/strings.en.json`, import.meta.url).pathname, "utf8")) as Record<string, string>;
const EN = { ...words("fields"), ...words("office"), ...words("chat") }, T0 = Date.UTC(2026, 11, 22, 10, 0) / 60_000;
let later = 0;
const make = () => {
  const I = new LiveInbox(), v = new CwOwn({ t: (k, o) => { const s = EN[k]; if (s === undefined) throw new Error(`no word ${k}`); return s.replace(/\{(\w+)\}/g, (_m, n: string) => String(o?.[n] ?? "")); }, icon: () => "", money: (n) => `$${(n / 100).toFixed(2)}`, today: "2026-12-22", lang: () => "en", inbox: () => I, now: () => T0 + later, business: () => "Kivu Fresh Market", currency: () => "USD" });
  const put = (k: string, x: string): void => { v.input(`of:cw:f:${k}`, x); }, tap = (a: string): boolean | null => { v.act(`of:cw:${a}`); return v.note ? v.note.ok : null; }; return { I, v, put, tap };
};
const t = (k: string, v: Record<string, string | number> = {}): string => `${k}${Object.values(v).map((x) => `(${x})`).join("")}`;
const plain: GcSite = { picture: "sign", side: "right", size: "medium", words: "", closed: "", askName: false, askCompany: false, askPrivacy: false };
function port(o: Partial<GcPort> & { s?: Partial<GcSite> } = {}): { g: GuestChat; msgs: ChatMsg[]; got: string[]; said: { name: string; company: string; yes: boolean }[] } {
  const msgs: ChatMsg[] = [], got: string[] = [], said: { name: string; company: string; yes: boolean }[] = [], s = { ...plain, ...o.s };
  const g = new GuestChat({ look: () => ({ t, icon: () => "", chip: () => "", clock: String }), reg: CHAT, shop: () => "Corner <Shop>", site: () => s, now: () => 5, online: () => true, hours: () => ({ open: true, opens: "", answer: "10:05" }),
    details: (d) => { said.push(d); return s.askPrivacy && !d.yes ? { ok: false, why: "privacy" } : { ok: true }; }, write: (text, ref) => { msgs.push({ id: ref, author: "customer", out: true, text, at: 5, state: "accepted" }); return { ok: true }; }, msgs: () => msgs, waits: () => false, reach: (k, v) => { got.push(`${k}:${v}`); return true; }, ...o }, "x");
  return { g, msgs, got, said };
}
test("a shop that asks nothing shows only the message box, and says when an answer comes", () => {
  const { g, msgs } = port(); const h = g.html();
  assert.match(h, /ch_g_open ch_g_answer\(10:05\)/); assert.ok(!h.includes("gc_name") && !h.includes("gc_yes") && !h.includes("gc_email")); assert.ok(h.includes("Corner &lt;Shop&gt;"));
  g.doAct("send"); assert.equal(g.bad, "ch_g_why_empty"); g.typed("text", " Are you open? "); g.doAct("send"); assert.equal(g.bad, ""); assert.equal(msgs[0]!.text, "Are you open?"); assert.equal(g.f["text"], "");
});
test("a name and a company may be left out; the yes may not", () => {
  const { g, said } = port({ s: { askName: true, askCompany: true, askPrivacy: true } }); assert.ok(!g.html().includes("gc_text"));
  g.doAct("begin"); assert.equal(g.bad, "ch_g_why_privacy"); g.doAct("yes"); g.doAct("begin"); assert.ok(g.html().includes("gc_text")); assert.deepEqual(said.at(-1), { name: "", company: "", yes: true });
});
test("a way to reach the visitor is asked only while nobody can answer, and can be refused", () => {
  assert.ok(!port().g.html().includes("ch_g_contact")); const a = port({ waits: () => true }); assert.ok(a.g.html().includes("ch_g_contact_why"));
  a.g.typed("email", "aline@"); a.g.doAct("reach"); assert.equal(a.g.bad, "ch_g_why_email"); a.g.typed("email", "aline@example.com"); a.g.doAct("reach"); assert.deepEqual(a.got, ["email:aline@example.com"]); assert.ok(a.g.html().includes("ch_g_left(aline@example.com)")); assert.equal(a.g.f["email"], "");
  const b = port({ waits: () => true }); b.g.doAct("later"); assert.ok(!b.g.html().includes("ch_g_contact_why"));
});
test("closed: the shop's own words, or the plain ones; an unknown box is not taken", () => {
  assert.ok(port({ hours: () => ({ open: false, opens: "Monday 08:00", answer: "" }), s: { closed: "Back on Monday" } }).g.html().includes("Back on Monday")); const p = port({ hours: () => ({ open: false, opens: "", answer: "" }) });
  assert.ok(p.g.html().includes("ch_g_shut") && p.g.html().includes("ch_g_closed_say")); assert.equal(p.g.typed("card", "1"), false);
});
test("a card number a visitor writes is covered before it leaves", () => { const { g, msgs } = port(); g.typed("text", "My card is 4111 1111 1111 1111"); g.doAct("send"); assert.ok(!msgs[0]!.text.includes("4111 1111 1111 1111")); });
test("the business tries it: the visitor's words land in the team's inbox with the name, never the address; deleting takes the name too", () => {
  const { I, v, put, tap } = make(), g = (a: string): void => { v.act(`of:cw:g:${a}`); }, box = (k: string, x: string): boolean => v.input(`of:cw:g:${k}`, x);
  put("btwords", "x".repeat(31)); assert.equal(tap("site"), false); put("btwords", "Ask us"); put("btname", "yes"); put("btprivacy", "yes"); put("btside", "left"); assert.ok(tap("site"));
  let d = v.draw("cht_look"); assert.ok(d.includes("Ask us") && d.includes('data-side="left"') && d.includes("noopener") && !/&lt;script/i.test(d));
  g("open"); g("begin"); assert.ok(v.draw("cht_look").includes(EN["ch_g_why_privacy"]!)); assert.equal(box("name", "Aline"), false); g("yes"); g("begin"); box("text", "Do you open on Sunday?"); g("send");
  const c = I.convs.at(-1)!; assert.equal(I.of(c.id).at(-1)!.text, "Do you open on Sunday?"); assert.equal(v.reach.guestName(c.customer), "Aline");
  g("reach"); box("email", "aline@example.com"); g("reach"); assert.ok(!JSON.stringify([...v.reach.guests.values()]).includes("@")); d = v.draw("cht_look"); assert.ok(d.includes("aline@example.com"));   // only the visitor sees it, on their own screen
  assert.deepEqual(v.reach.seenBy(c.id), { name: "Aline", reach: true, contact: null }); v.reach.forget(c.customer); assert.equal(v.reach.guestName(c.customer), ""); assert.equal(v.reach.seenBy(c.id).reach, false);
});
