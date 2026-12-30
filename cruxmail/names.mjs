/** The names of the functions both apps have, for the page "Tried here first": node cruxmail/names.mjs [--check] */
import { readFileSync, writeFileSync } from "node:fs"; import { join } from "node:path";
const at = join(import.meta.dirname, "names.generated.ts"), l = Object.fromEntries(JSON.parse(readFileSync(join(import.meta.dirname, "../mail/plan.v1.json"), "utf8")).functions.filter((f) => f.for === "both" && f.state !== "to_build").map((f) => [f.id, f.name]));
const text = `// Written by cruxmail/names.mjs from mail/plan.v1.json. Never edit it by hand.\nexport const NAMES: Readonly<Record<string, string>> = ${JSON.stringify(l, null, 1)};\n`;
if (process.argv.includes("--check")) { if (readFileSync(at, "utf8") !== text) { console.error("names.generated.ts is old: node cruxmail/names.mjs"); process.exit(1); } } else writeFileSync(at, text);
