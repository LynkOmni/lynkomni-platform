/** Every button a support page draws is wired: acts that end in nothing (Cancel, All) and the team's own acts reach their part (found by pressing every button, 30 December 2026). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const root = new URL("../../../", import.meta.url), read = (p: string): string => readFileSync(new URL(p, root), "utf8");

test("no act of a business's help desk needs something after its last colon", () => {
  for (const f of ["ownhelpview", "ownhandview", "ownpageview"]) assert.equal(/\(\?::\(\.\+\)\)\?/.test(read(`ts/src/${f}.ts`)), false, f);
});
test("LynkOmni's staff desk hands on the acts of its own team part", () => {
  const app = read("web/emulators/support-desk/app.ts"); assert.match(app, /area !== "sud" && area !== "stc"/);
});
test("every act the person's support page draws has an answer", () => {
  const src = read("ts/src/supportview.ts"), app = read("web/emulators/support-page/app.ts"), acts = new Set([...src.matchAll(/(?:supBtn\(L, |data-act=")[`"]?sup:([a-z]+)[:`"]/g)].map((m) => m[1]!));
  for (const a of acts) assert.ok(src.includes(`what === "${a}"`) || src.includes(`"sup:${a}"`) && app.includes(a) || app.includes(`"sup:${a}`) || app.includes(`what === "${a}"`), a);
});
