/** The one small rule both the website script and the screens use for names of shared links (LynkQuery; services/query.py clean_name is the same). */
/** The name a shared link carries (utm_campaign, else utm_source). Null: none, or one that could point at a person. */
export function qeName(search: string, most: number): string | null {
  let s = ""; try { const q = new URLSearchParams(search); s = q.get("utm_campaign") || q.get("utm_source") || ""; } catch { /* no name */ }
  return qeTidy(s, most);
}
/** A name typed by the business, small and without anything that could point at a person; null when nothing of it may be kept. */
export function qeTidy(s: string, most: number): string | null {
  const w = s.normalize("NFKC").toLowerCase().replace(/[_\p{Z}\s]+/gu, " ").trim(), bare = w.replace(/(19|20)\d\d([-. ]?\d\d){0,2}/g, "").replace(/[\s().+-]/g, "");
  return !/[\p{L}\p{N}]/u.test(w) || /[@\p{Cc}]|\d{6,}/u.test(bare) || [...w].length > most || w.split(/[ -]/).some((x) => x.length >= 20 && /\d/.test(x)) ? null : w;
}
/** The page's path without anything after ? or #, and with parts that could name a person or hold a key taken out. */
export function qePath(path: string, max: number): string {
  let p = path.split(/[?#]/)[0]!; try { p = decodeURIComponent(p); } catch { /* kept as it is */ }
  return `/${p.split("/").filter(Boolean).map((s) => (/@|\d{6,}/.test(s.replace(/[\s().+-]/g, "")) || (s.length >= 20 && /\d/.test(s) && !/[-_ ]/.test(s)) || /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(s) ? "*" : s)).join("/")}`.slice(0, max);
}
