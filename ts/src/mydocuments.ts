/** Documents (SIX SERVICES UPDATE 69.7 and 69.14, build section 7; account.lynkomni.com/documents): what others sent a person to sign or
 *  read, on any phone, tablet or computer. The rules are LynkFiles' own (ts/src/signlive.ts, ts/src/files.ts): a person signs exactly the
 *  version they opened, in their turn, before its last day; signing needs the internet, reading does not; an identity-checked signature
 *  waits for the licensed partner; the verification code never shows who signed. What is drawn or typed goes only with the signature and
 *  is never kept on the device. Words: fs_ (LynkFiles' signing words) and ds_ in the page's own; acts and typing carry the host's prefix. */
import { noticeHtml } from "./errorbox.js";
import { LiveSign } from "./signlive.js";
import { FILES } from "./files.generated.js";
import { formatCode, type FilesRegister } from "./files.js";
import { rwDay, rwEsc } from "./myrewards.js";
import type { UserState } from "./pos.js";

export interface DsDoc { id: string; title: string; from: string; day: string; pages: readonly string[]; version: number; hash: string; /** The signing request, or none for a file only shared. */ request: string }
export interface DsLook { t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; lang: () => string; prefix: string; online: () => boolean; chip: (s: UserState) => string; /** A number drawn by the cloud for the verification code. */ code: () => bigint; download: (d: DsDoc) => void; later: (fn: () => void) => void; draw: () => void }
const DS_REASONS = ["declined", "wrong_document", "not_me"] as const;

export class MyDocuments {
  private open = ""; private read = false; private name = ""; private strokes: string[] = []; private why = ""; private codes = new Map<string, string>(); private note: { level: "success" | "error" | "info"; text: string; how?: string } | null = null;
  constructor(private readonly c: DsLook, readonly docs: readonly DsDoc[], readonly S: LiveSign, private readonly me: string) {}
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private btn(act: string, word: string, cls = "secondary", off = ""): string { return `<button type="button" class="${cls}" data-act="${rwEsc(this.c.prefix + act)}"${off ? ` disabled data-why="${rwEsc(this.t(off))}"` : ""}><span>${rwEsc(this.t(word))}</span></button>`; }
  private req(d: DsDoc) { return d.request ? this.S.req(d.request) : undefined; }
  /** Where a document stands for this person: theirs to sign now, on its way, signed, ended, or only shared. */
  place(d: DsDoc): "sign" | "waiting" | "signed" | "ended" | "shared" {
    const r = this.req(d); if (!r) return "shared"; if (r.signed.includes(this.me)) return "signed"; if (r.waiting.includes(this.me)) return "waiting";
    return this.S.next(r).includes(this.me) ? "sign" : this.S.open(r) ? "waiting" : "ended";
  }
  toSign(): number { return this.docs.filter((d) => this.place(d) === "sign").length; }

