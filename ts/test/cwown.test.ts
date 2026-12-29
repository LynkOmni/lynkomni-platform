/** LynkChat's last CHAT pages (ts/src/cwteam.ts, cwguard.ts, cwown.ts): real results from what people type and tap. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CwOwn } from "../src/cwown.js";
import { cwWays } from "../src/cwteam.js";
import { CaPart } from "../src/caview.js";
import { LiveInbox } from "../src/inboxlive.js";

const words = (place: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../web/${place}/strings.en.json`, import.meta.url).pathname, "utf8")) as Record<string, string>;
const EN = { ...words("fields"), ...words("office") }, T0 = Date.UTC(2026, 11, 22, 10, 0) / 60_000, T = (k: string, o?: Record<string, string | number>): string => { const s = EN[k]; if (s === undefined) throw new Error(`no word ${k}`); return s.replace(/\{(\w+)\}/g, (_m, n: string) => String(o?.[n] ?? "")); };
const make = (currency = "USD") => {
  let later = 0; const I = new LiveInbox(); I.addAgent?.({ id: "ana", name: "Ana", role: "agent" } as never);
  const ca = new CaPart({ t: T, inbox: () => I, who: () => "ana", now: () => T0, langs: () => [["en", "en"], ["fr", "fr"]], say: () => {} });
  const v = new CwOwn({ t: T, icon: () => "", money: (n) => `$${(n / 100).toFixed(2)}`, today: "2026-12-22", lang: () => "en", inbox: () => I, now: () => T0 + later, business: () => "Kivu Fresh Market", currency: () => currency, assistant: () => ({ A: ca.A, who: "ana" }) });
  const put = (k: string, x: string): void => { v.input(`of:cw:f:${k}`, x); }, tap = (a: string): boolean | null => { v.act(`of:cw:${a}`); return v.note ? v.note.ok : null; }; return { I, v, put, tap, ca, wait: (n: number) => { later += n; } };
};
const stock = (m: ReturnType<typeof make>, name: string, price: string, n: string): void => { m.put("good", name); m.put("goodp", price); m.put("goodn", n); assert.ok(m.tap("item")); };

test("practice: a changed answer that differs in one language, or takes another answer's question, is stopped; the good one is kept", () => {
  const m = make(), { v, put, tap, ca } = m; assert.ok(v.draw("cht_practice").includes(EN["sd_none"]!)); m.I.agents.length = 0; ca.sample("w", "l", T0);
  const A = ca.A; if (!A.draft.cards.length) { for (const [id, title, ask, answer, fr] of [["ans-1", "Opening hours", ["opening hours", "when do you open"], "We open from 9:00 to 17:00.", ["heures d'ouverture", "Nous ouvrons de 9:00 à 17:00."]], ["ans-2", "Change the delivery day", ["change delivery day"], "Open your order.", null], ["ans-3", "Returns", ["send something back"], "Within 14 days.", null]] as [string, string, string[], string, [string, string] | null][]) A.draft.cards.push({ id, title, by: "w", article: null, texts: { en: { ask, answer }, ...(fr ? { fr: { ask: [fr[0]], answer: fr[1] } } : {}) } }); for (const [l, person, topics] of [["en", ["talk to a person"], ["refund"]], ["fr", ["parler à une personne"], ["remboursement"]]] as [string, string[], string[]][]) A.draft.words[l] = { person, topics, thanks: [], hello: "h", which: "w", handover: "o", by: "w" }; }
  put("panswer", "Nous ouvrons de 9:00 à 18:00."); assert.ok(tap("change:ans-1:fr")); put("panswer", "Within 30 days."); assert.ok(tap("change:ans-3:en")); put("pask", "opening hours"); assert.ok(tap("change:ans-2:en")); tap("practise"); const r = v.outcome!; assert.ok(r, v.note?.text);
  assert.ok(r.asked >= 100, String(r.asked)); assert.deepEqual(r.go, ["ans-3"]); assert.ok(r.differ.some((d) => d.card === "ans-1" && d.lang === "fr" && d.value.includes("18"))); assert.ok(r.stopped.some((s) => s.card === "ans-2")); const d = v.draw("cht_practice"); assert.ok(d.includes("Passed: 1. Stopped: 2.")); assert.ok(d.includes(EN["cw_differs"]!));
  assert.ok(new Set(cwWays("Opening hours")).size >= 12);
});

test("coaching: the longest waits first, and a chat settled with one answer is shown to learn from", () => {
  const { I, v } = make(), a = I.open("chat", "Ama", "", "en", "Hours", T0 - 300).id!, b = I.open("chat", "Ben", "", "en", "Rice", T0 - 300).id!; I.fromCustomer(a, "When do you open?", T0 - 200); I.write(a, "ana", "public", "At nine.", T0 - 190, true); I.fromCustomer(b, "Any rice?", T0 - 200); I.write(b, "ana", "public", "Yes, ten bags.", T0 - 80, true);
  I.conv(a)!.state = "solved"; const d = v.draw("cht_coach"), [good, late] = d.split(EN["cw_waited"]!) as [string, string]; assert.ok(good.includes("At nine.") && !good.includes("Yes, ten bags.")); assert.ok(late.indexOf("Ben") < late.indexOf("Ama") && late.includes(">120<") && late.includes(">10<"));
});

test("a translation is checked: the business's own word, a dose and a date; an unsure date is asked", () => {
  const { v, put, tap } = make(); put("oword", "Ubugari"); put("olang", "fr"); put("oto", "Pâte de manioc"); assert.ok(tap("ownword")); put("efrom", "en"); put("eto", "fr"); put("eorig", "Ubugari, 500 mg on 2027-03-04"); put("etrans", "Pâte de manioc, 500 mg le 4 mars 2027"); tap("exact"); assert.deepEqual(v.exact, { ok: true });
  put("etrans", "Pâte de manioc, 50 mg le 4 mars 2027"); tap("exact"); assert.ok(!v.exact!.ok && v.exact!.ask.some((x) => x.value === "500" && x.unit === "mg")); assert.ok(v.draw("cht_words").includes(EN["cw_not_exact"]!)); put("etrans", "Ubugari, 500 mg le 03/04/2027"); tap("exact"); assert.ok(!v.exact!.ok && v.exact!.ask.some((x) => x.kind === "kept") && v.exact!.ask.some((x) => x.kind === "unsure"));
});

test("money for the reader: exact, with the other currency's own number of decimals", () => {
  const { v, put, tap } = make(); put("mamount", "45.00"); put("mcur", "eur"); put("mrate", "0.92"); tap("rate"); assert.deepEqual(v.shownMoney, { original: "$45.00", about: "€41.40" }); put("mcur", "JPY"); put("mrate", "150"); tap("rate"); assert.equal(v.shownMoney!.about, "¥6,750"); put("mrate", "0"); assert.equal(tap("rate"), false);
  const w = make("RWF"); w.put("mamount", "4500"); w.put("mcur", "USD"); w.put("mrate", "0.0007"); w.tap("rate"); assert.equal(w.v.shownMoney!.about, "$3.15");
});

test("the assistant works inside the owner's limits: one yes for each step, stock really leaves, a moved price asks again", () => {
  const m = make(), { v, put, tap } = m; stock(m, "Rice", "4.50", "5"); put("dmost", "10"); assert.ok(tap("limits")); put("dcount", "3"); assert.equal(tap("plan"), false); assert.equal(v.note!.text, EN["cw_why_limit"]); put("dcount", "2"); tap("plan"); assert.ok(v.draw("cht_doing").includes("$9.00")); assert.equal(tap("planrun"), false); assert.equal(v.note!.text, EN["cw_why_yes"]); assert.equal(v.goods.get("Rice")!.stock, 5);
  assert.ok(tap("planyes:0")); assert.ok(tap("planyes:1")); v.goods.get("Rice")!.price = 400; assert.equal(tap("planrun"), false); assert.equal(v.note!.text, EN["cw_why_changed"]); assert.equal(v.goods.get("Rice")!.stock, 5); tap("planyes:0"); assert.ok(tap("planrun")); assert.equal(v.goods.get("Rice")!.stock, 3); assert.equal(v.orders.at(-1)!.total, 800); assert.ok(tap("planrun")); assert.equal(v.goods.get("Rice")!.stock, 3, "never twice"); assert.equal(v.cards.reminders.length, 1);
  put("dorder", "no"); assert.ok(tap("limits")); put("dcount", "1"); assert.equal(tap("plan"), false);
});

test("stricter chats: who reads and what is never written, and nothing for children crosses over", () => {
  const { v, put, tap } = make(); put("skind", "clinic"); let d = v.draw("cht_strict"); assert.ok(d.includes(EN["cw_nv_diagnosis"]!) && !d.includes(EN["cw_nv_odds"]!) && d.includes(EN["cw_ch_unknown"]!)); assert.ok(tap("strict:clinic")); assert.ok(v.draw("cht_strict").includes(EN["cw_strict_on"]!)); put("what_send", "offers"); put("post", "Ten percent off"); assert.equal(tap("post"), false); assert.equal(v.note!.text, EN["cw_why_strict"]); assert.ok(tap("strict:")); tap("post"); assert.notEqual(v.note!.text, EN["cw_why_strict"]); assert.ok(tap("strict:clinic")); put("skind", "betting"); d = v.draw("cht_strict"); assert.ok(d.includes(EN["cw_nv_odds"]!) && !d.includes(EN["cw_strict_on"]!));
});

test("another tool's message arrives once; other words under the same number are refused; the key shows once", () => {
  const { I, v, put, tap } = make(); tap("toolkey"); const key = /<code class="cw-key">([0-9a-f]{32})</.exec(v.draw("cht_tools"))![1]!; assert.equal(tap("toolsend"), false, "nobody wrote yet"); const c = I.open("chat", "Ama", "", "en", "Hours", T0 - 60).id!; I.fromCustomer(c, "Hello", T0 - 60); assert.ok(tap("toolsend")); for (let i = 0; i < 5; i++) assert.ok(tap("toolagain")); assert.equal(tap("toolother"), false); assert.equal(v.note!.text, EN["cw_why_words"]);
  assert.equal(I.customerView(c).filter((m) => !m.fromCustomer).length, 1); const d = v.draw("cht_tools"); assert.ok(d.includes("Arrived: 1. Doubles stopped: 5.") && !d.includes(key));
  put("hname", "Atlas"); assert.ok(tap("help")); assert.ok(tap("helpdoes:hp-1:write")); assert.equal(v.note!.text, "Marked: written by Atlas for Aline."); assert.equal(tap("helpdoes:hp-1:agree"), false); assert.equal(v.note!.text, EN["cw_why_only"]); assert.ok(tap("helpstop:hp-1")); assert.equal(tap("helpdoes:hp-1:write"), false);
});

test("one card for an order or a supplier's delivery; old news changes nothing; both sides read the same history", () => {
  const { v, put, tap } = make(); put("ckind", "delivery"); put("cname", "Ten bags"); put("cwho", "Lake Shop"); assert.ok(tap("card")); assert.ok(tap("cardnext:lc-1")); assert.ok(tap("cardnext:lc-1")); assert.ok(tap("cardold:lc-1")); assert.equal(v.cards.cards.get("lc-1")!.version, 3); let d = v.draw("cht_card"); assert.ok(d.includes(EN["so_o_delivered"]!) && !d.includes("cardnext:lc-1")); assert.equal(v.cards.cards.size, 1);
  put("what", "Rice"); put("price", "45"); put("ends", "2027-12-31"); assert.ok(tap("offer")); put("side", "customer"); put("price", "40"); assert.ok(tap("counter:ag-1")); put("side", "shop"); assert.ok(tap("yes:ag-1:2")); d = v.draw("cht_card"); assert.ok(d.includes("$45.00") && d.includes("$40.00") && d.includes(`${EN["of_agreed"]}:`));
});

test("my own chat: a stranger's and a marked picture stay covered, little data waits for a tap, tidying keeps bills, a place ends by itself", () => {
  const { v, put, tap, wait } = make(), shows = (): number => (v.draw("cht_own").match(/of:cw:uncover:/g) ?? []).length; assert.equal(shows(), 2); put("light", "yes"); assert.equal(shows(), 5); tap("uncover:p2"); assert.equal(shows(), 4); put("light", "no"); assert.equal(shows(), 1);
  assert.equal(tap("tidyyes"), false, "asked once more first"); tap("tidy"); assert.ok(v.draw("cht_own").includes("Files: 2. Space: 19,350 KB.")); assert.ok(tap("tidyyes")); assert.deepEqual(v.media.map((x) => x.id), ["p1", "p2", "p5"]); put("wtime", "15"); tap("share"); assert.ok(v.draw("cht_own").includes("of:cw:unshare")); wait(16); assert.ok(!v.draw("cht_own").includes("of:cw:unshare"));
});

test("an order by numbers alone, and a problem told with one of three choices; a guest's number stays hidden", () => {
  const m = make(), { I, v, put, tap } = m; stock(m, "Rice", "4.50", "5"); stock(m, "Beans", "2.00", "5"); tap("press:"); assert.ok(v.draw("cht_simple").includes("cw-c2")); tap("press:2"); assert.ok(v.draw("cht_simple").includes("Beans, $2.00. How many?")); put("phsay", "many"); assert.equal(tap("phonesay"), false); put("phsay", "3"); tap("phonesay"); put("phsay", "Lake Road"); tap("phonesay"); assert.ok(v.draw("cht_simple").includes("3 × Beans, $6.00, to Lake Road. Is that right?")); tap("press:1"); assert.ok(v.draw("cht_simple").includes("To pay: $6.00.")); assert.ok(tap("wrong:broken")); assert.ok(I.convs.some((c) => c.tags.includes("problem")));
  put("name", "Door"); tap("addlink"); tap(`guest:${v.reach.links[0]!.id}`); assert.ok(v.draw("cht_simple").includes(EN["of_hidden"]!));
});
