/** Johnny's task PLT-01 (catalog/requirements.v1.json): "New subsidiary go-live", at Microsoft with an invented sample company,
 *  Contoso East Africa Ltd in Kenya. Its books and its customer records move in with control totals and run a month beside the old
 *  system; the country's rules are reviewed; the organisation's own sign-in, a rule on amounts and an access review; own fields and
 *  an industry pack moved from the test copy with approval; an outside app with signed notices; support access that ends by itself;
 *  and a timed restore drill run by automation and witnessed by Johnny. Passes when control totals agree before go-live, nothing is
 *  switched on before its review, every access is time-limited and written down, and the restore meets its targets with no lost or
 *  doubled record. Every expected figure is worked by hand beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { LiveBooks } from "../src/acclive.js";
import { LiveCRM } from "../src/crmlive.js";
import { LiveLeads } from "../src/leadlive.js";
import { LiveDeals } from "../src/deallive.js";
import { LiveStock } from "../src/stocklive.js";
import { LiveInbox } from "../src/inboxlive.js";
import { LiveService, sampleCalendar } from "../src/servicelive.js";
import { LiveGoLive, LiveRestore, gvGuess, gvMapped } from "../src/golivelive.js";
import type { GvDoor, GvFile, GvPlan } from "../src/golivelive.js";
import { gvBooksDoor, gvCrmDoor, gvStockDoor } from "../src/golivedoors.js";
import type { GvCases } from "../src/golivedoors.js";
import { LiveTrust } from "../src/trustlive.js";
import { LiveShape } from "../src/shapelive.js";
import { LiveApps, hkCheck, hkMac, hkSign } from "../src/hooklive.js";
import { chPrint } from "../src/chainlog.js";

const DAY = 1440, T0 = Date.UTC(2027, 0, 4, 8, 0) / 60_000;
const PEOPLE = [{ id: "ruth", role: "owner" }, { id: "ada", role: "accountant" }, { id: "max", role: "manager" }, { id: "ana", role: "accountant" }, { id: "leo", role: "lawyer" }, { id: "hana", role: "hr" }];
type Ctl = GvFile["control"];

/** Everything the subsidiary's services hold: real, or an empty copy for a rehearsal. */
function services() {
  const L = new LiveBooks(PEOPLE as ConstructorParameters<typeof LiveBooks>[0]), today = "2027-01-04", C = new LiveCRM([{ id: "ruth", role: "owner" }, { id: "max", role: "manager" }], () => today);
  const leads = new LiveLeads(C, () => "2027-01-04 08:00"), deals = new LiveDeals(C, [{ id: "ada", role: "staff" }] as unknown as ConstructorParameters<typeof LiveDeals>[1]);
  leads.setRules([], "max"); deals.pipelines = [{ id: "sales", name: "Sales", chances: {}, exit: {}, playbook: {} }];
  const inbox = new LiveInbox(), S = new LiveService(inbox), cal = sampleCalendar(); S.calendars = [cal]; S.addCategory({ id: "moved", skills: [], rootCause: false });
  const cases: GvCases = { has: (id) => !!S.case(id), open: (o) => { if (!S.customers.some((c) => c.id === o.contact)) S.addCustomer({ id: o.contact, org: "", entitlement: "standard", calendar: cal.id }); const at = Date.parse(`${o.opened}T08:00:00Z`) / 60_000, c = inbox.open("email", o.contact, "", "en", o.subject, at); return S.open({ conv: c.id!, category: "moved", priority: "normal", severity: "sev4", at }); } };
  return { L, C, leads, deals, S, cases, K: new LiveStock() };
}
function setUp() {
  const clock = { at: T0 }, real = services();
  const door = (area: string, isReal: boolean, p: GvPlan): GvDoor | null => {
    const s = isReal ? real : (copies[p.rehearsals.length] ??= services());
    return area === "acc" ? gvBooksDoor(s.L, { day: p.day, decimals: 2, second: () => p.approvedBy ?? "max" }) : area === "stock" ? gvStockDoor(s.K, { day: p.day, decimals: 2, place: "NAIROBI" }) : area === "crm" ? gvCrmDoor(s.C, s.leads, s.deals, s.cases, { currency: p.currency, decimals: 2, pipeline: s.deals.pipelines[0]!.id, country: p.country, language: "en" }) : null;
  };
  const copies: Record<number, ReturnType<typeof services>> = {};
  return { clock, real, G: new LiveGoLive(PEOPLE, () => clock.at, door) };
}
const file = (kind: string, header: string[], rows: string[][], control: Ctl, more: Partial<GvFile> = {}): Omit<GvFile, "by"> => ({ kind, name: `${kind}.csv`, header, rows, map: gvGuess(kind, header), values: {}, control, ...more });

