/** What a browser gets from us besides the door itself: the one page, with rules that let nothing foreign run in it. */
import type { Api } from "./api.js";
import { homeOf, pathOf } from "./place.js";
const b64 = (b: ArrayBuffer): string => btoa(String.fromCharCode(...new Uint8Array(b)));
/** A device in words a person knows, for the list of devices and the warning about a new one. The screens never use it. */
export function deviceOf(agent: string): string {
  const a = agent.slice(0, 500), on = /iPhone/.test(a) ? "an iPhone" : /iPad/.test(a) ? "an iPad" : /Android/.test(a) ? (/Mobile/.test(a) ? "an Android phone" : "an Android tablet") : /Windows/.test(a) ? "a Windows computer" : /CrOS/.test(a) ? "a Chromebook" : /Macintosh/.test(a) ? "a Mac" : /Linux/.test(a) ? "a Linux computer" : "";
  const by = /Edg/.test(a) ? "Edge" : /OPR|Opera/.test(a) ? "Opera" : /SamsungBrowser/.test(a) ? "Samsung Internet" : /Firefox|FxiOS/.test(a) ? "Firefox" : /Chrome|CriOS/.test(a) ? "Chrome" : /Safari/.test(a) ? "Safari" : ""; return on && by ? `${by} on ${on}` : on || by || "another device";
}
const BESIDE: Record<string, string> = { "/favicon.svg": "image/svg+xml", "/favicon.png": "image/png", "/sw.js": "text/javascript; charset=utf-8", "/app.webmanifest": "application/manifest+json", ...Object.fromEntries(["icon-192", "icon-512", "icon-mask", "badge", "apple-touch-icon"].map((n) => [`/${n}.png`, "image/png"])) };
/** The page as one way in shows it: the page itself is the same everywhere, only what it names beside itself lies below that way in, and it may ask nothing else on that web name. */
interface Way { path: string; site: string; page: string; rules: string; tag: string }
export class Front {
  private constructor(private api: Api, private origin: string, private ways: Way[], private file: (name: string) => Promise<Uint8Array | null>, private bare: Way) {}
  /** Only the page's own script may run: it is named by its fingerprint, so a script that got into an email could never start.
   * `also`: further ways in to the same app on the same web name. Each has its own sign-in: being let in at one opens nothing at another. */
  static async make(api: Api, o: { site: string; also?: string[]; page: string; /** The few files beside the page: what an installed app needs. */ file?: (name: string) => Promise<Uint8Array | null> }): Promise<Front> {
    const hash = async (s: string): Promise<string> => b64(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))), scripts = await Promise.all([...o.page.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script[^>]*>/gi)].map(async (m) => `'sha256-${await hash(m[1]!)}'`)); if (!scripts.length) throw new Error("the page has no script");
    const origin = new URL(o.site).origin, way = async (x: string): Promise<Way> => {
      const site = homeOf(x), path = pathOf(x), end = o.page.indexOf("</head>"), page = path && end > 0 ? o.page.slice(0, end).replace(/(<link rel="[^"]+" href=")\/(?=[a-z])/g, `$1${path}/`) + o.page.slice(end) : o.page, own = path ? `${site}/` : "'self'"; if (new URL(x).origin !== origin) throw new Error("one web name for one app");
      return { path, site, page, tag: `"${(await hash(page)).slice(0, 24)}"`, rules: `default-src 'none'; script-src ${scripts.join(" ")}; style-src 'unsafe-inline'; img-src ${own} data:; font-src data:; media-src blob:; connect-src ${own}; worker-src ${own}; manifest-src ${own}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'; upgrade-insecure-requests` };
    }, ways = await Promise.all([o.site, ...(o.also ?? [])].map(way)); return new Front(api, origin, ways.sort((a, b) => b.path.length - a.path.length), o.file ?? (async () => null), await way(origin));
  }
  /** A web address of a company's own: the same page and the same rules, with that company's name and logo written into it as plain data. Only over a locked line. */
  private async whose(u: URL): Promise<{ way: Way; host: string; company: string; name: string } | null> {
    if (u.protocol !== "https:" || u.port) return null; const o = await this.api.ownHost(u.hostname); if (!o) return null; const at = u.pathname, l = at === "/" || at === "/app.webmanifest" ? await this.api.lookOf(o.company) : null, end = this.bare.page.indexOf("</head>"), block = l && at === "/" ? `<script type="application/json" id="firm">${JSON.stringify(l).replace(/</g, "\\u003c")}</script>` : "", page = block ? end > 0 ? this.bare.page.slice(0, end) + block + this.bare.page.slice(end) : block + this.bare.page : this.bare.page;
    return { ...o, name: l?.name ?? "", way: { ...this.bare, site: `https://${o.host}`, page, tag: block ? `"${b64(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(page))).slice(0, 24)}"` : this.bare.tag } };
  }
  async answer(r: Request, ip: string, country = ""): Promise<Response> {
    const u = new URL(r.url), safe: Record<string, string> = { "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "strict-transport-security": "max-age=31536000", "x-robots-tag": "noindex, nofollow" }; let a: Response;
    const own = u.origin === this.origin ? null : await this.whose(u), w = own?.way ?? this.ways.find((x) => u.pathname === x.path || u.pathname.startsWith(`${x.path}/`)), at = w ? u.pathname.slice(w.path.length) || "/" : "", body = (x: string | Uint8Array): BodyInit | null => r.method === "HEAD" ? null : x as string;
    if (u.origin !== this.origin && !own) a = new Response("", { status: 421 });                                            // asked under another name: never answered as if it were ours
    else if (!w) a = new Response("", { status: 404 });                                                             // on a shared name the rest belongs to others
    else if (at.startsWith("/api/")) a = await this.api.handle(r, { site: w.site, ip, country, device: deviceOf(r.headers.get("user-agent") ?? ""), ...(own ? { own: { host: own.host, company: own.company } } : {}) });
    else if (r.method !== "GET" && r.method !== "HEAD") a = new Response("", { status: 405 });
    else if (at === "/robots.txt" && !w.path) a = new Response("User-agent: *\nDisallow: /\n", { headers: { "content-type": "text/plain" } });
    else if (Object.prototype.hasOwnProperty.call(BESIDE, at)) { const b = await this.file(at.slice(1)); a = b ? new Response(body(at === "/app.webmanifest" && (w.path || own?.name) ? below(b, w.path, own?.name) : b), { headers: { "content-type": BESIDE[at]!, "cache-control": at === "/sw.js" ? "no-cache" : "public, max-age=86400", "content-security-policy": `default-src 'none'${at.endsWith(".svg") ? "; style-src 'unsafe-inline'" : ""}`, "cross-origin-resource-policy": "same-origin", ...(at === "/sw.js" && w.path ? { "service-worker-allowed": w.path } : {}) } }) : new Response("", { status: 404 }); }
    else if (at.startsWith("/logo/")) { const f = /^\/logo\/([A-Za-z0-9_-]{8,40})\.(svg|pem)$/.exec(at), t = f ? await this.api.markFile(f[1]!, f[2] as "svg" | "pem") : null; a = t ? new Response(body(t), { headers: { "content-type": f![2] === "svg" ? "image/svg+xml" : "application/x-pem-file", "cache-control": "public, max-age=3600", "content-security-policy": "default-src 'none'; sandbox", "cross-origin-resource-policy": "cross-origin" } }) : new Response("", { status: 404 }); }
    else if (u.pathname !== (w.path || "/")) a = new Response(null, { status: 303, headers: { location: w.path || "/" } });
    else if ((r.headers.get("if-none-match") ?? "").split(",").some((x) => x.trim().replace(/^W\//, "") === w.tag)) a = new Response(null, { status: 304, headers: { etag: w.tag } });
    else a = new Response(body(w.page), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-cache", etag: w.tag, "content-security-policy": w.rules, "cross-origin-opener-policy": "same-origin", "cross-origin-resource-policy": "same-origin", "permissions-policy": "camera=(), microphone=(self), geolocation=(), payment=(), usb=(), publickey-credentials-get=(self), publickey-credentials-create=(self)" } });
    for (const [k, v] of Object.entries(safe)) if (!a.headers.has(k)) a.headers.set(k, v); return a;
  }
}
/** The card of an installed app, for one way in: two ways in are two apps on a phone, each with its own place. */
function below(b: Uint8Array, path: string, name = ""): string { const m = JSON.parse(new TextDecoder().decode(b)) as { icons?: { src: string }[] }; return JSON.stringify({ ...m, ...(name ? { name, short_name: name } : {}), ...(path ? { id: path, start_url: path, scope: path } : {}), icons: (m.icons ?? []).map((i) => ({ ...i, src: `${path}${i.src}` })) }); }
