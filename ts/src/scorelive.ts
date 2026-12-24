/** The public scorecard (build section 6, blueprint 71.8 and 71.9; rules in catalog/status.v1.json scorecard): how well LynkOmni keeps its
 *  own promises, month by month. Each line is counted here from the engine that made the promise and never typed. A promise belongs to the
 *  month (UTC) it was due in and counts only once its time has passed; one that was never answered counts as missed. Fewer than five are not
 *  shown as a figure. Times are whole minutes since 1970; shares are whole basis points, rounded down. */
import { STATUS } from "./status.generated.js";
import type { LiveStatus } from "./statuslive.js";

export type ScMeasure = (typeof STATUS.scorecard.measures)[number]["id"];
/** One promise: when it was due, and whether it was kept (null: not answered yet). */
export interface ScPromise { id: string; due: number; kept: boolean | null }
/** none: nothing was due; few: fewer than the register's least; counted: the figure. */
export interface ScFigure { state: "none" | "few" | "counted"; kept: number; due: number; shareBp: number }
export interface ScMonth { month: string; figures: Record<ScMeasure, ScFigure>; workingBp: number | null }
const SC = STATUS.scorecard, SC_DAY = STATUS.history.day_minutes;

export const scMonthOf = (minute: number): string => new Date(minute * 60_000).toISOString().slice(0, 7);
/** The first minute of a month such as 2026-12, and of the month after it. */
export function scMonthSpan(month: string): { from: number; to: number } { const [y = 0, m = 1] = month.split("-").map(Number); return { from: Date.UTC(y, m - 1, 1) / 60_000, to: Date.UTC(y, m, 1) / 60_000 }; }
export function scCount(list: readonly ScPromise[], month: string, at: number): ScFigure {
  const passed = list.filter((p) => scMonthOf(p.due) === month && p.due < at), kept = passed.filter((p) => p.kept === true).length, due = passed.length;
  return due === 0 ? { state: "none", kept: 0, due: 0, shareBp: 0 } : due < SC.hide_below ? { state: "few", kept: 0, due: 0, shareBp: 0 } : { state: "counted", kept, due, shareBp: Math.floor((kept * 10_000) / due) };
}

/** What happened, published in time after a long outage. The other three promises are read by ts/src/scorefeeds.ts, on the staff side only. */
export function scReview(S: LiveStatus, at: number): ScPromise[] {
  const open = S.reviewDue(at).map((r) => ({ id: r.id, due: r.due, kept: null }));
  return [...open, ...S.incidents.flatMap((i) => (i.review && i.to !== null ? [{ id: i.id, due: i.to + STATUS.review.publish_within_days * SC_DAY, kept: i.review.at <= i.to + STATUS.review.publish_within_days * SC_DAY }] : []))];
}
/** The share of minutes every service together was running, in one month up to a minute; null when there is no record. */
export function scWorking(S: LiveStatus, services: readonly string[], month: string, at: number): number | null {
  const { from, to } = scMonthSpan(month); let minutes = 0, lost = 0;
  for (const s of services) for (let d = Math.floor(from / SC_DAY); d * SC_DAY < Math.min(to, at); d++) { const x = S.day(s, "", d, at); if (x.known) { minutes += x.minutes; lost += x.lost; } }
  return minutes === 0 ? null : Math.floor((minutes * 10_000 - lost) / minutes);
}
/** The months from the newest back to the first one with a record, at most the register's number. */
export function scorecard(all: Readonly<Record<ScMeasure, readonly ScPromise[]>>, S: LiveStatus, services: readonly string[], at: number): ScMonth[] {
  const out: ScMonth[] = []; let month = scMonthOf(at);
  while (out.length < SC.months && scMonthSpan(month).to > S.since) {
    out.push({ month, workingBp: scWorking(S, services, month, at), figures: Object.fromEntries(SC.measures.map((m) => [m.id, scCount(all[m.id], month, at)])) as Record<ScMeasure, ScFigure> });
    month = scMonthOf(scMonthSpan(month).from - 1);
  }
  return out;
}