// The old system's trial balance on 1 January 2027, in KES:
//   debits   bank 1,250,000 + customers 480,000 + stock 620,000 + equipment 900,000 = 3,250,000
//   credits  suppliers 350,000 + tax 85,000 + loan 1,000,000 + equity 1,815,000     = 3,250,000
const ACCOUNTS = { BK01: "1020", AR01: "1100", ST01: "1200", FA01: "1500", AP01: "2000", TX01: "2100", LN01: "2600", EQ01: "3000" };
const OPENING = file("opening_balances", ["GL", "Dr", "Cr"], [["BK01", "1,250,000.00", ""], ["AR01", "480,000.00", ""], ["ST01", "620,000.00", ""], ["FA01", "900,000.00", ""], ["AP01", "", "350,000.00"], ["TX01", "", "85,000.00"], ["LN01", "", "1,000,000.00"], ["EQ01", "", "1,815,000.00"]],
  { count: 8, sums: { debit: 325_000_000, credit: 325_000_000 } }, { map: { account: "GL", debit: "Dr", credit: "Cr" }, values: { account: ACCOUNTS } });
// Open invoices 180,000 + 120,000 + 180,000 = 480,000, the customers' balance; open bills 200,000 + 150,000 = 350,000, the suppliers'.
const INVOICES = file("open_invoices", ["Number", "Customer ref", "Issued on", "Due on", "Amount"], [["INV-101", "C1", "2026-11-20", "2026-12-20", "180000"], ["INV-102", "C1", "2026-12-15", "2027-01-14", "120000"], ["INV-103", "C2", "2026-12-28", "2027-01-27", "180000"]], { count: 3, sums: { amount: 48_000_000 } });
const BILLS = file("open_bills", ["ref", "supplier_ref", "received_on", "due_on", "amount"], [["B-1", "S1", "2026-12-10", "2027-01-09", "200000"], ["B-2", "S2", "2026-12-22", "2027-01-21", "150000"]], { count: 2, sums: { amount: 35_000_000 } });
const CUSTOMERS = file("customers", ["ref", "name"], [["C1", "Savanna Foods"], ["C2", "Lakeside Clinics"]], { count: 2, sums: {} });
const SUPPLIERS = file("suppliers", ["ref", "name"], [["S1", "Rift Power"], ["S2", "Coast Freight"]], { count: 2, sums: {} });
const ITEMS = file("stock_items", ["ref", "name"], [["RICE-50", "Rice, 50 kg sack"], ["OIL-5", "Cooking oil, 5 litres"]], { count: 2, sums: {} });
// 400 sacks at 1,000.00 = 400,000 and 1,100 cans at 200.00 = 220,000: 620,000, the stock balance. 400 + 1,100 = 1,500 units.
const STOCK_ROWS = [["RICE-50", "NAIROBI", "400", "1000.00"], ["OIL-5", "NAIROBI", "1100", "200.00"]], ON_HAND = file("opening_stock", ["product_ref", "place", "quantity", "unit_cost"], STOCK_ROWS, { count: 2, sums: { quantity: 1500 } });
const DEALS = [["D1", "Cold store", "A1", "1500000", "Offer", "2027-03-31"], ["D2", "Clinic beds", "A3", "800000", "Early", "2027-04-30"], ["D3", "Spare parts", "A2", "250000", "Closed won", "2026-12-18"]];
// The three deals: 1,500,000 + 800,000 + 250,000 = 2,550,000.
const CRM_FILES = (dealSum: number): Omit<GvFile, "by">[] => [
  file("accounts", ["ref", "name", "country", "parent_ref"], [["A2", "Savanna Foods Mombasa", "KE", "A1"], ["A1", "Savanna Foods", "KE", ""], ["A3", "Lakeside Clinics", "KE", ""]], { count: 3, sums: {} }),
  file("contacts", ["ref", "name", "account_ref", "email", "phone"], [["P1", "Dana Kip", "A1", "dana@savanna.example", "+254700000001"], ["P2", "Omar Ali", "A2", "omar@savanna.example", ""], ["P3", "Riya Shah", "A3", "riya@lakeside.example", ""], ["P4", "Tom Were", "A3", "", "+254700000004"]], { count: 4, sums: {} }),
  file("leads", ["ref", "name", "company", "email"], [["L1", "Joy Lang", "Hill Farms", "joy@hill.example"], ["L2", "Ben Oti", "Oti Stores", "ben@oti.example"]], { count: 2, sums: {} }),
  file("deals", ["ref", "name", "account_ref", "amount", "stage", "close_on"], DEALS, { count: 3, sums: { amount: dealSum } }, { values: { stage: { Offer: "proposal", Early: "qualified", "Closed won": "won" } } }),
  file("activities", ["ref", "contact_ref", "date", "text"], [["T1", "P1", "2026-10-02", "Visited the cold store"], ["T2", "P1", "2026-11-14", "Sent the offer"], ["T3", "P3", "2026-12-01", "Called about beds"]], { count: 3, sums: {} }),
  file("cases", ["ref", "contact_ref", "subject", "opened_on"], [["K1", "P2", "Late delivery", "2026-12-19"], ["K2", "P3", "Wrong invoice address", "2026-12-29"]], { count: 2, sums: {} }),
  file("campaigns", ["ref", "name", "sent_on", "sent_to"], [["M1", "Spring offer", "2026-03-01", "1200"], ["M2", "Year end", "2026-12-05", "800"]], { count: 2, sums: { sent_to: 2000 } }),   // 1,200 + 800
  // Riya said yes in May and no in September; the file has the no first. Five answers.
  file("consents", ["contact_ref", "channel", "answer", "given_on"], [["P3", "email", "N", "2026-09-10"], ["P3", "email", "Y", "2026-05-02"], ["P1", "email", "Y", "2026-04-01"], ["P1", "phone", "N", "2026-04-01"], ["P2", "email", "Y", "2026-07-07"]], { count: 5, sums: {} }, { values: { answer: { Y: "yes", N: "no" } } }),
];

