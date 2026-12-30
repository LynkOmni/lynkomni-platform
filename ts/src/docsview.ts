/** LynkDoc on screen (build section 11): the first page, every page, the search, the answers and the code in the reader's language of choice.
 *  Drawn only here, for the website and for the Business app; words dc_ in web/devdocs. */
import { noticeHtml } from "./errorbox.js";
import { copyFieldHtml, copyIconHtml } from "./copyfield.js";
import { DOC_LANGS, DOC_SITE, DOC_LISTS, DocReaders, docAll, docAnswer, docCodeOf, docBeside, docFind, docIds, docKindWord, docNewBlocks, DOC_KINDS, DOC_REASONS, docIndex, docOpenApi, docPage, docText } from "./docslive.js";
import type { DocBlock, DocIndex, DocT } from "./docslive.js";
import { menuOrder } from "./navigation.js";

export interface DocsHost { t: DocT; lang: string; go: (id: string, label: string) => string; act: string; title?: boolean; /** Where the reader can send a request in practice, when the page has that. */ tryIt?: (api: string) => string; /** The way to a person, when the page has one. */ help?: string }
/** A press on "On this page" moves to that part; the / key goes to the search, as long as nobody is typing. */
if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest?.("[data-dx-jump]"), to = b && document.getElementById(b.getAttribute("data-dx-jump") ?? ""); if (to) { to.scrollIntoView({ block: "start" }); to.focus({ preventScroll: true }); } });
  document.addEventListener("keydown", (e) => { if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest?.("input, textarea, select, [contenteditable]")) return; const f = document.getElementById("dxFind"); if (f) { e.preventDefault(); f.focus(); } });
}
const dxEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const DX_CODE = /^(?:(?:GET|POST|PATCH) \/|[a-z-]+:[a-z_.]+$|[A-Z][A-Za-z]+$|[a-z]+_[a-z_]+$|\d{3}$)/;
/** The columns that hold something to type exactly; every other one is read as words. */
const DX_CELLS = new Set(["dc_c_mk_kind", "dc_c_mk_standard", "dc_c_mk_ways", "dc_col_error", "dc_col_status", "dc_col_notice", "dc_col_permission", "dc_col_record", "dc_col_request", "dc_col_field"]);

