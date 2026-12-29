/** Calls an old mail service from an ordinary server: always locked, always checked, and never a machine inside our own house. */
import { connect } from "node:net";
import { connect as lock } from "node:tls";
import { inside, type Dns } from "../../src/dns.js";
import type { Dial, Line } from "../../src/old.js";

export function nodeDial(o: { dns: Pick<Dns, "a" | "aaaa">; port?: number; quiet?: number; /** Only for tests on one machine. */ home?: { ca: string } }): Dial {
  return async (host) => {
    const ips = [...await o.dns.a(host).catch(() => []), ...await o.dns.aaaa(host).catch(() => [])], ip = ips.find((x) => o.home || !inside(x)); if (!ip) throw new Error("not_found");
    const s = lock({ socket: connect(o.port ?? 993, ip), servername: host, rejectUnauthorized: true, ...(o.home ? { ca: o.home.ca } : {}) }); s.setTimeout(o.quiet ?? 30_000);
    const wait: Uint8Array[] = []; let over: Error | null = null, hears: (() => void) | null = null; const wake = (): void => { const h = hears; hears = null; h?.(); };
    s.on("data", (b: Uint8Array) => { wait.push(b); if (wait.length > 200) s.pause(); wake(); }); s.on("error", (e) => { over ??= e; wake(); }); s.on("timeout", () => { over ??= new Error("too_quiet"); s.destroy(); wake(); }); s.on("close", () => { over ??= new Error("hung_up"); wake(); });
    await new Promise<void>((ok, bad) => { let open = false; const end = (): void => { if (!open) bad(over ?? new Error("hung_up")); }; s.on("secure" + "Connect" as "connect", () => { open = true; ok(); }); s.on("error", end); s.on("close", end); });
    const line: Line = { write: async (b) => { if (over) throw over; if (!s.write(b)) await new Promise<void>((r) => { s.once("drain", r); s.once("close", r); }); }, read: async () => { for (;;) { const b = wait.shift(); if (b) { if (wait.length < 50) s.resume(); return b; } if (over) { if (over.message === "hung_up") return null; throw over; } await new Promise<void>((r) => { hears = r; }); } }, end: () => { s.end(); setTimeout(() => { s.destroy(); }, 1000).unref(); } };
    return line;
  };
}
