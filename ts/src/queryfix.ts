/** The second part of the script on a customer's own website (LynkQuery): puts approved changes into the page. web/query/lynk.js brings it only where data-fix stands, so a website that only counts stays light.
 *  Title, description, page data, links and sentences; nothing is sent, nothing is kept, and a change whose old words are not on the page does nothing. */
export type QfList = Record<string, { title?: string; description?: string; data?: string; link?: string; text?: string }> & { /** Extras after a question mark that make another page of it. */ "?"?: string[] };

/** Whether this address carries an extra that changes the page: a name as written, or its beginning with a star. */
export const qfApart = (search: string, l: readonly string[] = []): boolean => [...new URLSearchParams(search).keys()].some((k) => l.some((x) => (x.endsWith("*") ? k.startsWith(x.slice(0, -1)) : k === x)));

/** Puts new words where the old ones stand, also when a part of them is bold; never into a script or a box, and never across a link, a button or two blocks. */
export function qfWords(d: Document, old: string, now: string): boolean {
  const l = d.createTreeWalker(d.body, 4), on: [Text, number][] = []; let t: Text | null, all = "";
  const block = (n: Node): Element | null => { let e = n.parentElement; while (e && /^inline$|^contents$/.test(d.defaultView!.getComputedStyle(e).display)) e = e.parentElement; return e; };
  while ((t = l.nextNode() as Text | null)) {
    if (t.parentElement?.closest("script,style,textarea,noscript,template,select")) continue; const last = on.at(-1)?.[0]; if (last && block(last) !== block(t) && !all.endsWith("\n")) { all += "\n"; on.push([last, -1]); }
    for (let i = 0; i < t.data.length; i++) { const c = t.data[i]!, blank = /\s/.test(c); if (blank && /\s$/.test(all)) continue; all += blank ? " " : c; on.push([t, i]); }
  }
  const at = all.indexOf(old); if (at < 0) return false; const a = on[at]!, z = on[at + old.length - 1]!, held = (n: Text): Element | null => n.parentElement!.closest("a,button,label");
  if (a[0] === z[0]) { a[0].data = a[0].data.slice(0, a[1]) + now + a[0].data.slice(z[1] + 1); return true; }
  const some = [...new Set(on.slice(at, at + old.length).map((x) => x[0]))]; if (some.some((x) => held(x) !== held(a[0]))) return false;
  for (const x of some.slice(1)) x.data = x === z[0] ? x.data.slice(z[1] + 1) : ""; a[0].data = a[0].data.slice(0, a[1]) + now; return true;
}

/** A link on the first plain place where the words stand. */
function qfLink(d: Document, words: string, href: string): void {
  const l = d.createTreeWalker(d.body, 4); let t: Text | null;
  while ((t = l.nextNode() as Text | null)) { const i = t.data.toLowerCase().indexOf(words.toLowerCase()); if (i >= 0 && !t.parentElement?.closest("a,button,label,script,style,textarea,h1,h2,h3,nav")) { const a = d.createElement("a"); a.href = href; t = t.splitText(i); t.splitText(words.length); t.replaceWith(a); a.append(t); return; } }
}

export function qfStart(w: Window & typeof globalThis): void {
  const d = w.document, to = (d.currentScript as HTMLScriptElement | null)?.dataset["to"]; if (!to) return;
  w.fetch(`${to}/fixes.json`, { credentials: "omit", referrerPolicy: "origin" }).then((r) => r.json()).then((l: QfList) => {
    const x = l[w.location.pathname]; if (!x || qfApart(w.location.search, l["?"])) return; if (x.title) d.title = x.title;
    if (x.description) { let m = d.querySelector<HTMLMetaElement>('meta[name="description" i]'); if (!m) { m = d.createElement("meta"); m.name = "description"; d.head.append(m); } m.content = x.description; }
    if (x.data) { const c = d.createElement("script"); c.type = "application/ld+json"; c.textContent = x.data; d.head.append(c); }
    for (const [a, b] of JSON.parse(x.text ?? "[]") as [string, string][]) qfWords(d, a, b);
    for (const [k, href] of JSON.parse(x.link ?? "[]") as [string, string][]) qfLink(d, k, href);
  }).catch(() => undefined);
}
