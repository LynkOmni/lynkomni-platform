// In every language, for money without cents, with two and with three decimals: an answer that repeats a line of the shop's own records is checked, and one with another amount is held back.
import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync, readdirSync } from "node:fs"; import { fileURLToPath } from "node:url";
import { rhBeside, rhFinish, rhNew, rhOtherPaper, rhOtherPerson, rhSay, rhWrite } from "../src/rianchat.js"; import type { RhAnswer } from "../src/rianchat.js"; import { rqPassages } from "../src/rianrecords.js"; import { riHomeDecimal } from "../src/rian.js"; import type { RkRecords } from "../src/riantaskview.js";
const at = (p: string): string => fileURLToPath(new URL(`../../../${p}`, import.meta.url)), en = JSON.parse(readFileSync(at("web/rian/strings.en.json"), "utf8")) as Record<string, string>, TODAY = "2026-12-29";
test("a line of the records is checked and a changed amount is held back, in every language", () => {
  const langs = [["en", "US"], ["en", "DE"], ["ar", "EG"], ["ar", "TN"], ...readdirSync(at("web/rian/i18n")).map((f) => [f.slice(0, -5), ""])] as [string, string][]; let looked = 0; const wrong: string[] = [];
  for (const [lang, country] of langs) for (const [cur, places] of [["EUR", 2], ["RWF", 0], ["KWD", 3]] as const) {
    const w = lang === "en" ? en : (JSON.parse(readFileSync(at(`web/rian/i18n/${lang}.json`), "utf8")) as { texts: Record<string, string> }).texts, loc = country ? `${lang}-${country}` : lang, shown = Math.min(places, 2);
    const t = (k: string, v: Record<string, unknown> = {}): string => (w[k] ?? en[k]!).replace(/\{(\w+)\}/g, (_, x: string) => String(v[x])), money = (n: number): string => new Intl.NumberFormat(loc, { style: "currency", currency: cur, minimumFractionDigits: shown, maximumFractionDigits: shown }).format(n / 10 ** places);
    const one = 10 ** places, shop: RkRecords = { invoices: [{ id: "INV-201", customer: "Contoso", due: "2026-12-03", left: 1200 * one, currency: cur }, { id: "INV-203", customer: "Fabrikam", due: "2026-12-20", left: 90000 * one, currency: cur }], prices: [{ id: "a", name: "Rice", currency: cur, price: 2800 * one, cost: 1 }] } as RkRecords;
    const ctx = { t, money, count: (n: number) => new Intl.NumberFormat(loc).format(n), day: (d: string) => d, today: TODAY, role: "owner", canRead: ["invoices", "stock", "sales", "costs"] };
    for (const q of ["Contoso", "Rice", t("rn_rq_late").split(", ")[0]!]) {
      const rec = rqPassages(q, shop, ctx, ""), say = (a: string): [RhAnswer, boolean] => { const c = rhNew("p", "x", TODAY, true, riHomeDecimal(lang, country)); rhSay(c, q, TODAY, true); rhWrite(c, `${a} `, "records", rec); rhFinish(c, "records", "volt", "device", rec); return [c.turns[1] as RhAnswer, !!(rhOtherPaper(c, 1, rec) ?? rhOtherPerson(c, 1, rec) ?? rhBeside(c, 1, rec))]; };
      for (const line of rec.flatMap((r) => r.text.split("\n")).filter((l) => /\p{N}/u.test(l))) { looked++; const [x, flag] = say(`${line}.`); if (x.state !== "done" || x.check !== "checked" || flag) wrong.push(`${loc} ${line} ${x.state} ${x.check} ${flag}`); }
      for (const n of [1560, 117000]) { looked++; const a = money(n * one); if (say(`Contoso: ${a}.`)[0].check === "checked") wrong.push(`${loc} ${a} shown`); }
    }
  }
  assert.ok(looked > 1500); assert.deepEqual(wrong.slice(0, 5), []);
});
test("a sum with the records' own way of writing is worked out right in every language, with and without the sign of the money", () => {
  const langs = [["en", "US"], ["en", "IN"], ["ar", "EG"], ["ar", "TN"], ["pt", "CV"], ["de", "CH"], ...readdirSync(at("web/rian/i18n")).map((f) => [f.slice(0, -5), ""])] as [string, string][], wrong: string[] = [];
  for (const [lang, country] of langs) for (const [cur, d] of [["EUR", 2], ["RWF", 0], ["KWD", 2]] as const) {
    const loc = country ? `${lang}-${country}` : lang, home = riHomeDecimal(lang, country), places = { minimumFractionDigits: d, maximumFractionDigits: d }, f = (n: number): string => new Intl.NumberFormat(loc, { style: "currency", currency: cur, ...places }).format(n), g = (n: number): string => new Intl.NumberFormat(loc, places).format(n);
    for (const [a, b] of [[1200, 300], [1234567, 1000]] as const) {
      const rec = [{ name: "r", text: `INV-1 \u00b7 Contoso \u00b7 ${f(a)}\nINV-2 \u00b7 Contoso \u00b7 ${f(b)}` }];
      for (const [sum, want] of [[`${g(a)} + ${g(b)}`, a + b], [`${f(a)} - ${f(b)}`, a - b], [`${g(b)} * 2`, 2 * b]] as const) {
        const c = rhNew("p", "x", TODAY, true, home); rhSay(c, "Contoso, 2?", TODAY, true); rhWrite(c, `Contoso: {{${sum}}}. `, "records", rec); rhFinish(c, "records", "volt", "device", rec); const x = c.turns[1] as RhAnswer;
        if (x.state !== "done" || Number(x.sums?.[0]?.[1]) !== want) wrong.push(`${loc} ${sum} ${x.state} ${x.text}`);
      }
    }
  }
  assert.deepEqual(wrong.slice(0, 5), []);
});
