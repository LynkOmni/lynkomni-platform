// Every language in every country writes money its own way (١٬٢٥٠٫٥٠, 1.250,50, 1 250$50): the figure check must read each of them as that amount (found on 29 December 2026).
import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync, readdirSync } from "node:fs"; import { fileURLToPath } from "node:url";
import { riDays, riHomeDecimal, riNumbersIn, riOwnDecimal } from "../src/rian.js";
const at = (p: string): string => fileURLToPath(new URL(`../../../${p}`, import.meta.url));
test("money written in every language and country is read as the amount it is", () => {
  const raw = JSON.parse(readFileSync(at("contract/countries.v1.json"), "utf8")) as { countries?: unknown }, all = raw.countries ?? raw, codes = Array.isArray(all) ? all.map((c: Record<string, string>) => c["code"] ?? c["id"] ?? c["iso2"]!) : Object.keys(all as object); assert.ok(codes.length > 200);
  const langs = ["en", ...readdirSync(at("web/rian/i18n")).map((f) => f.slice(0, -5))], bad: string[] = [];
  for (const l of langs) for (const c of codes) for (const [cur, places] of [["USD", 2], ["RWF", 0], ["KWD", 2]] as const) {
    const f = new Intl.NumberFormat(`${l}-${c}`, { style: "currency", currency: cur, minimumFractionDigits: places, maximumFractionDigits: places });
    for (const n of [12500, 1234567]) { const want = places ? n + 0.25 : n, x = f.format(want), r = riNumbersIn(x, riOwnDecimal([x], riHomeDecimal(l, c))); if (r.length !== 1 || Number(r[0]!.n) / Number(r[0]!.d) !== want) bad.push(`${l}-${c} ${x}`); }
  }
  assert.deepEqual(bad.slice(0, 5), []);
});
test("a day written in every language and country is read as that day or not at all, never as another", () => {
  const langs = ["en", ...readdirSync(at("web/rian/i18n")).map((f) => f.slice(0, -5))], codes = ["US", "GB", "ES", "FR", "DE", "BR", "MA", "EG", "IQ", "SA", "IR", "AF", "PK", "IN", "TH", "RW", "KE", "NG", "CN", "TW", "JP", "KR", "HU", "PL", "IL", "BJ", "BZ", "CL"], bad: string[] = [], none = new Set<string>();
  for (const l of langs) for (const c of codes) for (const dateStyle of ["long", "medium"] as const) for (const d of ["2026-12-29", "2027-03-04", "2027-05-11"]) {
    const x = new Intl.DateTimeFormat(`${l}-${c}`, { dateStyle, timeZone: "UTC" }).format(new Date(d)), r = riDays(x); if (r.length > 1 || r.length && r[0] !== d) bad.push(`${l}-${c} ${x} ${r}`); if (!r.length && dateStyle === "long") none.add(l);
  }
  assert.deepEqual(bad, []); assert.deepEqual([...none].sort(), ["ckb", "fa", "ps"]);   // the calendars of Iran and Afghanistan: the plain day is written beside them (riandemo.ts roDay)
});
