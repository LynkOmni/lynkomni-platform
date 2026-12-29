import { plain } from "./address.js";
const MOST = 40_000;
/** The line in the head of an email with which other programs, and ours, hand over their key. */
export const keyLine = (address: string, pub: string): string => `addr=${address}; prefer-encrypt=mutual; keydata= ${pub.match(/.{1,72}/g)!.join(" ")}`;
export function keyInHead(v: string, from: string): string { if (!v || v.length > MOST) return ""; const get = (k: string): string => new RegExp(`(?:^|;)\\s*${k}\\s*=\\s*([^;]*)`, "i").exec(v)?.[1]?.trim() ?? ""; return plain(get("addr")) === plain(from) ? get("keydata").replace(/\s+/g, "") : ""; }