/** The whole move, up to the cutover: used by the tests that follow it. */
function moved() {
  const s = setUp(), { G } = s, id = G.open({ name: "Contoso East Africa Ltd", country: "KE", currency: "KES", decimals: 2, day: "2027-01-01" }, "ada").id!;
  for (const f of [CUSTOMERS, SUPPLIERS, INVOICES, BILLS, OPENING, ITEMS, ON_HAND, ...CRM_FILES(255_000_000)]) assert.equal(G.addFile(id, f, "ada").ok, true);
  assert.deepEqual(G.check(id).flatMap((c) => c.errors.map((e) => [c.kind, e])), []);
  assert.equal(G.rehearse(id, "ada").ok, true, JSON.stringify(G.plan(id)!.rehearsals.at(-1)));
  assert.equal(G.approve(id, "max").ok, true); assert.equal(G.cutOver(id, "ada").ok, true);
  return { ...s, id };
}

test("PLT-01: columns are matched, every wrong row is said, and a total that differs stops the move", () => {
  const { G, real } = setUp(), id = G.open({ name: "Contoso East Africa Ltd", country: "KE", currency: "KES", decimals: 2, day: "2027-01-01" }, "ada").id!;
  assert.deepEqual(gvGuess("open_invoices", INVOICES.header), { number: "Number", customer_ref: "Customer ref", issued_on: "Issued on", due_on: "Due on", amount: "Amount" });
  assert.deepEqual(gvMapped({ ...OPENING, by: "" } as GvFile).rows[0], ["1020", "1,250,000.00", ""]);
  assert.equal(G.open({ name: "x", country: "KE", currency: "KES", decimals: 2, day: "2027-02-30" }, "ada").why, "gv_why_details");   // no such day
  for (const f of [CUSTOMERS, SUPPLIERS, BILLS, OPENING]) G.addFile(id, f, "ada");
  // an invoice for a customer who is not there, one with letters for an amount: 180,000 + 120,000 = 300,000, not the 480,000 owed
  G.addFile(id, { ...INVOICES, rows: [INVOICES.rows[0]!, INVOICES.rows[1]!, ["INV-103", "C9", "2026-12-28", "", "18O000"]] }, "ada");
  const bad = G.check(id).find((c) => c.kind === "open_invoices")!;
  assert.deepEqual(bad.errors.map((e) => [e.row, e.column, e.issue]), [[3, "amount", "bad_amount"], [3, "customer_ref", "unknown_ref"], [0, "amount", "not_the_account"]]);
  assert.equal(G.rehearse(id, "ada").why, "gv_why_errors");
  G.addFile(id, INVOICES, "ada");
  // stock counted 10 sacks short: 610,000 against 620,000 in the books
  G.addFile(id, ITEMS, "ada"); G.addFile(id, { ...ON_HAND, rows: [["RICE-50", "NAIROBI", "390", "1000.00"], STOCK_ROWS[1]!] }, "ada");
  assert.deepEqual(G.check(id).find((c) => c.kind === "opening_stock")!.errors.map((e) => e.issue), ["not_the_account"]); G.addFile(id, ON_HAND, "ada");
  // the old system's own report said 2,650,000 of deals; the file holds 2,550,000: 100,000 apart
  for (const f of CRM_FILES(265_000_000)) G.addFile(id, f, "ada");
  assert.equal(G.rehearse(id, "ada").why, "gv_why_differs");
  const l = G.plan(id)!.rehearsals.at(-1)!.lines.find((x) => !x.ok)!;
  assert.deepEqual([l.kind, l.want.sums["amount"]! - l.got.sums["amount"]!], ["deals", 10_000_000]);
  assert.equal(G.approve(id, "max").why, "gv_why_rehearse"); assert.equal(G.cutOver(id, "ada").why, "gv_why_approve");
  G.addFile(id, CRM_FILES(255_000_000)[3]!, "ada"); assert.equal(G.rehearse(id, "ada").ok, true);
  assert.equal(real.L.entries.length + real.C.accounts.length, 0);                                    // rehearsing never touched the real records
  assert.equal(G.approve(id, "ada").why, "gv_why_role"); assert.equal(G.approve(id, "ruth").ok, true);
  G.addFile(id, CRM_FILES(255_000_000)[3]!, "ada"); assert.equal(G.cutOver(id, "ada").why, "gv_why_approve");   // a file touched after approval
});

