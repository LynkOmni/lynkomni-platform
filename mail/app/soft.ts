/** Long addresses break where they are joined, before and after the @ and before a dot, and never inside a word. The places are only hints to the browser: what is copied stays the address. Where the words stand on one line that ends in "...", no place is put in: a browser would break the line there all the same. */
const LONG = /\S{14}/, SKIP = "[contenteditable], textarea, script, style, option, .text, .paper";
export function softSpots(s: string): number[] {
  const out: number[] = []; if (!LONG.test(s)) return out;
  for (const m of s.matchAll(/\S{14,}/g)) if (/@|\.[A-Za-z]{2}/.test(m[0])) for (const k of m[0].matchAll(/[\w-](?:@|\.(?=[A-Za-z]))/g)) out.push(m.index + k.index + 1, ...(k[0].endsWith("@") ? [m.index + k.index + 2] : []));
  return out;
}
function soften(top: Node): void {
  if (top instanceof Element && top.closest(SKIP)) return; const l: Text[] = [], w = document.createTreeWalker(top, NodeFilter.SHOW_TEXT); for (let n = top instanceof Text ? top : w.nextNode() as Text | null; n; n = w.nextNode() as Text | null) if (LONG.test(n.data) && !n.parentElement?.closest(SKIP)) l.push(n);
  for (const n of l) { if (!softSpots(n.data).length) continue; const p = n.parentElement!, how = getComputedStyle(p), one = how.whiteSpace === "nowrap"; if (/flex|grid/.test(how.display)) { const s = document.createElement("span"); n.before(s); s.append(n); } if (one) continue; for (const at of softSpots(n.data).reverse()) { const rest = n.splitText(at); rest.before(document.createElement("wbr")); } }
}
let on = false;
/** Watches the whole page once, whatever is drawn into it later. */
export function softWords(): void { if (on || typeof MutationObserver === "undefined") return; on = true; soften(document.body); new MutationObserver((l) => { for (const m of l) for (const n of m.addedNodes) if (n.isConnected && (n instanceof Element || n instanceof Text)) soften(n); }).observe(document.body, { childList: true, subtree: true }); }