  html(): string {
    const d = this.docs.find((x) => x.id === this.open), told = this.note ? noticeHtml(this.t, this.note.level === "error" ? { level: "error", text: this.note.text, how: this.note.how ?? this.t("fd_go_online") } : { level: this.note.level, text: this.note.text }) : ""; if (d) return `<div class="rw ds">${this.one(d, told)}</div>`;
    const row = (x: DsDoc): string => { const r = this.req(x), p = this.place(x); return `<li><span><strong dir="auto">${rwEsc(x.title)}</strong><span class="note">${rwEsc(this.t("ds_from", { name: x.from }))} · ${rwEsc(rwDay(this.c.lang(), x.day))}${r && p === "sign" ? ` · ${rwEsc(this.t("ds_until", { day: rwDay(this.c.lang(), r.until) }))}` : ""}</span></span>${p === "waiting" ? this.c.chip("sent") : ""}${this.btn(`open:${x.id}`, "ac_open", p === "sign" ? "primary" : "secondary")}</li>`; };
    const card = (word: string, list: readonly DsDoc[], empty = ""): string => (list.length || empty ? `<section class="card rw-card"><h2>${rwEsc(this.t(word))}</h2>${list.length ? `<ul class="rw-list dv-list" role="list" data-order="fixed" data-why="time_size">${list.map(row).join("")}</ul>` : `<p>${rwEsc(this.t(empty))}</p>`}</section>` : "");
    const by = (p: string[]): DsDoc[] => this.docs.filter((x) => p.includes(this.place(x)));
    return `<div class="rw ds">${told}<div class="rw-cards">${card("ds_to_sign", by(["sign"]), "ds_none")}${card("fs_done", by(["signed", "waiting"]))}${card("ds_shared", by(["shared", "ended"]))}</div></div>`;
  }
  private one(d: DsDoc, told: string): string {
    const p = this.place(d), r = this.req(d), n = d.pages.length, code = this.codes.get(d.id), id = r?.level === "identity_checked";
    const read = `<div class="ds-doc" tabindex="0" role="group" aria-label="${rwEsc(d.title)}">${d.pages.map((x, i) => `<p class="note">${rwEsc(this.t("fs_page", { n: i + 1, total: n }))}</p><p dir="auto">${rwEsc(x)}</p>`).join("")}</div>`;
    const sign = p !== "sign" ? "" : `<label class="switch"><input type="checkbox" data-act="${rwEsc(this.c.prefix)}read"${this.read ? " checked" : ""}><span>${rwEsc(this.t("fs_read_all"))}</span></label>
      ${this.read ? `<p>${rwEsc(this.t("fs_draw"))}</p><div class="ds-pad" data-ds-pad role="img" aria-label="${rwEsc(this.t("fs_pad_label"))}"><svg viewBox="0 0 600 160" preserveAspectRatio="none">${this.paths()}</svg><span class="ds-line"></span></div>
      <label class="field" for="dsName"><span>${rwEsc(this.t("fs_type"))}</span><input id="dsName" data-in="${rwEsc(this.c.prefix)}name" data-sensitive value="${rwEsc(this.name)}" autocomplete="name" placeholder="Grace Kamau"></label>
      <p class="note">${rwEsc(this.t("fs_exact"))} ${rwEsc(this.t("fs_version", { n: d.version, fp: d.hash.slice(0, 8) }))}</p>${id ? `<p class="note">${rwEsc(this.t("fs_identity"))}</p>` : ""}
      <div class="actions">${this.btn("sign", "fs_sign_now", "primary", this.c.online() ? "" : "fs_online_only")}${this.btn("clear", "fs_clear")}</div>` : ""}
      <details${this.why ? " open" : ""}><summary>${rwEsc(this.t("fs_decline"))}</summary><label class="field" for="dsWhy"><span>${rwEsc(this.t("fs_reason"))}</span><select id="dsWhy" data-in="${rwEsc(this.c.prefix)}why">${DS_REASONS.map((x) => `<option value="${x}"${x === this.why ? " selected" : ""}>${rwEsc(this.t(`fs_reason_${x}`))}</option>`).join("")}</select></label><div class="actions">${this.btn("no", "fs_decline", "secondary", this.c.online() ? "" : "fs_online_only")}</div></details>`;
    const done = p === "waiting" ? `<p class="rw-line">${this.c.chip("sent")}<span>${rwEsc(this.t(r?.waiting.includes(this.me) ? "fs_identity" : "fs_waiting"))}</span></p>` : p === "signed" ? `<p class="rw-line">${this.c.chip("confirmed")}<span>${rwEsc(this.t("fs_done"))}</span></p>${code ? `<p class="note">${rwEsc(this.t("fs_code"))}</p><p class="ds-code"><bdi>${rwEsc(code)}</bdi></p><p class="note">${rwEsc(this.t("fs_code_note"))}</p>` : ""}` : "";
    return `<section class="card rw-card ds-one"><div class="actions">${this.btn("shut", "fs_back", "link")}</div><h2 dir="auto">${rwEsc(d.title)}</h2><p class="note">${rwEsc(this.t("ds_from", { name: d.from }))}${r ? ` · ${rwEsc(this.t(id ? "fs_level_identity" : "fs_level_simple"))}` : ""}</p>${told}${read}${done}${sign}<div class="actions">${this.btn(`get:${d.id}`, "dv_download", "link")}</div></section>`;
  }
  private paths(extra = ""): string { return [...this.strokes, ...(extra ? [extra] : [])].map((x) => `<path d="${rwEsc(x)}"/>`).join(""); }
  private reset(): void { this.read = false; this.name = ""; this.strokes = []; this.why = ""; }
  act(a: string): boolean {
    if (!a.startsWith(this.c.prefix)) return false; const [k = "", v = ""] = a.slice(this.c.prefix.length).split(":"), d = this.docs.find((x) => x.id === (v || this.open)), r = d && this.req(d); this.note = null;
    if (k === "open" && d) { this.reset(); this.open = d.id; if (r && this.place(d) === "sign") this.S.see(r.id, this.me, d.hash); }
    if (k === "shut") { this.open = ""; this.reset(); }
    if (k === "read") this.read = !this.read; if (k === "clear") { this.strokes = []; this.name = ""; } if (k === "get" && d) this.c.download(d);
    if ((k === "sign" || k === "no") && d && r) {
      if (!this.c.online()) { this.note = { level: "error", text: this.t("fs_online_only") }; return true; }
      if (k === "no") { if (this.S.decline(r.id, this.me).ok) { this.open = ""; this.reset(); this.note = { level: "info", text: this.t("fs_declined") }; } return true; }
      if (!this.read) return true;
      if (!this.strokes.length && this.name.trim().length < 2) { this.note = { level: "error", text: this.t("fs_draw"), how: this.t("fs_type") }; return true; }
      if (this.S.sign(r.id, this.me, d.hash).ok) { this.reset(); if (r.level === "simple") this.codes.set(d.id, formatCode(FILES as unknown as FilesRegister, this.c.code())); else this.c.later(() => { if (this.S.partnerAnswer(r.id, this.me, true).ok) this.codes.set(d.id, formatCode(FILES as unknown as FilesRegister, this.c.code())); this.c.draw(); }); }
    }
    return true;
  }
  input(name: string, value: string): boolean { if (!name.startsWith(this.c.prefix)) return false; const k = name.slice(this.c.prefix.length); if (k === "why") this.why = value; if (k === "name") this.name = value; return true; }
  /** The signature box: a finger, a pen or a mouse draws; called after every draw. */
  wire(root: ParentNode): void {
    const pad = root.querySelector<HTMLElement>("[data-ds-pad]"), svg = pad?.querySelector("svg"); if (!pad || !svg) return; let cur = "";
    const at = (e: PointerEvent): string => { const b = pad.getBoundingClientRect(); return `${Math.round(((e.clientX - b.left) * 600) / b.width)} ${Math.round(((e.clientY - b.top) * 160) / b.height)}`; };
    pad.addEventListener("pointerdown", (e) => { pad.setPointerCapture(e.pointerId); cur = `M${at(e)}`; });
    pad.addEventListener("pointermove", (e) => { if (cur) { cur += ` L${at(e)}`; svg.innerHTML = this.paths(cur); } });
    pad.addEventListener("pointerup", () => { if (cur.includes("L")) this.strokes.push(cur); cur = ""; this.c.draw(); });
  }
}
/** Sample documents: one to sign, one that needs an identity check, one signed and one shared; in use the cloud sends the person's own. */
export function dsSample(today: string, t: (k: string) => string): { docs: DsDoc[]; sign: LiveSign } {
  const S = new LiveSign(() => today), hash = (n: number): string => String(n).repeat(64), back = (n: number): string => new Date(Date.parse(`${today}T00:00:00Z`) - n * 864e5).toISOString().slice(0, 10);
  const ask = (id: string, h: string, level: "simple" | "identity_checked", signers: string[]): string => S.request({ doc: id, version: 2, hash: h, signers, level, by: "sender" }).id!, pages = [t("fs_p1"), t("fs_p2"), t("fs_p3")];
  const docs: DsDoc[] = [{ id: "d1", title: t("fs_doc_name"), from: "Lake Properties", day: back(1), pages, version: 2, hash: hash(1), request: ask("d1", hash(1), "simple", ["me", "owner"]) }, { id: "d2", title: t("wk_doc_contract"), from: "Corner Pharmacy", day: back(2), pages, version: 2, hash: hash(2), request: ask("d2", hash(2), "identity_checked", ["me"]) },
    { id: "d3", title: t("fs_doc_name"), from: "Lake Properties", day: back(300), pages, version: 1, hash: hash(3), request: ask("d3", hash(3), "simple", ["me"]) }, { id: "d4", title: t("ds_rules"), from: "Lake Properties", day: back(9), pages: pages.slice(1), version: 1, hash: hash(4), request: "" }];
  S.see(docs[2]!.request, "me", hash(3)); S.sign(docs[2]!.request, "me", hash(3)); return { docs, sign: S };
}
