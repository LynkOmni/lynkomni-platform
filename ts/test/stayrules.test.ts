/** A hotel's taxes and agents' rooms, a home's limits and long prices: the pages' engines say the same as the cloud (contract/vectors/stay-rules.v1.json, core/stay_rules.py). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { LiveBooking } from "../src/booklive.js";
import type { BkAsk } from "../src/booklive.js";
import { LiveHomes } from "../src/homelive.js";
import { LiveHotel } from "../src/hotellive.js";
import { drPut } from "../src/deskrecords.js";

interface Step { ask: BkAsk; quote: string | { total: number; lines: unknown[] }; can: string | null; took: boolean }
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/stay-rules.v1.json", import.meta.url).pathname, "utf8")) as { t: number; cases: { zone: string; records: Record<string, Record<string, Record<string, unknown>>>; steps: Step[] }[] };
test("every price, every refusal and every booking is the same on the page and in the cloud", () => {
  let n = 0;
  for (const c of V.cases) {
    const B = new LiveBooking([{ id: "o", role: "owner" }], () => V.t, { code: () => `C${n}`, digest: (x) => x }), p = B.addPlace("House", c.zone, "o").id!, rooms = [0, 1, 2, 3].map((i) => B.addUnit({ place: p, name: `R${i}`, kind: "room", fits: 4, by: "o" }).id!);
    const s = B.addService({ place: p, name: "Room", way: "nights", kind: "stay", price: 10001, currency: "USD", needs: [rooms], seasons: [{ from: "2026-12-24", to: "2027-01-02", bp: 15000 }], codes: { TEN: 1000 }, by: "o" } as unknown as Parameters<LiveBooking["addService"]>[0]).id!;
    const H = new LiveHotel(B), L = new LiveHomes(B, H, { digest: (x) => x, commission: () => 0 }), rec = JSON.parse(JSON.stringify(c.records).replaceAll("PLACE", p).replaceAll("ROOM", s)) as typeof c.records;
    for (const [app, all] of Object.entries(rec)) for (const [col, rows] of Object.entries(all)) for (const [id, data] of Object.entries(rows)) drPut(app, app === "hotel" ? H : L, col, id, data);
    for (const x of c.steps) {
      const q = B.quote(s, x.ask), k = `cu${n++}`; assert.deepEqual(typeof q === "string" ? q : { total: q.total, lines: q.lines }, x.quote, JSON.stringify(x.ask)); assert.equal(B.can(s, x.ask), x.can, JSON.stringify(x.ask));
      if (x.took) assert.ok(B.book(B.hold(s, x.ask, { customer: k, source: "own_link" }).id!).ok);
    }
  }
  assert.equal(n, 280);
});
