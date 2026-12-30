import assert from "node:assert/strict";
import test from "node:test";
import { LiveWheels } from "../src/wheelshop.js";
import { whSamples } from "../src/wheelsample.js";
import { bkDay } from "../src/booklive.js";

const NOW = 1_798_000_000, make = (near?: string[]): LiveWheels => { const W = new LiveWheels(() => NOW, () => "AAAA"); whSamples(W, { by: "o", now: () => NOW, unit: 100, zone: "Africa/Kigali", currency: "RWF", ...(near ? { near } : {}) }); return W; };
const day = bkDay("2026-12-23", 7), ask = (n: number, lands: string[] = []): Parameters<LiveWheels["find"]>[0] => ({ kind: "car", where: "", back: "", day, hour: 10, until: bkDay(day, n), end: 10, age: 30, more: 0, ...(lands.length ? { lands } : {}) });

test("a month costs its own price, and the days after it the daily one", () => {
  const W = make(), one = (n: number): number => W.find(ask(n), {}, "price").find((r) => r.shop.id === "citycars" && r.car.cls === 1)!.quote.lines.filter((l) => l.what === "months" || l.what === "days").reduce((a, l) => a + l.amount, 0);
  assert.equal(one(28), 24 * 100 * 18); assert.equal(one(30), 24 * 100 * 18 + 2 * 2400); assert.equal(one(56), 2 * 24 * 100 * 18); assert.equal(one(27), 3 * 6 * 2400 + 6 * 2400);
});
test("a car goes abroad only where its company lets it, and the papers are in the price", () => {
  const W = make(["UG", "TZ"]), at = (l: string[]): Set<string> => new Set(W.find(ask(3, l), {}, "price").map((r) => r.shop.id));
  assert.deepEqual(at([]), new Set(["citycars", "sunrise", "airportgo", "green", "amina"])); assert.deepEqual(at(["UG"]), new Set(["citycars", "green"])); assert.equal(at(["KE"]).size, 0);
  const x = W.find(ask(3, ["TZ", "UG"]), {}, "price").find((r) => r.shop.id === "citycars")!; assert.equal(x.quote.lines.find((l) => l.what === "abroad")!.amount, 4500);
});
test("a person rents out their own car, and says so; who wants only companies sees only companies", () => {
  const W = make(), l = (who: "" | "company" | "person"): string[] => [...new Set(W.find(ask(3), { who }, "price").map((r) => r.shop.id))].sort();
  assert.deepEqual(l("person"), ["amina"]); assert.ok(!l("company").includes("amina")); assert.equal(l("").length, 5);
});
