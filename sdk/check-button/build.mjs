// Writes the words and the guide of the Check with LynkOmni button; its look is the stylesheet of sdk/signin-button, so build that one first:
// node sdk/check-button/build.mjs (--check says when it is out of date).
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, "..", ".."), SITE = join(ROOT, "web", "site", "developers", "check-button"), read = (...p) => readFileSync(join(...p), "utf8"), json = (...p) => JSON.parse(read(...p));
const reg = json(ROOT, "design", "fonts", "scripts.v1.json"), base = json(ROOT, "web", "site", "developers", "signin-button", "words.json"), en = json(ROOT, "web", "office", "strings.en.json").dp_si_check, css = read(ROOT, "web", "site", "developers", "signin-button", "lynk-button.css");
const words = Object.fromEntries(Object.keys(reg.languages).sort().map((l) => [l, { dir: base[l].dir, text: l === "en" ? en : json(ROOT, "web", "office", "i18n", `${l}.json`).texts.dp_si_check }])), text = JSON.stringify(words, null, 1) + "\n";
const tag = `<link rel="stylesheet" href="https://lynkomni.com/developers/signin-button/lynk-button.css" integrity="sha384-${createHash("sha384").update(css).digest("base64")}" crossorigin="anonymous">`;
const files = { "words.json": text, "sha256.txt": `${createHash("sha256").update(text).digest("hex")}  words.json\n`, "README.md": read(HERE, "README.md").replace("@TAG@", tag) };
if (process.argv.includes("--check")) { const old = Object.keys(files).filter((n) => !existsSync(join(SITE, n)) || read(SITE, n) !== files[n]); if (old.length) { console.error(`out of date: ${old.join(", ")} (node sdk/check-button/build.mjs)`); process.exit(1); } }
else { mkdirSync(SITE, { recursive: true }); for (const [n, x] of Object.entries(files)) writeFileSync(join(SITE, n), x); console.log(`check button: ${Object.keys(words).length} languages`); }
