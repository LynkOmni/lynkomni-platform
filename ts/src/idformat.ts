/** The pure part of the LynkOmni Universal Identifier Standard (ts/src/ids.ts re-exports it): the check digit and the printed
 *  form. No Node or browser imports, so screens in the browser format ids the same way the registry does. */
export function luhnDigit(p11: string): string {
  let s = 0;
  [...p11].reverse().forEach((ch, i) => { let d = Number(ch) * (i % 2 === 0 ? 2 : 1); if (d > 9) d -= 9; s += d; });
  return String((10 - (s % 10)) % 10);
}
export function luhnOk(p12: string): boolean {
  let s = 0;
  [...p12].reverse().forEach((ch, i) => { let d = Number(ch) * (i % 2 === 1 ? 2 : 1); if (d > 9) d -= 9; s += d; });
  return s % 10 === 0;
}
export const format = (code: string, p12: string): string => `LO${code}-${p12.slice(0, 4)}-${p12.slice(4, 8)}-${p12.slice(8)}`;
