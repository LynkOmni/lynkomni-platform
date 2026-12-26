// Builds the LynkRian Crux preview: the real engine (ts/dist/src/rian.js, compiled first) inside one page.  node tools/assist/preview/build.mjs OUT.html
import { readFileSync, writeFileSync } from "node:fs"; import { execFileSync } from "node:child_process"; import { fileURLToPath } from "node:url"; import { dirname, join } from "node:path";
const here = dirname(fileURLToPath(import.meta.url)), root = join(here, "../../.."), font = (n) => "data:font/woff2;base64," + readFileSync(join(root, "design/fonts", n)).toString("base64");
const engine = execFileSync("npx", ["--yes", "esbuild@0.25.0", join(root, "ts/dist/src/rian.js"), "--bundle", "--format=iife", "--global-name=Rian", "--target=es2022"], { encoding: "utf8", maxBuffer: 1 << 26 });
const first = (o) => o && typeof o === "object" ? (Array.isArray(o["brand-primary"]) ? o["brand-primary"][0] : Object.values(o).map(first).find(Boolean)) : undefined, brand = first(JSON.parse(readFileSync(join(root, "design/tokens.v1.json"), "utf8")));
let page = readFileSync(join(here, "page.html"), "utf8"); for (const [k, v] of [["@@BRAND@@", brand], ["@@INTER@@", font("inter-latin.woff2")], ["@@MONT@@", font("montserrat-latin.woff2")], ["@@ENGINE@@", engine.replace(/<\/script/g, "<\\/script")]]) page = page.replace(k, () => v);
writeFileSync(process.argv[2], page); console.log(process.argv[2], Math.round(page.length / 1024) + " KB");