test("PLT-01: the books and the customer records arrive once, whole, and agree with the old system", () => {
  const { G, real, id } = moved(), { L, C, deals, leads, S } = real;
  assert.deepEqual(G.plan(id)!.cut!.lines.map((l) => [l.kind, l.ok]), ["customers", "suppliers", "open_invoices", "open_bills", "opening_balances", "stock_items", "opening_stock", "accounts", "contacts", "leads", "deals", "activities", "cases", "campaigns", "consents"].map((k) => [k, true]));
  assert.deepEqual(["1020", "1100", "1200", "1500", "2000", "2100", "2600", "3000"].map((a) => Math.abs(L.balance(a))), [125_000_000, 48_000_000, 62_000_000, 90_000_000, 35_000_000, 8_500_000, 100_000_000, 181_500_000]);
  assert.deepEqual(L.openItems("customers", "2027-01-01").items.map((i) => [i.party, i.no, i.open]), [["Lakeside Clinics", "INV-103", 18_000_000], ["Savanna Foods", "INV-101", 18_000_000], ["Savanna Foods", "INV-102", 12_000_000]]);
  assert.deepEqual([C.accounts.length, C.contacts.length, leads.leads.length, deals.deals.length, S.cases.length, C.past.length], [3, 4, 2, 3, 2, 5]);   // 3 activities and 2 campaigns
  assert.equal(C.account(C.accountNamed("Savanna Foods Mombasa", "KE")!.parent!)!.name, "Savanna Foods");   // the branch came first in the file
  const p = (n: string) => C.contacts.find((c) => c.name === n)!.id;
  assert.deepEqual([C.mayContact(p("Riya Shah"), "email", true), C.mayContact(p("Dana Kip"), "email", true), C.mayContact(p("Dana Kip"), "phone", true)], [false, true, false]);   // the newest answer counts, whatever the file's order
  assert.deepEqual(deals.deals.map((d) => [d.name, d.stage, d.amount]), [["Cold store", "proposal", 150_000_000], ["Clinic beds", "qualified", 80_000_000], ["Spare parts", "won", 25_000_000]]);
  assert.deepEqual(real.K.stockList().map((x) => [x.sku, x.onHand, x.value]), [["OIL-5", 1_100_000, 22_000_000], ["RICE-50", 400_000, 40_000_000]]);
  const n = L.entries.length; assert.equal(G.cutOver(id, "ada").ok, true); assert.deepEqual([L.entries.length, C.contacts.length], [n, 4]);   // pressed twice, nothing doubles
  assert.equal(G.addFile(id, CUSTOMERS, "ada").why, "gv_why_moved");
});

/** January in both systems: a sale of 100,000 on credit and rent of 40,000 paid from the bank. */
function january(s: ReturnType<typeof moved>): void {
  const { L } = s.real;
  assert.equal(L.sale({ date: "2027-01-10", net: 10_000_000, taxBp: 0, way: "credit", ref: "INV-104", by: "ada", customer: "Savanna Foods", due: "2027-02-09" }).ok, true);
assert.equal(L.expense({ date: "2027-01-31", account: "6000", net: 4_000_000, taxBp: 0, way: "bank", ref: "Rent", by: "ada" }).ok, true);
}
test("PLT-01: a month side by side; a difference needs a reason and a second person", () => {
  const s = moved(), { G, id } = s; january(s);
  // old system: income 100,000; costs 42,000 (it still books 2,000 of a cancelled cleaning contract); profit 58,000;
  // bank 1,250,000 - 40,000 = 1,210,000; customers 480,000 + 100,000 = 580,000; suppliers 350,000
  const old: [string, number, string?][] = [["income", 10_000_000], ["costs", 4_200_000, "The old system still books the cancelled cleaning contract"], ["profit", 5_800_000, "The same 2,000 of cleaning"], ["bank", 121_000_000], ["receivables", 58_000_000], ["payables", 35_000_000]];
  for (const [measure, v, reason] of old) assert.equal(G.side(id, { month: "2027-01", measure, old: v, ...(reason ? { reason } : {}) }, "ada").ok, true);
  assert.deepEqual(G.plan(id)!.sides.map((x) => [x.measure, x.now! - x.old]), [["income", 0], ["costs", -200_000], ["profit", 200_000], ["bank", 0], ["receivables", 0], ["payables", 0]]);
  assert.equal(G.parallelDone(id), false); assert.equal(G.acceptSide(id, "2027-01", "costs", "ada").why, "gv_why_role");
  assert.equal(G.acceptSide(id, "2027-01", "costs", "max").ok, true); assert.equal(G.acceptSide(id, "2027-01", "profit", "max").ok, true); assert.equal(G.parallelDone(id), true);
  s.real.L.sale({ date: "2027-01-30", net: 100, taxBp: 0, way: "credit", ref: "LATE", by: "ada", customer: "Savanna Foods", due: "2027-02-09" });
  assert.equal(G.parallelDone(id), false);                                                                       // a late entry reopens the comparison
});

