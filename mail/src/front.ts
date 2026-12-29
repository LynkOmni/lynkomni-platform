/** What a browser gets from us besides the door itself: the one page, with rules that let nothing foreign run in it. */
import type { Api } from "./api.js";
const b64 = (b: ArrayBuffer): string => btoa(String.fromCharCode(...new Uint8Array(b)));
/** A device in words a person knows, for the list of devices and the warning about a new one. The screens never use it. */
export function deviceOf(agent: string): string {
  const a = agent.slice(0, 500), on = /iPhone/.test(a) ? "an iPhone" : /iPad/.test(a) ? "an iPad" : /Android/.test(a) ? (/Mobile/.test(a) ? "an Android phone" : "an Android tablet") : /Windows/.test(a) ? "a Windows computer" : /CrOS/.test(a) ? "a Chromebook" : /Macintosh/.test(a) ? "a Mac" : /Linux/.test(a) ? "a Linux computer" : "";
  const by = /Edg/.test(a) ? "Edge" : /OPR|Opera/.test(a) ? "Opera" : /SamsungBrowser/.test(a) ? "Samsung Internet" : /Firefox|FxiOS/.test(a) ? "Firefox" : /Chrome|CriOS/.test(a) ? "Chrome" : /Safari/.test(a) ? "Safari" : ""; return on && by ? `${by} on ${on}` : on || by || "another device";
}
const BESIDE: Record<string, string> = { "/favicon.svg": "image/svg+xml", "/favicon.png": "image/png", "/sw.js": "text/javascript; charset=utf-8", "/app.webmanifest": "application/manifest+json", ...Object.fromEntries(["icon-192", "icon-512", "icon-mask", "badge", "apple-touch-icon"].map((n) => [`/${n}.png`, "image/png"])) };
export class Front {
  private constructor(private api: Api, private site: string, private page: string, private rules: string, private tag: string, private file: (name: string) => Promise<Uint8Array | null>) {}
  /** Only the page's own script may run: it is named by its fingerprint, so a script that got into an email could never start. */
  static async make(api: Api, o: { site: string; page: string; /** The few files beside the page: what an installed app needs. */ file?: (name: string) => Promise<Uint8Array | null> }): Promise<Front> {
    const hash = async (s: string): Promise<string> => b64(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))), scripts = await Promise.all([...o.page.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script[^>]*>/gi)].map(async (m) => `'sha256-${await hash(m[1]!)}'`)); if (!scripts.length) throw new Error("the page has no script");
    return new Front(api, new URL(o.site).origin, o.page, `default-src 'none'; script-src ${scripts.join(" ")}; style-src 'unsafe-inline'; img-src 'self' data:; font-src data:; connect-src 'self'; worker-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'; upgrade-insecure-requests`, `"${(await hash(o.page)).slice(0, 24)}"`, o.file ?? (async () => null));
  }
  async answer(r: Request, ip: string): Promise<Response> {
    const u = new URL(r.url), safe: Record<string, string> = { "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "strict-transport-security": "max-age=31536000", "x-robots-tag": "noindex, nofollow" }; let a: Response;
    if (u.origin !== this.site) a = new Response("", { status: 421 });                                            // asked under another name: never answered as if it were ours
    else if (u.pathname.startsWith("/api/")) a = await this.api.handle(r, { site: this.site, ip, device: deviceOf(r.headers.get("user-agent") ?? "") });
    else if (r.method !== "GET" && r.method !== "HEAD") a = new Response("", { status: 405 });
    else if (u.pathname === "/robots.txt") a = new Response("User-agent: *\nDisallow: /\n", { headers: { "content-type": "text/plain" } });
    else if (Object.prototype.hasOwnProperty.call(BESIDE, u.pathname)) { const b = await this.file(u.pathname.slice(1)); a = b ? new Response(r.method === "HEAD" ? null : b as Uint8Array<ArrayBuffer>, { headers: { "content-type": BESIDE[u.pathname]!, "cache-control": u.pathname === "/sw.js" ? "no-cache" : "public, max-age=86400", "content-security-policy": `default-src 'none'${u.pathname.endsWith(".svg") ? "; style-src 'unsafe-inline'" : ""}`, "cross-origin-resource-policy": "same-origin" } }) : new Response("", { status: 404 }); }
    else if (u.pathname !== "/") a = new Response(null, { status: 303, headers: { location: "/" } });
    else if (r.headers.get("if-none-match") === this.tag) a = new Response(null, { status: 304, headers: { etag: this.tag } });
    else a = new Response(r.method === "HEAD" ? null : this.page, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-cache", etag: this.tag, "content-security-policy": this.rules, "cross-origin-opener-policy": "same-origin", "cross-origin-resource-policy": "same-origin", "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=(), publickey-credentials-get=(self), publickey-credentials-create=(self)" } });
    for (const [k, v] of Object.entries(safe)) if (!a.headers.has(k)) a.headers.set(k, v); return a;
  }
}
