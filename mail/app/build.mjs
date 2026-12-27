/** Makes the mail screens as one page: node mail/app/build.mjs [brand folder] [page name]. Without a brand it has a plain mark and LynkOmni's colours; a brand with a colour file of its own brings its own set (palette.mjs).
 * Colours, fonts and icons come from LynkOmni's design files, nothing is loaded from the web, and a missing word or icon stops it. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { paletteCss } from "./palette.mjs";
const ROOT = join(import.meta.dirname, "..", ".."), read = (p) => readFileSync(join(ROOT, p), "utf8"), uri = (svg) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
const [brandDir, name = "Mail", shell = ""] = process.argv.slice(2);
const local = join(ROOT, "ts/node_modules/.bin/tsc"); let tsc = "tsc"; try { readFileSync(local); tsc = local; } catch { /* the one on this computer */ }
execFileSync(tsc, ["-p", join(ROOT, "mail/app")], { stdio: "inherit" });
const js = ["words", "sample", "icons", "app"].map((f) => read(`mail/dist/app/${f}.js`).replace(/^import .*$/gm, "").replace(/^export \{.*$/gm, "").replace(/^export /gm, "")).join("\n");
const { FROM_BRAND, NEW } = await import(join(ROOT, "mail/dist/app/icons.js")), { EN } = await import(join(ROOT, "mail/dist/app/words.js"));
const icons = { ...NEW }; for (const i of FROM_BRAND) icons[i] = /<path d="([^"]+)"\s*\/>/.exec(read(`brand/vendor/icons/lynkomni-icon-ui-${i}.svg`))[1];
for (const m of read("mail/app/app.ts").matchAll(/this\.t\("(\w+)"/g)) if (!(m[1] in EN)) throw new Error(`no word for ${m[1]}`); for (const m of read("mail/app/app.ts").matchAll(/this\.i\("([\w-]+)"/g)) if (!(m[1] in icons)) throw new Error(`no icon for ${m[1]}`);
const fonts = [["Inter", "inter-latin", "400 700"], ["Montserrat", "montserrat-latin", "500 700"]].map(([f, file, w]) => `@font-face{font-family:'${f}';font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${readFileSync(join(ROOT, `design/fonts/${file}.woff2`)).toString("base64")}) format('woff2')}`).join("\n");
const art = (part, theme) => uri(brandDir ? readFileSync(join(brandDir, "svg", `${brandDir.replace(/\/+$/, "").split("/").pop()}-${part}-${theme}.svg`), "utf8") : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${part === "logo" ? 96 : 24} 24" fill="none" stroke="${theme === "dark" ? "white" : "black"}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${icons.unread}"/>${part === "logo" ? `<text x="32" y="17.500" font-family="Arial" font-size="17" font-weight="700" stroke="none" fill="${theme === "dark" ? "white" : "black"}">Mail</text>` : ""}</svg>`);
const brand = { name, full: { light: art("logo", "light"), dark: art("logo", "dark") }, emblem: { light: art("emblem", "light"), dark: art("emblem", "dark") } };
const themes = brandDir && join(brandDir, "..", "brand", "themes.v1.json"), colours = themes && existsSync(themes) ? paletteCss(JSON.parse(readFileSync(themes, "utf8")).themes) : "";
const boot = `const BRAND = ${JSON.stringify(brand)}, ICONS = ${JSON.stringify(icons)};`, start = shell ? readFileSync(shell, "utf8") : `<body><div id="app"></div><script type="module">/*CODE*/\nlet app; const door = new SampleDoor(Date.now(), () => app?.refresh()); app = new MailApp(document.getElementById("app"), door, BRAND, ICONS); window.mailApp = app;</script></body>`;
const page = `<!DOCTYPE html>\n<html lang="en" dir="ltr">\n<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${name}</title>/*META*/\n<style>\n${fonts}\n${read("design/generated/tokens.css")}\n${colours}\n${read("mail/app/style.css")}\nhtml,body{margin:0;height:100%;overflow:hidden}#app{height:100dvh}\n</style></head>\n${start.replace("/*CODE*/", () => `${boot}\n${js}`)}\n</html>\n`.replace("/*META*/", () => /<!--META([\s\S]*?)-->/.exec(start)?.[1] ?? "");
mkdirSync(join(ROOT, "mail/dist/page"), { recursive: true }); writeFileSync(join(ROOT, "mail/dist/page/index.html"), page); console.log(`mail/dist/page/index.html ${Math.round(page.length / 1024)} KB`);
