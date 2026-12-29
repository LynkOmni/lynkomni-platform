/** The cloud's reading of a station's record (core/station_record.py) and the station's own engines give one answer. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FuChargers } from "../src/stationcharge.js";
import { FuFleet } from "../src/stationfleet.js";
import type { FuFleetCard } from "../src/stationfleet.js";
import { FuFood } from "../src/stationfood.js";
import { LiveStation } from "../src/stationlive.js";
import type { FuEntry, FuSetup } from "../src/stationlive.js";
import { FuOrders } from "../src/stationorders.js";
import { FuOutside } from "../src/stationoutside.js";
import { FuShifts, FuTanks } from "../src/stationstock.js";
import type { FuTank } from "../src/stationstock.js";
import { fuTruth } from "../src/stationtruth.js";
import { FuWash } from "../src/stationwash.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/station-record.v1.json", import.meta.url).pathname, "utf8")) as { cases: { setup: FuSetup & { tanks: FuTank[] }; cards: FuFleetCard[]; log: FuEntry[]; truth: unknown }[] };
test("a record read again from its entries comes to the same, in one go or in pieces that come late and twice", () => {
  for (const c of V.cases) for (const parts of [[c.log], [c.log.slice(300), c.log.slice(0, 200), c.log.slice(150, 320)]]) {
    const s = new LiveStation(c.setup, "cloud", () => 0), t = new FuTanks(s, c.setup.tanks); new FuShifts(s); const f = new FuFleet(s, c.cards); const charge = new FuChargers(s, [], 0, { bands: [], minute: 0, start: 0, idle_minute: 0, idle_free_s: 0 }), food = new FuFood(s, []), wash = new FuWash(s, [], ["B1"]), orders = new FuOrders(s, { fuel: {}, gas: [], fee: 0, free_from: null });
    const outside = new FuOutside(s, charge); for (const p of parts) s.join(p); assert.deepEqual(JSON.parse(JSON.stringify(fuTruth(s, t, f, { charge, food, wash, orders, outside }))), c.truth);
  }
});
