/** LynkBooking's flights as the page's later part (ts/src/later.ts): most visits never open them, so the first screen never carries them. */
import { FS_AIRPORTS, fsCode, fsLoans, fsMany, fsNear, fsOffers, fsOthers, fsPast, fsPoints, fsSeats, fsStatus } from "./flightsample.js";
import { FlightCloud } from "./flightcloud.js";
import { PracticeSky } from "./flightpractice.js";
import { FlightView } from "./flightview.js";
import type { TvLeg } from "./flightlive.js";
import type { FvHost } from "./flightview.js";

/** Opened once, on the sample suppliers. unit: one whole of the currency in its smallest unit. */
export const fpOpen = (h: Omit<FvHost, "airports" | "offers" | "others" | "many" | "near" | "status" | "code" | "points" | "loans" | "past">, currency: () => string, unit: () => number): FlightView =>
  new FlightView({ ...h, airports: FS_AIRPORTS, others: fsOthers, doors: { ...h.doors, seats: (o, s, l) => fsSeats(o, s, l, unit()) }, near: fsNear, code: (text) => fsCode(text, unit(), h.doors.now()), points: (_o, number) => fsPoints(number, unit(), h.doors.now()), loans: (total) => fsLoans(total, unit()), past: (o, low) => fsPast(o, low, unit()), status: (l) => fsStatus(l, h.doors.now()), many: (parts, wish) => fsMany(parts, currency(), unit(), h.doors.now(), wish), offers: (from, to, out, back, wish) => fsOffers(from, to, out, back, currency(), unit(), h.doors.now(), true, wish) });

/** The practice cloud beside the page: what a practice partner does with a step, and the page that follows it. */
export interface FqLive { V: FlightView; C: FlightCloud; Q: PracticeSky; /** The payment partner's answer to the amount that was asked. */ paid: (order: string, amount: number, ref: string) => void }
export interface FqPage { key: () => string; draw: () => void; paying: (order: string, amount: number) => void; refused: (why: string) => void; heard: (op: string, ok: boolean) => void; fails: () => boolean; code: () => string; /** The samples of the tests need no waiting. */ wait?: number }
/** The same page with every step asked of the cloud (ts/src/flightcloud.ts), here a practice one with practice partners who always say yes. */
export function fqOpen(h: Parameters<typeof fpOpen>[0], currency: () => string, unit: () => number, p: FqPage): FqLive {
  const now = h.doors.now, at = (ms: number, f: () => void): void => { setTimeout(() => { f(); void C.seek(); }, p.wait ?? ms); }, every = (day: string): ReturnType<typeof fsOffers> => FS_AIRPORTS.flatMap((a) => FS_AIRPORTS.filter((b) => b !== a).flatMap((b) => fsOffers(a.code, b.code, day, "", currency(), unit(), now(), true)));
  const find = (no: string, day: string): TvLeg | null => every(day).flatMap((o) => o.slices.flatMap((s) => s.legs)).find((x) => { const n = x.number.toLowerCase(), name = x.airline.replace(/\s/g, "").toLowerCase(), short = x.airline.split(/\s+/).map((w) => w[0] ?? "").join("").toLowerCase(); return [n, name + n, short + n].includes(no); }) ?? null;
  const Q: PracticeSky = new PracticeSky({
    now, today: h.today, key: p.key, fee: h.doors.fee, find, seek: (a) => ("parts" in a ? fsMany(a.parts, currency(), unit(), now(), a) : fsOffers(a.from, a.to, a.out, a.back, currency(), unit(), now(), true, a)), seats: (o, s, l) => fsSeats(o, s, l, unit()), status: (l) => fsStatus(l, now()), points: (_o, n) => fsPoints(n, unit(), now()), others: fsOthers, code: (x) => fsCode(x, unit(), now()), loans: (n) => fsLoans(n, unit()),
    past: (o) => fsPast(o, o.slices.reduce((n, s) => n + s.fare.adult.base + s.fare.adult.tax, 0), unit()), again: (o) => o,
    ask: (what, id, x = {}) => {
      const F = Q.F; if (what === "ticket") at(5000, () => { const o = F.get(id)!; Q.ticketed(id, p.code().slice(0, 6), o.people.map((_, i) => `000-${String(1_400_229_130 + i + F.orders.length * 10)}`)); }); else if (what === "part") at(3000, () => Q.paid(id, x["amount"] as number, `${id}:${String(x["who"])}`, String(x["who"]))); else if (what === "lend") at(2500, () => Q.lent(id, true, `loan:${id}`)); else if (what === "later") at(4000, () => Q.later_answer(id, true));
      else if (what === "refund") at(6000, () => { for (const how of ["card", "credit"] as const) { const n = F.get(id)?.owed?.[how]; if (n) F.refunded(id, n, `back-${id}-${how}`, how); } }); else if (what === "later_back") at(4000, () => { F.laterBack(id, F.get(id)!.later!.ask); }); else if (what === "help") at(2500, () => { for (const y of Q.side.get(id)!.helps.filter((y) => y.who === x["who"] && y.kind === x["kind"])) Q.help_answer(id, y.who, y.kind, y.slice, y.leg, true); });
      else if (what === "group") at(2500, () => { const g = Q.groups.find((y) => y.id === id)!, o = fsOffers(g.from, g.to, g.out, g.back, currency(), unit(), now(), true)[0], t = now(); Q.group_answer(id, o ? { each: Math.round(o.slices.reduce((n, s) => n + s.fare.adult.base + s.fare.adult.tax, 0) * 0.94), until: t + 3 * 86_400, names_by: Math.max(t + 86_400, o.slices[0]!.legs[0]!.dep - 14 * 86_400), offer: o } : null); }); else at(2500, () => Q.answered(id, true));
    } });
  const quiet = new Set(["offers", "seat_map", "how", "flight", "worth", "lenders", "before", "again", "others", "mine", "cost"]);
  const C: FlightCloud = new FlightCloud({ key: p.key, now, online: h.online, draw: p.draw, paying: p.paying, refused: p.refused, tell: async (op, a) => { await new Promise((r) => setTimeout(r, p.wait ?? (quiet.has(op) ? 150 : 450))); if (!h.online()) throw new Error("offline"); const r = Q.call(op, structuredClone(a)); if (!quiet.has(op)) p.heard(op, r.ok); return structuredClone(r); } });
  const { seats, ...doors } = C.doors(), V = new FlightView({ ...h, airports: FS_AIRPORTS, near: fsNear, code: () => null, points: () => null, ...doors, live: C, doors: { ...h.doors, seats, reprice: () => null } }); C.V = V;
  return { V, C, Q, paid: (order, amount, ref) => { if (p.fails()) Q.not_paid(order); else Q.paid(order, amount, ref); void C.seek(); } };
}
