/** The door to LynkBooking's further services on the customer page: a later part (ts/src/later.ts). Each new service adds its part here. */
import { CarePart } from "./bookcare.js";
import { FamilyPart } from "./bookfamily.js";
import { MixPart } from "./bookmixed.js";
import { SellPart } from "./booksell.js";
import { MoreHub } from "./bookmore.js";
import { OfferPart } from "./offerview.js";
import { LinePart } from "./tripview.js";
import type { LvHost } from "./tripview.js";
import { OutPart } from "./bookout.js";
import { RoomPart } from "./bookroom.js";
import { ShowPart } from "./bookshow.js";
import { SleepPart } from "./stayshopview.js";
import { WheelPart } from "./wheelview.js";
import type { WvHost } from "./wheelview.js";

/** Tours, tables, visits, classes and places to hire: the full page, with what each service has beside it standing in its older part. */
const mpOffers = (h: WvHost): OfferPart[] => { const show = new ShowPart(h), out = new OutPart(h), care = new CarePart(h); return [new OfferPart(h, ["tour", "table"], { tour: out, table: out }), new OfferPart(h, ["appointment", "class"], { appointment: care, class: care }), new OfferPart(h, ["space"], { space: new RoomPart(h) }), new OfferPart(h, ["ride"]), new OfferPart(h, ["event", "cinema"], { event: show, cinema: show })]; };
export const mpOpen = (h: WvHost & LvHost): MoreHub => new MoreHub([...(h.lines ? [new LinePart(h)] : []), new SleepPart(h), new WheelPart(h), ...mpOffers(h), new FamilyPart(h), new SellPart(h), ...(h.find ? [new MixPart(h)] : [])], h);
