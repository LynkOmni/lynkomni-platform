import assert from "node:assert/strict";
import test from "node:test";
import { calDigits, calFirstDay, calMove, calOrder, calParse, calShow, calWhy } from "../src/calday.js";
import { calWeeks } from "../src/calendar.js";

const T = "2026-12-30";
test("a date is typed the way each country writes it, and is always one and the same value", () => {
  assert.equal(calOrder("en-US"), "mdy"); assert.equal(calOrder("fr-CM"), "dmy"); assert.equal(calOrder("ja-JP"), "ymd"); assert.equal(calOrder("rw-RW"), "dmy");
  assert.equal(calParse("5/6/2027", "day", "en-US", T), "2027-05-06"); assert.equal(calParse("5/6/2027", "day", "fr-CM", T), "2027-06-05");
  assert.equal(calParse("2027-06-05", "day", "fr-CM", T), "2027-06-05"); assert.equal(calParse("05062027", "day", "fr-CM", T), "2027-06-05"); assert.equal(calParse("20270605", "day", "fr-CM", T), "2027-06-05");
  assert.equal(calParse("٠٥/٠٦/٢٠٢٧", "day", "ar-EG", T), "2027-06-05"); assert.equal(calDigits("०५"), "05");
});
test("half a date is no date until the person leaves the box, and a day that does not exist never is one", () => {
  assert.equal(calParse("5/6/20", "day", "fr-CM", T), null); assert.equal(calParse("5/6/27", "day", "fr-CM", T, true), "2027-06-05"); assert.equal(calParse("5/6/50", "day", "fr-CM", T, true), "1950-06-05"); assert.equal(calParse("5/6", "day", "fr-CM", T, true), "2026-06-05");
  assert.equal(calParse("30/02/2027", "day", "fr-CM", T, true), null); assert.equal(calParse("29/02/2028", "day", "fr-CM", T), "2028-02-29"); assert.equal(calParse("soon", "day", "fr-CM", T, true), null);
});
test("a day with a time, and a month", () => {
  assert.equal(calParse("05/06/2027 14:30", "when", "fr-CM", T), "2027-06-05T14:30"); assert.equal(calParse("6/5/2027 2:30 pm", "when", "en-US", T), "2027-06-05T14:30"); assert.equal(calParse("05/06/2027", "when", "fr-CM", T), null);
  assert.equal(calParse("06/2027", "month", "fr-CM", T), "2027-06"); assert.equal(calParse("2027-13", "month", "fr-CM", T), null);
});
test("what is shown is read back as the same date in every language", () => {
  for (const l of "am ar be bg bn bs ckb de el en es fa fil fr ha he hi hr hu id it ja ko ms nb nl pl ps pt qu ro ru rw sd sm sr sr-Latn sv sw ta th tr ug uk ur vi yi yo zh-Hans zh-Hant zu".split(" ")) for (const [k, v] of [["day", "2027-02-01"], ["when", "2027-02-01T09:05"], ["month", "2027-02"], ["days", "2027-02-01, 2027-12-25"]] as const) assert.equal(calParse(calShow(v, k, l), k, l, T), v, `${l} ${k} ${calShow(v, k, l)}`);
});
test("months of unequal length, weeks from the country's own first day, and why a day is closed", () => {
  assert.equal(calMove("2027-01-31", { months: 1 }), "2027-02-28"); assert.equal(calMove("2028-02-29", { months: 12 }), "2029-02-28"); assert.equal(calMove("2027-01-01", { days: -1 }), "2026-12-31");
  assert.equal(calFirstDay("en-US"), 7); assert.equal(calFirstDay("fr-FR"), 1);
  // 1 February 2027 is a Monday: four whole weeks from Monday, five rows from Sunday
  assert.equal(calWeeks(2027, 2, 1).length, 4); assert.equal(calWeeks(2027, 2, 7).length, 5); assert.deepEqual(calWeeks(2027, 2, 7)[0], [null, "2027-02-01", "2027-02-02", "2027-02-03", "2027-02-04", "2027-02-05", "2027-02-06"]);
  assert.equal(calWhy("2027-01-01", { min: "2027-01-02" }), "from"); assert.equal(calWhy("2027-01-03", { max: "2027-01-02" }), "until"); assert.equal(calWhy("2027-01-03", { off: ["2027-01-03"] }), "closed"); assert.equal(calWhy("2027-01-03", {}), null);
});
