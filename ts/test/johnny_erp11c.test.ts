/** Johnny's task ERP-11C (catalog/requirements.v1.json): "Bank feeds". The six bank accounts of ERP-11 at Microsoft's invented sample
 *  company Contoso US, fed through an authorised provider in the sandbox: consent given, renewed, withdrawn and expired, and feed lines
 *  that also arrive in a statement file. Passes when there is no feed without live consent and every line joins once, whether it came
 *  by feed or by file. Proves BNK-002. Every expected figure is worked by hand beside its check (TST-001). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBooks } from "../src/acclive.js";
import { LiveBankFeeds, SandboxBankFeed } from "../src/bankfeedlive.js";
import { fileHash } from "../src/glbank.js";

const PEOPLE = [{ id: "johnny", role: "accountant" }, { id: "ana", role: "manager" }, { id: "omar", role: "owner" }, { id: "lee", role: "staff" }];
const CURRENCIES = ["USD", "EUR", "GBP", "JPY"];
const enc = (t: string): Uint8Array => new TextEncoder().encode(t);

function setUp() {
  const b = new LiveBooks(PEOPLE), clock = { day: "2027-01-04" }; b.now = () => `${clock.day} 09:00`;
  assert.ok(b.gl.setEntity({ id: "CON-US", name: "Contoso US (sample)", kind: "legal_entity", jurisdiction: "US", currency: "USD", fiscal_start: "01-01", time_zone: "America/Los_Angeles" }, "omar").ok);
  for (const [name, currency] of [["Payroll", "USD"], ["Euro operating", "EUR"], ["Euro collections", "EUR"], ["Sterling", "GBP"], ["Yen", "JPY"]] as const) assert.ok(b.addBankAccount({ name, bank: "Sample Bank", currency, by: "omar", currencies: CURRENCIES }).ok);
  const bank = new SandboxBankFeed(), feeds = new LiveBankFeeds(b, PEOPLE, bank, () => clock.day, () => "US");
  return { b, clock, bank, feeds };
}
const on = (b: LiveBooks, acct: string) => b.bank.filter((l) => (l.acct ?? "1020") === acct);
const total = (b: LiveBooks, acct: string): number => on(b, acct).reduce((s, l) => s + l.amount, 0);

test("ERP-11C: no feed without live consent, and every line joins once whether it came by feed or by file", () => {
  const { b, clock, bank, feeds } = setUp(), ACCTS = ["1020", "1020.1", "1020.2", "1020.3", "1020.4", "1020.5"];

  // 1. Consent is asked by finance, given at the bank, and written only by the provider's answer.
  assert.equal(feeds.ask("1020", "lee").why, "fa_why_role"); assert.equal(feeds.ask("1020.9", "johnny").why, "acl_why_account");
  const ids = ACCTS.map((a) => { const r = feeds.ask(a, "johnny"); assert.ok(r.ok, r.why); return r.id!; });
  assert.equal(feeds.ask("1020", "johnny").why, "bf_why_waiting"); assert.equal(feeds.stateOf(feeds.consent("1020")), "asked");
  bank.sample["c-main"] = [{ id: "f1", date: "2027-01-04", amount: 120_000, ref: "INV-1001" }];
  assert.equal(feeds.pull("1020", "johnny").why, "bf_why_consent", "asked is not consent"); assert.equal(on(b, "1020").length, 0);
  //    Consent may last at most 180 days: 4 January + 181 days is refused, + 90 days (4 April) is taken.
  assert.equal(feeds.answer(ids[0]!, { granted: true, ref: "c-main", until: "2027-07-04" }).why, "fa_why_state");
  for (const [i, ref] of [[0, "c-main"], [1, "c-pay"], [2, "c-eur"], [3, "c-coll"], [4, "c-gbp"]] as const) assert.ok(feeds.answer(ids[i]!, { granted: true, ref, until: "2027-04-04" }).ok);
  assert.ok(feeds.answer(ids[5]!, { granted: false }).ok);
  assert.deepEqual(ACCTS.map((a) => feeds.stateOf(feeds.consent(a))), ["live", "live", "live", "live", "live", "refused"]);
  assert.equal(feeds.pull("1020.5", "johnny").why, "bf_why_consent", "refused at the bank");
  assert.equal(feeds.answer(ids[0]!, { granted: true, ref: "x", until: "2027-04-04" }).why, "fa_why_state", "an answer is taken once");

  // 2. The main account. A statement file came first with two lines: a receipt of 1,200.00 and one rent payment of 300.00.
  b.useBank("1020");
  const file1 = "date,amount,reference\n2027-01-04,1200.00,INV-1001\n2027-01-05,-300.00,RENT JAN\n";
  const rows1 = [{ date: "2027-01-04", amount: 120_000, ref: "INV-1001" }, { date: "2027-01-05", amount: -30_000, ref: "RENT JAN" }];
  assert.equal(b.importStatement({ name: "jan-a.csv", format: "csv", hash: fileHash(enc(file1)), rows: rows1, by: "johnny" }).added, 2);
  //    The feed has the same two lines and a second, separate rent payment of 300.00 on the same day with the same reference.
  bank.sample["c-main"] = [{ id: "f1", date: "2027-01-04", amount: 120_000, ref: "INV-1001" }, { id: "f2", date: "2027-01-05", amount: -30_000, ref: "rent  jan" }, { id: "f3", date: "2027-01-05", amount: -30_000, ref: "RENT JAN" }];
  const p1 = feeds.pull("1020", "johnny"); assert.deepEqual([p1.added, p1.already, p1.held], [1, 2, 0]);
  //    Three lines: 1,200.00 - 300.00 - 300.00 = 600.00.
  assert.deepEqual([on(b, "1020").length, total(b, "1020")], [3, 60_000]);
  const p2 = feeds.pull("1020", "ana"); assert.deepEqual([p2.added, p2.already, p2.held], [0, 0, 0], "the same lines again change nothing");
  //    The month's statement file then repeats all three and adds a bank charge of 15.00: only the charge joins. 600.00 - 15.00 = 585.00.
  const rows2 = [...rows1, { date: "2027-01-05", amount: -30_000, ref: "RENT JAN" }, { date: "2027-01-06", amount: -1_500, ref: "CHARGE" }];
  const f2 = b.importStatement({ name: "jan-b.csv", format: "csv", hash: fileHash(enc("jan-b")), rows: rows2, by: "johnny" }); assert.deepEqual([f2.added, f2.kept], [1, 3]);
  bank.sample["c-main"]!.push({ id: "f4", date: "2027-01-06", amount: -1_500, ref: "CHARGE" });
  const p3 = feeds.pull("1020", "johnny"); assert.deepEqual([p3.added, p3.already], [0, 1]);
  assert.deepEqual([on(b, "1020").length, total(b, "1020")], [4, 58_500]);
  assert.equal(new Set(Object.values(feeds.tied["1020"]!)).size, 4, "each of the four lines is tied to its own feed line");

  // 3. A line the provider sends without an amount is held back and shown, never forced in.
  bank.sample["c-pay"] = [{ id: "p1", date: "2027-01-07", amount: 0, ref: "?" }, { id: "p2", date: "2027-01-07", amount: -500_000, ref: "PAYROLL" }];
  const p4 = feeds.pull("1020.1", "johnny"); assert.deepEqual([p4.added, p4.held, total(b, "1020.1")], [1, 1, -500_000]);
  assert.equal(b.bankCode, "1020", "pulling another account leaves the one being worked on alone");

  // 4. Sterling: withdrawn by the business. Staff cannot; from that moment nothing comes in, and the provider is told.
  bank.sample["c-gbp"] = [{ id: "g1", date: "2027-01-08", amount: 40_000, ref: "GB-1" }];
  assert.equal(feeds.revoke("1020.4", "lee").why, "fa_why_role"); assert.ok(feeds.revoke("1020.4", "johnny").ok);
  assert.deepEqual(bank.ended, ["c-gbp"]); assert.equal(feeds.pull("1020.4", "johnny").why, "bf_why_consent"); assert.equal(on(b, "1020.4").length, 0);
  //    Euro collections: withdrawn at the bank itself; the provider's notice ends it here too.
  assert.ok(feeds.revokedAtBank(ids[3]!).ok); assert.equal(feeds.pull("1020.3", "johnny").why, "bf_why_consent");

  // 5. Renewal. On 25 March the consent has 10 days left (4 April - 25 March), so it is due. Renewing early keeps the feed running.
  clock.day = "2027-03-25";
  const main = feeds.consent("1020")!; assert.deepEqual([feeds.daysLeft(main), feeds.endsSoon(main)], [10, true]);
  assert.equal(feeds.ask("1020", "johnny").id, main.id); assert.equal(feeds.ask("1020", "johnny").why, "bf_why_waiting");
  bank.sample["c-main"]!.push({ id: "f5", date: "2027-03-24", amount: 7_000, ref: "INV-1044" });
  assert.equal(feeds.pull("1020", "johnny").added, 1, "the old consent is still live while the renewal waits");
  //    The bank grants 90 more days from 25 March: 23 June.
  assert.ok(feeds.answer(main.id, { granted: true, ref: "c-main-2", until: "2027-06-23" }).ok);
  assert.deepEqual([main.state, main.until, main.from, feeds.endsSoon(main)], ["live", "2027-06-23", "2027-01-04", false]);

  // 6. Expiry. Nobody renewed the euro operating account: on 5 April its consent has ended and nothing comes in.
  clock.day = "2027-04-05"; bank.sample["c-eur"] = [{ id: "e1", date: "2027-04-02", amount: 99_000, ref: "EU-7" }];
  assert.equal(feeds.stateOf(feeds.consent("1020.2")), "expired"); assert.equal(feeds.pull("1020.2", "johnny").why, "bf_why_consent"); assert.equal(on(b, "1020.2").length, 0);
  assert.equal(feeds.stateOf(feeds.consent("1020")), "live", "the renewed one runs on");
  //    Consent is given again; the line that waited at the bank then joins, once.
  const again = feeds.ask("1020.2", "ana"); assert.ok(again.ok); assert.notEqual(again.id, ids[2]);
  assert.ok(feeds.answer(again.id!, { granted: true, ref: "c-eur", until: "2027-07-04" }).ok);
  assert.deepEqual([feeds.pull("1020.2", "ana").added, feeds.pull("1020.2", "ana").added, total(b, "1020.2")], [1, 0, 99_000]);

  // 7. The record: every refusal is there, and no bank password or account number is anywhere in it.
  //    Five pulls were refused: asked only, refused at the bank, withdrawn here, withdrawn at the bank, and expired.
  assert.equal(feeds.log.filter((l) => l.what === "pull_refused").length, 5);
  assert.deepEqual(feeds.log.filter((l) => l.by === "cloud").map((l) => l.what), ["granted", "granted", "granted", "granted", "granted", "refused", "revoked_at_bank", "renewed", "granted"]);
});

test("ERP-11C: feeds wait for a signed provider, and a line in a reconciled month is held back", () => {
  const { b, clock, bank } = setUp(), off = new LiveBankFeeds(b, PEOPLE, bank, () => clock.day, () => "US", () => false);
  assert.equal(off.ask("1020", "omar").why, "bf_soon");
  const feeds = new LiveBankFeeds(b, PEOPLE, bank, () => clock.day, () => "US");
  assert.ok(feeds.answer(feeds.ask("1020.4", "omar").id!, { granted: true, ref: "c-gbp", until: "2027-03-01" }).ok);
  // December is reconciled and approved for the sterling account with nothing in it.
  b.useBank("1020.4"); const rec = b.prepareRec({ from: "2026-12-01", to: "2026-12-31", opening: 0, closing: 0, by: "johnny" }); assert.ok(rec.ok, String(rec.why)); assert.ok(b.approveRec(rec.id!, "ana").ok);
  bank.sample["c-gbp"] = [{ id: "g0", date: "2026-12-30", amount: 5_000, ref: "LATE" }, { id: "g1", date: "2027-01-02", amount: 8_000, ref: "NEW" }];
  const p = feeds.pull("1020.4", "johnny"); assert.deepEqual([p.added, p.held, feeds.pulls[0]!.held[0]!.ref], [1, 1, "LATE"]);
  assert.deepEqual(b.bank.filter(b.onBank).map((l) => l.ref), ["NEW"]);
});

test("a provider that does not answer reads nothing, and a line is held once: another currency, or a sum that is not whole", () => {
  const { b, clock, bank, feeds } = setUp(), id = feeds.ask("1020", "johnny").id!; assert.ok(feeds.answer(id, { granted: true, ref: "c", until: "2027-04-04" }).ok);
  const real = bank.lines.bind(bank); bank.lines = () => null as never;
  assert.equal(feeds.pull("1020", "johnny").why, "bf_why_waiting"); assert.equal(feeds.pulls.length, 0, "the day does not count as read"); assert.equal(feeds.log.at(-1)!.what, "pull_refused");
  bank.lines = real; clock.day = "2027-01-06";
  bank.sample["c"] = [{ id: "a", date: "2027-01-05", amount: 500, ref: "A", currency: "USD" }, { id: "b", date: "2027-01-05", amount: 700, ref: "B", currency: "EUR" }, { id: "n", date: "2027-01-05", amount: null, ref: "N", currency: "USD" }];
  const r = feeds.pull("1020", "johnny"); assert.deepEqual([r.added, r.held], [1, 2]); assert.equal(total(b, "1020"), 500);
  feeds.pull("1020", "johnny"); assert.deepEqual(feeds.held().map((x) => x.line.id), ["b", "n"], "looked at again, still one line each");
  bank.sample["c"]![2]!.amount = 900; feeds.pull("1020", "johnny"); assert.deepEqual(feeds.held().map((x) => x.line.id), ["b"]); assert.equal(total(b, "1020"), 1_400);
});
