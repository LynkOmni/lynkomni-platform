/** The door between LynkMotion's trips and LynkHR's timesheet (link motion-hr; section 7B). LynkMotion hands over a way to ask for one
 *  driver's working days in a week; LynkHR puts them in the timesheet table for the person to look at and change. Neither brings the
 *  other in, and nothing is sent by itself. */
export interface TripDay { day: string; minutes: number }
export const TRIP_HOURS: { ask: ((name: string, monday: string) => TripDay[] | null) | null } = { ask: null };
