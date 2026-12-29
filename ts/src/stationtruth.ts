/** What one station's record comes to, in one plain form: the same answer as core/station_record.py (contract/vectors/station-record.v1.json,
 *  written by tools/station_record_vectors.mjs from the station's real engines). */
import type { FuFleet } from "./stationfleet.js";
import type { LiveStation } from "./stationlive.js";
import type { FuTanks } from "./stationstock.js";

const FU_OF_FLEET = ["over_tank", "odometer_back", "offline_over_limit", "ration_over"];
export function fuTruth(s: LiveStation, t: FuTanks, f: FuFleet): Record<string, unknown> {
  return {
    fills: s.fills.map((x) => ({ id: x.id, kind: x.kind, grade: x.grade, qty: x.qty, price: x.price, amount: x.amount, due: s.due(x), back: x.back ? [x.back.amount, x.back.way, x.back.state] : null, pays: x.pays.map((p) => [p.id, p.way, p.amount, p.state]) })),
    meters: { ...s.meters }, takings: s.takings(), live: { ...s.live }, prices: Object.fromEntries(s.prices.map((p) => [p.id, p.state])), pumps: Object.fromEntries(Object.entries(s.now_).map(([k, p]) => [k, p.state])),
    flags: s.flags.filter((x) => !FU_OF_FLEET.includes(x.flag)).map((x) => [x.flag, x.of]), book: Object.fromEntries(t.tanks.map((x) => [x.id, t.book(x.id)])), low: t.tanks.filter((x) => t.low(x.id)).map((x) => x.id),
    days: t.days.map((d) => [d.tank, d.expected, d.diff, d.check, d.leak]), trucks: Object.fromEntries(t.trucks.map((x) => [x.id, [x.state, x.result?.short ?? 0, x.result?.pay ?? 0]])), uses: f.uses.map((u) => [u.id, u.card, u.qty, u.amount]),
  };
}