test("PLT-01: the country pack goes on only after every review, and a change in the law stops a go-live until it is done", () => {
  const { G, clock } = setUp();
  assert.equal(G.switchOn("KE", "ruth").why, "gv_why_review_first");
  assert.equal(G.review("KE", "tax", "Letter 14 of 5 January", "leo").why, "gv_why_reviewer"); assert.equal(G.review("KE", "tax", "", "ana").why, "gv_why_reference");
  for (const [a, who] of [["tax", "ana"], ["invoicing", "ana"], ["banking", "ana"], ["payroll", "hana"]] as const) assert.equal(G.review("KE", a, `Memo on ${a}`, who).ok, true);
  assert.equal(G.switchOn("KE", "ruth").why, "gv_why_review_first"); G.review("KE", "privacy", "Opinion 3", "leo");
  const law = G.addLaw({ country: "KE", area: "invoicing", title: "New invoice format", source: "Notice 9 of 2026", from: "2027-01-20" }, "ana").id!;
  assert.equal(G.soon("KE").length, 1); clock.at = T0 + 20 * DAY;                                               // 24 January: in force since the 20th
  assert.equal(G.switchOn("KE", "ruth").why, "gv_why_law_late"); assert.equal(G.doneLaw(law, "ruth").why, "gv_why_assess");
  assert.equal(G.assessLaw(law, true, "Two more boxes on the invoice", "leo").why, "gv_why_reviewer"); G.assessLaw(law, true, "Two more boxes on the invoice", "ana");
  assert.equal(G.doneLaw(law, "ruth").ok, true); assert.equal(G.switchOn("KE", "ada").why, "gv_why_role"); assert.equal(G.switchOn("KE", "ruth").ok, true);
});

function trust(clock: { at: number }): LiveTrust {
  const T = new LiveTrust(() => clock.at, { id: "ruth", name: "Ruth", entity: "HQ", country: "US", factors: ["security_key"] }, ["sup-1"]);
  T.askSso("ruth"); T.ssoAnswer("live", "dir-77");
  T.directory([{ do: "add", id: "max", name: "Max", entity: "KE01", country: "KE" }, { do: "add", id: "ada", name: "Ada", entity: "KE01", country: "KE" }, { do: "add", id: "ana", name: "Ana", entity: "HQ", country: "US" }]);
  return T;
}
test("PLT-01: own sign-in, access with an end day, rules that only take away, and the access review", () => {
  const clock = { at: T0 }, T = trust(clock);
  assert.equal(new LiveTrust(() => T0, { id: "o", name: "O", entity: "", country: "", factors: [] }).directory([]).why, "gv_why_sso");   // nobody comes in before the partner's yes
  assert.equal(T.grant("max", "manager", 400, "ruth").why, "gv_why_days"); assert.equal(T.grant("max", "manager", 120, "ruth").ok, true); assert.equal(T.grant("ada", "accountant", 30, "max").ok, true); assert.equal(T.grant("ana", "accountant", 365, "ruth").ok, true);
  assert.equal(T.grant("max", "owner", 10, "max").why, "gv_why_own");
  assert.equal(T.requireSso(true, "max", "ruth").why, "gv_why_keeps"); assert.equal(T.requireSso(true, "ruth", "ruth").ok, true);
  T.addFactor("ada", "passkey"); assert.equal(T.signIn("ada", { factor: "passkey", sso: false }).why, "gv_why_sso"); assert.equal(T.signIn("ada", { factor: "text", sso: true }).why, "gv_why_factor");
  for (const w of ["ada", "max", "ana"]) assert.equal(T.signIn(w, { factor: "passkey", sso: true }).ok, true);
  assert.equal(T.signIn("ruth", { factor: "security_key", sso: false }).ok, true);                               // the owner who can always come in
  T.addRule({ area: "acc", perm: "post", attribute: "amount", allow: [], most: 50_000_000 }, "ruth"); T.addRule({ area: "acc", perm: "post", attribute: "entity", allow: ["own"], most: null }, "ruth");
  assert.equal(T.decide("ada", "acc", "post", { amount: 50_000_000, entity: "KE01" }).ok, true);                 // exactly 500,000.00, own company
  assert.equal(T.decide("ada", "acc", "post", { amount: 50_000_001, entity: "KE01" }).why, "gv_why_rule"); assert.equal(T.decide("ada", "acc", "post", { amount: 1, entity: "HQ" }).why, "gv_why_rule");
  assert.equal(T.decide("ada", "acc", "post", { entity: "KE01" }).why, "gv_why_rule"); assert.equal(T.decide("ada", "acc", "approve", {}).why, "gv_why_right");
  T.directory([{ do: "suspend", id: "ana" }]); assert.equal(T.decide("ana", "acc", "view").why, "gv_why_signed_out");
  assert.equal(T.reviewed(), false); const rv = T.openReview("max").id!, g = (w: string) => T.grants.find((x) => x.who === w && x.ended === null)!.id;
  assert.equal(T.answer(rv, g("max"), true, "max").why, "gv_why_own"); assert.equal(T.answer(rv, g("ada"), true, "max").ok, true); assert.equal(T.answer(rv, g("max"), true, "ruth").ok, true);
  assert.equal(T.answer(rv, "gr-0", true, "max").why, "gv_why_role");
  // the only owner cannot be reviewed by anyone else, so a second owner answers for her
  T.directory([{ do: "add", id: "omar", name: "Omar", entity: "HQ", country: "US" }]); T.grant("omar", "owner", 365, "ruth"); assert.equal(T.answer(rv, "gr-0", true, "omar").ok, true); assert.equal(T.reviewed(), true);
  clock.at += 30 * DAY; assert.equal(T.decide("ada", "acc", "view").why, "gv_why_signed_out");                    // 30 days later her access has ended
  assert.equal(T.log.broken(), 0); assert.ok(T.log.lines.some((l) => l.what === "refused")); T.log.lines[5]!.ref = "changed"; assert.equal(T.log.broken(), 6);
});

