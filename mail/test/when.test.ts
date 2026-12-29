import { test } from "node:test";
import assert from "node:assert/strict";
import { between, DAY, lastOf, momentOf, offsetAt, readRepeat, times, wallOf, writeRepeat, zoneNamed, zoneOk } from "../src/when.js";
const W = (s: string): number => Date.parse(`${s}Z`), show = (l: number[], n = 10): string[] => l.map((t) => new Date(t).toISOString().slice(0, n)), take = (rule: string, start: string, n: number, len = 10): string[] => { const r = readRepeat(rule, "UTC"); assert.ok(r, rule); const o: number[] = []; for (const t of times(W(start), r)) { o.push(t); if (o.length >= n) break; } return show(o, len); };

test("Clocks in every zone, also on the two nights they change", () => {
  assert.equal(offsetAt(W("2026-12-27T10:00:00"), "Africa/Douala"), 3_600_000); assert.equal(offsetAt(W("2026-07-01T10:00:00"), "America/New_York"), -4 * 3_600_000); assert.equal(offsetAt(W("2026-07-01T10:00:00"), "Asia/Calcutta"), 19_800_000); assert.equal(offsetAt(0, "+05:45"), 20_700_000); assert.equal(offsetAt(0, "-03:30"), -12_600_000);
  assert.equal(momentOf(W("2026-03-29T09:00:00"), "Europe/Paris"), W("2026-03-29T07:00:00")); assert.equal(momentOf(W("2026-03-28T09:00:00"), "Europe/Paris"), W("2026-03-28T08:00:00"));
  const lost = momentOf(W("2026-03-29T02:30:00"), "Europe/Paris"); assert.equal(wallOf(lost, "Europe/Paris"), W("2026-03-29T03:30:00"));           // that night there is no half past two
  assert.equal(momentOf(W("2026-10-25T02:30:00"), "Europe/Paris"), W("2026-10-25T00:30:00"));                                                         // and here there are two: the first
  for (const z of ["Pacific/Kiritimati", "Australia/Lord_Howe", "America/St_Johns", "Asia/Tehran", "Pacific/Chatham"]) for (const d of ["2026-01-15T00:00:00", "2026-07-15T23:59:00"]) assert.equal(wallOf(momentOf(W(d), z), z), W(d), z);
  assert.ok(zoneOk("Africa/Douala") && zoneOk("+01:00") && !zoneOk("Mars/Base") && !zoneOk("<x>") && !zoneOk(""));
});
test("The names other calendars give to zones", () => {
  assert.equal(zoneNamed("W. Central Africa Standard Time"), "Africa/Lagos"); assert.equal(zoneNamed('"Romance Standard Time"'), "Europe/Paris"); assert.equal(zoneNamed("/freeassociation.sourceforge.net/Europe/Berlin"), "Europe/Berlin"); assert.equal(zoneNamed("America/Argentina/Buenos_Aires"), "America/Argentina/Buenos_Aires"); assert.equal(zoneNamed("(UTC+05:30) Chennai"), "+05:30"); assert.equal(zoneNamed("GMT"), "UTC"); assert.equal(zoneNamed("Customized Time Zone"), "");
  for (const n of ["GMT Standard Time", "Pacific Standard Time", "Tokyo Standard Time", "Central Asia Standard Time", "Yukon Standard Time", "Qyzylorda Standard Time"]) assert.ok(zoneOk(zoneNamed(n)), n);
});
test("Things that come back, as the examples of the standard have them", () => {
  assert.deepEqual(take("FREQ=DAILY;COUNT=3", "1997-09-02T09:00:00", 9), ["1997-09-02", "1997-09-03", "1997-09-04"]); assert.deepEqual(take("FREQ=DAILY;INTERVAL=10;COUNT=5", "1997-09-02T09:00:00", 9), ["1997-09-02", "1997-09-12", "1997-09-22", "1997-10-02", "1997-10-12"]);
  assert.deepEqual(take("FREQ=WEEKLY;INTERVAL=2;COUNT=8;WKST=SU;BYDAY=TU,TH", "1997-09-02T09:00:00", 9), ["1997-09-02", "1997-09-04", "1997-09-16", "1997-09-18", "1997-09-30", "1997-10-02", "1997-10-14", "1997-10-16"]);
  assert.deepEqual(take("FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=TU,SU;WKST=MO", "1997-08-05T09:00:00", 9), ["1997-08-05", "1997-08-10", "1997-08-19", "1997-08-24"]); assert.deepEqual(take("FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=TU,SU;WKST=SU", "1997-08-05T09:00:00", 9), ["1997-08-05", "1997-08-17", "1997-08-19", "1997-08-31"]);
  assert.deepEqual(take("FREQ=MONTHLY;COUNT=4;BYDAY=1FR", "1997-09-05T09:00:00", 9), ["1997-09-05", "1997-10-03", "1997-11-07", "1997-12-05"]); assert.deepEqual(take("FREQ=MONTHLY;COUNT=4;BYDAY=-2MO", "1997-09-22T09:00:00", 9), ["1997-09-22", "1997-10-20", "1997-11-17", "1997-12-22"]); assert.deepEqual(take("FREQ=MONTHLY;BYMONTHDAY=-3", "1997-09-28T09:00:00", 4), ["1997-09-28", "1997-10-29", "1997-11-28", "1997-12-29"]);
  assert.deepEqual(take("FREQ=MONTHLY;BYDAY=FR;BYMONTHDAY=13", "1997-09-02T09:00:00", 5), ["1998-02-13", "1998-03-13", "1998-11-13", "1999-08-13", "2000-10-13"]); assert.deepEqual(take("FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-2", "1997-09-29T09:00:00", 4), ["1997-09-29", "1997-10-30", "1997-11-27", "1997-12-30"]);
  assert.deepEqual(take("FREQ=YEARLY;COUNT=4;BYMONTH=6,7", "1997-06-10T09:00:00", 9), ["1997-06-10", "1997-07-10", "1998-06-10", "1998-07-10"]); assert.deepEqual(take("FREQ=YEARLY;BYDAY=20MO", "1997-05-19T09:00:00", 3), ["1997-05-19", "1998-05-18", "1999-05-17"]); assert.deepEqual(take("FREQ=YEARLY;BYMONTH=3;BYDAY=TH", "1997-03-13T09:00:00", 4), ["1997-03-13", "1997-03-20", "1997-03-27", "1998-03-05"]);
  assert.deepEqual(take("FREQ=YEARLY", "2024-02-29T09:00:00", 2), ["2024-02-29", "2028-02-29"]); assert.deepEqual(take("FREQ=MONTHLY", "2026-01-31T09:00:00", 3), ["2026-01-31", "2026-03-31", "2026-05-31"]); assert.deepEqual(take("FREQ=DAILY;UNTIL=19970904T090000Z", "1997-09-02T09:00:00", 9), ["1997-09-02", "1997-09-03", "1997-09-04"]);
  assert.deepEqual(take("FREQ=DAILY;BYMONTH=1;BYDAY=SU,SA", "2026-01-01T09:00:00", 3), ["2026-01-03", "2026-01-04", "2026-01-10"]);
  for (const bad of ["", "FREQ=MINUTELY", "FREQ=WEEKLY;BYDAY=XX", "FREQ=DAILY;INTERVAL=0", "FREQ=DAILY;COUNT=-1", "FREQ=YEARLY;BYWEEKNO=20", "FREQ=DAILY;UNTIL=soon"]) assert.equal(readRepeat(bad, "UTC"), null, bad);
});
test("Only the asked days are worked out, quickly, and a rule that means nothing ends", () => {
  const r = readRepeat("FREQ=WEEKLY;BYDAY=MO,WE", "UTC")!, t0 = Date.now(); assert.deepEqual(show(between(W("1990-01-01T10:00:00"), r, W("2026-12-28T00:00:00"), W("2027-01-04T00:00:00"))), ["2026-12-28", "2026-12-30"]);
  assert.deepEqual(show(between(W("1970-01-31T10:00:00"), readRepeat("FREQ=MONTHLY", "UTC"), W("2026-12-01T00:00:00"), W("2027-02-01T00:00:00"))), ["2026-12-31", "2027-01-31"]); assert.deepEqual(between(W("2026-01-01T10:00:00"), readRepeat("FREQ=MONTHLY;BYMONTH=2;BYMONTHDAY=30", "UTC"), W("2027-01-01T00:00:00"), W("2028-01-01T00:00:00")), []);
  assert.ok(Date.now() - t0 < 500); assert.deepEqual(show(between(W("2026-12-27T10:00:00"), null, W("2026-12-27T00:00:00"), W("2026-12-28T00:00:00"))), ["2026-12-27"]);
  assert.deepEqual(show(between(W("2026-12-27T10:00:00"), readRepeat("FREQ=WEEKLY;BYDAY=MO", "UTC"), W("2026-12-01T00:00:00"), W("2027-01-06T00:00:00"))), ["2026-12-27", "2026-12-28", "2027-01-04"]);   // the first time counts though it is a Sunday
  assert.equal(lastOf(0, r), null); assert.equal(lastOf(5, null), 5); assert.equal(show([lastOf(W("2026-01-01T09:00:00"), readRepeat("FREQ=DAILY;COUNT=10", "UTC"))!])[0], "2026-01-10"); assert.equal(show([lastOf(W("2026-01-01T09:00:00"), readRepeat("FREQ=WEEKLY;UNTIL=20270101", "UTC"))!])[0], "2026-12-31"); assert.equal(DAY, 86_400_000);
});
test("A rule is written the way it was read", () => {
  for (const x of ["FREQ=DAILY", "FREQ=WEEKLY;INTERVAL=2;COUNT=8;BYDAY=TU,TH;WKST=SU", "FREQ=MONTHLY;BYDAY=-1FR", "FREQ=YEARLY;BYMONTH=6;BYMONTHDAY=1,-1;BYSETPOS=1"]) assert.equal(writeRepeat(readRepeat(x, "UTC")!, "UTC", false), x);
  assert.equal(writeRepeat(readRepeat("FREQ=DAILY;UNTIL=20270101T080000Z", "Africa/Douala")!, "Africa/Douala", false), "FREQ=DAILY;UNTIL=20270101T080000Z"); assert.equal(writeRepeat(readRepeat("FREQ=DAILY;UNTIL=20270101", "UTC")!, "UTC", true), "FREQ=DAILY;UNTIL=20270101");
});
