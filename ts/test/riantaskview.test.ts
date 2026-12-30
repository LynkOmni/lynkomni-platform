import { copyGives } from "../src/copyfield.js";
import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs"; import { fileURLToPath } from "node:url";
import { RkTask, rkCan } from "../src/riantaskview.js"; import type { RkHost, RkRecords } from "../src/riantaskview.js"; import { RianDemo } from "../src/riandemo.js";
const read = (p: string): Record<string, string> => JSON.parse(readFileSync(fileURLToPath(new URL(`../../../web/${p}/strings.en.json`, import.meta.url)), "utf8")), W = { ...read("fields"), ...read("shell"), ...read("plans"), ...read("chat"), ...read("rian") };
const t = (k: string, v: Record<string, string | number> = {}): string => { assert.ok(k in W, k); return W[k]!.replace(/\{(\w+)\}/g, (_, x: string) => { assert.ok(x in v, `${k} ${x}`); return String(v[x]); }); };
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const host = (r: RkRecords): RkHost => ({ t, icon: () => "", day: () => "2026-12-25", dayText: (d) => d, number: (x) => x, tasks: { records: () => r, money: (n, c) => `${n} ${c}`, minor: (x) => (/^\d+$/.test(x) ? Number(x) : null) } });
test("late payers: one row for each customer, a reminder that names the sum and the first due day", () => {
  const k = new RkTask(host({ invoices: [{ id: "INV-1", customer: "Kivu", due: "2026-12-20", left: 50000, currency: "RWF" }, { id: "INV-2", customer: "Kivu", due: "2026-11-30", left: 120000, currency: "RWF" }, { id: "INV-3", customer: "Joe", due: "2026-12-01", left: 5, currency: "RWF", held: "plan" }] }), "chase_late");
  assert.match(text(k.html()), /Kivu 170000 RWF Days late: 25 · INV-2, INV-1/); assert.match(text(k.html()), /not complete\): 1/); k.act("tellthem:0"); assert.match(k.html(), /170000 RWF has been due since 2026-11-30/); assert.equal(copyGives(k.html()), "Hello Kivu, a friendly reminder: 170000 RWF has been due since 2026-11-30. Thank you for paying soon.");
});
test("a price: found by name, never below the cost without saying so, and only a draft", () => {
  const k = new RkTask(host({ prices: [{ id: "a", name: "Rice", currency: "RWF", price: 28000, cost: 24000 }, { id: "b", name: "Oil", currency: "RWF", price: 9, cost: null }] }), "price_change");
  k.input("tkfind", "ri"); assert.ok(/Rice/.test(k.html()) && !/Oil/.test(k.html())); k.act("item:a"); assert.match(k.html(), /disabled/); k.input("tkprice", "20000"); assert.match(text(k.html()), /New price 20000 RWF −28\.6%/); assert.match(k.html(), /below the cost/); k.act("confirm"); assert.match(k.html(), /Nothing was sent/); k.input("tkprice", "2x"); k.act("confirm"); assert.doesNotMatch(k.html(), /Saved as a draft/);
});
test("a task without its records is asked like any question; the sample pages show every task", () => {
  (globalThis as unknown as { document: unknown }).document = { querySelector: () => null, addEventListener: () => undefined };
  assert.equal(rkCan("chase_late", host({})), false); assert.equal(rkCan("answer_complaint", host({ invoices: [] })), false);
  const d = new RianDemo({ t, icon: () => "", picture: () => "", day: "2026-12-25", number: String, dayText: (x) => x, lang: () => "en", langName: () => "English", country: () => "RW", online: () => true, redraw: () => undefined, run: () => undefined, ready: () => [], currency: () => "USD" });
  for (const [k, want] of [["chase_late", /Hillside \$170\.00 Days late: 26/], ["tomorrow_stock", /B-2 To order: 0\.5 Needed tomorrow: 7\.5\. There: 7\./], ["week_summary", /Sales \$590\.00 The week before: \$400\.00 · \+47\.5%/], ["tomorrow_bookings", /09:00 – 10:10 Amina Uwase Same person, same time · Not confirmed yet/], ["rent_due", /Hillside \$90\.00 Days left: 6/]] as const) { d.view.act(`rn:task:${k}`); assert.match(text(d.html()), want, k); }
  d.view.act("rn:task:price_change"); d.view.act("rn:tk:item:a"); d.view.input("rn:tkprice", "٢٩٫٥"); assert.match(text(d.html()), /\$29\.50 \+5\.4%/); d.view.act("rn:tk:close"); assert.match(d.html(), /Quick starts/); d.view.act("rn:task:new_booking"); assert.match(d.html(), /Still missing|rn-grid/);
});
test("the tasks read the business's own invoices, stock and prices once it has any", async () => {
  const { OfficeView } = await import("../src/officeview.js"), { NAV } = await import("../src/navigation.generated.js");
  const v = new OfficeView({ t: (k: string) => k, money: String, icon: () => "", chip: (x: string) => x, nav: NAV, role: "owner", user: "u-owner", today: "2026-12-25", taxBp: () => 0 } as never), read = (): RkRecords => (v as unknown as { chatRecords: () => RkRecords }).chatRecords();
  assert.deepEqual(read(), {});
  const post = (date: string, lines: [string, number, number][], kind = "manual"): void => void v.acc.books.entries.push({ id: `${date}${lines[0]![1]}`, no: 1, date, kind, ref: "", lines, by: "u-owner", approvedBy: null, reverses: null, reversedBy: null, party: "", due: "" });
  post("2026-12-24", [["1000", 118000, 0], ["4000", 0, 100000], ["2100", 0, 18000]]); post("2026-12-23", [["4050", 10000, 0], ["1000", 0, 10000]]); post("2026-12-22", [["6000", 30000, 0], ["1000", 0, 30000]]); post("2026-12-15", [["1000", 60000, 0], ["4000", 0, 60000]]); post("2026-12-20", [["1000", 5000, 0], ["4510", 0, 5000]]); post("2026-12-24", [["4000", 7, 0], ["3050", 0, 7]], "adj_year_end");
  const w = new RkTask(host(read()), "week_summary"); assert.match(text(w.html()), /Sales 90000 (\w+) The week before: 60000 \1 · \+50% · Best day: 2026-12-24 Costs 30000 .* What is left 60000/);   // 100,000 less 10,000 given back; tax and interest are not sales
  const S = v.sales.stock; assert.ok(S.addItem("RICE", "Rice").ok); if (!S.warehouses.length) assert.ok(S.addWarehouse("W1", "Shop").ok); const wh = S.warehouses[0]!.code;
  assert.ok(S.receive({ sku: "RICE", wh, qty: 40000, unitCost: 24000, ref: "r", day: "2026-12-01" }).ok);
  for (const [day, qty] of [["2026-12-05", 9000], ["2026-12-12", 12000], ["2026-12-19", 10000]] as const) assert.ok(S.sell({ sku: "RICE", wh, qty, ref: day, day }).ok);
  v.sales.sales.prices.push({ sku: "RICE", price: 28000, taxCode: "", goods: true, wh });
  const r = read(); assert.deepEqual(r.items, [{ id: "RICE", name: "Rice", on_hand: 9000 }]); assert.equal(r.prices![0]!.cost, 24000);
  const k = new RkTask({ ...host(r), number: (x) => x }, "tomorrow_stock"); assert.match(text(k.html()), /Rice To order: 1\.334 Needed tomorrow: 10\.334\. There: 9\./);
});
test("tomorrow's bookings come from LynkBooking once there are any, without a name", async () => {
  const { OfficeView } = await import("../src/officeview.js"), { NAV } = await import("../src/navigation.generated.js");
  const v = new OfficeView({ t: (k: string) => k, money: String, icon: () => "", chip: (x: string) => x, nav: NAV, role: "owner", user: "u-owner", today: "2026-12-25", taxBp: () => 0 } as never), read = (): RkRecords => (v as unknown as { chatRecords: () => RkRecords }).chatRecords();
  assert.equal(read().bookings, undefined); (v.bo as unknown as { loadSample: () => void }).loadSample();
  const B = (v.bo as unknown as { B: import("../src/booklive.js").LiveBooking }).B, got = read().bookings!, day = got.map((b) => b.day);
  const one = read().booked!(day[0]!, day[0]!), byTime = (x: typeof got): string[] => x.filter((b) => b.day === day[0]).map((b) => `${b.start} ${b.id} ${b.with}`).sort(); assert.ok(one.length > 0); assert.deepEqual(byTime([...one]), byTime(got)); assert.ok(one.every((b, k) => !k || one[k - 1]!.start <= b.start));   // "What bookings do we have on that day?" reads the same rows, in order
  assert.deepEqual(got.map((b) => [b.start, b.end, b.state, b.clash]), [[600, 660, "confirmed", false]]);   // ten to eleven; stays that began before and holds are left out
  assert.ok(day.every((d) => d === "2026-12-26")); assert.ok(got.every((b) => b.start < b.end && b.with && !B.bookings.some((x) => x.customer && b.with.includes(x.customer))));
});
test("two documents on screen: every difference in words, figures apart, never without both texts", async () => {
  const { RvCompare } = await import("../src/riancompareview.js"), v = new RvCompare({ t, icon: () => "", number: (x) => x, pickFile: (got) => got("b.txt", { ok: true, text: "Rent is 165 USD. Water is paid. New <b>line</b>.", pages: 1, left_out: 0 }), change: () => undefined, lang: "en", langName: "English", pick: () => ({ why: "busy" }) });
  v.act("go"); assert.match(v.html(), /role="status"/); v.input("cmpa", "Rent is 150 USD. Water is paid. Pets are fine."); v.act("fileb"); v.act("go");
  assert.match(v.html(), /Rent is <del>150<\/del> <ins>165<\/ins> USD\./); assert.match(text(v.html()), /Differences: 3 With a number: 1/); assert.match(v.html(), /<ins>New &lt;b&gt;line/); v.act("only"); assert.ok(!/Pets/.test(v.html())); v.input("cmpb", v.a); v.act("go"); assert.match(v.html(), /same words/);
});
test("the differences in plain words: only where the language is open, with the exact change above, and counted once", async () => {
  const { RvCompare } = await import("../src/riancompareview.js"), { RIAN_EXPLAIN } = await import("../src/rianexplain.generated.js"), open = RIAN_EXPLAIN.open as unknown as string[], was = [...open]; let counted: boolean[] = [];
  const reply = JSON.stringify({ changes: [{ n: 1, was: "It was <i>150</i> USD.", now: "It is 165 USD." }] }), v = new RvCompare({ t, icon: () => "", number: (x) => x, pickFile: () => undefined, change: () => undefined, lang: "en", langName: "English", pick: () => ({ model: async () => reply, done: (ok) => { counted.push(ok); } }) });
  open.length = 0; v.input("cmpa", "Rent is 150 USD. Water is paid."); v.input("cmpb", "Rent is 165 USD. Water is paid."); v.act("go"); assert.ok(!/plain words/.test(v.html())); v.act("explain"); assert.deepEqual(counted, []);
  open.push("en"); assert.ok(/Explain in plain words/.test(v.html())); v.act("explain"); await new Promise((r) => setTimeout(r, 5)); assert.match(v.html(), /<ins>165<\/ins>[\s\S]*Before: It was &lt;i&gt;150[\s\S]*Now: It is 165 USD\.[\s\S]*written by the AI/); assert.deepEqual(counted, [true]);
  v.act("again"); assert.ok(!/Before:/.test(v.html())); open.length = 0; open.push(...was);
});
test("any answer: read aloud with the device's voice, one sentence to a line, and simpler words beside the first answer", async () => {
  (globalThis as unknown as { document: unknown; requestAnimationFrame: unknown }).document = { querySelector: () => null, addEventListener: () => undefined };
  const { RianView } = await import("../src/rianview.js"), d = new RianDemo({ t, icon: () => "", picture: () => "", day: "2026-12-25", number: String, dayText: (x) => x, lang: () => "en", langName: () => "English", country: () => "RW", online: () => true, redraw: () => undefined, run: () => undefined, ready: () => [{ id: "p", q: "What is LynkPOS?", a: "It is the till. It works offline.", source: "names" }] }), said: string[] = [];
  let done = (): void => undefined; const v = new RianView({ ...d.view.h, voice: { speak: (x: string, l: string, end: () => void) => { said.push(`${l}: ${x}`); done = end; return l === "en"; }, stop: () => undefined } });
  await v.send("What is LynkPOS?"); assert.ok(!/Read this aloud/.test(v.html())); v.act("rn:ask:read"); v.act("rn:read:1.0"); assert.match(said[0]!, /^en: It is the till/); assert.match(v.html(), /Stop reading/); done(); assert.match(v.html(), /Read this aloud/);
  v.act("rn:easy"); assert.match(v.html(), /<li>It is the till\.<\/li><li>It works offline\.<\/li>/); v.act("rn:easy");
  v.act("rn:simpler"); await new Promise((r) => setTimeout(r, 1500)); assert.equal(v.chat.turns.length, 4); assert.match(v.html(), /It is the till[\s\S]*simpler words/); assert.equal(v.chat.turns[3]!.who, "assistant");
});
test("a question saved as a quick start: by name, shared only when ticked, within the plan, removed by its owner", async () => {
  const { RianView } = await import("../src/rianview.js"), d = new RianDemo({ t, icon: () => "", picture: () => "", day: "2026-12-25", number: String, dayText: (x) => x, lang: () => "en", langName: () => "English", country: () => "RW", online: () => true, redraw: () => undefined, run: () => undefined, ready: () => [{ id: "p", q: "How do I close the till?", a: "Count and close.", source: "help" }] }), saved: never[] = [];
  const make = (id: string, role: string, plan = "free"): InstanceType<typeof RianView> => new RianView({ ...d.view.h, saved, plan: plan as "free", me: { id, adult: true, role, branch: "main", today: 0 } } as never), a = make("ama", "manager");
  await a.send("How do I close the till?"); a.act("rn:save:0"); assert.match(a.html(), /Save as a quick start/); a.input("rn:typed", "Closing time"); a.act("rn:saveit"); a.act("rn:save:0"); a.input("rn:typed", "closing TIME"); a.act("rn:saveit"); assert.match(a.html(), /already have one/); a.input("rn:typed", "For all"); a.act("rn:share"); a.act("rn:saveit"); a.act("rn:new");
  assert.match(a.html(), /Closing time[\s\S]*For all/); const b = make("joe", "cashier"); assert.ok(!/Closing time/.test(b.html()) && /For all/.test(b.html()) && !/rn:unsave/.test(b.html())); b.act("rn:unsave:1"); b.act("rn:mine:0"); assert.equal(b.chat.turns.length, 0); assert.equal(saved.length, 2);
  b.act("rn:mine:1"); await new Promise((r) => setTimeout(r, 5)); assert.match(b.html(), /Count and close/); a.act("rn:unsave:0"); assert.equal(saved.length, 1);
});
test("a photo: doubtful figures are typed by the person before anything is used; what stays empty is not used", async () => {
  const { RianView } = await import("../src/rianview.js"), d = new RianDemo({ t, icon: () => "", picture: () => "", day: "2026-12-25", number: String, dayText: (x) => x, lang: () => "en", langName: () => "English", country: () => "RW", online: () => true, redraw: () => undefined, run: () => undefined, ready: () => [] });
  const photo = [[{ text: "Rice", why: "both" }, { text: "62,900", why: "check" }], [{ text: "Tax", why: "word" }, { text: "79,749", why: "check" }]] as never;
  const v = new RianView({ ...d.view.h, pickFile: (got: (n: string, f: unknown) => void) => got("bill.jpg", { ok: true, text: "", pages: 1, left_out: 0, photo }) } as never);
  v.act("rn:go:crux"); v.crux.docs = ""; v.act("rn:cruxfile"); assert.equal(v.crux.docs, ""); assert.match(v.html(), /Check these figures[\s\S]*<mark>62,900<\/mark>[\s\S]*Tax <mark>79,749/);
  v.input("rn:ph:0.1", "62,000"); v.act("rn:photouse"); assert.equal(v.crux.docs, "bill.jpg\nRice 62,000\nTax [?]");
  v.act("rn:cruxfile"); v.act("rn:photono"); assert.equal(v.crux.docs, "bill.jpg\nRice 62,000\nTax [?]"); assert.ok(!/62,900/.test(v.html()));
});
test("a typed question that is a quick start opens it, in every language, and only for who may see it", async () => {
  const { readdirSync, readFileSync } = (await import("node:fs")) as unknown as { readdirSync(path: string): string[]; readFileSync(path: string, enc: string): string }, root = decodeURIComponent(new URL("../../../web/rian/", import.meta.url).pathname), langs = readdirSync(root + "i18n").filter((f: string) => f.endsWith(".json")); let n = 0;
  for (const f of ["", ...langs]) {
    const d = JSON.parse(readFileSync(f ? `${root}i18n/${f}` : `${root}strings.en.json`, "utf8")), w = d.texts ?? d, say = (k: string, v: Record<string, string | number> = {}): string => String(w[k] ?? k).replace(/\{(\w+)\}/g, (m: string, x: string) => String(v[x] ?? m));
    const page = (role: string): RianDemo => new RianDemo({ t: say, icon: () => "", picture: () => "", day: "2026-12-25", number: String, dayText: (x) => x, lang: () => "en", langName: () => "", country: () => "RW", online: () => true, redraw: () => undefined, run: () => undefined, ready: () => [], currency: () => "USD", role: () => role });
    for (const q of [say("rn_hint"), say("rn_task_chase_late"), ...say("rn_tq_chase_late").split(", ").map((x) => x + "?")]) { const p = page("owner"); void p.view.send(q); assert.match(p.html(), /\$170\.00/, `${f} ${q}`); n++; }
    for (const k of ["tomorrow_stock", "week_summary"]) for (const q of say(`rn_tq_${k}`).split(", ")) { const p = page("owner"); void p.view.send(q); assert.match(p.html(), k === "week_summary" ? /\$590\.00/ : /B-2/, `${f} ${q}`); n++; }
    const c = page("cashier"); void c.view.send(say("rn_hint")); assert.doesNotMatch(c.html(), /\$170\.00/, f);
  }
  assert.ok(n >= 104);
});
