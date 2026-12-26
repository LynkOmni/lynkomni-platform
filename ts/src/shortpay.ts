/** Short pay addresses for paper and QR codes (blueprint 110.6 and 110.9; catalog/addresses.v1.json "short"). Port of
 *  core/short_pay.py; contract/vectors/short-pay.v1.json proves the two agree (python3 tools/short_pay_register.py after a
 *  change). A printed QR code writes the whole address in capitals, so it is smaller; what is read may be in any case. */
import { luhnOk } from "./idformat.js";
import { SHORT_PAY } from "./shortpay.generated.js";

export interface ShortKind { id?: string; to: string; code?: boolean; opens?: string }
export interface ShortRegister { host: string; kinds: Record<string, ShortKind>; shows: Record<string, readonly string[]>; wrong_tries: number; wait_minutes: number }
export interface ShortRead { kind: string; id: string; path: string; code: string }

const SP_READ = new RegExp(`^(?:https://)?${SHORT_PAY.host.replace(/\./g, "\\.")}/([a-z])(?:/([a-z]{4,6}-[0-9]{4}-[0-9]{4}-[0-9]{4}))?/?(?:#([A-Za-z0-9_-]{8,200}))?$`, "i");
function spCode(id: string): string | null {
  const m = /^(LO[A-Z]{2,4})-(\d{4})-(\d{4})-(\d{4})$/.exec(id);
  return m && luhnOk(`${m[2]}${m[3]}${m[4]}`) ? m[1]! : null;
}
/** The short address people read and type, or null for a number that has none. */
export function shortAddress(id: string): string | null {
  const code = spCode(id), k = code ? Object.entries(SHORT_PAY.kinds).find(([, v]) => v.id === code)?.[0] : undefined;
  return k ? ["https:", "", SHORT_PAY.host, k, id].join("/") : null;
}
/** The same address as a printed QR code writes it: all capitals. */
export const shortPrinted = (id: string): string | null => shortAddress(id)?.toUpperCase() ?? null;
/** A short address in any case, or null when it is not one: never a guess. */
export function readShort(text: string | null | undefined): ShortRead | null {
  const m = SP_READ.exec((text ?? "").trim()), kind = m?.[1]?.toLowerCase() ?? "", k = Object.hasOwn(SHORT_PAY.kinds, kind) ? SHORT_PAY.kinds[kind] : undefined;
  if (!m || !k) return null;
  const id = (m[2] ?? "").toUpperCase(), code = m[3] ?? "";
  if (k.code) return id || !code ? null : { kind, id: "", path: k.to, code };
  return code || !k.id || spCode(id) !== k.id ? null : { kind, id, path: k.to.replace(`{${k.id}}`, id), code: "" };
}
