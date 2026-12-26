import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
import { OfficeView } from "../src/officeview.js"; import type { RpPiece } from "../src/rianphoto.js";
const at = (p: string): URL => new URL(`../../../${p}`, import.meta.url), NAV = JSON.parse(readFileSync(at("catalog/navigation.v1.json") as never, "utf8") as string), bill = (n: string): Uint8Array => new Uint8Array(readFileSync(at(`ts/test/fixtures/rian-docs/${n}`) as never) as never);
const page = (photo?: () => ((b: Uint8Array) => Promise<RpPiece[][] | null>) | null) => new OfficeView({ t: (k: string) => k, money: String, icon: () => "", chip: (x: string) => x, nav: NAV, role: "owner", user: "u-owner", today: "2026-12-26", taxBp: () => 0, ...(photo ? { billPhoto: photo } : {}) } as never);
test("a PDF bill from an invoice program fills the draft on this device, without a reader; the person still checks", async () => {
  const v = page(); await v.acc.fileIn("of:bn:photo", "bill.pdf", bill("bill_fr.pdf")); let d = v.bn.X.drafts[0]!;
  assert.deepEqual(d.fields, { currency: "RWF", supplier: "Litware Trading SARL", number: "LT-204", date: "2026-12-14", net: 55500, tax_bp: 1800, total: 65490 }); assert.deepEqual(v.bn.X.toCheck(d.id), ["supplier", "number"]); assert.equal(d.state, "to_check");
  await v.acc.fileIn("of:bn:photo", "bill.pdf", bill("bill_en.pdf")); d = v.bn.X.drafts[1]!; assert.deepEqual([d.fields.currency, d.fields.number, d.fields.date, d.fields.net, d.fields.tax_bp, d.fields.total], ["USD", "FS-219", "2026-12-20", 125050, 1000, 137555]);
  await v.acc.fileIn("of:bn:photo", "scan.pdf", bill("scan.pdf")); assert.deepEqual(v.bn.X.drafts[2]!.fields, {});                                         // a scan holds no text: typed from the paper, as before
  assert.equal(await v.bn.fileIn("of:rd:contract", new Uint8Array()), false);
});
test("a photo is read only where the shop's own computer is, and only suggests", async () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 7]), rows: RpPiece[][] = [[{ text: "Contoso", why: "word" }], [{ text: "Total", why: "both" }, { text: "2,500", why: "check" }, { text: "RWF", why: "both" }]];
  const away = page(() => null); await away.acc.fileIn("of:bn:photo", "a.png", png); assert.deepEqual(away.bn.X.drafts[0]!.fields, {});
  const v = page(() => async () => rows); await v.acc.fileIn("of:bn:photo", "a.png", png); const d = v.bn.X.drafts[0]!; assert.deepEqual([d.fields.total, d.sure.total], [2500, 5000]); assert.ok(v.bn.X.toCheck(d.id).includes("total"));
  const cut = page(() => async () => { throw new Error("away"); }); await cut.acc.fileIn("of:bn:photo", "a.png", png); assert.deepEqual(cut.bn.X.drafts[0]!.fields, {});
});
