/** Two stand-ins for Cloudflare that know each other only by the sealed line between them. */
import worker, { line } from "../hosts/cloudflare/worker.js"; import { cloud, type Cloud } from "./cloud.js"; export const KEY = "k".repeat(40);
export interface Pair { a: Cloud; b: Cloud; /** Called before each question over the line. */ fault: { f: (() => void) | null }; asked: { n: number } }
export function pair(regions = ""): Pair {
  const a = cloud(regions, { place: "", twin: { url: "https://two.example/.house", key: KEY, place: "b:" } }), b = cloud(regions, { place: "b:", twin: { url: "https://one.example/.house", key: KEY, place: "", first: true } }), fault: Pair["fault"] = { f: null }, asked = { n: 0 };
  line.post = async (url, headers, body) => { asked.n++; fault.f?.(); const r = await worker.fetch(new Request(url, { method: "POST", headers, body }), url.includes("two.") ? b.env : a.env); return { status: r.status, text: await r.text() }; }; return { a, b, fault, asked };
}
export const start = async (x: Cloud): Promise<void> => { const r = JSON.parse(await (await x.moving.get("all").fetch("https://mail/all", { body: JSON.stringify({ do: "start" }) })).text()) as { e?: string }; if (r.e) throw new Error(r.e); };
