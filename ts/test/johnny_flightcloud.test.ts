/** Flights with every step asked of a cloud (ts/src/flightview.ts on ts/src/flightcloud.ts and the practice cloud of ts/src/flightpractice.ts), and the practice cloud held to the answers of
 *  services/flight_trips.py (contract/vectors/flights-play.v1.json, tools/flights_play_vectors.py). */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { TvOther } from "../src/flightcare.js";
import type { TvOffer, TvOrder, TvPick, TvSeats } from "../src/flightlive.js";
import { PracticeSky } from "../src/flightpractice.js";
import type { FqAnswer } from "../src/flightpractice.js";

type Any = Record<string, any>;
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/flights-play.v1.json", import.meta.url).pathname, "utf8")) as Any;
const sorted = (x: unknown): unknown => (Array.isArray(x) ? x.map(sorted) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x as Any).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, sorted(v)])) : x), mark = (x: unknown): string => createHash("sha256").update(JSON.stringify(sorted(x))).digest("hex").slice(0, 12);

test("the practice cloud answers every question of the play as the real one does", () => {
  const W = { now: V["t0"] as number }, offers = new Map<string, TvOffer>((V["offers"] as TvOffer[]).map((o) => [o.id, o])), ids = new Map<string, string>(); let asked: string[] = [], c = 0;
  const others = (o: TvOrder, slice: number): TvOther[] => { const l = o.offer.slices[slice]!.legs[0]!; return o.offer.slices[slice]!.legs.length > 1 ? [] : (V["moves"] as Any[]).map((m) => ({ id: m["id"], extra: 0, seats: m["seats"] as number, legs: [{ ...l, number: m["id"] as string, dep: l.dep + (m["dep"] as number), arr: l.arr + (m["arr"] as number) }] })); };
  const Q = new PracticeSky({ now: () => W.now, today: () => new Date(W.now * 1000).toISOString().slice(0, 10), key: () => `key${++c}`, seek: () => [...offers.values()], seats: () => V["seats"] as TvSeats, fee: () => V["fee"] as number, status: () => null, find: () => null, points: (_o, n) => (n === "SA1" ? { left: 5_555, until: (V["t0"] as number) + 300 * 86_400 } : null), others, code: (x) => (V["codes"] as Any)[x] ?? null, loans: () => V["loans"] as [], past: () => [], again: (o) => offers.get(o.id) ?? null, ask: (w) => void asked.push(w) }); Q.call("offers", { asks: [{}] });
  const plain = (x: unknown): Any | null => { if (x === undefined || x === null) return null; let s = JSON.stringify(x); for (const [k, v] of [...ids].sort((a, b) => b[0].length - a[0].length)) s = s.replace(new RegExp(`${k}(?![\\w])|(?<=cr)${k}(?![\\w])`, "g"), v); const y = JSON.parse(s) as Any; for (const r of [...(y["order"] ? [y] : []), ...((y["trips"] ?? []) as Any[])]) trip(r); delete y["key"]; for (const x of (y["others"] ?? []) as Any[]) delete x["seats"]; delete y["saved"]; if (y["trips"]) (y["trips"] as Any[]).sort((a, b) => (a["order"]["id"] < b["order"]["id"] ? -1 : 1)); if (y["credits"]) (y["credits"] as Any[]).sort((a, b) => (a["id"] < b["id"] ? -1 : 1)); return y; };
  const trip = (r: Any): void => { const o = r["order"] as Any, at = (p: string): number => (people as string[]).indexOf(p), people = o["people"] as string[], by = (a: Any[], b: Any[]): number => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! < b[i]! ? -1 : 1; return 0; }; o["tickets"] = (o["tickets"] as Any[]).map((t) => [at(t["who"]), t["number"]] as unknown as Any[]).sort(by); r["helps"] = (r["helps"] as Any[]).map((h) => [at(h["who"]), h["kind"], h["slice"], h["leg"], h["state"]] as unknown as Any[]).sort(by); o["people"] = people.length; o["offer"] = o["offer"]["id"]; if (o["next"]) o["price"] = o["price"]["total"]; };
  const run = (q: any[]): unknown => {
    const [what, ...a] = q as [string, ...any[]], real = new Map([...ids].map(([k, v]) => [v, k])), i = typeof a[0] === "string" ? real.get(a[0])! : ""; asked = [];
    if (what === "wait") { W.now += a[0] as number; const t = Q.F.tick(); for (const id of [...t.refund_due, ...t.ended]) if (Q.F.get(id)!.state === "refund_due") asked.push("refund"); Q.look(); return null; }
    if (what === "call") { const op = a[0] as string, x = { ...(a[1] as Any) }, o = Q.F.get(real.get(x["order"]) ?? ""), who = (k: number): string => o?.people[k] ?? "nobody"; for (const k of ["order", "swap", "id"]) if (real.has(x[k])) x[k] = real.get(x[k]); if (op === "split") x["who"] = (x["who"] as number[]).map(who); else if ("who" in x) x["who"] = who(x["who"]); return Q.call(op, x); }
    if (what === "moved") { const l = Q.F.get(i)!.offer.slices[a[1]]!.legs[a[2]]!, key = `${l.number}@${l.dep}`, d = a[3] as number | null; for (const o of Q.F.orders) o.offer.slices.forEach((s, m) => s.legs.forEach((y, n) => { if (`${y.number}@${y.dep}` === key) Q.F.moved(o.id, m, n, d === null ? null : y.dep + d, d === null ? null : y.arr + d); })); return null; }
    if (what === "help_answer") { const w = Q.F.get(i)!.people[a[1]]; if (w) Q.help_answer(i, w, a[2], a[3], a[4], a[5]); return null; } if (what === "ticketed") { const n = Q.F.get(i)!.people.length; Q.ticketed(i, a[1], a[2] ? Array.from({ length: n }, (_, k) => `${a[1]}-${k}`) : null); return null; }
    if (what === "refunded") { Q.F.refunded(i, Q.F.get(i)!.owed![a[1] as "card"], a[2], a[1]); return null; } if (what === "group_answer") { Q.group_answer(i, { ...a[1], offer: offers.get("f1")! }); return null; } if (what === "answered") { Q.answered(i, a[1]); return null; }
    if (what === "not_paid") return Q.not_paid(i); if (what === "paid") return Q.paid(i, a[1], a[2], a[3]); if (what === "lent") return Q.lent(i, a[1], a[2]); if (what === "later_answer") return Q.later_answer(i, a[1]); if (what === "later_back") return Q.F.laterBack(i, a[1]).ok; throw new Error(what);
  };
  (V["steps"] as Any[]).forEach((s, n) => {
    const q = s["q"] as any[]; if (q[0] === "price") { const o = structuredClone(offers.get(q[1])!); (o.slices[0]!.fare.adult as { base: number }).base += q[2]; offers.set(o.id, o); return; }
    const raw = run(structuredClone(q)), asks = [...asked], now = Q.call("mine", {}) as Any; for (const r of now["trips"] as Any[]) { const id = r["order"]["id"] as string; if (!ids.has(id)) ids.set(id, `o${[...ids.values()].filter((v) => v[0] === "o").length}`); } for (const [l, k] of [["groups", "g"], ["alerts", "a"]] as const) for (const g of now[l] as Any[]) if (!ids.has(g["id"])) ids.set(g["id"], `${k}${[...ids.values()].filter((v) => v[0] === k).length}`);
    const out = plain(raw), said = out && typeof out === "object" ? { ok: out["ok"], ...(out["why"] ? { why: out["why"] } : {}), all: mark(out) } : raw, at = `step ${n}: ${JSON.stringify(q).slice(0, 300)}`;
    if (mark(said) !== mark(s["said"]) || mark(plain(now)) !== s["now"]) console.log(at, "\nsaid", JSON.stringify(sorted(out)), "\nnow", JSON.stringify(sorted(plain(now))));
    assert.deepEqual(said, s["said"], at); assert.equal(mark(plain(now)), s["now"], `what the traveller sees, ${at}`); assert.deepEqual(asks, s["asked"], at);
  });
});
void (0 as unknown as FqAnswer | TvPick);
