import test from "node:test";
import assert from "node:assert/strict";
import { TillPics } from "../src/tillpics.js";
import type { PfRead } from "../src/picturefile.js";

const make = (boss = true): { P: TillPics; out: string[]; came: (sku: string, r: Partial<PfRead>) => void; pending: (() => void)[] } => {
  const out: string[] = [], pending: (() => void)[] = []; let n = 0;
  const P = new TillPics((k) => k, (a, w) => `<button data-act="tp:${a}">${w}</button>`, { draw: () => undefined, online: () => true, id: () => `id${++n}`, emit: (type, p) => { out.push(`${type}:${String(p["for_id"] ?? p["picture_id"])}`); } }, (run) => { if (boss) run(); else pending.push(run); });
  return { P, out, pending, came: (sku, r) => { P.open(sku); (P as unknown as { came: (s: string, r: PfRead) => void }).came(sku, { problems: [], src: "data:image/webp;base64,AA", name: "x", img: null, print: "p1", ...r }); } };
};
const later = (): Promise<void> => new Promise((r) => { setTimeout(r, 20); });

test("a picture shows to staff at once and to customers only after the cloud checked it", () => {
  const { P, came } = make(); assert.equal(P.tile("a"), ""); came("a", {}); assert.ok(P.tile("a").includes("tp-pic")); assert.equal(P.tile("a", true), ""); P.answer("a", true); assert.ok(P.tile("a", true).includes("tp-pic")); assert.ok(P.html("a", "Bread").includes("bd_change"));
});
test("a refused picture is not kept and says every reason with its fix; a second look keeps it hidden", () => {
  const { P, came } = make(); came("a", { problems: [{ reason: "too_small", have: [1, 1], need: [600, 600] }] }); assert.equal(P.tile("a"), ""); assert.ok(P.html("a", "Bread").includes("bd_why_too_small"));
  came("a", { problems: [{ reason: "writing" }] }); P.act("ask", ""); assert.ok(P.tile("a")); assert.equal(P.tile("a", true), "");
});
test("the device writes the picture's id and fingerprint, never the picture; a new one takes the place of the old one", async () => {
  const { P, out, came } = make(); came("a", {}); await later(); assert.deepEqual(out, ["PictureAdded:a"]); came("a", {}); await later(); assert.deepEqual(out, ["PictureAdded:a", "PictureRemoved:id1", "PictureAdded:a"]); P.act("drop", "a"); assert.equal(out.at(-1), "PictureRemoved:id2"); assert.equal(P.tile("a"), "");
});
test("a new item's picture is written down once the item has its number; the cloud's no takes it away", async () => {
  const { P, out, came } = make(); came("", {}); await later(); assert.equal(out.length, 0); P.renamed("", "n1"); await later(); assert.deepEqual(out, ["PictureAdded:n1"]); assert.ok(P.tile("n1")); P.answer("n1", false); assert.equal(P.tile("n1"), "");
});
test("another member of staff needs a yes before a picture is kept or taken off", () => {
  const { P, came, pending } = make(false); came("a", {}); assert.equal(P.tile("a"), ""); pending[0]!(); assert.ok(P.tile("a"));
});
