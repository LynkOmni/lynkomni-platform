/** Where the keyboard stands, and with it the voice of a screen reader. The screen is drawn again all the time: an answer arrives, an email leaves its list, a menu shuts. The browser then forgets the place, and somebody who can't see the page is thrown back to its very beginning without a word. Here the place is remembered. When it is gone, the same button takes it back; when that one left too, what stands in its place in the list, or where the person was just before. Nothing scrolls, and on a touch screen no keyboard jumps up. */
const SCOPE = "[data-id], [data-m], [data-d], .pop, .win, .list, .read, .side", MOST = 40;
interface Spot { el: HTMLElement; sign: string; scope: string; row: string; read: boolean }
const sign = (e: HTMLElement): string => [e.tagName, e.id, e.dataset["act"] ?? "", e.dataset["v"] ?? "", e.dataset["f"] ?? "", e.dataset["j"] ?? "", e.dataset["add"] ?? "", e.dataset["act"] ? "" : e.classList[0] ?? ""].join("|");
const scope = (e: HTMLElement): string => { const s = e.closest<HTMLElement>(SCOPE); return s ? `${s.classList[0] ?? ""}|${s.dataset["id"] ?? ""}|${s.dataset["m"] ?? ""}|${s.dataset["d"] ?? ""}` : ""; };
const shown = (e: HTMLElement): boolean => { if (!e.isConnected || (e as HTMLButtonElement).disabled || e.closest("[hidden], [inert]")) return false; for (let x: HTMLElement | null = e; x; x = x.parentElement) if (getComputedStyle(x).display === "none") return false; return getComputedStyle(e).visibility !== "hidden"; };
const types = (e: HTMLElement): boolean => /^(INPUT|TEXTAREA)$/.test(e.tagName) && !/^(checkbox|radio|button|file|range)$/.test((e as HTMLInputElement).type) || e.isContentEditable;
export function keepStand(doc: Document): void {
  let trail: Spot[] = [], due = false; const lost = (): boolean => !doc.activeElement || doc.activeElement === doc.body;
  const find = (s: Spot): HTMLElement | null => { if (shown(s.el)) return s.el; const like = [...doc.querySelectorAll<HTMLElement>(s.el.id ? `#${CSS.escape(s.el.id)}` : s.el.tagName)].filter((e) => sign(e) === s.sign); return like.find((e) => scope(e) === s.scope && shown(e)) ?? null; };
  const place = (s: Spot): HTMLElement | null => { if (!s.row) return null; const rows = [...doc.querySelectorAll<HTMLElement>(".rows .row[data-k]")].filter(shown), at = rows.find((r) => r.dataset["k"] === s.row) ?? rows.at(-1); return at?.querySelector<HTMLElement>(".see") ?? null; };
  const back = (): void => {
    due = false; if (!lost() || !trail.length) return; const last = trail.at(-1)!; if (last.el.isConnected && shown(last.el)) return;                       // the person let go of it on purpose
    const same = find(last), list = last.read && !same ? [...trail].reverse().find((s) => s.row) : undefined, next = list && place(list); if (next) { next.focus({ preventScroll: true }); if (doc.activeElement === next) return; }      // the open email left: the one that stands where it stood
    for (let k = trail.length - 1; k >= 0; k--) { const s = trail[k]!, e = find(s) ?? place(s); if (!e || k < trail.length - 1 && types(e)) continue; trail = trail.slice(0, k + 1); e.focus({ preventScroll: true }); if (doc.activeElement === e) return; }
    const start = [...doc.querySelectorAll<HTMLElement>(".pop.up h1, .pop.up h2, .rows, .gate h1, main h1")].find(shown); if (start) { if (!start.hasAttribute("tabindex")) start.tabIndex = -1; trail = []; start.focus({ preventScroll: true }); }      // another page altogether: its beginning
  };
  doc.addEventListener("focusin", (e) => { const el = e.target as HTMLElement; if (el === doc.body || !el.closest) return; const spot = { el, sign: sign(el), scope: scope(el), row: el.closest<HTMLElement>(".row")?.dataset["k"] ?? "", read: !!el.closest(".read") }, top = trail.at(-1); if (top?.sign === spot.sign && top.scope === spot.scope) trail.pop(); trail.push(spot); if (trail.length > MOST) trail.shift(); });
  new MutationObserver(() => { if (due || !trail.length || !lost()) return; due = true; setTimeout(back, 30); }).observe(doc, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "hidden", "disabled", "inert"] });
}
if (typeof document !== "undefined") keepStand(document);
