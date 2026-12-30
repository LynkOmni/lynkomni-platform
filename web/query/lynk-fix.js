/* LynkOmni website script: approved changes. No cookies, nothing kept about a visitor. */
(()=>{"use strict";try{
const qfApart = (search, l = []) => [...new URLSearchParams(search).keys()].some((k) => l.some((x) => (x.endsWith("*") ? k.startsWith(x.slice(0, -1)) : k === x)));function qfWords(d, old, now) {const l = d.createTreeWalker(d.body, 4), on = [];let t, all = "";const block = (n) => { let e = n.parentElement; while (e && /^inline$|^contents$/.test(d.defaultView.getComputedStyle(e).display))
e = e.parentElement; return e; };while ((t = l.nextNode())) {if (t.parentElement?.closest("script,style,textarea,noscript,template,select"))
continue;const last = on.at(-1)?.[0];if (last && block(last) !== block(t) && !all.endsWith("\n")) {all += "\n";on.push([last, -1]);}
for (let i = 0; i < t.data.length; i++) {const c = t.data[i], blank = /\s/.test(c);if (blank && /\s$/.test(all))
continue;all += blank ? " " : c;on.push([t, i]);}
}
const at = all.indexOf(old);if (at < 0)
return false;const a = on[at], z = on[at + old.length - 1], held = (n) => n.parentElement.closest("a,button,label");if (a[0] === z[0]) {a[0].data = a[0].data.slice(0, a[1]) + now + a[0].data.slice(z[1] + 1);return true;}
const some = [...new Set(on.slice(at, at + old.length).map((x) => x[0]))];if (some.some((x) => held(x) !== held(a[0])))
return false;for (const x of some.slice(1))
x.data = x === z[0] ? x.data.slice(z[1] + 1) : "";a[0].data = a[0].data.slice(0, a[1]) + now;return true;}
function qfLink(d, words, href) {const l = d.createTreeWalker(d.body, 4);let t;while ((t = l.nextNode())) {const i = t.data.toLowerCase().indexOf(words.toLowerCase());if (i >= 0 && !t.parentElement?.closest("a,button,label,script,style,textarea,h1,h2,h3,nav")) {const a = d.createElement("a");a.href = href;t = t.splitText(i);t.splitText(words.length);t.replaceWith(a);a.append(t);return;}
}
}
function qfStart(w) {const d = w.document, to = d.currentScript?.dataset["to"];if (!to)
return;w.fetch(`${to}/fixes.json`, { credentials: "omit", referrerPolicy: "origin" }).then((r) => r.json()).then((l) => {const x = l[w.location.pathname];if (!x || qfApart(w.location.search, l["?"]))
return;if (x.title)
d.title = x.title;if (x.description) {let m = d.querySelector('meta[name="description" i]');if (!m) {m = d.createElement("meta");m.name = "description";d.head.append(m);}
m.content = x.description;}
if (x.data) {const c = d.createElement("script");c.type = "application/ld+json";c.textContent = x.data;d.head.append(c);}
for (const [a, b] of JSON.parse(x.text ?? "[]"))
qfWords(d, a, b);for (const [k, href] of JSON.parse(x.link ?? "[]"))
qfLink(d, k, href);}).catch(() => undefined);}
qfStart(window);
}catch{}})();
