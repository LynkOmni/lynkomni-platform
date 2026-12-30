import { FileSql, MemoryBlobs } from "../hosts/node/store.js";
import { House } from "../hosts/node/house.js";
import { buildMail, type Draft } from "../src/build.js";
import { NO_PROOF, type Proof } from "../src/parcel.js";
import type { Outgoing, World } from "../src/post.js";
import type { Company, Limits } from "../src/company.js"; import type { Sql } from "../src/store.js";

/** A folder for the biggest tests: what thousands of customers keep doesn't fit into the memory. Empty: everything stays in memory. */
declare const process: { env: Record<string, string | undefined> }; const DISK = process.env["MAIL_TEST_DISK"] ?? "";
export const T0 = Date.UTC(2026, 11, 28, 9, 0, 0);
export const PASS: Proof = { ...NO_PROOF, spf: "pass", dkim: "pass", dmarc: "pass", policy: "reject" };
export function house(limits?: (c: string) => Limits, desk?: World["desk"], rang: Parameters<World["alert"]>[] = [], stops?: World["stops"], alertsFrom?: string[], work?: World["work"], company?: (s: Sql, id: string, l: Limits) => Company): { h: House; blobs: MemoryBlobs; sent: Outgoing[]; alerts: string[]; /** What everybody shares: the registry. */ books: FileSql[] } {
  const blobs = new MemoryBlobs(), sent: Outgoing[] = [], alerts: string[] = [], books: FileSql[] = [], keys = new Set<string>();
  const h = new House({ sql: (n) => { const s = new FileSql(DISK ? `${DISK}/${n}.db` : ":memory:", true); if (n === "registry") books.push(s); return s; }, blobs, open: DISK ? 400 : 100_000, site: "https://mail.example", reports: "reports@mail.example", send: async (_c, m) => { if (!keys.has(m.key)) { keys.add(m.key); sent.push(m); } }, alert: async (...a) => { rang.push(a); const [, b, f] = a; alerts.push(`${b}:${f}`); }, ...(limits ? { limits } : {}), ...(desk ? { desk } : {}), ...(stops ? { stops } : {}), ...(alertsFrom ? { alertsFrom } : {}), ...(work ? { work } : {}), ...(company ? { company } : {}) });
  return { h, blobs, sent, alerts, books };
}
let n = 0;
export function mail(d: Partial<Draft> & { from: Draft["from"] }): Uint8Array {
  return buildMail({ to: [{ name: "", address: "x@y.example" }], subject: "Hello", text: "Hello there", date: T0, mid: `m${++n}@test.example`, ...d });
}
export const who = (address: string, name = ""): { name: string; address: string } => ({ name, address });
export const bytes = (s: string): Uint8Array => new TextEncoder().encode(s);
export const text = (b: Uint8Array): string => new TextDecoder().decode(b);
/** The address of a made-up picture out in the world; nothing is ever loaded from it. */
export const pic = (host: string): string => ["https:", "", host, "a.png"].join("/");
export const PNG = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));
