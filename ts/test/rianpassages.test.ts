import { test } from "node:test"; import assert from "node:assert/strict"; import { readdirSync, readFileSync } from "node:fs"; import { fileURLToPath } from "node:url";
import { rqPassages } from "../src/rianrecords.js"; import { rzWords } from "../src/rianfind.js"; import type { RqCtx } from "../src/rianrecords.js"; import type { RkRecords } from "../src/riantaskview.js";
const at = (p: string): string => fileURLToPath(new URL(`../../../web/rian/${p}`, import.meta.url)), en = JSON.parse(readFileSync(at("strings.en.json"), "utf8")) as Record<string, string>;
const packs = Object.fromEntries([["en", en], ...readdirSync(at("i18n")).map((f) => { const d = JSON.parse(readFileSync(at(`i18n/${f}`), "utf8")) as { texts?: Record<string, string> }; return [f.slice(0, -5), d.texts ?? d] as const; })]) as Record<string, Record<string, string>>;
const all: RkRecords = {
  invoices: [{ id: "INV-1", customer: "Contoso", due: "2026-12-03", left: 12000, currency: "EUR" }, { id: "INV-2", customer: "Fabrikam", due: "2027-01-07", left: 9000, currency: "EUR" }, { id: "INV-3", customer: "Fabrikam", due: "2026-11-01", left: 500, currency: "EUR", held: "dispute" }, { id: "INV-4", customer: "Contoso", due: "2026-12-01", left: 0, currency: "EUR", paid: "2026-11-30" }],
  bills: [{ id: "B-1", supplier: "Kivu Paper", due: "2026-12-20", left: 7700, currency: "EUR" }, { id: "B-2", supplier: "Kivu Paper", due: "2026-12-30", left: 100, currency: "EUR", held: true }], cash: [{ name: "Bank", amount: 555500, currency: "EUR" }],
  items: [{ id: "a", name: "Rice", on_hand: 9000 }, { id: "b", name: "Beans", on_hand: 500 }], sold: [{ item: "a", day: "2026-12-20", quantity: 30000 }, { item: "a", day: "2026-10-01", quantity: 999000 }], prices: [{ id: "a", name: "Rice", currency: "EUR", price: 280, cost: 241 }],
  sales: [{ day: "2026-12-28", amount: 18600, currency: "EUR" }, { day: "2026-12-28", amount: 400, currency: "EUR" }], costs: [{ day: "2026-12-27", amount: 21000, currency: "EUR" }], booked: () => [{ id: "1", day: "2026-12-30", start: 540, end: 600, with: "Room 2", state: "booked" }], away: () => [{ name: "Ines", from: "2026-12-29", to: "2026-12-31" }],
};
const ctx = (role = "owner", lang = "en", canRead = ["invoices", "stock", "sales", "costs", "bookings"]): RqCtx => ({ t: (k, v = {}) => (packs[lang]![k] ?? en[k] ?? k).replace(/\{(\w+)\}/g, (_, x: string) => String(v[x])), money: (n, cur) => `${(n / 100).toFixed(2)} ${cur}`, count: String, day: (d) => d, today: "2026-12-29", canRead, role });
const say = (q: string, c = ctx(), before = ""): string => rqPassages(q, all, c, before).map((p) => `[${p.name}]\n${p.text}`).join("\n");
test("the lines that belong to a question, with totals worked out by LynkOmni", () => {
  const late = say("Write a friendly letter to everybody who is late with an invoice"); assert.match(late, /Owed to you: 210\.00 EUR \(2\)\nLate: 120\.00 EUR \(1\)\nInvoice INV-1 · Contoso · 120\.00 EUR · Due day: 2026-12-03 · Days late: 26\n/); assert.doesNotMatch(late, /INV-3|Kivu/);
  const one = say("Draft a reminder for Contoso, please"); assert.match(one, /INV-1/); assert.match(one, /INV-4 · Contoso · Paid · 2026-11-30/); assert.doesNotMatch(one, /Fabrikam/); assert.match(say("Why did Fabrikam not pay?"), /INV-3 .* Left out/);
  const bills = say("Which supplier should we pay first?"); assert.match(bills, /Owed to suppliers: 77\.00 EUR \(1\)\nWaiting for approval: 1\nB-1 · Kivu Paper/); assert.doesNotMatch(bills, /Contoso/);
  const item = say("Is it wise to order more Rice now?"); assert.match(item, /Rice: 9\b/); assert.match(item, /Sales · 2026-12-01 – 2026-12-28\]\nSales · 2026-12-01 – 2026-12-28:\nRice: 30\b/); assert.match(item, /Rice: 2\.80 EUR/); assert.doesNotMatch(item, /2\.41|Beans|999/);
  assert.match(say("Give me ideas to raise our profit margin"), /Sales · 2026-12-28: 190\.00 EUR\n?.*\n?.*Costs · 2026-12-27: 210\.00 EUR/s); assert.match(say("How shall I pay what we owe?"), /B-1/); assert.match(say("Can we pay the rent from the bank account?"), /Bank: 5555\.00 EUR/); assert.match(say("Plan my day around the bookings"), /09:00 – 10:00 · Room 2/); assert.match(say("Who covers for the people on leave?"), /Ines: 2026-12-29 – 2026-12-31/);
});
test("a question goes on with the one before it, the named one first", () => {
  const one = say("Write them a kind message about the invoice", ctx(), "Is Contoso a customer to worry about?"); assert.ok(one.startsWith("[Owed to you · Contoso]\nOwed to you · Contoso: 120.00 EUR (1)")); assert.ok(one.indexOf("INV-1") < one.indexOf("Fabrikam"));
  assert.match(say("Write to the first one", ctx(), "Who is late?"), /INV-1/); assert.doesNotMatch(say("Draft something for Fabrikam", ctx(), "What does Contoso owe?"), /Contoso/); assert.equal(say("Write to the first one", ctx("cashier"), "Who is late?"), "");
  assert.doesNotMatch(say("Thank Kivu Paper for the invoice"), /Contoso/); assert.doesNotMatch(say("sales less costs of yesterday"), /2\.80/);
});
test("nothing of the records goes to a question that is not about them", () => { for (const q of ["Tell me a joke", "Write a poem about the sea", "What is a good name for a dog?", "Translate good morning into French", ""]) assert.equal(say(q), "", q); });
test("a person sees here only what they see elsewhere", () => {
  const q = "late invoices, supplier bills, bank, sales, costs, profit, bookings, Rice, stock, prices"; for (const secret of ["INV-", "Kivu", "5555", "190.00", "210.00"]) assert.ok(!say(q, ctx("cashier")).includes(secret), secret); assert.match(say(q, ctx("cashier")), /Rice: 9\b/);
  assert.equal(say(q, ctx("owner", "en", [])).includes("INV-"), false); assert.doesNotMatch(say(q, ctx("accountant")), /190\.00/); assert.match(say(q, ctx("accountant")), /INV-1/); assert.doesNotMatch(say(q), /2\.41/);   // a cost price never
});
test("a long list says that it is cut, and its total counts every line", () => {
  const many = { invoices: Array.from({ length: 40 }, (_, i) => ({ id: `X-${i}`, customer: `C${i}`, due: "2026-12-01", left: 100, currency: i % 2 ? "EUR" : "USD" })) }, text = rqPassages("who is late?", many, ctx())[0]!.text;
  assert.match(text, /20\.00 USD \+ 20\.00 EUR \(40\)/); assert.match(text, /… 12 \/ 40$/); assert.equal(text.split("\n").length, 15);
});
/** A word that also means "how much" there tells nothing by itself. */
const small = (lang: string, w: string): boolean => { const s = rzWords(`${packs[lang]!["rn_rq_small"]} ${packs[lang]!["rn_rq_did"]}`.normalize("NFC")); return rzWords(w.normalize("NFC")).every((x) => s.includes(x)); };
test("the words for what is late, in stock, sold and booked find their lines in every language", () => {
  const miss: string[] = []; for (const lang of Object.keys(packs)) for (const [k, want] of [["late", "INV-1"], ["owes", "INV-1"], ["stock", "Beans"], ["price", "2.80"], ["sold", "190.00"], ["costs", "210.00"], ["booked", "Room 2"], ["away", "Ines"], ["bills", "B-1"], ["cash", "5555.00"]] as const) for (const w of packs[lang]![`rn_rq_${k}`]!.split(", ")) if (!small(lang, w) && !say(w, ctx("owner", lang)).includes(want)) miss.push(`${lang} ${k} ${w}`);
  assert.deepEqual(miss, []);
});
