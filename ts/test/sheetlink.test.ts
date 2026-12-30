/** The ready text for a spreadsheet (ts/src/sheetlink.ts): the Google Sheets one is run here as it stands, on made answers. */
import { test } from "node:test"; import assert from "node:assert/strict";
import { DEVELOPERS } from "../src/developers.generated.js";
import { SHEET_SCOPES, sheetCode, sheetName } from "../src/sheetlink.js";
const KEY = "lk_live_abc";
type Page = { status?: number; body: unknown };
function google(scope: string, pages: Page[]): { cells: unknown[][]; urls: string[]; slept: number; sheet: string; heads: unknown[] } {
  const seen = { cells: [] as unknown[][], urls: [] as string[], slept: 0, sheet: "", heads: [] as unknown[] }; let i = 0;
  const sheet = { clearContents: () => { seen.cells = []; }, getRange: (_r: number, _c: number, rows: number, cols: number) => ({ setValues: (v: unknown[][]) => { assert.equal(v.length, rows); assert.ok(v.every((x) => x.length === cols)); seen.cells = v; } }) };
  const url = { ["fe" + "tch"]: (u: string, o: unknown) => { seen.urls.push(u); seen.heads.push(o); const p = pages[i++]!; return { getResponseCode: () => p.status ?? 200, getContentText: () => JSON.stringify(p.body) }; } };
  const app = { getActive: () => ({ getSheetByName: () => null, insertSheet: (n: string) => { seen.sheet = n; return sheet; } }) };
  new Function("UrlFetchApp", "SpreadsheetApp", "Utilities", `${sheetCode("Google Sheets", scope, "corner-shop", KEY)}\nupdate();`)(url, app, { sleep: () => { seen.slept += 1; } });
  return seen;
}
const sale = (id: string, currency: string, total: number | null, more = {}): object => ({ id, made_at: 1_800_000_000, currency, total_minor: total, tax_minor: 0, discount_minor: 0, returned_minor: 0, voided: false, lines: [], ...more });

test("every page is fetched, and amounts are numbers of their own currency", () => {
  const r = google("pos:sales.read", [{ body: { records: [sale("s 1", "USD", 1050), sale("s2", "RWF", 500)], next: "s2" } }, { body: { records: [sale("s3", "KWD", 1234), sale("s4", "USD", null)], next: null } }]);
  assert.deepEqual(r.urls, ["https://api.lynkomni.com/v1/pos/sales?business=corner-shop", "https://api.lynkomni.com/v1/pos/sales?business=corner-shop&after=s2"]);
  assert.deepEqual(r.heads[0], { headers: { Authorization: `Bearer ${KEY}` }, muteHttpExceptions: true });
  assert.deepEqual(r.cells[0], ["id", "made_at", "currency", "total", "tax", "discount", "returned", "voided", "lines product", "lines quantity", "lines unit", "lines total"]);
  assert.deepEqual(r.cells.slice(1).map((x) => x[3]), [10.5, 500, 1.234, ""]);   // 1050 cents = 10.50 USD; RWF has no decimals; 1234 fils = 1.234 KWD; nothing stays empty
  assert.equal((r.cells[1]![1] as Date).toISOString(), "2027-01-15T08:00:00.000Z"); assert.equal(r.sheet, "pos sales");
});
test("a sale or a journal is one row for each line, and a sum never counts its own amounts twice", () => {
  const lines = [{ product: "p1", quantity_thousandths: 1500, unit_minor: 400, total_minor: 600 }, { product: "p2", quantity_thousandths: 1000, unit_minor: 450, total_minor: 450 }];
  const r = google("pos:sales.read", [{ body: { records: [sale("s1", "USD", 1050, { lines }), sale("s2", "USD", 200)], next: null } }]).cells.slice(1);
  assert.equal(r.length, 3); assert.deepEqual(r.map((x) => x[0]), ["s1", "s1", "s2"]); assert.deepEqual(r.map((x) => x[3]), [10.5, "", 2]);
  assert.deepEqual(r[0]!.slice(8), ["p1", 1.5, 4, 6]); assert.deepEqual(r[1]!.slice(8), ["p2", 1, 4.5, 4.5]); assert.deepEqual(r[2]!.slice(8), ["", "", "", ""]);
  const b = google("accounting:books.read", [{ body: { records: [{ id: "j1", kind: "manual", currency: "JOD", lines: [{ account: "1000", debit_minor: 2500, credit_minor: 0 }, { account: "4000", debit_minor: 0, credit_minor: 2500 }] }], next: null } }]).cells;
  assert.deepEqual(b, [["id", "kind", "currency", "lines account", "lines debit", "lines credit"], ["j1", "manual", "JOD", "1000", 2.5, 0], ["j1", "manual", "JOD", "4000", 0, 2.5]]);   // 2500 fils = 2.500 JOD
});
test("no cell runs as a formula", () => {
  for (const bad of ["=1+1", "+1", "-1", "@x"]) assert.equal(google("pos:sales.read", [{ body: { records: [sale(bad, "USD", -5)], next: null } }]).cells[1]![0], `'${bad}`);
  assert.equal(google("pos:sales.read", [{ body: { records: [sale("a", "USD", -5)], next: null } }]).cells[1]![3], -0.05);
});
test("too fast waits and asks again; any other no is said, and the sheet keeps what it had", () => {
  const r = google("pos:sales.read", [{ status: 429, body: { error: { code: "too_fast" } } }, { body: { records: [], next: null } }]); assert.equal(r.slept, 1); assert.equal(r.cells.length, 1);
  assert.throws(() => google("pos:sales.read", [{ status: 403, body: { error: { code: "no_consent", fix: "Ask the business." } } }]), /Ask the business/);
});
test("both programs are written for every list a business may read, and only for reading", () => {
  const gives = DEVELOPERS.fields.gives as unknown as Record<string, Record<string, string>>; assert.ok(SHEET_SCOPES.length > 50); assert.ok(SHEET_SCOPES.includes("accounting:books.read"));
  for (const s of SHEET_SCOPES) {
    assert.ok(s.endsWith(".read")); const row = Object.fromEntries(Object.keys(gives[s]!).map((k) => [k, null]));
    const one = google(s, [{ body: { records: [{ ...row, id: "x" }], next: null } }]).cells; assert.equal(one.length, 2); assert.equal(new Set(one[0]).size, one[0]!.length, s); assert.ok(sheetName(s).length <= 100);
    const m = sheetCode("Excel", s, "corner-shop"); assert.ok(m.includes("lk_live_…")); for (const [a, b] of ["()", "[]", "{}"]) assert.equal(m.split(a!).length, m.split(b!).length, `${s} ${a}`);
    for (const k of Object.keys(row)) assert.ok(m.includes(`[${k}]?`) || m.includes(`Record.FieldOrDefault(r, "${k}", null)`), `${s} ${k}`); assert.ok(!/Content *=|POST|PATCH/.test(m));
  }
});