test("PLT-01: LynkOmni's support comes in only when approved, for minutes, and every look is written down", () => {
  const clock = { at: T0 }, T = trust(clock); T.grant("max", "manager", 120, "ruth");
  assert.equal(T.askSupport({ reason: "fault", note: "Stock report is empty", areas: ["stock"], minutes: 121 }, "sup-1").why, "gv_why_minutes"); assert.equal(T.askSupport({ reason: "fault", note: "x", areas: ["stock"], minutes: 5 }, "ada").why, "gv_why_role");
  const s = T.askSupport({ reason: "fault", note: "Stock report is empty", areas: ["stock"], minutes: 60 }, "sup-1").id!;
  assert.equal(T.openSupport(s, "passkey", "sup-1").why, "gv_why_state"); assert.equal(T.answerSupport(s, true, 90, "max").why, "gv_why_minutes"); assert.equal(T.answerSupport(s, true, 30, "sup-1").why, "gv_why_role");
  T.answerSupport(s, true, 30, "max"); assert.equal(T.openSupport(s, "text", "sup-1").why, "gv_why_factor"); T.openSupport(s, "security_key", "sup-1");
  assert.equal(T.supportLook(s, "stock", "item-4", "sup-1").ok, true); assert.equal(T.supportLook(s, "hr", "pay", "sup-1").why, "gv_why_right");
  clock.at += 30; assert.equal(T.supportLook(s, "stock", "item-5", "sup-1").why, "gv_why_state");                  // the 30th minute is over
  assert.deepEqual([T.support[0]!.state, T.support[0]!.views.length], ["ended", 1]); assert.equal(T.log.broken(), 0);
});

test("PLT-01: own fields, an own kind of record and an industry pack move from the test copy only when approved, and can be put back", () => {
  const X = new LiveShape(PEOPLE, () => T0, (rec) => (rec === "accounts" ? ["A1", "A2", "A3"] : rec === "deals" ? ["D1"] : []));
  assert.equal(X.addPack("manufacturing", "ada").ok, true); assert.equal(X.addField("accounts", { label: "Route number", type: "number", required: true }, "ada").ok, true);
  X.addObject("Cold room", "ada"); X.addField("cold_room", { label: "Size", type: "number", required: true }, "ada"); X.addField("cold_room", { label: "Customer", type: "link", to: "accounts" }, "ada");
  assert.deepEqual(X.live.objects, []); assert.equal(X.addRecord("cold_room", { size: "20" }, "ada").why, "gv_why_kind");       // nothing real has changed
  const n1 = Number(X.send("Set up Kenya", "ada").id); assert.deepEqual(X.versions[0]!.tried!.problems.map((p) => p.id), ["A1", "A2", "A3"]);   // three accounts have no route number yet
  assert.equal(X.approve(n1, "max").why, "gv_why_tried"); X.addField("accounts", { label: "Route number", type: "number" }, "ada");   // still there: refused
  X.retireField("accounts", "route_number", "ada"); X.addField("accounts", { label: "Route number", type: "number" }, "ada");
  const n2 = Number(X.send("Route number may be empty", "ada").id); assert.equal(X.approve(n2, "ada").why, "gv_why_role"); assert.equal(X.move(n2, "ada").why, "gv_why_approve"); assert.equal(X.approve(n2, "max").ok, true); assert.equal(X.move(n2, "ada").ok, true);
  assert.deepEqual([X.live.stages["proposal"], X.live.fields["deals"]!.map((f) => f.id), X.live.pages.includes("mk_orders")], [5000, ["yearly_volume", "sample_needed"], true]);
  assert.equal(X.setValue("accounts", "A1", "route_number", "12a", "ada").why, "gv_why_value"); assert.equal(X.setValue("accounts", "A1", "route_number", "12", "ada").ok, true);
  assert.equal(X.addRecord("cold_room", { size: "20", customer: "A9" }, "ada").why, "gv_why_value"); assert.equal(X.addRecord("cold_room", { size: "20", customer: "A1" }, "ada").id, "cold_room-1");
  X.retireField("accounts", "route_number", "ada"); assert.equal(X.addField("accounts", { label: "Route number", type: "text" }, "ada").why, "gv_why_holds");   // it holds 12: never another type
  const n3 = Number(X.send("No more routes", "ada").id); X.approve(n3, "max"); X.versions[n3 - 1]!.set.stages["proposal"] = 9999; assert.equal(X.move(n3, "ada").why, "gv_why_changed"); X.versions[n3 - 1]!.set.stages["proposal"] = 5000;
  assert.equal(X.move(n3, "ada").ok, true); assert.equal(X.putBack(n2, "Routes are needed again", "max").ok, true); assert.equal(X.values["accounts"]!["A1"]!["route_number"], "12");
});

