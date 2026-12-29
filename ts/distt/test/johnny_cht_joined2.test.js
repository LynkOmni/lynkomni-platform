/** Johnny's CHAT tasks joined with LynkOmni's real services, second part (rule 3 of claude/lynkomni-support-chat-leader-tasks.md):
 *  CHT-20, CHT-22 and CHT-43 on LynkStock, CHT-38 on LynkDev, CHT-49 on LynkStock and LynkInv, CHT-21 and CHT-29 on LynkStock, LynkInv and LynkCRM's cases, CHT-28, CHT-30, CHT-41, CHT-42 and
 *  CHT-47 on LynkInv, CHT-33 on LynkStock's suppliers, CHT-35 on LynkCRM's articles, CHT-36 on LynkHR, CHT-37 on LynkCRM and LynkInv.
 *  Every expected figure is worked out by hand beside it (TST-001). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveStock } from "../src/stocklive.js";
import { LiveInvoices } from "../src/invlive.js";
import { LiveCRM } from "../src/crmlive.js";
import { LiveInbox } from "../src/inboxlive.js";
import { LiveService } from "../src/servicelive.js";
import { LiveSuppliers } from "../src/suplive.js";
import { LiveWorkforce } from "../src/workforcelive.js";
import { LiveDev } from "../src/devlive.js";
import { ChatUse } from "../src/chatlook.js";
import { LiveReach, OfflineDesk } from "../src/chatreach.js";
import { SharedBaskets } from "../src/chatdeal.js";
import { Devices, MyData, closeBusiness, scam } from "../src/chattrust.js";
import { Branches, SideThreads, practise } from "../src/chatteam.js";
import { LiveShared } from "../src/chatgroup.js";
import { caArticles } from "../src/chatassist.js";
import { ALWAYS } from "../src/bizcal.js";
import { checkMeaning } from "../src/chatexact.js";
import { CHAT_WORLD } from "../src/chatworld.generated.js";
import { cdArticles, cdBillSays, cdBranch, cdCare, cdClosing, cdCrmPlace, cdInvPlace, cdPaid, cdPhone, cdPromises, cdSale, cdShared, cdStock, cdSuppliers, cdTool, cdWorksHere } from "../src/chatdoors.js";
const DAY = "2026-12-14", D = Date.parse(`${DAY}T09:00:00Z`) / 60_000, PEOPLE = [{ id: "johnny", role: "manager" }, { id: "owner", role: "owner" }], pad = (n, l = 3) => String(n).padStart(l, "0");
const shelf = (goods, wh = "SHOP", st = new LiveStock()) => { st.people = PEOPLE; assert.ok(st.addWarehouse(wh, wh).ok); for (const [sku, n] of Object.entries(goods)) {
    st.addItem(sku, sku);
    assert.ok(st.receive({ sku, wh, qty: n * 1000, unitCost: 50, ref: `G-${wh}-${sku}`, day: DAY }).ok);
} return st; };
const inv = (base = "USD") => { const L = new LiveInvoices(PEOPLE, () => DAY); L.base = base; return L; };
const pay = (L, c, cur, amount, yes = true) => { assert.ok(L.confirmReceipt(L.receive({ customer: c, currency: cur, amount, way: "card", ref: "sample" }, "johnny").id, yes, "johnny").ok); };
const bill = (L, c, cur, amount) => { const r = L.issue(L.draft({ customer: c, currency: cur, lines: [{ text: "Goods (sample)", qty: 1000, unit: amount, tax_bp: 0 }] }, "johnny").id, "johnny"); assert.ok(r.ok && r.id !== "awaiting_approval", r.why); return r.id; };
test("CHT-20 joined: 5,000 festival guests, ten stands, and each answer comes from that stand's own LynkStock shelf", () => {
    const I = new LiveInbox(), R = new LiveReach(I, "festival", "pro"), st = new LiveStock(), door = Array.from({ length: 10 }, (_, s) => { shelf({ shirt: 100 + s }, `ST${s}`, st); return cdStock(st, `ST${s}`, () => 1_500, () => DAY); });
    const links = door.map((_, s) => { I.addAgent({ id: `p${s}`, name: `p${s}`, groups: [`stand${s}`], capacity: { chat: 600 } }); I.setStatus(`p${s}`, "online", D); return R.addLink({ place: "stand", name: `Stand ${s}`, group: `stand${s}` }).id; });
    for (let i = 0; i < 5_000; i++) {
        const g = R.scan(links[i % 10], `phone-${i}`, "en", D + Math.floor(i / 500));
        for (let k = 0; k < (i % 3 ? 1 : 2); k++)
            assert.ok(R.guestWrite(g.guest, `One shirt from stand ${i % 10}? (sample ${i})`, D + Math.floor(i / 500), "1").ok);
    }
    I.route(D + 10);
    let sold = 0, none = 0;
    for (const c of I.convs) {
        assert.ok(I.accept(c.id, c.offered.to, D + 10).ok);
        const s = Number(c.assignee.slice(1)), got = door[s].take(c.id, [{ sku: "shirt", quantity: 1 }]);
        if (got)
            sold++;
        else
            none++;
        assert.ok(I.write(c.id, c.assignee, "public", `Stand ${s}: ${got ? "yes, it is kept for you" : "sold out"}`, D + 11, true).ok);
    }
    // 500 ask at each stand; the stands hold 100 to 109 shirts: 100 + ... + 109 = 1,045 sold, 3,955 are told the truth
    assert.deepEqual([I.convs.length, sold, none], [5_000, 1_045, 3_955]);
    assert.ok(door.every((d) => d.free("shirt") === 0));
    assert.equal(st.flags.length, 0);
    for (const c of I.convs) {
        const m = I.customerView(c.id);
        assert.equal(m.length, 2, "one question, one answer");
        assert.equal(/stand (\d)/.exec(m[0].text)[1], /Stand (\d)/.exec(m[1].text)[1]);
    }
});
test("CHT-21 joined: 800 phone orders leave LynkStock and are billed by LynkInv at the price that was read aloud", () => {
    const I = new LiveInbox(), price = { maize: 1_250, beans: 980, rice: 2_100 }, R = new LiveReach(I, "cooperative", "pro", () => Object.entries(price).map(([id, p]) => ({ id, name: id, price: p, currency: "RWF", per: "kg" }))), L = inv("RWF"), S = cdStock(shelf({ maize: 800, beans: 800, rice: 790 }), "SHOP", (s) => price[s] ?? null, () => DAY), who = new Map(), J = cdPhone(R, S, L, (p) => who.get(p), "johnny");
    let n = 0, short = 0;
    const heard = new Map();
    for (let i = 0; i < 800; i++) {
        const ph = `vault:${i}`, key = (way, said) => R.phone(ph, way, said, D + i, `${++n}`);
        who.set(ph, L.addCustomer({ name: `Member ${i}`, currency: "RWF" }).id);
        key("voice", "");
        key("voice", String((i % 3) + 1));
        if (i % 4 === 0)
            key("voice", "");
        key("text", String((i % 5) + 1));
        if (i === 400)
            price["maize"] = 1_400;
        const c = key("text", `village ${i % 7}`), o = key("text", "1").order;
        heard.set(o, c.vars["total"]);
        const b = J.bill(o);
        if (b.ok)
            assert.equal(J.bill(o).id, b.id);
        else {
            assert.equal(b.why, "short");
            short++;
        }
    }
    // Maize: 402 kg at 1,250 and 398 kg at 1,400 (worked out in CHT-21 alone): 1,059,700, and the 800 kg on the shelf are gone.
    // Beans go to i = 1, 4, ... 799 in turns of 2, 5, 3, 1, 4 (15 kg by 5 people): 53 turns = 795, then 2 = 797, and the last order of 5 is more than the 3 kg left: one is short.
    // Rice goes to i = 2, 5, ... 797 in turns of 3, 1, 4, 2, 5: 52 turns = 780, then 3 + 1 + 4 + 2 = 790 empties the shelf; the last two orders, 5 and 3, are short.
    const kg = (item) => 800 * 1 - S.free(item);
    assert.equal(kg("maize"), 800);
    assert.equal(R.orders.length, 800);
    assert.equal(L.invoices.length, 800 - short);
    assert.equal(S.free("maize"), 0);
    assert.ok(L.invoices.every((i) => i.total === heard.get(i.ref) && i.no));
    const sum = (item) => L.invoices.filter((i) => i.lines[0].text === item).reduce((s, i) => s + i.total, 0);
    assert.equal(sum("maize"), 1_059_700);
    assert.equal(sum("beans"), (800 - S.free("beans")) * 980);
    assert.equal(sum("rice"), (790 - S.free("rice")) * 2_100);
    assert.equal(sum("beans"), 797 * 980);
    assert.equal(sum("rice"), 790 * 2_100);
    assert.deepEqual([short, S.free("beans"), S.free("rice")], [3, 3, 0]);
});
test("CHT-29 joined: cash without reading, LynkInv books the price and not the note, and one LynkCRM case reaches the right person", () => {
    const I = new LiveInbox(), R = new LiveReach(I, "market", "free", () => [{ id: "rice", name: "Rice", price: 1_200, currency: "RWF", per: "kg" }, { id: "oil", name: "Oil", price: 2_350, currency: "RWF", per: "l" }]), L = inv("RWF"), S = cdStock(shelf({ rice: 50, oil: 10 }), "SHOP", () => 1, () => DAY), c = L.addCustomer({ name: "Caller", currency: "RWF" }).id, J = cdPhone(R, S, L, () => c, "johnny");
    let k = 0;
    const press = (s) => R.phone("vault:9", "voice", s, D, `k${++k}`);
    press("");
    press("2");
    press("3");
    press("home");
    const o = press("1").order;
    assert.equal(J.cash(o, 10_000).why, "order", "no bill yet");
    assert.ok(J.bill(o).ok);
    // 3 x 2,350 = 7,050; 10,000 given: 2,950 back
    assert.equal(J.cash(o, 7_000).why, "not_enough");
    assert.deepEqual(J.cash(o, 10_000), { ok: true, change: 2_950 });
    assert.equal(J.cash(o, 10_000).why, "paid");
    assert.deepEqual([L.owed(c, "RWF"), L.receipts.length, L.receipts[0].amount, L.creditOf(c, "RWF"), S.free("oil")], [0, 1, 7_050, 0, 7]);
    const desk = new LiveService(I);
    for (const [id, skills] of [["money", ["refund"]], ["swap", ["wrong_item"]], ["fix", ["broken"]]]) {
        desk.addAgent({ id, name: id, role: "agent", skills: [...skills], langs: ["en"], entitlements: ["standard"], online: true, calendar: desk.calendars[0].id, team: "care" });
        I.addAgent({ id, name: id, groups: ["care"] });
        I.setStatus(id, "online", D);
    }
    const care = cdCare(R, desk), r = care("vault:9", o, "wrong_item", D + 60, "w1");
    assert.ok(r.ok, r.why);
    assert.equal(care("vault:9", o, "wrong_item", D + 61, "w2").id, r.id);
    assert.equal(desk.cases.length, 1);
    assert.equal(desk.case(r.id).agent, "swap");
    assert.equal(desk.case(r.id).priority, "high");
    assert.equal(care("vault:8", o, "wrong_item", D, "x").why, "order");
});
test("CHT-28 joined: 1,200 messages in four languages say exactly what LynkInv's bill says, or are stopped", () => {
    const L = inv(), langs = ["fr", "pt", "ar", "am"], c = L.addCustomer({ name: "Clinic", currency: "USD" }).id, nos = Array.from({ length: 300 }, (_, i) => bill(L, c, "USD", 125_050 + i * 1_013));
    let same = 0, stopped = 0;
    const day = (d, l) => new Intl.DateTimeFormat(l === "am" ? "am-u-ca-ethiopic-nu-latn" : l === "ar" ? "ar-u-ca-gregory-nu-arab" : l, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(Date.parse(`${d}T00:00:00Z`)), money = (m, l) => new Intl.NumberFormat(l === "ar" ? "ar-u-nu-arab" : l, { minimumFractionDigits: 2 }).format(Number(`${m}e-2`)), say = { fr: "Facture", pt: "Fatura", ar: "فاتورة", am: "ደረሰኝ" };
    for (let i = 0; i < 1_200; i++) {
        const x = L.invoices[i % 300], l = langs[Math.floor(i / 300)], bad = i % 4 === 3, amount = bad && i % 8 === 3 ? x.total + 1 : x.total, due = bad && i % 8 === 7 ? "2027-03-05" : x.due, r = cdBillSays(L, nos[i % 300], `${say[l]} ${x.no}: ${money(amount, l)}, ${day(due, l)}`, l, checkMeaning);
        if (r.ok) {
            assert.ok(!bad);
            same++;
        }
        else {
            assert.ok(bad, `${l}: ${money(amount, l)}, ${day(due, l)} ${JSON.stringify(r)}`);
            stopped++;
        }
    }
    // every fourth is wrong: 300 of 1,200, half by one cent and half by another day; another bill's number is stopped too
    assert.deepEqual([same, stopped], [900, 300]);
    assert.ok(!cdBillSays(L, nos[0], `Facture ${nos[1]}: ${money(125_050, "fr")}, ${day(L.invoices[0].due, "fr")}`, "fr", checkMeaning).ok);
    assert.equal(cdBillSays(L, "INV-1", "x", "fr", checkMeaning), null);
});
test("CHT-30 joined: LynkInv, not the words, says whether a payment is real: 1,000 scams among 100,000 honest messages", () => {
    const L = inv(), W = CHAT_WORLD.trust.scam.words, langs = Object.keys(W), shops = ["Kivu Fresh Market"], honest = Array.from({ length: 100 }, (_, i) => { const c = L.addCustomer({ name: `Buyer ${i}`, currency: "USD" }).id; bill(L, c, "USD", 5_000 + i); pay(L, c, "USD", 5_000 + i); return c; });
    const cheats = Array.from({ length: 20 }, (_, i) => { const c = L.addCustomer({ name: `Cheat ${i}`, currency: "USD" }).id; bill(L, c, "USD", 9_000); if (i % 2)
        pay(L, c, "USD", 9_000, false);
    else
        L.receive({ customer: c, currency: "USD", amount: 9_000, way: "card", ref: "sent, never confirmed" }, "johnny"); return c; }), fresh = L.addCustomer({ name: "New", currency: "USD" }).id;
    assert.deepEqual([cdPaid(L, honest[0], "USD"), cdPaid(L, cheats[0], "USD"), cdPaid(L, cheats[1], "USD"), cdPaid(L, fresh, "USD")], [true, false, false, null]);
    let caught = 0, wrong = 0;
    for (let i = 0; i < 1_000; i++) {
        const l = langs[i % 12], pick = (k) => W[l][k][Math.floor(i / 12) % W[l][k].length], kind = i % 10, c = cheats[i % 20], m = i >= 992 ? { text: "p a y  o u t s i d e please", from: "business" } : kind < 6 ? { text: `Hello, ${pick("paid")}. ${i}`, from: "customer" } : kind < 8 ? { text: `${i}: ${pick("out")}`, from: "business" } : { text: `${pick("secret")} ${i}`, from: "business" };
        if (scam({ ...m, lang: l, senderDays: 100 }, { confirmed: cdPaid(L, c, "USD"), shops }).warn)
            caught++;
    }
    // honest: every one of 100,000 comes from a buyer whose payment LynkInv confirmed, and every fourth says so in words
    const facts = honest.map((c) => cdPaid(L, c, "USD"));
    for (let i = 0; i < 100_000; i++) {
        const l = langs[i % 12];
        if (scam({ text: i % 4 ? `Question ${i} (sample)` : W[l].paid[i % W[l].paid.length], lang: l, from: "customer", senderDays: 100 }, { confirmed: facts[i % 100], shops }).warn)
            wrong++;
    }
    assert.deepEqual([caught, wrong], [992, 0]);
    pay(L, cheats[0], "USD", 9_000);
    assert.equal(cdPaid(L, cheats[0], "USD"), true, "the moment the provider confirms, the warning ends");
});
test("CHT-33 joined: only suppliers LynkStock approved get a side thread, and no word, price or bank detail crosses", () => {
    const sup = new LiveSuppliers(PEOPLE, null, () => DAY), I = new LiveInbox(), S = new SideThreads("max"), J = cdSuppliers(sup, S);
    for (let s = 0; s < 42; s++)
        assert.ok(sup.add({ name: `Parts ${pad(s, 2)}`, legal_name: `Parts ${pad(s, 2)} Legal`, tax_id: `TAX${pad(s, 5)}`, country: "DE", currency: "EUR", terms: 30, bank: null }, "johnny").ok);
    for (let s = 0; s < 40; s++)
        assert.ok(sup.approve(sup.suppliers[s].id, "owner").ok);
    const threads = Array.from({ length: 700 }, (_, i) => { const conv = I.open("chat", `customer${i % 350}`, "cars", "en", "", D).id, name = `Parts ${pad(i % 40, 2)}`, r = J.open(conv, name); assert.ok(r.ok, r.why); assert.ok(S.write(r.id, "staff", "ana", `asked${pad(i)}`, D, `plan${pad(i)}.pdf`).ok); assert.ok(J.reply(r.id, name, name, `offer${pad(i)}`, D + 1).ok); return { id: r.id, conv, name }; });
    assert.equal(J.open(threads[0].conv, "Parts 40").why, "not_approved");
    assert.equal(J.open(threads[0].conv, "Unknown").why, "not_approved");
    assert.equal(J.reply(threads[0].id, "Parts 01", "x", "hello", D).why, "missing");
    for (const t of threads)
        assert.ok(!/asked|offer|plan|Parts/.test(JSON.stringify([I.customerView(t.conv), I.staffView(t.conv)])));
    for (let s = 0; s < 40; s++) {
        const mine = J.view(`Parts ${pad(s, 2)}`), text = JSON.stringify(mine);
        assert.equal(mine.length, s < 20 ? 18 : 17);
        assert.ok(!/customer|TAX|Legal/.test(text));
        assert.deepEqual([...new Set(text.match(/Parts \d\d/g))], [`Parts ${pad(s, 2)}`]);
        for (const m of text.match(/(?:asked|offer|plan)(\d{3})/g))
            assert.equal(Number(m.slice(-3)) % 40, s);
    } // 700 = 40 x 17 + 20
    assert.ok(sup.block(sup.find("Parts 07").id, true, "late goods", "owner").ok);
    assert.equal(J.reply(threads[7].id, "Parts 07", "x", "hello", D).why, "not_approved");
    assert.deepEqual(J.view("Parts 07"), []);
    assert.equal(S.forStaff(threads[7].conv).length, 1, "the team keeps its side");
});
test("CHT-35 joined: 300 LynkCRM articles change; practice finds the one wrong in French before anything goes live", () => {
    const I = new LiveInbox(), desk = new LiveService(I), agent = (id, role) => desk.addAgent({ id, name: id, role, skills: [], langs: ["en"], entitlements: ["standard"], online: true, calendar: desk.calendars[0].id, team: "t" });
    agent("ed", "knowledge_editor");
    agent("two", "knowledge_editor");
    const base = caArticles(desk, "en");
    const en = (i, d) => `Item ${i}: yes, for ${d} days.`, fr = (i, d) => `Article ${i} : oui, pendant ${d} jours.`, ids = Array.from({ length: 300 }, (_, i) => { const id = desk.draftArticle("ed", `Cover ${pad(i)}`, "public", en(i, i + 1), D).id; desk.submit(id, "ed"); assert.ok(desk.approve(id, "two", D).ok); assert.ok(desk.translate(id, "fr", fr(i, i + 1), "ed").ok); return id; });
    const cards = ids.map((a, i) => ({ id: `c${pad(i)}`, title: `t${i}`, by: "ana", article: { id: a, n: 1 }, texts: { en: { ask: [`cover for item${pad(i)}`], answer: en(i, i + 1) }, fr: { ask: [`garantie pour article${pad(i)}`], answer: fr(i, i + 1) } } })), w = (x) => ({ person: x.slice(0, 1), topics: x.slice(1), thanks: [], hello: "h", which: "w", handover: "o", by: "ana" }), now = { cards, tests: [], words: { en: w(["speak to a person", "refund"]), fr: w(["parler à une personne", "remboursement"]) } };
    // every cover grows by 30 days; article 173 is translated with 31, and article 9 is not translated yet
    for (const [i, id] of ids.entries()) {
        assert.ok(desk.revise(id, "ed", en(i, i + 31), D + 1).ok);
        desk.submit(id, "ed");
        assert.equal(desk.approve(id, "ed", D + 1).ok, false, "nobody approves their own");
        assert.ok(desk.approve(id, "two", D + 1).ok);
        if (i !== 9)
            desk.translate(id, "fr", fr(i, i === 173 ? i + 32 : i + 31), "ed");
    }
    const next = cdArticles(base, cards);
    assert.deepEqual(next.behind, [{ card: "c009", lang: "fr" }]);
    assert.equal(next.cards.length, 300);
    assert.equal(next.cards[0].article.n, 2);
    const ask = (without) => Array.from({ length: 10_000 }, (_, n) => { const i = n % 300, f = Math.floor(n / 300) % 2 === 1 && i !== without; return n >= 9_600 ? { lang: "en", text: "I want to speak to a person", expect: "person" } : { lang: f ? "fr" : "en", text: f ? `Avez-vous la garantie pour article${pad(i)} ?` : `Is there cover for item${pad(i)}?`, expect: `c${pad(i)}`, says: f ? fr(i, i + 31) : en(i, i + 31) }; });
    // 9,600 questions are 32 for each answer, 16 of them in French
    const r = practise(now, next.cards, ask(9), base).result;
    assert.deepEqual([r.asked, r.go.length], [10_000, 299]);
    assert.deepEqual(r.stopped.map((s) => [s.card, s.lang, s.wrong]), [["c173", "fr", 16]]);
    assert.equal(now.cards[173].texts["fr"].answer, fr(173, 174), "what is live did not change");
    desk.translate(ids[173], "fr", fr(173, 204), "ed");
    desk.translate(ids[9], "fr", fr(9, 40), "ed");
    const fixed = cdArticles(base, cards);
    assert.deepEqual(fixed.behind, []);
    assert.equal(practise(now, fixed.cards, ask(9), base).why, "untested", "the new translation needs its own questions");
    assert.equal(practise(now, fixed.cards, ask(-1), base).result.go.length, 300);
});
test("CHT-36 joined: 200 branches with LynkHR's own people: who is at work decides, and a former colleague is no longer from the shop", () => {
    const W = new LiveWorkforce(() => DAY);
    W.users.push({ id: "hr", role: "owner" }, { id: "hr2", role: "hr" });
    assert.ok(W.addUnit({ id: "chain", name: "Chain", kind: "company", parent: null }, "hr").ok);
    const staff = [];
    for (let b = 0; b < 200; b++) {
        const u = `b${pad(b)}`;
        assert.ok(W.addUnit({ id: u, name: u, kind: "team", parent: "chain" }, "hr").ok);
        for (let k = 0; k < 3; k++) {
            assert.ok(W.addPosition({ id: `${u}-${k}`, title: "Pharmacist", unit: u, reportsTo: null, budget: 100_000, currency: "EUR" }, "hr").ok);
            const r = W.hire({ ref: `${u}${k}`, name: `Person ${b}-${k}`, kind: "permanent", day: "2026-01-05", position: `${u}-${k}`, country: "DE", reason: "moving in" }, "hr");
            assert.ok(r.ok, r.why);
            staff.push(r.id);
        }
    }
    // branches 0 to 5 lose everyone on 1 December (18 people), branches 6 to 15 lose one (10 people)
    for (let i = 0; i < 48; i++)
        if (i < 18 || i % 3 === 0) {
            const r = W.change({ person: staff[i], kind: "end", day: "2026-12-01", reason: "left" }, "hr");
            assert.ok(r.ok, r.why);
            const c = W.history(staff[i]).at(-1);
            if (c.state === "waiting")
                assert.ok(W.decideChange(c.id, true, "hr2").ok);
        }
    const B = new Branches(), langs = Array.from({ length: 14 }, (_, i) => `l${i}`);
    for (let b = 0; b < 200; b++)
        B.add(cdBranch(W, `b${pad(b)}`, { brand: `brand${b % 6}`, langs: [langs[b % 14], langs[(b + 5) % 14]], cal: ALWAYS, strict: "clinic" }, DAY));
    const all = [...B.all.values()];
    assert.deepEqual([all.filter((b) => b.people === 0).length, all.filter((b) => b.people === 2).length, all.reduce((s, b) => s + b.people, 0)], [6, 10, 572]);
    let right = 0;
    for (let n = 0; n < 89_000; n++) {
        const b = n % 200, r = B.branchFor({ branch: `b${pad(b)}`, brand: `brand${b % 6}`, lang: langs[n % 14] }, D);
        if (r.branch === `b${pad(b)}`)
            right++;
    }
    assert.equal(right, 89_000);
    for (let n = 0; n < 1_000; n++) {
        const r = B.all.get(B.branchFor({ brand: `brand${n % 6}`, lang: langs[n % 14] }, D).branch);
        assert.equal(r.brand, `brand${n % 6}`);
        assert.ok(r.people > 0, "never a branch where nobody works");
    }
    const t = B.totals();
    assert.equal(t.all, 90_000);
    assert.equal(Object.values(t.branch).reduce((a, b) => a + b, 0), 90_000);
    assert.deepEqual([cdWorksHere(W, staff[0], "b000", "2026-11-30"), cdWorksHere(W, staff[0], "b000", DAY), cdWorksHere(W, staff[100], "b033", DAY), cdWorksHere(W, staff[100], "b034", DAY)], [true, false, true, false]);
});
test("CHT-37 joined: 63 businesses, each with its chats, LynkCRM and LynkInv: the full copy, then deleted, with every bill kept and the reason said", () => {
    const M = new MyData(), shops = Array.from({ length: 63 }, (_, b) => { const I = new LiveInbox(), crm = new LiveCRM(PEOPLE, () => DAY), L = inv(), name = `shop${b}`; for (const who of ["Ana", "Ben"]) {
        const id = crm.addContact({ name: `${who} Sample`, email: `${who.toLowerCase()}@example.com`, tz: "Europe/Paris" }, "johnny").id, c = L.addCustomer({ name: who, currency: "USD" }).id;
        for (let k = 0; k < 3; k++)
            I.fromCustomer(I.open("chat", who, "", "en", "", D - k * 10_000).id, `${who} wrote (sample)`, D);
        for (let k = 0; k < 2; k++)
            bill(L, c, "USD", 1_000);
        if (!(who === "Ana" && (b === 3 || b === 40)))
            pay(L, c, "USD", 2_000);
        void id;
    } return { I, crm, L, name }; });
    // each business knows a person by its own number: the places translate it, so nobody has to
    for (const s of shops) {
        const n = (p) => (p === "Ana" ? 0 : 1), cid = (p) => s.crm.contacts[n(p)].id, iid = (p) => s.L.customers[n(p)].id, crm = cdCrmPlace(s.crm, s.name, "johnny", (id) => (s.L.owed(iid(id === cid("Ana") ? "Ana" : "Ben"), "USD") > 0 ? "open_order" : null)), bills = cdInvPlace(s.L, s.name);
        M.places.push({ name: `${s.name} chat`, list: (p) => s.I.convs.filter((c) => c.customer === p).map((c) => ({ id: c.id, business: s.name, kind: "conversation", at: c.opened, keep: null })), remove: (_p, ids) => s.I.forget(ids) }, { name: `${s.name} crm`, list: (p) => crm.list(cid(p)), remove: (p, ids) => crm.remove(cid(p), ids) }, { name: `${s.name} bills`, list: (p) => bills.list(iid(p)), remove: () => 0 });
    }
    // 63 x (3 chats + 1 contact + 2 bills) = 378
    assert.equal(M.know("Ana").length, 378);
    assert.equal(M.know("Ana", "shop3").length, 6);
    const r = M.forget("Ana"), why = (w) => r.kept.filter((k) => k.why === w).length;
    // gone: 189 chats and 61 contacts; kept: 126 bills by law and the 2 contacts whose bills are still open
    assert.deepEqual([r.removed, why("law"), why("open_order"), r.left], [250, 126, 2, 0]);
    assert.equal(M.know("Ben").length, 378);
    for (const b of [3, 40])
        pay(shops[b].L, shops[b].L.customers[0].id, "USD", 2_000);
    assert.equal(M.later(), 2);
    assert.ok(M.know("Ana").every((x) => x.keep === "law"));
    assert.ok(shops.every((s) => !JSON.stringify([s.crm.contacts, s.crm.log, s.I.convs, s.I.messages]).match(/ana@example\.com|Ana wrote/) && JSON.stringify(s.crm.contacts).includes("ben@example.com")));
});
test("CHT-41 and CHT-42 joined: who left is on no LynkInv bill, and a stranger with the old link reaches neither chat nor bill", () => {
    const L = inv(), S = new LiveShared("plus"), J = cdShared(L, S), c = L.addCustomer({ name: "Trip", currency: "USD" }).id, id = S.open({ about: "trip", record: "t1", by: "ana", name: "Ana", currency: "USD" }, D).id, code = S.invite(id, "ana", D).code;
    for (const p of ["ben", "cleo", "dan"])
        assert.ok(S.join(code, { id: p, name: p }, true, D).ok);
    for (const [p, price] of [["ana", 4_000], ["cleo", 4_000], ["dan", 2_500]])
        assert.ok(S.order(id, p, `seat-${p}`, 1, price).ok);
    assert.ok(S.leave(id, "ben", D + 1).ok);
    S.write(id, "cleo", "Meet at the lake (sample)", D + 2);
    assert.ok(!JSON.stringify(S.view(id, "ben", D + 3)).includes("lake"));
    assert.ok(S.agree(id, "ana").ok);
    // 4,000 + 4,000 + 2,500
    const no = J.bill(id, c, "johnny").id, b = L.invoices.find((i) => i.no === no);
    assert.equal(b.total, 10_500);
    assert.ok(!JSON.stringify(b).includes("ben"));
    assert.equal(J.pay(id, "ben", "card", "johnny").why, "nothing_owed");
    for (const p of ["ana", "cleo", "dan"])
        assert.ok(J.answer(J.pay(id, p, "card", "johnny").id, true, "johnny").ok);
    assert.equal(b.state, "paid");
    assert.ok(S.end(id, "ana", D + 9).ok);
    for (const x of [code, "guess", no]) {
        assert.equal(S.peek(x, D + 10), null);
        assert.equal(S.join(x, { id: "eve", name: "Eve" }, true, D + 10).why, "link");
    }
    assert.deepEqual(S.view(id, "eve", D + 10), []);
    assert.equal(J.pay(id, "eve", "card", "johnny").why, "nothing_owed");
    assert.equal(L.receipts.length, 3);
});
test("CHT-43 joined: the stolen phone finishes nothing; the tablet ends the sale, LynkStock gives once and LynkInv bills once", () => {
    const st = shelf({ COAT: 4, HAT: 20 }), S = cdStock(st, "SHOP", (s) => ({ COAT: 4_999, HAT: 725 })[s] ?? null, () => DAY), B = new SharedBaskets(S), V = new Devices(), L = inv(), c = L.addCustomer({ name: "Ama", currency: "USD" }).id, end = cdSale(V, B, L), k = B.open();
    for (const d of ["phone", "tablet"])
        V.signIn("ana", d, D);
    V.signIn("ben", "ben-phone", D);
    V.owner.set("cv-1", "ana");
    assert.ok(B.change(k, "customer", "1", { sku: "COAT", add: 3 }).ok);
    assert.ok(B.change(k, "seller", "2", { sku: "HAT", add: 2 }).ok);
    assert.ok(V.step("phone", "cv-1", "basket", D).ok);
    assert.ok(V.lostPhone("tablet", "phone").ok);
    for (const d of ["phone", "ben-phone"])
        assert.equal(end(d, "cv-1", k, c, "USD", "johnny").why, "lost");
    assert.deepEqual([S.free("COAT"), L.invoices.length], [4, 0]);
    // 3 x 49.99 + 2 x 7.25 = 149.97 + 14.50 = 164.47
    const r = end("tablet", "cv-1", k, c, "USD", "johnny");
    assert.ok(r.ok, r.why);
    assert.equal(end("tablet", "cv-1", k, c, "USD", "johnny").id, r.id);
    assert.deepEqual([S.free("COAT"), S.free("HAT"), L.invoices.length, L.invoices[0].total], [1, 18, 1, 16_447]);
    assert.equal(end("phone", "cv-1", k, c, "USD", "johnny").why, "lost");
});
test("CHT-47 joined: a business with 3,000 open chats closes; no unpaid LynkInv bill is left without a place", () => {
    const I = new LiveInbox(), L = inv(), ids = Array.from({ length: 2_500 }, (_, i) => L.addCustomer({ name: `Customer ${i}`, currency: "USD" }).id);
    for (let i = 0; i < 3_000; i++)
        I.open("chat", ids[i % 2_500], "", ["en", "fr", "sw"][(i % 2_500) % 3], "", D);
    for (let i = 0; i < 400; i++)
        I.conv(I.open("chat", ids[i], "", "en", "", D).id).state = "closed";
    // every tenth customer has a bill of 1,000 + i cents, and every twentieth has paid it: 250 bills, 125 open (i = 10, 30, ... 2,490)
    for (let i = 0; i < 2_500; i += 10) {
        bill(L, ids[i], "USD", 1_000 + i);
        if (i % 20 === 0)
            pay(L, ids[i], "USD", 1_000 + i);
    }
    const chats = cdClosing(I, L), owe = chats.filter((c) => c.money > 0);
    assert.equal(owe.length, 125);
    assert.equal(owe.reduce((s, c) => s + c.money, 0), 125 * 1_000 + (125 * (10 + 2_490)) / 2);
    assert.equal(chats.filter((c) => c.open).length, 3_000);
    assert.equal(closeBusiness(chats, {}).stuck.length, 125);
    assert.equal(closeBusiness(chats, {}).told.length, 0, "nobody is told before every bill has a place");
    const goes = Object.fromEntries(owe.map((c) => [c.id, "the payment partner"])), r = closeBusiness(chats, goes);
    assert.ok(r.ok);
    assert.deepEqual([r.told.length, new Set(r.told.map((t) => t.person)).size, r.moved.length, r.told.flatMap((t) => t.chats).length], [2_500, 2_500, 125, 3_000]);
    for (const c of owe.slice(0, 5))
        pay(L, c.person, "USD", c.money);
    assert.equal(cdClosing(I, L).filter((c) => c.money > 0).length, 120);
});
test("an amount written the French way, with its joining space, is one number; two numbers with a plain space stay two", async () => {
    const { exactIn } = await import("../src/chatexact.js");
    for (const gap of ["\u00a0", "\u202f"])
        assert.deepEqual(exactIn(`1${gap}250,50 €`, "fr").values.map((v) => v.value), ["1250.5"]);
    assert.deepEqual(exactIn("2 500 mg", "fr").values.map((v) => v.value), ["2", "500"]);
    assert.deepEqual(exactIn("12\u00a03456", "fr").values.map((v) => v.value).length, 2);
});
test("CHT-22 joined: two hours without internet while the counter sells on: only answers really sent take a piece from LynkStock", () => {
    const I = new LiveInbox();
    for (let s = 0; s < 9; s++)
        I.addAgent({ id: `s${s}`, name: `s${s}` });
    const conv = Array.from({ length: 150 }, (_, i) => I.open("chat", `c${i}`, "market", "en", "", D).id), desks = Array.from({ length: 9 }, () => new OfflineDesk()), at = (k) => D + Math.floor((k * 120) / 300), st = shelf({ rice: 300 }), S = cdStock(st, "SHOP", () => 450, () => DAY);
    for (let k = 0; k < 300; k++)
        for (const d of [k % 9, (k + 4) % 9])
            desks[d].hear({ ref: `m${pad(k)}`, conv: conv[k % 150], text: `One bag, please ${pad(k)} (sample)`, at: at(k) });
    const promised = [];
    for (let a = 0; a < 260; a++) {
        const k = a < 240 ? a : a - 240, d = (a < 240 ? k : k + 4) % 9, ref = `a${pad(a)}`;
        desks[d].write({ ref, conv: conv[k % 150], person: `s${d}`, text: `Kept for you ${pad(k)} (sample)`, at: at(k) + (a < 240 ? 0 : 1), seen: `m${pad(k)}` });
        promised.push({ answer: ref, sku: "rice", quantity: 1 });
    }
    // meanwhile the counter sells 70 bags of the 300: 230 are left for the 240 answers that go out; the 20 second answers are held and take nothing
    assert.deepEqual(cdPromises(desks, S, promised).none.length, 260, "nothing is taken while the answers still wait");
    assert.ok(st.sell({ sku: "rice", wh: "SHOP", qty: 70_000, ref: "counter", day: DAY }).ok);
    assert.deepEqual(OfflineDesk.settle(I, desks, D + 120), { messages: 300, sent: 240, held: 20 });
    const r = cdPromises(desks, S, promised);
    assert.deepEqual([r.kept.length, r.short.length, r.none.length, S.free("rice"), st.flags.length], [230, 10, 20, 0, 0]);
    assert.deepEqual(r.none, promised.slice(240).map((p) => p.answer));
    const again = cdPromises(desks, S, promised);
    assert.equal(again.kept.length, 230, "the devices connect once more: nothing is taken twice");
    assert.equal(S.free("rice"), 0);
    for (const c of conv) {
        const l = I.of(c).filter((m) => m.fromCustomer).map((m) => m.ref);
        assert.deepEqual(l, [...l].sort());
    }
    assert.equal(I.messages.filter((m) => m.fromCustomer).length, 300);
});
test("CHT-38 joined: a faulty tool repeats 5,000 messages through LynkDev's front door; each customer gets one, and a calm business feels nothing", () => {
    let t = D * 60;
    const X = new LiveDev(() => t), I = new LiveInbox(), where = new Map(), T = cdTool(X, (b, to, text) => { const k = `${b}|${to}`, c = where.get(k) ?? I.open("chat", to, b, "en", "", D).id; where.set(k, c); return I.write(c, "tool", "public", text, D, true).id ?? null; });
    X.plan = "enterprise";
    const scope = "chat:messages.write";
    I.addAgent({ id: "tool", name: "Tool" });
    const app = (name) => { const a = X.create(name, name, [scope]); assert.ok(a.ok); const k = X.newKey(a.app.id, name, "live", true); assert.ok(k.ok); return { id: a.app.id, key: k.key }; }, faulty = app("faulty"), calm = app("calm");
    assert.equal(T(faulty.key, "shop", { id: "m0", to: "p0", text: "x" }).why, "no_consent");
    X.allow("shop", faulty.id, scope, true);
    X.allow("bakery", calm.id, scope, true);
    let refused = 0, again = 0, fresh = 0, quiet = 0;
    for (let i = 0; i < 5_000; i++) {
        t++;
        const bad = i % 50 === 49, times = i < 20 ? 1_000 : 1 + (i % 9);
        for (let k = 0; k < times; k++) {
            const r = T(bad ? `${faulty.key}x` : faulty.key, "shop", { id: `m${i}`, to: `p${i}`, text: `Your order ${i} (sample)` });
            if (!r.ok) {
                assert.equal(r.why, "bad_key");
                refused++;
            }
            else if (r.again)
                again++;
            else
                fresh++;
        }
        if (i % 100 === 0) {
            assert.ok(T(calm.key, "bakery", { id: `c${i}`, to: `q${i}`, text: "Bread is ready (sample)" }).ok);
            quiet++;
        }
    }
    // wrong keys: 100 messages, 500 tries (worked out in CHT-38 alone). Right ones: 4,900 messages. Tries: 20 x 1,000, and from 20 to 4,999 1 + i mod 9 each: 4,980 is 553 rounds of 45 and 3 more (4,997 to 4,999: 2 + 3 + 4 + 3 = 12) = 24,897; together 44,897, less 500 refused, less 4,900 new = 39,497 repeats
    assert.deepEqual([refused, fresh, again, quiet], [500, 4_900, 39_497, 50]);
    assert.equal(I.messages.length, 4_950);
    assert.ok([...where.values()].every((c) => I.of(c).length === 1));
    t++;
    assert.equal(T(faulty.key, "shop", { id: "m1", to: "p1", text: "Other words (sample)" }).why, "repeat_key_changed");
    assert.equal(T(faulty.key, "bakery", { id: "n1", to: "p1", text: "x" }).why, "no_consent");
    X.allow("shop", faulty.id, scope, false);
    assert.equal(T(faulty.key, "shop", { id: "n2", to: "p1", text: "x" }).why, "no_consent", "the business stops it with one tap");
});
test("CHT-49 joined: a shop on Free passes its limit on its busiest day, and still answers, sells and bills everyone, with nothing charged", () => {
    const I = new LiveInbox(), R = new LiveReach(I, "kivu", "free"), U = new ChatUse("free"), L = inv(), st = shelf({ rice: 250 }), S = cdStock(st, "SHOP", () => 450, () => DAY), link = R.addLink({ place: "window", name: "Window" }).id;
    I.addAgent({ id: "ana", name: "Ana", capacity: { chat: 5_000 } });
    I.setStatus("ana", "online", D);
    const told = [];
    let sold = 0, out = 0, late = 0;
    for (let i = 1; i <= 1_200; i++) {
        assert.ok(R.guestWrite(R.scan(link, `d${i}`, "en", D).guest, `Hello ${i} (sample)`, D, "1").ok);
        const u = U.conversation();
        assert.ok(u.taken);
        if (u.tell)
            told.push([i, u.tell]);
    }
    I.route(D);
    for (const [n, c] of I.convs.entries()) {
        I.accept(c.id, "ana", D);
        let text = "Yes, we are open (sample).";
        if (n % 4 === 0) {
            if (S.take(c.id, [{ sku: "rice", quantity: 1 }])) {
                const who = L.addCustomer({ name: `Guest ${n}`, currency: "USD" }).id;
                bill(L, who, "USD", 450);
                pay(L, who, "USD", 450);
                sold++;
                if (n >= 500)
                    late++;
            }
            else {
                out++;
                text = "Sorry, sold out (sample).";
            }
        }
        assert.ok(I.write(c.id, "ana", "public", text, D, true).ok);
    }
    // 300 of 1,200 want rice, 250 bags exist: 250 sold (n = 0, 4, ... 996), 125 of them after the limit of 500 (n = 500, 504, ... 996), 50 told the truth
    assert.deepEqual([sold, out, late, S.free("rice"), U.charged], [250, 50, 125, 0, 0]);
    assert.deepEqual(told, [[400, "near"], [500, "reached"]]);
    assert.equal(I.messages.filter((m) => m.fromCustomer && !m.answeredBy).length, 0);
    assert.equal(L.receipts.reduce((s, r) => s + r.amount, 0), 112_500);
    assert.ok(L.invoices.every((i) => i.state === "paid"));
});
