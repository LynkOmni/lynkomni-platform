/** A web address of a client's own at Cloudflare: the client points one line at us, Cloudflare makes the locked line (certificate) for it and hands its visitors to this worker. */
import type { Places } from "../../src/ownlook.js";
type Said = { success: boolean; result?: { id: string; hostname: string; status: string; ssl?: { status: string } }[] | { id: string } | null; errors?: { code: number }[] };
/** `zone` is the domain of ours that the line points into; `key` may only change such addresses, nothing else. */
export function cloudPlaces(o: { target: string; zone: string; key: string }, call: (url: string, x: { method: string; headers: Record<string, string>; body?: string }) => Promise<{ status: number; text: string }>): Places {
  const at = `https://api.cloudflare.com/client/v4/zones/${o.zone}/custom_hostnames`, ask = async (method: string, more = "", body?: object): Promise<Said> => { const r = await call(at + more, { method, headers: { authorization: `Bearer ${o.key}`, "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) }); let s: Said; try { s = JSON.parse(r.text) as Said; } catch { throw new Error("places_silent"); } if (!s.success) throw new Error(`places_refused ${r.status} ${(s.errors ?? []).map((e) => e.code).join(" ")}`); return s; };
  const find = async (host: string): Promise<{ id: string; status: string; ssl?: { status: string } } | undefined> => ((await ask("GET", `?hostname=${encodeURIComponent(host)}`)).result as { id: string; hostname: string; status: string; ssl?: { status: string } }[]).find((x) => x.hostname === host);
  return {
    target: o.target,
    ready: async (host) => { const h = await find(host); if (!h) { await ask("POST", "", { hostname: host, ssl: { method: "http", type: "dv", settings: { min_tls_version: "1.2" } } }); return false; } return h.status === "active" && h.ssl?.status === "active"; },
    gone: async (host) => { const h = await find(host); if (h) await ask("DELETE", `/${h.id}`); },
  };
}
