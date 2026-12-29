/** The names of the days of the week in every finished language, from the public tables of the runtime (CLDR), for core/rian_digest.py:
 *  node tools/rian_days.mjs (then python3 tools/rian_digest_vectors.py). Monday first; a word that is another day elsewhere is left out. */
import { readFileSync, writeFileSync } from "node:fs";
const at = (p) => new URL(`../${p}`, import.meta.url), langs = Object.keys(JSON.parse(readFileSync(at("design/fonts/scripts.v1.json"), "utf8")).languages), found = new Map();
for (const lang of langs) if (Intl.DateTimeFormat.supportedLocalesOf([lang]).length) for (let d = 0; d < 7; d++) {
  const w = new Intl.DateTimeFormat(lang, { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2027, 2, 1 + d))).toLowerCase().normalize("NFC");
  if (w.length > 1) found.set(w, (found.get(w) ?? new Set()).add(d));
}
for (const [w, s] of found) if (s.size > 1) console.log("left out", w);
const days = Array.from({ length: 7 }, (_, d) => [...found].filter(([, s]) => s.size === 1 && s.has(d)).map(([w]) => w).sort());
const file = at("catalog/rian-digest.v1.json"), text = readFileSync(file, "utf8"), line = ` "day_words": ${JSON.stringify(days)},\n`, old = / "day_words": .*\n/;
writeFileSync(file, old.test(text) ? text.replace(old, () => line) : text.replace(/ "small_words"/, (x) => line + x)); console.log(days.map((x) => x.length).join(" "));
