// Writes the website copy of lynk-orders.js with its days and address from catalog/ad-formats.v1.json "website", its fingerprints and its guide:
// node sdk/orders/build.mjs (--check says when it is out of date).
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, "..", ".."), SITE = join(ROOT, "web", "site", "developers", "orders"), read = (...p) => readFileSync(join(...p), "utf8");
const R = JSON.parse(read(ROOT, "catalog", "ad-formats.v1.json")).website, fill = (s) => s.replaceAll("@DAYS@", String(R.days)).replaceAll("@TO@", R.to);
const js = fill(read(HERE, "lynk-orders.src.js")), sri = `sha384-${createHash("sha384").update(js).digest("base64")}`, tag = `<script src="${R.file}" integrity="${sri}" crossorigin="anonymous" data-site="@SITE@" defer></script>`;
const files = { [join(SITE, "lynk-orders.js")]: js, [join(SITE, "sha256.txt")]: `${createHash("sha256").update(js).digest("hex")}  lynk-orders.js\n`, [join(SITE, "README.md")]: fill(read(HERE, "README.md")).replace("@SCRIPT@", tag.replace("@SITE@", "your code")),
  [join(ROOT, "ts", "src", "adsite.generated.ts")]: `/** Made by sdk/orders/build.mjs from sdk/orders/lynk-orders.src.js; never edit by hand. The line a business puts on its own website. */\nexport const AD_SITE_TAG = ${JSON.stringify(tag).replace("</", "<\\/")};\nexport const AD_SITE_TO = ${JSON.stringify(R.to)}, AD_SITE_DAYS = ${R.days};\n` };
if (process.argv.includes("--check")) { const old = Object.keys(files).filter((f) => !existsSync(f) || readFileSync(f, "utf8") !== files[f]); if (old.length) { console.error(`out of date: ${old.join(", ")} (node sdk/orders/build.mjs)`); process.exit(1); } }
else { mkdirSync(SITE, { recursive: true }); for (const [f, x] of Object.entries(files)) writeFileSync(f, x); console.log(`lynk-orders.js: ${js.length} bytes, ${sri.slice(0, 20)}…`); }
