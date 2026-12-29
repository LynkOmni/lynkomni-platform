/** The one small rule both the website script and the screens use for names of shared links (LynkQuery; services/query.py clean_name is the same). */
/** The name a shared link carries (utm_campaign, else utm_source). Null: none, or one that could point at a person. */
export function qeName(search: string, most: number): string | null {
  let s = ""; try { const q = new URLSearchParams(search); s = q.get("utm_campaign") || q.get("utm_source") || ""; } catch { /* no name */ }
  const w = s.normalize("NFKC").toLowerCase().replace(/[_\p{Z}\s]+/gu, " ").trim(), bare = w.replace(/(19|20)\d\d([-. ]?\d\d){0,2}/g, "").replace(/[\s().+-]/g, "");
  return !/[\p{L}\p{N}]/u.test(w) || /[@\p{Cc}]|\d{6,}/u.test(bare) || [...w].length > most || w.split(/[ -]/).some((x) => x.length >= 20 && /\d/.test(x)) ? null : w;
}
