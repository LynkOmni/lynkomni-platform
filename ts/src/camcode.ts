/** The owner's recovery code for LynkCCTV's locked video (core/camera_keys.py is the reference; tests prove the two agree): eight groups of
 *  five, no letter that looks like another, and the last group checks the rest. It is made on the recorder and shown once; it is never
 *  kept, sent or logged here. */
import { sha256, shaUtf8 } from "./sha256.js";

const LETTERS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ", BODY = 35;
export function cdCheck(body: string): string { const h = sha256(shaUtf8(`lynkcctv-code|${body}`)), n = ((h[0]! << 24) | (h[1]! << 16) | (h[2]! << 8) | h[3]!) >>> 0; return [0, 5, 10, 15, 20].map((s) => LETTERS[(n >>> s) & 31]).join(""); }
/** random: 35 bytes from the device's own source of chance. */
export function cdMake(random: Uint8Array): string { const body = [...random.slice(0, BODY)].map((b) => LETTERS[b & 31]).join(""); return cdShow(body + cdCheck(body)); }
export const cdShow = (code: string): string => (code.match(/.{1,5}/g) ?? []).join("-");
const cdPlain = (typed: string): string => typed.toUpperCase().replace(/[IL]/g, "1").replace(/O/g, "0").replace(/[^0-9A-Z]/g, "");
export function cdRead(typed: string): string | null { const c = cdPlain(typed); return c.length === BODY + 5 && [...c].every((x) => LETTERS.includes(x)) && cdCheck(c.slice(0, BODY)) === c.slice(BODY) ? c : null; }
/** Whether the person has the paper: its last five letters, however they are typed. */
export const cdLast = (code: string, typed: string): boolean => cdPlain(typed) === cdPlain(code).slice(-5);
