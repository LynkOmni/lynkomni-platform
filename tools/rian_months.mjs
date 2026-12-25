/** The names of the months in every finished language, from the public tables of the runtime (CLDR), for core/rian.py months_between():
 *  node tools/rian_months.mjs (then python3 tools/rian_vectors.py). A word that is another month in another language (listopad) is left out. */
import { readFileSync, writeFileSync } from "node:fs";
const at = (p) => new URL(`../${p}`, import.meta.url), langs = Object.keys(JSON.parse(readFileSync(at("design/fonts/scripts.v1.json"), "utf8")).languages), found = new Map();
for (const lang of langs) {
  if (!Intl.DateTimeFormat.supportedLocalesOf([lang]).length) { console.log("no table for", lang); continue; }
  for (let m = 0; m < 12; m++) for (const o of [{ month: "long" }, { month: "long", day: "numeric" }]) {
    const w = new Intl.DateTimeFormat(lang, { ...o, timeZone: "UTC", calendar: "gregory", numberingSystem: "latn" }).formatToParts(new Date(Date.UTC(2026, m, 3))).find((p) => p.type === "month")?.value.toLowerCase().normalize("NFC");
    if (w && !/^[0-9]+$/.test(w)) found.set(w, (found.get(w) ?? new Set()).add(m + 1));
  }
}
const months = Array.from({ length: 12 }, (_, m) => [...found].filter(([, s]) => s.size === 1 && s.has(m + 1)).map(([w]) => w).sort());
for (const [w, s] of found) if (s.size > 1) console.log("left out", w, [...s].join());
const file = at("catalog/rian.v1.json"), text = readFileSync(file, "utf8"), line = `  "month_words": ${JSON.stringify(months)},\n`, old = /  "month_words": .*\n/;
writeFileSync(file, old.test(text) ? text.replace(old, () => line) : text.replace(/  "hour_words": /, (x) => line + x)); console.log(months.map((x) => x.length).join(" "), Buffer.byteLength(line));
