/** The names of the months in every finished language, from the public tables of the runtime (CLDR), for core/rian.py days_in() and months_between():
 *  node tools/rian_months.mjs (then python3 tools/rian_vectors.py). A word that is another month in another language (listopad) is left out.
 *  month_short: the short names ("dez.", "ธ.ค."), which count only inside a whole day with its year. */
import { readFileSync, writeFileSync } from "node:fs";
const at = (p) => new URL(`../${p}`, import.meta.url), langs = [...Object.keys(JSON.parse(readFileSync(at("design/fonts/scripts.v1.json"), "utf8")).languages)], places = ["ar-IQ", "ar-DZ", "ar-MA", "ar-MR", "de-AT", "yo-BJ", "sd-IN"];   // names used in some countries only: آب is August there and water elsewhere
const file = at("catalog/rian.v1.json"), kept = JSON.parse(readFileSync(file, "utf8")), old = Object.values({ kept, ...kept }).find((x) => x?.month_words)?.month_words ?? [];
function words(shapes, langs) {
  const found = new Map();
  for (const lang of langs) {
    if (!Intl.DateTimeFormat.supportedLocalesOf([lang]).length) { console.log("no table for", lang); continue; }
    for (let m = 0; m < 12; m++) for (const o of shapes) {
      const w = new Intl.DateTimeFormat(lang, { ...o, timeZone: "UTC", calendar: "gregory", numberingSystem: "latn" }).formatToParts(new Date(Date.UTC(2026, m, 3))).find((p) => p.type === "month")?.value.toLowerCase().normalize("NFC").replace(/[.\u0970]+$/u, "");
      if (w && !/^[0-9]+$/.test(w)) found.set(w, (found.get(w) ?? new Set()).add(m + 1));
    }
  }
  for (const [w, s] of found) if (s.size > 1) console.log("left out", w, [...s].join());
  return Array.from({ length: 12 }, (_, m) => [...found].filter(([, s]) => s.size === 1 && s.has(m + 1)).map(([w]) => w).sort());
}
const full = words([{ month: "long" }, { month: "long", day: "numeric" }], langs).map((l, i) => [...new Set([...l, ...(old[i] ?? [])])].sort()), known = new Set(full.flat());
const short = words([{ dateStyle: "medium" }, { month: "short" }, { month: "short", day: "numeric", year: "numeric" }, { month: "long" }, { month: "long", day: "numeric" }], [...langs, ...places]).map((l) => l.filter((w) => !known.has(w) && !/^[0-9]/.test(w)));
const halves = new Map();   // the words for before and after noon ("오후", "μ.μ."); a word used on both sides of noon is left out
for (const lang of langs) {
  if (!Intl.DateTimeFormat.supportedLocalesOf([lang]).length) continue;
  for (let h = 0; h < 24; h++) {
    const w = new Intl.DateTimeFormat(lang, { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "UTC", numberingSystem: "latn" }).formatToParts(new Date(Date.UTC(2026, 0, 3, h))).find((p) => p.type === "dayPeriod")?.value.toLowerCase().normalize("NFC").trim();
    if (w && !/[0-9]/.test(w)) halves.set(w, (halves.get(w) ?? new Set()).add(h < 12 ? "am" : "pm"));
  }
}
const day_halves = Object.fromEntries(["am", "pm"].map((k) => [k, [...halves].filter(([, s]) => s.size === 1 && s.has(k)).map(([w]) => w).sort()])); console.log("both sides of noon", [...halves].filter(([, s]) => s.size > 1).map(([w]) => w).join(" | "));
let text = readFileSync(file, "utf8");
for (const [k, months] of [["month_words", full], ["month_short", short], ["day_halves", day_halves]]) {
  const line = `  "${k}": ${JSON.stringify(months)},\n`, row = new RegExp(`  "${k}": .*\\n`); text = row.test(text) ? text.replace(row, () => line) : text.replace(/  "hour_words": /, (x) => line + x); console.log(k, Object.values(months).map((x) => x.length).join(" "), Buffer.byteLength(line));
}
writeFileSync(file, text);
