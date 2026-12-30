// A visitor's chat (ts/src/guestchat.ts) on LynkChat's own engine: nothing is asked unless the shop chose it, a way to reach the visitor only
// while nobody can answer, and the team never sees that way.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CwOwn } from "../src/cwown.js";
import { LiveInbox } from "../src/inboxlive.js";
import { GuestChat } from "../src/guestchat.js";
import type { GcPort } from "../src/guestchat.js";
import { cvDays, cvGreetCode } from "../src/chatvisit.js";
import { GC_SITE } from "../src/chatreach.js";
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
const plain: GcSite = GC_SITE;
function port(o: Partial<GcPort> & { s?: Partial<GcSite> } = {}): { g: GuestChat; msgs: ChatMsg[]; got: string[]; said: { name: string; company: string; yes: boolean }[] } {
  const msgs: ChatMsg[] = [], got: string[] = [], said: { name: string; company: string; yes: boolean }[] = [], s = { ...plain, ...o.s };
  const g = new GuestChat({ look: () => ({ t, icon: () => "", chip: () => "", clock: String }), reg: CHAT, today: () => "2026-12-22", lang: () => "en", shop: () => "Corner <Shop>", site: () => s, now: () => 5, online: () => true, hours: () => ({ open: true, opens: "", answer: "10:05" }),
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

test("a notice until its day, the shop's own words about itself, and a word when the visitor came from elsewhere", () => {
  const s = { notice: { text: "Closed <Friday>", ends: "2026-12-22" }, about: "Fresh bread", address: "12 Market Street", hosts: ["shop.example"] }, h = port({ s, days: () => ["Monday: 08:00"], from: () => "https://www.shop.example/a" }).g.html();
  assert.ok(h.includes("Closed &lt;Friday&gt;") && h.includes("Fresh bread") && h.includes("Monday: 08:00") && h.includes("12 Market Street") && !h.includes("ch_g_elsewhere"));
  assert.ok(port({ s, from: () => "https://other.example" }).g.html().includes("ch_g_elsewhere(other.example)(Corner &lt;Shop&gt;)")); assert.ok(!port({ s, today: () => "2026-12-23" }).g.html().includes("Friday")); assert.ok(!port().g.html().includes("ch_g_about"));
});
test("searching the shop's answers: only while it is on, and an answer opens and closes", () => {
  const find = (q: string) => (q === "open" ? [{ id: "a", title: "When?", answer: "At 8" }] : []), { g } = port({ find }); assert.ok(g.html().includes("gc_find") && !g.html().includes("ch_g_find_none"));
  g.typed("find", "zzz"); assert.ok(g.html().includes("ch_g_find_none")); g.typed("find", "open"); assert.ok(g.html().includes("At 8") && !g.html().includes("<details class=\"gc-more\" open")); g.doAct("seen:a"); assert.ok(g.html().includes('<details class="gc-more" open')); assert.ok(!port({ find, s: { find: false } }).g.html().includes("gc_find"));
});
test("the place in line is said with a time only when one is known; first words wait in the box and are never sent by themselves", () => {
  assert.ok(port({ line: () => ({ place: 2, minutes: null }) }).g.html().includes("ch_g_line(2) ch_g_line_free")); assert.ok(port({ line: () => ({ place: 2, minutes: 5 }) }).g.html().includes("ch_line_waiting(2)(5)"));
  const { g, msgs } = port({ first: () => "About table 4" }); assert.ok(g.html().includes(">About table 4</textarea>") && !msgs.length); g.typed("text", ""); assert.ok(!g.html().includes("About table 4"));
});
test("a file is taken only where the shop takes files, and can be left out again", async () => {
  const pdf = { name: "order.pdf", size: 9, arrayBuffer: async () => new TextEncoder().encode("%PDF-1.4\n%").buffer } as unknown as File, no = port({ s: { files: false } }).g; assert.ok(no.html().includes("ch_g_no_files") && !no.html().includes('type="file"')); await no.take(pdf); assert.equal(no.bad, "ch_g_why_file");
  const sent: number[] = [], { g } = port({ write: (_t, _r, f) => { sent.push(f.length); return { ok: true }; } }); await g.take(pdf); assert.equal(g.bad, ""); assert.ok(g.html().includes("ch_g_drop(order.pdf)")); g.doAct(`drop:${g.files[0]!.id}`); assert.equal(g.files.length, 0); await g.take(pdf); g.doAct("send"); assert.deepEqual(sent, [1]); assert.equal(g.files.length, 0);
});
test("in the business: every setting is checked, a second matter gets a chat of its own, and forgetting takes what it was about", () => {
  const { I, v, put, tap } = make(), g = (a: string): void => { v.act(`of:cw:g:${a}`); }, box = (k: string, x: string): boolean => v.input(`of:cw:g:${k}`, x);
  for (const [k, bad, good] of [["btpages", "contact", "/contact, /help"], ["bthosts", "shop", "https://www.shop.example/a"], ["btabout", "x".repeat(301), "Fresh bread"]] as const) { put(k, bad); assert.equal(tap("site"), false, k); put(k, good); assert.ok(tap("site"), k); }
  put("btnotice", "Closed on Friday"); assert.equal(tap("site"), false); put("btends", "2027-06-01"); assert.equal(tap("site"), false); put("btends", "2026-12-24"); assert.ok(tap("site")); assert.deepEqual([v.reach.site.hosts, v.reach.site.pages], [["shop.example"], ["/contact", "/help"]]);
  let d = v.draw("cht_look"); assert.ok(d.includes("Closed on Friday") && d.includes("Fresh bread") && d.includes("id=&quot;lynkchat&quot;") && /&lt;script/.test(d)); put("btpages", ""); assert.ok(tap("site")); assert.ok(!/&lt;script/.test(v.draw("cht_look"))); put("bthide", "yes"); assert.ok(tap("site")); assert.ok(!/timeZone/.test(v.draw("cht_look")), "open day and night"); I.calendars[0] = { ...I.calendars[0]!, days: [1, 2, 3, 4, 5, 6], open: 480, close: 1080 }; assert.ok(/timeZone/.test(v.draw("cht_look")));
  put("place", "window"); put("name", "Table 4"); put("first", "x".repeat(201)); assert.equal(tap("addlink"), false); put("first", "I am at table 4"); assert.ok(tap("addlink")); assert.equal(v.reach.links.at(-1)!.first, "I am at table 4");
  g("open"); box("text", "Is my cake ready?"); g("send"); const one = I.convs.at(-1)!; g("new"); g("make"); assert.ok(v.draw("cht_look").includes(EN["ch_g_why_subject"]!)); box("subject", "An invoice"); g("make"); assert.equal(I.convs.length, I.convs.indexOf(one) + 1); box("text", "Please send it"); g("send");
  const two = I.convs.at(-1)!; assert.notEqual(two.id, one.id); assert.deepEqual([two.customer, two.subject, I.of(one.id).length], [one.customer, "An invoice", 1]); g(`go:${one.id}`); box("text", "And the candles?"); g("send"); assert.deepEqual([I.of(one.id).length, I.of(two.id).length], [2, 1]);
  assert.ok(v.draw("cht_look").includes("An invoice")); v.reach.forget(one.customer); assert.ok(!JSON.stringify([...v.reach.guests.values()]).includes("invoice"));
  for (let n = 3; n <= 5; n++) { g("new"); box("subject", `Matter ${n}`); g("make"); box("text", "Hello"); later += 2; g("send"); } g("new"); box("subject", "One more"); g("make"); assert.ok(v.draw("cht_look").includes(EN["ch_g_why_matters"]!)); later = 0;
});

test("opening hours are said the reader's own way", () => {
  assert.deepEqual(cvDays({ days: [1, 2, 3, 4, 5, 6], open: 480, close: 1080 }, "en").map((x) => x.replace(/\s/g, " ")), ["Monday – Saturday: 8:00 AM – 6:00 PM"]); assert.match(cvDays({ days: [5, 1, 3], open: 480, close: 720 }, "fr")[0]!, /^lundi, mercredi et vendredi:/);
  assert.equal(cvDays({ days: [1, 2, 3, 4, 5, 6, 7], open: 0, close: 1440 }, "en", "All day")[0]!.replace(/\s/g, " "), "Monday – Sunday: All day"); assert.deepEqual(cvDays({ days: [], open: 0, close: 0 }, "en"), []);
});

test("the shop writes first: once, the same for everybody, on its page, while it is open, and it says so", () => {
  const s = { greet: { text: "Can we <help>?", page: "/shop", after: 15 } }, page = (at: string, seconds: number) => () => ({ at, seconds }); let got: boolean[] = [];
  assert.equal(port({ s }).g.greet(), "", "a page that does not say where it is shows nothing"); assert.equal(port({ s, page: page("/shop", 14) }).g.greet(), ""); assert.equal(port({ s, page: page("/", 99) }).g.greet(), ""); assert.equal(port({ s, page: page("/shop", 99), hours: () => ({ open: false, opens: "", answer: "" }) }).g.greet(), "");
  const a = port({ s, page: page("/shop/bread", 15), write: (_t, _r, _f, greeted) => { got.push(greeted); return { ok: true }; } }).g; assert.ok(a.greet().includes("Can we &lt;help&gt;?") && a.greet().includes("ch_g_hi_all")); a.doAct("hi"); assert.ok(a.open && a.greet() === "" && a.html().includes("Can we &lt;help&gt;?"));
  a.typed("text", "Yes"); a.doAct("send"); a.typed("text", "please"); a.doAct("send"); assert.deepEqual(got, [true, false]); const b = port({ s, page: page("/shop", 99) }).g; b.doAct("nohi"); assert.equal(b.greet(), ""); b.doAct("open"); b.doAct("close"); assert.equal(b.greet(), "", "closed stays closed");
});
test("the shop's own website gets lines that ask nobody and keep nothing, whatever the message holds", () => {
  const c = cvGreetCode({ text: 'Hi "you" </script><b>', page: "/a", after: 5 }, "left", "Close", "To all"); assert.equal(c.split("</script>").length, 2); assert.ok(c.includes("left:16px") && c.includes("textContent = text") && c.includes("To all")); assert.ok(!/cookie|localStorage|sessionStorage|fetch|XMLHttp|sendBeacon|referrer|innerHTML/i.test(c)); assert.ok(new Function(c.replace(/<\/?script>/g, ""))); assert.equal(cvGreetCode(null, "left", "x", "y"), "");
  const { I, v, put, tap } = make(), g = (a: string): void => { v.act(`of:cw:g:${a}`); }; put("bthi", "x".repeat(161)); assert.equal(tap("site"), false); put("bthi", "Can we help you choose?"); put("bthipage", "cakes"); assert.equal(tap("site"), false); put("bthipage", "/cakes"); assert.ok(tap("site"));
  let d = v.draw("cht_look"); assert.ok(d.includes('class="gc-hi"') && d.includes("&quot;/cakes&quot;")); assert.equal(I.convs.length, make().I.convs.length, "nothing reaches the business before an answer"); g("hi"); v.input("of:cw:g:text", "Yes please"); g("send"); assert.equal(I.convs.at(-1)!.subject, "Can we help you choose?"); d = v.draw("cht_look"); assert.ok(!d.includes('class="gc-hi"')); put("bthi", ""); assert.ok(tap("site")); assert.equal(v.reach.site.greet, null);
});