export class DocsView {
  q = ""; ask = ""; none = false; code = DOC_LANGS[0]!; answers: { page: string; title: string; line: string }[] | null = null; voted: Record<string, boolean> = {}; because: Record<string, string> = {}; private at = ""; private which = { product: "", kind: "", must: false }; readonly readers = new DocReaders();
  private made: { lang: string; X: DocIndex } | null = null;
  private X(h: DocsHost): DocIndex { if (this.made?.lang !== h.lang) this.made = { lang: h.lang, X: docIndex(h.t, h.lang) }; return this.made.X; }
  private btn(h: DocsHost, act: string, word: string): string { return `<button type="button" class="dx-btn" data-act="${dxEsc(h.act + act)}">${dxEsc(h.t(word))}</button>`; }
  private list(h: DocsHost, menu: string, ids: readonly string[]): string {
    return `<ul class="dx-list" data-order="alpha" data-find="off" data-menu="docs:${menu}">${menuOrder(ids.map((id) => ({ id, label: this.X(h).pages.find((p) => p.id === id)!.title })), h.lang).map((x) => `<li data-label="${dxEsc(x.label)}">${h.go(x.id, x.label)}</li>`).join("")}</ul>`;
  }
  private box(h: DocsHost, word: string, body: string): string { return `<section class="dx-box"><h2>${dxEsc(h.t(word))}</h2>${body}</section>`; }
  found(h: DocsHost): string {
    if (this.q.trim().length < 2) return ""; const l = docFind(this.X(h), this.q);
    return l.length ? `<ul class="dx-hits" data-order="fixed" data-why="most_used">${l.map((x) => `<li class="dx-hit">${h.go(x.page.id, x.page.title)}${x.line ? `<p class="dx-line">${dxEsc(x.line)}</p>` : ""}</li>`).join("")}</ul>` : `<p class="dx-line">${dxEsc(h.t("dc_none"))}</p>`;
  }
  private findBox(h: DocsHost): string { return `<section class="dx-box"><div class="dx-form"><label for="dxFind"><span>${dxEsc(h.t("dc_find"))} <kbd aria-hidden="true">/</kbd></span><input id="dxFind" type="search" aria-keyshortcuts="/" data-in="${h.act}q" data-recents="docs" autocomplete="off" value="${dxEsc(this.q)}" placeholder="${dxEsc(h.t("dc_eg", { x: "Idempotency-Key" }))}"></label></div><div id="dxFound" aria-live="polite">${this.found(h)}</div></section>`; }
  private askBox(h: DocsHost, at: string): string {
    const said = this.none && this.at === at ? noticeHtml(h.t, { level: "error", field: "dxAsk", text: h.t("fd_must_type"), fix: { label: h.t("dc_ask"), focus: "dxAsk" } }) : this.answers === null || this.at !== at ? "" : this.answers.length ? `<p class="dx-line"><strong>${dxEsc(h.t("dc_ask_from"))}</strong></p><ul class="dx-hits" data-order="fixed" data-why="most_used">${this.answers.map((a) => `<li class="dx-hit"><p class="dx-line">${dxEsc(a.line)}</p>${h.go(a.page, a.title)}</li>`).join("")}</ul>` : `<p class="dx-line">${dxEsc(h.t("dc_ask_none"))}</p>`;
    return `<section class="dx-box"><div class="dx-form"><label for="dxAsk"><span>${dxEsc(h.t("dc_ask"))}</span><input id="dxAsk" data-in="${h.act}ask" autocomplete="off" maxlength="200" value="${dxEsc(this.ask)}" placeholder="${dxEsc(h.t("dc_ask_eg"))}"></label>${this.btn(h, "ask", "dc_send")}</div><div aria-live="polite">${said}</div></section>`;
  }
  home(h: DocsHost): string {
    return `<div class="dx">${this.findBox(h)}
      ${this.askBox(h, "")}
      ${this.box(h, "dc_guides", this.list(h, "guides", docIds().filter((id) => !id.startsWith("api/") && !(DOC_LISTS as readonly string[]).includes(id))) + this.list(h, "lists", DOC_LISTS))}
      ${this.box(h, "dc_reference", this.list(h, "apis", docIds().filter((id) => id.startsWith("api/"))))}
      <div class="dx-acts">${this.btn(h, "file:all", "dc_all")}${this.btn(h, "file:openapi", "dc_openapi")}</div></div>`;
  }
  /** The parts of a page, to go straight to one. */
  private parts(h: DocsHost, l: readonly DocBlock[]): string { const heads = l.map((b, i) => ({ b, i })).filter((x) => x.b.kind === "head"); return heads.length < 3 ? "" : `<nav class="dx-box dx-parts" aria-label="${dxEsc(h.t("dc_here"))}"><details${heads.length > 8 ? "" : " open"}><summary>${dxEsc(h.t("dc_here"))} <span class="dx-count">${heads.length}</span></summary><ol class="dx-list" data-order="fixed" data-why="steps">${heads.map((x) => `<li><button type="button" data-dx-jump="dxh${x.i}"${DX_CODE.test(x.b.text!) || /^\d{4}-/.test(x.b.text!) ? ' data-names="off"' : ""}>${dxEsc(x.b.text)}</button></li>`).join("")}</ol></details></nav>`; }
  private chooseChanges(h: DocsHost): string {
    const pick = (id: string, key: string, word: string, now: string, l: { id: string; label: string }[]): string => `<label class="dx-lang" for="${id}"><span>${dxEsc(h.t(word))}</span><select id="${id}" data-in="${h.act}${key}"><option value="">${dxEsc(h.t("dc_any"))}</option>${menuOrder(l, h.lang).map((x) => `<option value="${dxEsc(x.id)}"${x.id === now ? " selected" : ""}>${dxEsc(x.label)}</option>`).join("")}</select></label>`;
    return `<div class="dx-picks">${pick("dxProd", "chprod", "dc_product", this.which.product, docIds().filter((x) => x.startsWith("api/")).map((x) => ({ id: x.slice(4), label: this.X(h).pages.find((p) => p.id === x)!.title })))}${pick("dxKind", "chkind", "dc_kind", this.which.kind, DOC_KINDS.map((k) => ({ id: k, label: h.t(docKindWord(k)) })))}<button type="button" class="dx-btn" aria-pressed="${this.which.must}" data-act="${dxEsc(h.act)}chmust">${dxEsc(h.t("dc_must"))}</button></div>`;
  }
  private block(h: DocsHost, b: DocBlock, n: number, i: number, picker: string): string {
    if (b.kind === "head") return `<h2 id="dxh${i}" tabindex="-1"${DX_CODE.test(b.text!) || /^\d{4}-/.test(b.text!) ? ' data-names="off"' : ""}>${dxEsc(b.text)}</h2>`;
    if (b.kind === "line" && /^\d{3} [a-z_]+$/.test(b.text!)) return `<p class="dx-line"><strong><code dir="ltr" data-names="off">${dxEsc(b.text)}</code></strong></p>`;
    if (b.kind === "line") return `<p class="dx-line">${dxEsc(b.text)}</p>`;
    if (b.kind === "step") return `<div class="dx-step"><span class="dx-n">${n}</span><span>${dxEsc(b.text)}</span></div>`;
    if (b.kind === "table") { const heads = b.head!.map((x) => h.t(x)); return `<div class="dx-wrap"><table class="dx-table"><thead><tr>${heads.map((x) => `<th scope="col">${dxEsc(x)}</th>`).join("")}</tr></thead><tbody>${b.rows!.map((r) => `<tr>${r.map((c, k) => `<td data-label="${dxEsc(heads[k])}">${c.startsWith("/developers/sdks/") ? c.split(" ").map((f) => `<a class="dx-file" href="${dxEsc(DOC_SITE + f)}" download data-names="off" dir="ltr">${dxEsc(f.slice(f.lastIndexOf("/") + 1))}</a>`).join(" ") : DX_CELLS.has(b.head![k]!) || /^(?:GET|POST|PATCH) \//.test(c) ? `<code dir="ltr" data-names="off">${dxEsc(c)}</code>` : dxEsc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`; }
    return `${picker}${copyFieldHtml(h.t, { name: h.t("dc_c_code"), value: b.code ?? "", long: true, cls: "dx-code" })}`;
  }
  /** The language a page shows its code in: there is no kit for curl, so the page on kits starts with JavaScript. */
  private on(id: string): string { return id === "kits" && this.code === "curl" ? "JavaScript" : this.code; }
  page(h: DocsHost, id: string): string {
    const p0 = docPage(id, h.t, this.on(id)), w = this.which, p = id === "changes" && (w.product || w.kind || w.must) ? { ...p0, blocks: docNewBlocks(h.t, w) } : p0; let n = 0, picked = false; const beside = docBeside(id), name = (x: string): string => this.X(h).pages.find((y) => y.id === x)!.title;
    const chooser = `<label class="dx-lang" for="dxLang"><span>${dxEsc(h.t("dc_c_code_language"))}</span><select id="dxLang" data-in="${h.act}code">${menuOrder(DOC_LANGS.filter((x) => id !== "kits" || x !== "curl").map((x) => ({ id: x, label: x })), h.lang).map((x) => `<option value="${dxEsc(x.id)}"${x.id === this.on(id) ? " selected" : ""}>${dxEsc(x.id)}</option>`).join("")}</select></label>`;
    const body = p.blocks.map((b, i) => { if (i === 0 && !h.title && b.kind === "line") return ""; const first = b.kind === "code" && !picked && b.code !== docCodeOf("agent", ""); if (first) picked = true; if (b.kind === "step") n++; return this.block(h, b, n, i, first ? chooser : ""); }).join("");
    const see = p.see.length ? this.box(h, "dc_see", this.list(h, "see", p.see)) : "", v = this.voted[id];
    return `<div class="dx">${h.title ? `<h1 data-names="off">${dxEsc(p.title)}</h1>` : ""}${this.findBox(h)}${this.parts(h, p.blocks)}<section class="dx-box">${id === "changes" ? this.chooseChanges(h) : ""}${body}<div class="dx-acts">${id.startsWith("api/") && h.tryIt ? h.tryIt(id.slice(4)) : ""}<span class="dx-take"><span>${dxEsc(h.t("dc_md"))}</span>${copyIconHtml(h.t, { name: h.t("dc_md"), value: docText(p, h.t) })}</span></div></section>${see}<nav class="dx-beside">${beside.before ? `<div><span>${dxEsc(h.t("dc_prev"))}</span>${h.go(beside.before, name(beside.before))}</div>` : "<div></div>"}${beside.after ? `<div><span>${dxEsc(h.t("dc_next"))}</span>${h.go(beside.after, name(beside.after))}</div>` : ""}</nav>${this.askBox(h, id)}
      <section class="dx-box"><div class="dx-acts"><strong>${dxEsc(h.t(v === undefined ? "dc_useful" : v === false && !this.because[id] ? "dc_why_no" : "dc_thanks"))}</strong>${v === undefined ? this.btn(h, "vote:yes", "dc_yes") + this.btn(h, "vote:no", "dc_no") : v === false && !this.because[id] ? DOC_REASONS.map((r) => this.btn(h, `because:${r}`, `dc_no_${r}`)).join("") : ""}</div>${h.help ? `<p class="dx-line">${h.help}</p>` : ""}</section></div>`;
  }
  /** What a button does. Text to copy or a file to keep is handed back; the page does the rest. */
  act(h: DocsHost, id: string | null, a: string): { copy?: string; file?: { name: string; type: string; text: string } } | null {
    const [k = "", x = ""] = a.split(":");
    if (k === "ask") { this.at = id ?? ""; const q = this.ask.trim(); this.none = !q; if (!q) { this.answers = null; return {}; } const l = docAnswer(this.X(h), q); this.answers = l.map((y) => ({ page: y.page.id, title: y.page.title, line: y.line })); if (!l.length) this.readers.missed(q, "me"); return {}; }
    if (k === "vote" && id) { this.voted[id] = x === "yes"; this.readers.vote(id, x === "yes", "me"); return {}; }
    if (k === "because" && id) { if (this.readers.because(id, x, "me")) this.because[id] = x; return {}; }
    if (k === "chmust") { this.which.must = !this.which.must; return {}; }
    if (k === "file") return { file: x === "openapi" ? { name: "lynkomni-openapi.json", type: "application/json", text: JSON.stringify(docOpenApi(h.t), null, 1) } : { name: "lynkomni-docs.md", type: "text/markdown", text: docAll(h.t).map((p) => docText(p, h.t)).join("\n---\n\n") } };
    return null;
  }
  /** Typing: the search answers while the person types, and nothing else on the page moves. */
  input(h: DocsHost, k: string, v: string): "found" | "draw" | "" { if (k === "q") { this.q = v; return "found"; } if (k === "ask") { this.ask = v; return ""; } if (k === "chprod" || k === "chkind") { this.which[k === "chprod" ? "product" : "kind"] = v; return "draw"; } if (k === "code" && DOC_LANGS.includes(v)) { this.code = v; return "draw"; } return ""; }
  left(): void { }
}
/** Hands a text file to the reader's own device; nothing is sent anywhere. */
export function docsKeep(f: { name: string; type: string; text: string }): void { const u = URL.createObjectURL(new Blob([f.text], { type: `${f.type};charset=utf-8` })), a = document.createElement("a"); a.href = u; a.download = f.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000); }
