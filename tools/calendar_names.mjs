/** Month and day names for the languages whose names a browser does not carry itself (catalog/calendar.v1.json `own_names`): from the
 *  runtime's public tables (CLDR), and for a language those tables leave out, from the register's own words.
 *  node tools/calendar_names.mjs writes them to ts/src/calnames.generated.ts and the calendar's rules to ts/src/calendar.generated.ts. */
import { readFileSync, writeFileSync } from "node:fs";
const at = (p) => new URL(`../${p}`, import.meta.url), R = JSON.parse(readFileSync(at("catalog/calendar.v1.json"), "utf8"));
const names = {};
for (const lang of R.own_names.languages) {
  const own = R.own_names.words[lang];
  if (own) { names[lang] = [own.months, own.days, own.short]; continue; }
  if (!Intl.DateTimeFormat.supportedLocalesOf([lang]).length) throw new Error(`no table for ${lang}: write its names in catalog/calendar.v1.json own_names.words`);
  const say = (o, d) => new Intl.DateTimeFormat(`${lang}-u-ca-gregory`, { ...o, timeZone: "UTC" }).formatToParts(d).find((p) => p.type === (o.month ? "month" : "weekday")).value.normalize("NFC");
  const months = Array.from({ length: 12 }, (_, m) => say({ month: "long" }, new Date(Date.UTC(2027, m, 3)))), day = (w) => Array.from({ length: 7 }, (_, d) => say({ weekday: w }, new Date(Date.UTC(2027, 0, 4 + d)))), days = day("long"), wide = (l) => l.some((d) => [...d.normalize("NFC").replace(/\p{M}/gu, "")].length > 4), short = wide(day("short")) ? days.map((d) => [...new Intl.Segmenter(lang).segment(d)][0].segment) : day("short");   // 4 January 2027 is a Monday
  if (months.some((m) => /^M?[0-9]/.test(m))) throw new Error(`${lang}: the tables give numbers, not names; write them in catalog/calendar.v1.json own_names.words`);
  names[lang] = [months, days, short];
}
writeFileSync(at("ts/src/calendar.generated.ts"), `/** Made by tools/calendar_names.mjs from catalog/calendar.v1.json; never edited by hand. */\nexport const CAL_RULES = ${JSON.stringify({ years: R.years, near_years: R.near_years, order: R.order })} as const;\n`);
writeFileSync(at("ts/src/calnames.generated.ts"), `/** Made by tools/calendar_names.mjs from catalog/calendar.v1.json; never edited by hand. */\n/** [months, days from Monday, short days] of the languages whose names a browser does not carry itself. */\nexport const CAL_NAMES: Record<string, readonly [readonly string[], readonly string[], readonly string[]]> = ${JSON.stringify(names)};\n`);
console.log("wrote ts/src/calendar.generated.ts", Object.keys(names).length, "languages");
