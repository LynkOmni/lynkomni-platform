/** LynkBooking's flights as the page's later part (ts/src/later.ts): most visits never open them, so the first screen never carries them. */
import { FS_AIRPORTS, fsCode, fsLoans, fsMany, fsNear, fsOffers, fsOthers, fsPast, fsPoints, fsSeats, fsStatus } from "./flightsample.js";
import { FlightView } from "./flightview.js";
import type { FvHost } from "./flightview.js";

/** Opened once, on the sample suppliers. unit: one whole of the currency in its smallest unit. */
export const fpOpen = (h: Omit<FvHost, "airports" | "offers" | "others" | "many" | "near" | "status" | "code" | "points" | "loans" | "past">, currency: () => string, unit: () => number): FlightView =>
  new FlightView({ ...h, airports: FS_AIRPORTS, others: fsOthers, doors: { ...h.doors, seats: (o, s, l) => fsSeats(o, s, l, unit()) }, near: fsNear, code: (text) => fsCode(text, unit(), h.doors.now()), points: (_o, number) => fsPoints(number, unit(), h.doors.now()), loans: (total) => fsLoans(total, unit()), past: (o, low) => fsPast(o, low, unit()), status: (l) => fsStatus(l, h.doors.now()), many: (parts, wish) => fsMany(parts, currency(), unit(), h.doors.now(), wish), offers: (from, to, out, back, wish) => fsOffers(from, to, out, back, currency(), unit(), h.doors.now(), true, wish) });
