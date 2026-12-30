import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { OfficeView } from "../src/officeview.js";
import { RtmReader, rtmAsk, rtmDays, rtmNear, rtmPays, rtmResult, rtmStart, rtmTake, rtmValue, rtmWithUnit } from "../src/riancontract.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/rian-contract.v1.json", import.meta.url), "utf8"));
test("a contract is read the same way as in the reference", () => {
  for (const c of V.jobs) {
    const job = rtmStart(c.text, c.title, c.us); assert.deepEqual(job, c.start); if (!job.ok) continue;
    for (const s of c.steps) { assert.deepEqual(rtmAsk(job), s.prompt); rtmTake(job, s.reply); }
    assert.deepEqual(job, c.job); assert.deepEqual(rtmResult(job), c.read);
  }
  for (const [t, want] of V.days) assert.deepEqual(rtmDays(t), want, t);
  for (const [x, want] of V.pays) assert.equal(rtmPays(x), want, x); assert.ok(V.pays.some((x: unknown[]) => !x[1]));
  for (const [term, x, want] of V.near) assert.deepEqual(rtmNear(term, x), want); assert.equal(V.near[0][2].length, 3);
  for (const [t, u, want] of V.units) assert.deepEqual(rtmWithUnit(t, u, "."), want, t);
  for (const [term, q, said, dec, want] of V.values) assert.deepEqual(rtmValue(term, q, said, dec), want, q);
});
test("a finished reading is handed to LynkFiles once, for that exact file", async () => {
  const c = V.jobs[0], r = new RtmReader(), file = new Uint8Array([1, 2, 3]); let n = 0;
  assert.equal(await r.read(file, c.text, c.title, c.us, async () => c.steps[n++].reply), true); assert.equal(r.readContract(new Uint8Array([1, 2])), null);
  assert.deepEqual(r.readContract(file), c.read); assert.equal(r.readContract(file), null); assert.equal(await r.read(file, " ", "x", "y", async () => ""), false);
});
test("the owner gives a contract file to the page: LynkRian finds its terms, the person agrees what is unsure, and LynkFiles keeps a draft", async () => {
  const c = V.jobs[0]; let n = 0; const asked: string[] = [], NAV = JSON.parse(readFileSync(new URL("../../../catalog/navigation.v1.json", import.meta.url), "utf8"));
  const page = (away: boolean) => new OfficeView({ t: (k: string) => k, money: String, icon: () => "", chip: (x: string) => x, nav: NAV, role: "owner", user: "u-owner", today: "2026-12-26", taxBp: () => 0, contractModel: () => (away ? null : async (p: { user: string }) => { asked.push(p.user); return c.steps[n++].reply; }) } as never);
  const w = page(true).rd; w.who = "u-owner"; w.act("of:rd:on"); assert.match(w.draw("ag_suggest"), /id="rdDoc"[^>]* disabled/);                     // the computer is away: said, and nothing can be chosen
  const v = page(false), rd = v.rd; v.acc.books.gl.entity.name = c.us; rd.who = "u-owner"; rd.act("of:rd:on");
  assert.match(rd.draw("ag_suggest"), /accept="\.docx,\.txt,\.pdf"/); assert.equal(await rd.fileIn("of:x", new Uint8Array()), false);
  await rd.fileIn("of:rd:contract", new TextEncoder().encode(c.text), "Supply contract.txt"); assert.equal(rd.note?.ok, true, rd.note?.text); assert.equal(asked.length, 6); assert.match(asked[0]!, /Contoso Foods/);
  const s = rd.X.open("files")[0]!; assert.deepEqual([s.title, s.contract!.party, s.contract!.terms.start, s.contract!.terms.value, s.unsure], ["Supply contract", "Fabrikam Farms", "2027-03-01", 24000000, ["term_months", "renewal"]]);
  rd.act(`of:rd:yes:${s.id}`); assert.equal(rd.note?.ok, false); assert.equal(v.ct.k.contracts.length, 0);                                        // nothing is kept while a term waits
  rd.input(`of:rd:f:t${s.id}term_months`, "36"); rd.act(`of:rd:agree:${s.id}:term_months`); rd.act(`of:rd:agree:${s.id}:renewal`); rd.act(`of:rd:yes:${s.id}`); assert.equal(rd.note?.ok, true, rd.note?.text);
  const k = v.ct.k.contracts[0]!; assert.deepEqual([k.state, k.account, v.ct.k.current(k).terms.notice_days, v.ct.k.current(k).terms.renewal], ["draft", "Fabrikam Farms", 90, "auto"]);
  await rd.fileIn("of:rd:contract", new Uint8Array([0x50, 0x4b, 3, 4, 0]), "x.docx"); assert.equal(rd.note?.ok, false);                              // a broken file: said, nothing guessed
});
