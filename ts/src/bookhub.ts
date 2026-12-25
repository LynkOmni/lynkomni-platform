/** The door to LynkBooking's further services on the customer page: a later part (ts/src/later.ts). Each new service adds its part here. */
import { MoreHub } from "./bookmore.js";
import type { MpHost } from "./bookmore.js";
import { ShowPart } from "./bookshow.js";

export const mpOpen = (h: MpHost): MoreHub => new MoreHub([new ShowPart(h)], h);
