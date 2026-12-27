/** The money guard: what counts as a place to pay to, and what happens when it changes. */
import assert from "node:assert/strict"; import { test } from "node:test";
import { hidePays, ibanOk, paysIn } from "../src/money.js";
const shown = (t: string): string[] => paysIn(t).map((p) => `${p.kind} ${p.id}`);
test("Accounts are found however they are written, and a long number is only a number without a bank beside it", () => {
  assert.ok(ibanOk("DE89370400440532013000") && ibanOk("GB82WEST12345698765432") && !ibanOk("DE88370400440532013000"));
  assert.deepEqual(shown("IBAN: DE89 3704 0044 0532 0130 00 BIC COBADEFF"), ["iban DE89370400440532013000"]); assert.deepEqual(shown("pay to GB82WEST12345698765432, thanks"), ["iban GB82WEST12345698765432"]); assert.deepEqual(shown("GB82-WEST-1234-5698-7654-32 PLEASE PAY SOON"), ["iban GB82WEST12345698765432"]);
  assert.deepEqual(shown("Bank: First Harbour\nAccount number: 0012 3456 789\nSort code: 20-11-33"), ["account 00123456789", "account 201133"]); assert.deepEqual(shown("Virement au compte n° 10005 00012 08123456789 44"), ["account 10005000120812345678944"]);
  assert.deepEqual(shown("请汇款到银行账号：6222 0210 0111 1234 567"), ["account 6222021001111234567"]); assert.deepEqual(shown("Pay by mobile money: +237 670 11 22 33"), ["phone 237670112233"]);
  assert.deepEqual(shown("Your account 12345678 is ready. Order 99887766."), []); assert.deepEqual(shown("Meeting 2027-03-01 at 10:00, room 1234567 AB12CD34EF56GH78"), []); assert.deepEqual(shown("send to 0x52908400098527886E0F7030069857D2E4169EE7 now").length, 1);
  const p = paysIn("IBAN DE89 3704 0044 0532 0130 00"); assert.equal(hidePays("<p>IBAN DE89 <b>3704</b>&nbsp;0044 0532 <i>0130</i> 00.</p>", p), "<p>IBAN DE •••• 3000.</p>"); assert.equal(p[0]!.shown, "DE •••• 3000");
  const long = "DE89 " + "ABCD ".repeat(40_000); const t = Date.now(); paysIn(long); paysIn("account " + "1 ".repeat(90_000) + "bank"); hidePays("DE89".repeat(20_000), p); assert.ok(Date.now() - t < 1500, "a hostile text never holds up the mail");
});
