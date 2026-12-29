/** One small rule of the way there, kept apart from the map so a page that only shows a time never carries the map (ts/src/bookway.ts). */
/** When to leave to be there on time, in seconds, rounded down to a whole five minutes so nobody is late by a rounding. */
export const bwLeave = (start, way_s) => Math.floor((start - way_s) / 300) * 300;
