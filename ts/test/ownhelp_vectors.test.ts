/** The app's desk and the cloud's desk give the same answer to every step (contract/vectors/own-help.v1.json, tools/own_help_vectors.py). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { OwnHelpDesk } from "../src/ownhelp.js";
import type { SpTier } from "../src/supportplan.js";

type Step = [string, unknown[], unknown];
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/own-help.v1.json", import.meta.url), "utf8")) as { desks: { tier: SpTier; offset: number; steps: Step[]; end: string }[] };
/** Keys in order, by the same order of characters as the cloud. */
const sorted = (x: unknown): unknown => (Array.isArray(x) ? x.map(sorted) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, sorted(v)])) : x);
test("every step of every desk, the refusals too, and the whole desk at the end", () => {
  for (const [n, v] of V.desks.entries()) {
    const D = new OwnHelpDesk(v.tier, { id: "ama", name: "Ama", langs: ["en"] }, { team: "Help", hours: "Shop", offset: v.offset }, undefined, () => "REF");
    v.steps.forEach(([op, args, want], i) => { let got = (D as unknown as Record<string, (...a: unknown[]) => unknown>)[op]!(...structuredClone(args)); if (op === "search") got = (got as { id: string }[]).map((x) => x.id); if (op === "takeData" && got) got = createHash("sha256").update(JSON.stringify(sorted(got))).digest("hex"); assert.deepEqual(sorted(got ?? null), sorted(want), `desk ${n}, step ${i}: ${op} ${JSON.stringify(args)}`); });
    assert.equal(createHash("sha256").update(JSON.stringify(sorted(D.state()))).digest("hex"), v.end, `desk ${n} at the end`);
  }
});
