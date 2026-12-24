/** The days of a subscription (the port of core/cart.py plan_day), on the calendar regular orders use. */
import { mkRegularDay } from "./market.js";
import type { MkEvery } from "./market.js";

/** The day (from 1 January 1970) of the n-th payment; the first comes when the trial ends. */
export const caPlanDay = (start: number, trial: number, every: string, n: number): number => mkRegularDay(start + trial, every as MkEvery, n);
