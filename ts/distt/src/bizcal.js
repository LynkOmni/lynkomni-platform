const MIN_DAY = 1440;
const isoDay = (d) => new Date(d * 86_400_000).toISOString().slice(0, 10);
const weekday = (d) => ((d + 3) % 7) + 1; // 1970-01-01 was a Thursday; 1 is Monday
/** The offset in force on a local day, read at its noon: a clock changes at night, never inside opening hours. */
const offsetOn = (cal, d) => { let o = cal.offset; for (const c of cal.changes ?? [])
    if (d * MIN_DAY + 720 - c.offset >= c.from)
        o = c.offset; return o; };
/** The calendar that is always open: every day, minutes 0 to 1440, no holidays. */
export const ALWAYS = { id: "always", offset: 0, days: [1, 2, 3, 4, 5, 6, 7], open: 0, close: MIN_DAY, holidays: [] };
/** Business minutes of a calendar in [a, b): only open hours of working days that are not holidays, in the calendar's own clock. */
export function bizMinutes(cal, a, b) {
    if (b <= a)
        return 0;
    if (cal.changes?.length) {
        let sum = 0;
        for (let d = Math.floor(a / MIN_DAY) - 1; d <= Math.floor(b / MIN_DAY) + 1; d++) {
            if (!cal.days.includes(weekday(d)) || cal.holidays.includes(isoDay(d)))
                continue;
            const o = offsetOn(cal, d), s = Math.max(a, d * MIN_DAY + cal.open - o), e = Math.min(b, d * MIN_DAY + cal.close - o);
            if (e > s)
                sum += e - s;
        }
        return sum;
    }
    const la = a + cal.offset, lb = b + cal.offset;
    let sum = 0;
    for (let d = Math.floor(la / MIN_DAY); d <= Math.floor((lb - 1) / MIN_DAY); d++) {
        if (!cal.days.includes(weekday(d)) || cal.holidays.includes(isoDay(d)))
            continue;
        const s = Math.max(la, d * MIN_DAY + cal.open), e = Math.min(lb, d * MIN_DAY + cal.close);
        if (e > s)
            sum += e - s;
    }
    return sum;
}
/** The moment (UTC minutes) when `minutes` business minutes have passed after `from`. */
export function bizAdd(cal, from, minutes) {
    let left = minutes, l = from + cal.offset;
    if (left <= 0)
        return from;
    if (cal.changes?.length) {
        for (let d = Math.floor(from / MIN_DAY) - 1, guard = 0; guard < 4000; d++, guard++) {
            if (!cal.days.includes(weekday(d)) || cal.holidays.includes(isoDay(d)))
                continue;
            const o = offsetOn(cal, d), s = Math.max(from, d * MIN_DAY + cal.open - o), e = d * MIN_DAY + cal.close - o;
            if (e <= s)
                continue;
            if (e - s >= left)
                return s + left;
            left -= e - s;
        }
        throw new Error("calendar has no open hours");
    }
    for (let d = Math.floor(l / MIN_DAY), guard = 0; guard < 4000; d++, guard++) {
        if (!cal.days.includes(weekday(d)) || cal.holidays.includes(isoDay(d)))
            continue;
        const s = Math.max(l, d * MIN_DAY + cal.open), e = d * MIN_DAY + cal.close;
        if (e <= s)
            continue;
        if (e - s >= left)
            return s + left - cal.offset;
        left -= e - s;
    }
    throw new Error("calendar has no open hours");
}