test("PLT-01: an outside app is reviewed, reaches only what was agreed, and gets signed notices that arrive once", () => {
  const clock = { at: T0 }; let r = 0; const A = new LiveApps(() => clock.at, () => `${"k".repeat(40)}${++r}`, (m, practice, s) => ({ m, practice, s }), ["rev-1"], (w, m) => w === "ruth" && m === "KE01");
  const app = A.create({ name: "Route planner", scopes: ["deals.read"], reasons: { "deals.read": "Plans visits to customers with open deals" }, privacy: "https://route.example/privacy", contact: "help@route.example" }, "dev").id!;
  assert.deepEqual(A.missing(app), ["sandbox_tests"]); assert.equal(A.key(app, false, "dev").why, "gv_why_listed");
  const t = A.key(app, true, "dev").key!; assert.deepEqual(A.call(t, "2026-12", "KE01", "deals.read").body, { m: "KE01", practice: true, s: "deals.read" });   // practice records only
  A.submit(app, "dev"); assert.equal(A.decide(app, true, "ok", "dev").why, "gv_why_role"); A.decide(app, true, "Asks for one thing and says why", "rev-1");
  const k = A.key(app, false, "dev").key!; assert.ok(!JSON.stringify(A.keys).includes(k)); assert.equal(A.call(k, "2026-12", "KE01", "deals.read").why, "gv_why_agree");
  assert.equal(A.agree(app, "KE01", ["deals.read"], "ada").why, "gv_why_role"); assert.equal(A.agree(app, "KE01", ["invoices.read"], "ruth").why, "gv_why_scope"); A.agree(app, "KE01", ["deals.read"], "ruth");
  assert.equal(A.call(k, "2026-12", "KE01", "deals.read").ok, true); assert.equal(A.call(k, "2026-12", "UG01", "deals.read").why, "gv_why_agree"); assert.equal(A.call(k, "2025-01", "KE01", "deals.read").why, "gv_why_version");
  for (const u of ["http://route.example/in", "https://10.0.0.4/in", "https://app.internal/in", "https://a:b@route.example/in"]) assert.equal(A.addPlace(app, "KE01", u, ["deal.stage_changed"], "dev").why, "gv_why_address");
  const p = A.addPlace(app, "KE01", "https://route.example/in", ["deal.stage_changed"], "dev"), secret = p.secret!;
  assert.equal(A.tell("KE01", "deal.stage_changed", "e1", { deal: "D1", contact_email: "x" }).why, "gv_why_personal");
  A.tell("KE01", "deal.stage_changed", "e1", { deal: "D1", to: "won" }); A.tell("KE01", "deal.stage_changed", "e1", { deal: "D1", to: "won" }); assert.equal(A.notices.length, 1);
  assert.equal(hkMac(secret, "1.a.b"), createHmac("sha256", secret).update("1.a.b").digest("hex"));               // the same as Node's own
  const seen = new Set<string>(), got: string[] = []; let answer = 500;
  const send = (_u: string, h: Record<string, string>, body: string): number => { got.push(hkCheck(secret, h["LynkOmni-Notice"]!, h["LynkOmni-Signature"]!, body, clock.at * 60, seen)); return answer; };
  A.deliver(send); assert.equal(A.notices[0]!.next, T0 + 1); clock.at = T0 + 1; answer = 200; A.deliver(send); A.deliver(send);
  assert.deepEqual([got, A.notices[0]!.state], [["take", "again"], "sent"]);                                      // the app took it once although it came twice
  assert.equal(hkCheck(secret, "e", hkSign("other", "e", 100, "{}"), "{}", 100, new Set()), "forged"); assert.equal(hkCheck(secret, "e", hkSign(secret, "e", 100, "{}"), "{}", 401, new Set()), "old");   // 301 seconds
  // never answered: first try, then after 1, 5, 30, 120 and 720 minutes: six tries, 876 minutes, then a person decides
  A.tell("KE01", "deal.stage_changed", "e2", { deal: "D2" }); answer = 500; const from = clock.at; while (A.notices[1]!.state === "waiting") { clock.at = A.notices[1]!.next!; A.deliver(send); }
  assert.deepEqual([A.notices[1]!.tries.length, clock.at - from], [6, 876]); assert.equal(A.again(A.notices[1]!.id, "ruth").ok, true);
  A.addVersion("2027-06", "rev-1"); assert.equal(A.call(k, "2026-12", "KE01", "deals.read").ends, Math.floor(Date.UTC(2028, 0, 4, 22, 37) / 60_000));   // 4 January 08:00 + 1 + 876 minutes, a year on
  A.withdraw(app, "KE01", "ruth"); assert.equal(A.call(k, "2026-12", "KE01", "deals.read").why, "gv_why_agree"); assert.equal(A.notices[1]!.state, "stopped"); assert.equal(A.log.broken(), 0);
});

