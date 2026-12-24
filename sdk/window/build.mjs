// Writes the website copy of lynk-window.js with LynkOmni's own hosts from the address map, its fingerprints and its guide:
// node sdk/window/build.mjs (--check says when it is out of date).
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, "..", ".."), SITE = join(ROOT, "web", "site", "developers", "window"), read = (...p) => readFileSync(join(...p), "utf8");
const map = JSON.parse(read(ROOT, "catalog", "addresses.v1.json")), open = ["lynkomni.com", "shop.lynkomni.com", "pay.lynkomni.com", "vote.lynkomni.com"];      // the pages a customer opens; never the staff, business or account sites
for (const h of open) if (!map.hosts.some((x) => x.host === h && !x.retired)) throw new Error(`${h} is not a live address`);
const js = read(HERE, "lynk-window.src.js").replace("/*@HOSTS@*/", open.map((h) => JSON.stringify(h)).join(", ")), sri = `sha384-${createHash("sha384").update(js).digest("base64")}`;
const tag = `<script src="https://lynkomni.com/developers/window/lynk-window.js" integrity="${sri}" crossorigin="anonymous" defer></script>`;
const files = { "lynk-window.js": js, "sha256.txt": `${createHash("sha256").update(js).digest("hex")}  lynk-window.js\n`, "README.md": read(HERE, "README.md").replace("@SCRIPT@", tag) };
if (process.argv.includes("--check")) { const old = Object.keys(files).filter((n) => !existsSync(join(SITE, n)) || read(SITE, n) !== files[n]); if (old.length) { console.error(`out of date: ${old.join(", ")} (node sdk/window/build.mjs)`); process.exit(1); } }
else { mkdirSync(SITE, { recursive: true }); for (const [n, x] of Object.entries(files)) writeFileSync(join(SITE, n), x); console.log(`lynk-window.js: ${js.length} bytes, ${sri.slice(0, 20)}…`); }
