/** LynkMap for LynkBooking's page as its later part: the map's code and one area of streets arrive after the first screen
 *  (ts/src/later.ts), because most visits never open a map. */
import { BookWay } from "./bookway.js";
import type { FmHost } from "./fleetmap.js";
import { MOTION_STREETS } from "./motionstreets.generated.js";

/** The sample area of streets, opened once. A real app gets the area around the person from LynkMap's store. */
export const bwOpen = (host: FmHost): BookWay => new BookWay(MOTION_STREETS, "2026-12-24", host);
