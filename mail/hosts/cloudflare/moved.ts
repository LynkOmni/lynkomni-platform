/** A web name that only leads somewhere else: every link on it opens the same place at the new home. Both names are settings, so none stands in the code.
 * It answers web pages only. The emails of the old name have records of their own and never pass here. */
export interface MovedSettings { OLD_NAMES: string; NEW_HOME: string }
export function moved(asked: string, s: MovedSettings): { status: number; to: string } {
  let u: URL, home: URL; try { home = new URL(s.NEW_HOME); u = new URL(asked); } catch { return { status: 404, to: "" }; }
  const old = s.OLD_NAMES.toLowerCase().split(/[\s,]+/).filter(Boolean), host = u.hostname.toLowerCase().replace(/\.$/, "");
  if (home.protocol !== "https:" || old.includes(home.hostname) || !old.some((o) => host === o || host === `www.${o}`)) return { status: 404, to: "" };   // never a circle, never for a name that isn't ours
  const to = new URL(home.origin); to.pathname = home.pathname.replace(/\/+$/, "") + (u.pathname === "/" && home.pathname !== "/" ? "" : u.pathname); to.search = u.search; return to.origin === home.origin ? { status: 308, to: to.href } : { status: 404, to: "" };
}
export default { fetch(r: Request, env: MovedSettings): Response { const m = moved(r.url, env); return new Response(null, { status: m.status, headers: m.to ? { location: m.to, "cache-control": "public, max-age=3600", "strict-transport-security": "max-age=31536000" } : {} }); } };
