/** The words for days, months and years beside a number in every finished language, from the runtime's public tables (CLDR), for
 *  core/rian_contract.py: node tools/rian_units.mjs. A word that means two of them somewhere is left out. */
import { readFileSync, writeFileSync } from "node:fs";
const at = (p) => new URL(`../${p}`, import.meta.url), langs = Object.keys(JSON.parse(readFileSync(at("design/fonts/scripts.v1.json"), "utf8")).languages), out = { day: new Set(), month: new Set(), year: new Set() };
for (const lang of langs) for (const unit of Object.keys(out)) for (const n of [1, 2, 3, 5, 11, 21, 100, 1.5]) for (const unitDisplay of ["long", "short"]) {
  const w = new Intl.NumberFormat(lang, { style: "unit", unit, unitDisplay, numberingSystem: "latn" }).formatToParts(n).filter((p) => p.type === "unit").map((p) => p.value.trim().toLowerCase().normalize("NFC").replace(/\.$/, "")).filter((x) => x.length > 1 || /[\u0e00-\uffff]/.test(x));
  for (const x of w) out[unit].add(x);
}
for (const [u, set] of Object.entries(out)) for (const w of [...set]) if (Object.entries(out).some(([v, s]) => v !== u && s.has(w))) { console.log("left out", w); for (const s of Object.values(out)) s.delete(w); }
const file = at("catalog/rian-contract.v1.json"), text = readFileSync(file, "utf8"), line = ` "units": ${JSON.stringify(Object.fromEntries(Object.entries(out).map(([u, s]) => [u, [...s].sort()])))}\n`;
writeFileSync(file, text.replace(/ "units": .*\n/, () => line)); console.log(Object.values(out).map((s) => s.size).join(" "));