test("PLT-01: the restore drill is timed, counts every record, and going live waits for every gate", () => {
  const s = moved(), { G, id, clock, real } = s; january(s);
  const books = { id: "books", copy: () => real.L.snapshot(), inside: (t: string) => LiveBooks.restore(real.L.people, t).entries.map((e) => ({ id: e.id, print: chPrint([e.date, e.lines]) })) };
  const crm = { id: "crm", copy: () => JSON.stringify([real.C.accounts, real.C.contacts]), inside: (t: string) => (JSON.parse(t) as { id: string }[][]).flat().map((x) => ({ id: x.id, print: chPrint(x) })) };
  const R = new LiveRestore([books, crm], () => clock.at); assert.equal(R.keep(), 2);
  // a record made after the last copy is lost: that drill fails and says which
  clock.at += 10; const e = real.L.sale({ date: "2027-01-31", net: 500, taxBp: 0, way: "credit", ref: "X", by: "ada", customer: "Savanna Foods", due: "2027-02-28" }).id!;
  const d1 = R.start(clock.at, "automation"); R.end(d1); assert.deepEqual([R.drills[0]!.ok, R.drills[0]!.lines[0]!.lost], [false, [e]]);
  clock.at += 5; assert.equal(R.keep(), 1); const failed = clock.at + 12; clock.at = failed + 3;                  // the failure is 12 minutes after the copies
  const d2 = R.start(failed, "automation"); clock.at = failed + 95; R.end(d2); const d = R.drills[1]!;
  // opening, sale, rent and the last sale: 4 journals; 3 accounts and 4 contacts: 7
  assert.deepEqual([d.lines.map((l) => [l.before, l.after, l.lost.length, l.doubled.length, l.changed.length]), d.point, d.time, d.ok], [[[4, 4, 0, 0, 0], [7, 7, 0, 0, 0]], 12, 95, true]);
  assert.equal(R.proven(), false); assert.equal(R.witness(d2, "automation").why, "gv_why_own"); R.witness(d2, "johnny"); assert.equal(R.proven(), true);
  R.copies.at(-1)!.text = "[]"; assert.equal(R.start(failed, "automation") && R.drills[2]!.lines[0]!.copyAt !== failed - 12, true);   // a damaged copy is never used
  const T = trust(clock), gates = [{ id: "access", done: () => T.reviewed() }, { id: "restore", done: () => R.proven() }];
  assert.equal(G.goLive(id, "ruth", gates).why, "gv_why_gates"); assert.deepEqual(G.gates(id, gates).map((g) => g.ok), [true, false, false, false, true]);
  for (const [m, v] of [["income", 10_000_500], ["costs", 4_000_000], ["profit", 6_000_500], ["bank", 121_000_000], ["receivables", 58_000_500], ["payables", 35_000_000]] as const) G.side(id, { month: "2027-01", measure: m, old: v }, "ada");
  for (const [a, w] of [["tax", "ana"], ["invoicing", "ana"], ["banking", "ana"], ["payroll", "hana"], ["privacy", "leo"]] as const) G.review("KE", a, "Memo", w); G.switchOn("KE", "ruth");
  T.directory([{ do: "add", id: "omar", name: "Omar", entity: "HQ", country: "US" }]); T.grant("omar", "owner", 365, "ruth"); const rv = T.openReview("ruth").id!; for (const g of T.grants) T.answer(rv, g.id, true, g.who === "ruth" ? "omar" : "ruth");
  assert.deepEqual(G.gates(id, gates).map((g) => g.ok), [true, true, true, true, true]); assert.equal(G.goLive(id, "ada", gates).why, "gv_why_role"); assert.equal(G.goLive(id, "ruth", gates).ok, true); assert.equal(G.log.broken(), 0);
});
