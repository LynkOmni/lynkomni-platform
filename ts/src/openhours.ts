/** When somebody is at an address (catalog/my-data.v1.json follow.addresses.details; core/my_data.py open_at is the reference). */
export interface AdOpen { days: number[]; from: number; to: number }
/** Whether somebody is there for the whole of this time (weekday 1 Monday to 7 Sunday, minutes of the day); no hours: at any time. */
export const adOpenAt = (o: AdOpen | null | undefined, weekday: number, from: number, to: number): boolean => !o || (o.days.includes(weekday) && o.from <= from && to <= o.to);
