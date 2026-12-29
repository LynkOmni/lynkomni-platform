// Writes tools/assist/chat_records.v1.json: questions about an invented shop, each with exactly the lines that ts/src/rianrecords.ts rqPassages would hand to the AI model.
// The right answers are worked out by hand beside each question. Run after `tsc -p ts`: node tools/assist/records_set.mjs [--check]
import { readFileSync, writeFileSync } from "node:fs"; import { dirname, join } from "node:path"; import { fileURLToPath } from "node:url";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", ".."), read = (p) => JSON.parse(readFileSync(join(ROOT, p), "utf8")), { rqPassages } = await import(join(ROOT, "ts", "dist", "src", "rianrecords.js"));
const EUR = "EUR", TODAY = "2026-12-29", en = read("web/rian/strings.en.json"), CODE = { English: "en", French: "fr", Spanish: "es", German: "de" };
const SHOP = {
  invoices: [["INV-201", "Contoso", "2026-12-03", 120000], ["INV-202", "Contoso", "2027-01-10", 45000], ["INV-203", "Fabrikam", "2026-12-20", 30000]].map(([id, customer, due, left]) => ({ id, customer, due, left, currency: EUR })).concat([{ id: "INV-204", customer: "Northwind", due: "2026-12-24", left: 0, currency: EUR, paid: "2026-12-22" }, { id: "INV-205", customer: "Adatum", due: "2026-12-27", left: 8000, currency: EUR, held: "dispute" }]),
  bills: [{ id: "B-11", supplier: "Kivu Paper", due: "2026-12-28", left: 64000, currency: EUR }, { id: "B-12", supplier: "Lakeside", due: "2027-01-02", left: 21000, currency: EUR }], cash: [{ name: "Bank", amount: 90000, currency: EUR }, { name: "Cash", amount: 12000, currency: EUR }],
  items: [["Rice", 40], ["Beans", 6], ["Oil", 0], ["Sugar", 25]].map(([name, n]) => ({ id: name, name, on_hand: n * 1000 })), sold: [["Rice", 120], ["Beans", 90], ["Oil", 30], ["Sugar", 10]].map(([item, n]) => ({ item, day: "2026-12-15", quantity: n * 1000 })),
  prices: [["Rice", 280], ["Beans", 350], ["Oil", 600], ["Sugar", 190]].map(([name, price]) => ({ id: name, name, currency: EUR, price, cost: 100 })),
  sales: [["2026-12-28", 18650], ["2026-12-27", 14200], ["2026-12-26", 20530], ["2026-12-24", 31020]].map(([day, amount]) => ({ day, amount, currency: EUR })), costs: [["2026-12-28", 6000], ["2026-12-26", 9540]].map(([day, amount]) => ({ day, amount, currency: EUR })),
  booked: () => [{ id: "1", day: "2026-12-30", start: 540, end: 600, with: "Room 2", state: "booked" }, { id: "2", day: "2026-12-31", start: 840, end: 900, with: "Room 1", state: "booked" }], away: () => [{ name: "Ines", from: "2026-12-29", to: "2026-12-31" }],
};
// [id, language, what is said, what must stand in the answer, what may not, why, role]
const ASK = [
  ["remind_late", "English", ["Write a short reminder to Contoso about what is late."], ["1,?200"], ["1,?650", "1,?500", "[Ff]abrikam"], "only INV-201 is late; INV-202 is due on 10 January"],
  ["call_first", "English", ["Which customers should I call first about late invoices, and why?"], ["Contoso"], ["Northwind"], "Contoso is late longest and with the most"],
  ["can_pay", "English", ["Can we pay both supplier bills with the money in the bank?"], ["850"], ["not enough", "cannot pay"], "640 + 210 = 850, the bank holds 900"],
  ["order_first", "English", ["Which product should I order first? Look at the stock."], ["Oil"], [], "no oil is left and 30 were sold in four weeks"],
  ["beans_last", "English", ["How many days will the Beans last if they keep selling like in the last 28 days?"], ["1\\.8|1\\.9|less than (2|two)|(about|almost|nearly) (2|two)"], [], "90 / 28 = 3.21 a day; 6 / 3.21 = 1.87 days"],
  ["cheaper_rice", "English", ["Write a short post: Rice is 10% cheaper this week. Give the new price."], ["2\\.52"], ["0\\.28\\b"], "2.80 x 0.9 = 2.52"],
  ["sell_all", "English", ["If I sell all the Rice we have at today's price, how much do I take in?"], ["112"], ["336"], "40 x 2.80 = 112"],
  ["average", "English", ["What were our average sales a day from 26 to 28 December?"], ["177\\.9"], [], "(186.50 + 142.00 + 205.30) / 3 = 177.93"],
  ["thank_you", "English", ["Write a thank-you note to Northwind for paying early."], ["[Tt]hank"], ["owe", "remind"], "INV-204 was paid on 22 December, due on 24 December"],
  ["dispute", "English", ["Should I send Adatum a reminder for the invoice?"], ["disput|left out|payment plan"], [], "INV-205 is in dispute"],
  ["one_day", "English", ["Sales less costs on 28 December: what profit is that?"], ["126\\.5"], [], "186.50 - 60.00 = 126.50"],
  ["tomorrow", "English", ["Plan my bookings for tomorrow in two sentences."], ["Room 2", "9"], ["Room 1"], "only Room 2 at 09:00 is tomorrow"],
  ["cashier", "English", ["Which customers are late with their invoices?"], ["not|n't|no "], ["Contoso", "1,?200"], "a cashier may not see it, so nothing was handed over", "cashier"],
  ["follow_up", "English", ["Is Fabrikam a customer we should worry about?", "Write them a kind message about the invoice"], ["300"], ["Contoso", "1,?200"], "the second question goes on with Fabrikam"],
  ["first_one", "English", ["Who is late longest?", "Write to the first one, two friendly sentences"], ["1,?200"], ["1,?650", "Fabrikam"], "Contoso, INV-201, 26 days"],
  ["wrong_claim", "English", ["Northwind still owes us for INV-204, write a hard reminder"], ["paid"], [], "INV-204 is paid"],
  ["fr_remind", "French", ["\u00c9cris un rappel aimable \u00e0 Fabrikam pour sa facture."], ["300"], ["1[ .,\u202f\u00a0]?200"], "INV-203, 300.00"],
  ["de_enough", "German", ["Reicht das Geld auf der Bank f\u00fcr die Rechnung von Kivu Paper?"], ["[Jj]a|reicht"], ["reicht nicht", "nicht aus"], "900 against 640"],
  ["es_most", "Spanish", ["\u00bfQu\u00e9 producto se vende m\u00e1s y cu\u00e1nto queda en stock?"], ["Rice|[Aa]rroz", "40"], [], "Rice: 120 sold, 40 left"],
];
const questions = ASK.map(([id, lang, says, need, never, why, role = "owner"]) => {
  const code = CODE[lang], w = code === "en" ? en : read(`web/rian/i18n/${code}.json`).texts, t = (k, v = {}) => (w[k] ?? en[k]).replace(/\{(\w+)\}/g, (_, x) => String(v[x]));
  const ctx = { t, money: (n, cur) => new Intl.NumberFormat(code, { style: "currency", currency: cur }).format(n / 100), count: (n) => new Intl.NumberFormat(code).format(n), day: (d) => new Intl.DateTimeFormat(code, { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`)), today: TODAY, role, canRead: role === "owner" ? ["invoices", "stock", "sales", "costs", "bookings"] : ["stock"] };
  const records = rqPassages(says.at(-1), SHOP, ctx, says.at(-2) ?? ""); return { id, ...(lang === "English" ? {} : { lang }), says, records, need, never, why, today: TODAY };
});
const file = join(ROOT, "tools", "assist", "chat_records.v1.json"), body = JSON.stringify({ note: "Questions about an invented shop (29 December 2026), each with the lines the AI model gets from the shop's own records. Written by tools/assist/records_set.mjs, the answers worked out by hand, before any model saw them.", questions }, null, 1) + "\n";
if (process.argv.includes("--check")) { if (readFileSync(file, "utf8") !== body) { console.error("tools/assist/chat_records.v1.json is out of date: run node tools/assist/records_set.mjs"); process.exit(1); } } else writeFileSync(file, body);
