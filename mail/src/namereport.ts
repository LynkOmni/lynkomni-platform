/** Reads the daily reports of other mail services about who sends in our names (DMARC, RFC 7489). A report holds numbers and addresses of machines, never an email. */
import { asciiDomain } from "./address.js"; import { readMail } from "./mime.js"; import { Packed, walk } from "./see.js"; import { readUpTo } from "./outside.js"; import { level, type NameReport, type Policy, type SourceRow } from "./shield.js";
const MOST = 30_000_000, ROWS = 20_000;
/** The neighbourhood of a machine: a service sends from many of them side by side. */
export function network(ip: string): string {
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip.trim()); if (v4) return v4.slice(1).every((x) => Number(x) < 256) ? `${Number(v4[1])}.${Number(v4[2])}.${Number(v4[3])}.0/24` : "";
  const s = ip.trim().toLowerCase(); if (!/^[0-9a-f:]{2,39}$/.test(s) || s.split("::").length > 2) return ""; const [a, b] = s.split("::") as [string, string?], h = a ? a.split(":") : [], t = b ? b.split(":") : [], gap = 8 - h.length - t.length; if (b === undefined ? h.length !== 8 : gap < 1) return "";
  const all = [...h, ...Array<string>(b === undefined ? 0 : gap).fill("0"), ...t]; return all.every((x) => /^[0-9a-f]{1,4}$/.test(x)) ? `${all.slice(0, 3).map((x) => parseInt(x, 16).toString(16)).join(":")}::/48` : "";
}
const under = (d: string, of: string): boolean => d === of || d.endsWith(`.${of}`);
/** One report as the services write it. Null when it is none. */
export function readReport(xml: string): NameReport | null {
  const at: string[] = [], meta = { id: "", domain: "", from: 0, to: 0, policy: "none" as Policy }, sum = new Map<string, SourceRow>(); let words = "", seen = false, n = 0, r = { ip: "", count: 0, does: "", dkim: "", spf: "", signs: [] as [string, string][], path: [] as [string, string][], d: "", res: "" };
  walk(xml, {
    open: (t) => { const k = t.replace(/^.*:/, ""); at.push(k); words = ""; if (k === "feedback") seen = true; if (k === "record") r = { ip: "", count: 0, does: "", dkim: "", spf: "", signs: [], path: [], d: "", res: "" }; if (at.at(-2) === "auth_results") { r.d = ""; r.res = ""; } },
    words: (w) => { if (words.length < 1000) words += w; },
    shut: (t) => {
      const k = t.replace(/^.*:/, ""); if (at.at(-1) !== k) return; const up = at.at(-2) ?? "", w = words.trim(); at.pop(); words = "";
      if (up === "report_metadata" && k === "report_id") meta.id = w.slice(0, 200); else if (up === "date_range" && (k === "begin" || k === "end")) meta[k === "begin" ? "from" : "to"] = Math.trunc(Number(w)) * 1000;
      else if (up === "policy_published") { if (k === "domain") meta.domain = asciiDomain(w); else if (k === "p") meta.policy = level(w); }
      else if (up === "row") { if (k === "source_ip") r.ip = w; else if (k === "count") r.count = Number(w); } else if (up === "policy_evaluated") { if (k === "disposition") r.does = w.toLowerCase(); else if (k === "dkim" || k === "spf") r[k] = w.toLowerCase(); }
      else if (at.at(-2) === "auth_results" && (k === "domain" || k === "result")) { if (k === "domain") r.d = asciiDomain(w); else r.res = w.toLowerCase(); } else if (up === "auth_results" && (k === "dkim" || k === "spf")) (k === "dkim" ? r.signs : r.path).push([r.d, r.res]);
      else if (k === "record" && n++ < ROWS && Number.isSafeInteger(r.count) && r.count > 0 && r.count < 1e12) {
        const passed = r.dkim === "pass" || r.spf === "pass", named = [...r.signs, ...r.path].find(([d, res]) => res === "pass" && d.includes(".") && !under(d, meta.domain) && d.length <= 253)?.[0], source = named ?? network(r.ip); if (!source) return;
        const refused = r.does === "quarantine" || r.does === "reject", key = `${source} ${passed} ${refused}`, had = sum.get(key); if (had) had.count += r.count; else sum.set(key, { source, count: r.count, passed, refused });
      }
    },
  });
  return seen && meta.id && meta.domain.includes(".") && meta.from > 0 && meta.to >= meta.from && meta.to < 1e14 ? { ...meta, rows: [...sum.values()] } : null;
}
/** The reports in an email: packed as .gz or .zip, or plain. What can't be read is left out. */
export async function reportsIn(raw: Uint8Array): Promise<NameReport[]> {
  const out: NameReport[] = []; for (const f of readMail(raw).files.slice(0, 10)) {
    try {
      const b = f.bytes, texts: string[] = []; if (b[0] === 0x1f && b[1] === 0x8b) texts.push(new TextDecoder().decode(await readUpTo(new Blob([b as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream("gzip")) as ReadableStream<Uint8Array>, MOST)));
      else if (b[0] === 0x50 && b[1] === 0x4b) { const z = new Packed(b); for (const x of z.names().filter((y) => /\.xml$/i.test(y)).slice(0, 5)) texts.push(await z.text(x)); } else if (b.length < MOST && /xml/i.test(`${f.type} ${f.name}`)) texts.push(new TextDecoder().decode(b));
      for (const t of texts) { const r = readReport(t); if (r) out.push(r); }
    } catch { /* a damaged file says nothing */ }
  }
  return out;
}
