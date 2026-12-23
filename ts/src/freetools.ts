/** LynkOmni's free tools on the website (ADDRESS SYSTEM 110.9, LynkReach free_tools): the sums behind the margin and loan
 *  calculators. Everything is worked out on the visitor's device in whole numbers (minor units, basis points), never floats, and
 *  nothing typed is kept or sent. The QR code maker draws with ts/src/qr.ts. */
export type ToolId = "qr" | "margin" | "loan";
/** Digits of any script as 0 to 9: every script's ten digits stand next to each other in Unicode, starting with its zero. */
export function plainDigits(text: string): string {
  return text.replace(/\p{Nd}/gu, (c) => { const cp = c.codePointAt(0)!; let n = 0; while (n < 60 && /\p{Nd}/u.test(String.fromCodePoint(cp - n - 1))) n++; return String(n % 10); });
}
/** A typed number as whole units of 10 to the minus `places` (places 2: hundredths), read the way people write it (1,234.50, 1.234,50,
 *  1 234,50, digits of any script). The last mark is the decimal one only when one or two digits follow it, or three after a full stop
 *  where the number has three decimals. Null when it is not a number, is too large or has more decimals than it can hold. */
export function readUnits(text: string, places: number): number | null {
  const s = plainDigits(text).replace(/[\s\u00a0\u202f'’]/g, "").replace(/٫/g, ".").replace(/[٬،]/g, ",");
  if (!/^\d[\d.,]*$/.test(s)) return null;
  const at = Math.max(s.lastIndexOf("."), s.lastIndexOf(",")), after = at < 0 ? 0 : s.length - at - 1;
  const dec = at >= 0 && after >= 1 && (after <= 2 || (after === 3 && places === 3 && s[at] === "." && s.indexOf(".") === at)), whole = (dec ? s.slice(0, at) : s).replace(/[.,]/g, ""), frac = dec ? s.slice(at + 1) : "";
  if (at >= 0 && after === 0) return null;
  if (!whole || whole.length > 15 - Math.max(places, 2) || /[1-9]/.test(frac.slice(places))) return null;
  return Number(whole + frac.slice(0, places).padEnd(places, "0"));
}
/** The same as whole hundredths. */
export const readHundredths = (text: string): number | null => readUnits(text, 2);
const roundDiv = (a: bigint, b: bigint): bigint => { const neg = a < 0n, x = neg ? -a : a, q = (2n * x + b) / (2n * b); return neg ? -q : q; };
/** Profit, margin (share of the price) and markup (share of the cost), the shares in hundredths of a percent. Markup needs a cost. */
export function margin(cost: number, price: number): { profit: number; margin_bp: number; markup_bp: number | null } | null {
  if (price <= 0) return null;
  const p = BigInt(price) - BigInt(cost);
  return { profit: Number(p), margin_bp: Number(roundDiv(p * 10000n, BigInt(price))), markup_bp: cost > 0 ? Number(roundDiv(p * 10000n, BigInt(cost))) : null };
}
export const LOAN_MAX_MONTHS = 480, LOAN_MAX_RATE_BP = 10000;
/** A loan paid back in equal monthly payments: the payment is worked out exactly and rounded once; each month's interest is rounded
 *  once, and the last payment takes what is left, so the loan always ends at zero. */
export function loan(amount: number, rateBp: number, months: number): { payment: number; last: number; interest: number; total: number } | null {
  if (amount <= 0 || rateBp < 0 || rateBp > LOAN_MAX_RATE_BP || !Number.isInteger(months) || months < 1 || months > LOAN_MAX_MONTHS) return null;
  const A = BigInt(amount), r = BigInt(rateBp), D = 120000n, n = BigInt(months);
  const g = (D + r) ** n, pay = r === 0n ? roundDiv(A, n) : roundDiv(A * r * g, D * (g - D ** n));
  let left = A, interest = 0n, last = 0n;
  for (let i = 1; i <= months; i++) { const it = roundDiv(left * r, D); interest += it; if (i === months) { last = left + it; left = 0n; } else left = left + it - pay; }
  return { payment: Number(pay), last: Number(last), interest: Number(interest), total: Number(A + interest) };
}
