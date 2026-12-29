/** What a person can do in their own chats beside writing (CHAT; every option the leader has, on screen): find a message in all chats, mark
 *  one, answer one, give it a quick word, send a photo or a file, put in a small picture, archive, delete, lock, end a chat, say how good the
 *  help was and keep a copy. The rules are ts/src/chatown.ts and ts/src/attachments.ts; the bubbles stay with ts/src/chatview.ts and the list
 *  with ts/src/personchats.ts. All of it is the person's own: no business hears of a mark, a quick word, an archive or a lock. */
import { ATTACHMENTS } from "./attachments.generated.js";
import { attachLimitMb, fileTile, judgeFile } from "./attachments.js";
import { sniffPicture } from "./brandview.js";
import type { ChatMsg } from "./chatview.js";
import { OwnChats } from "./chatown.js";
import { crLang, crRead } from "./chatread.js";
import type { CrDoor } from "./chatread.js";
import { place } from "./chattrust.js";
import { CHAT_WORLD } from "./chatworld.generated.js";
import type { OwnWord } from "./chatown.js";
import { noticeHtml } from "./errorbox.js";
import { OUTPUT_KINDS } from "./outputs.js";
import type { OutDoc, OutputKind } from "./outputs.js";
import { pictureHtml, uploadHtml } from "./placeholder.js";

/** A photo or a file on its way; src is a picture's own data, already without where and with what it was taken. */
export interface OcFile { id: string; kind: "photo" | "file"; name: string; size: number; src: string; ratio: string; print: string }
export interface OcMsg extends ChatMsg { conv: string }
export interface OcPort {
  t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string, cls?: string) => string; esc: (s: string) => string; lang: () => string; clock: (at: number) => string; bytes: (n: number) => string;
  now: () => number; draw: () => void; online: () => boolean; emit: (type: string, origin: "device" | "server", payload: Record<string, unknown>) => void;
  /** The words of a message as they are shown, and who wrote it. */ words: (m: ChatMsg) => string; by: (m: ChatMsg, conv: string) => string;
  /** The person's own check, PIN or passkey; the answer comes back through opened(). */ check: (conv: string) => void;
  /** The person's own yes to their place, through LynkOmni's card and the device: "" when they said yes, else the words that say why not. */
  here: () => Promise<string>;
  /** Translations made on LynkOmni's own servers. */
  reads: CrDoor;
  save: (d: OutDoc, kind: OutputKind) => void; dir: () => "ltr" | "rtl";
}
export const OC_LISTS = ["all", "unread", "marked", "archived"] as const;
export type OcList = (typeof OC_LISTS)[number];
/** Small pictures for a message, each with its name in the reader's language (oc_e_<name>). */
export const OC_SIGNS = [["thumb", "👍"], ["heart", "❤️"], ["smile", "😊"], ["laugh", "😂"], ["please", "🙏"], ["clap", "👏"], ["party", "🎉"], ["sad", "😢"], ["wow", "😮"], ["think", "🤔"], ["fire", "🔥"], ["done", "✅"]] as const;
const OC_WORD: Record<OwnWord, string> = { thanks: "oc_q_thanks", good: "oc_q_good", yes: "yes", no: "no", sorry: "oc_q_sorry" };
const OC_SIDE = 1280, OC_MIN = 60_000;

/** A bill the business sent into the chat; only the payment provider's answer makes it paid. */
export interface OcBill { amount: string; what: string; paid: boolean }
const OC_WHERE = CHAT_WORLD.trust.place_reasons, OC_TIMES = CHAT_WORLD.trust.place_minutes;

export class OwnChatView {
  readonly originals = new Set<string>(); readonly places = new Map<string, { conv: string; ends: number; name: string }>(); private why: string = OC_WHERE[0];
  readonly own = new OwnChats(); readonly files = new Map<string, OcFile>();
  q = ""; list: OcList = "all"; answerTo = ""; here = ""; file: OcFile | null = null; menu: "" | "add" | "signs" | "here" = ""; asking = false; copying = false; private bad = ""; private n = 0;
  constructor(private p: OcPort) {}
  private t = (k: string, v?: Record<string, string | number>): string => this.p.t(k, v);
  private at = (): number => Math.floor(this.p.now() / OC_MIN);
  private btn(act: string, word: string, cls = "secondary", more = ""): string { return `<button type="button" class="${cls}" data-act="oc:${this.p.esc(act)}"${more}>${this.p.esc(word)}</button>`; }
  /** Leaving a chat: what was half chosen in it goes, so nothing lands in the wrong one. */
  leave(): void { this.answerTo = ""; this.here = ""; this.file = null; this.menu = ""; this.asking = false; this.copying = false; this.bad = ""; }
  may(conv: string): boolean { return this.own.may(conv, this.at()); }
  opened(conv: string): void { this.own.open(conv, true, this.at()); }

  // ---- the list ------------------------------------------------------------------------------------------------------------------
  /** Which chats the list shows now: a deleted one only when something new came, an archived one only in its own list. */
  shown<R extends { id: string; unread: number; support?: boolean; at: number | null }>(rows: readonly R[]): R[] {
    const marked = new Set(this.own.marks.values());
    return rows.filter((r) => !(this.own.isGone(r.id) && r.at === null) && this.own.shows(r.id, this.at()) !== "nothing").filter((r) => (this.list === "archived" ? this.own.isAway(r.id) : !this.own.isAway(r.id) && (this.list === "all" || (this.list === "unread" ? r.unread > 0 : marked.has(r.id)))));
  }
  /** What the list may say of a chat's last message. */
  last(conv: string, words: string): string { return this.may(conv) ? words : this.t("oc_locked"); }
  topHtml(all: readonly OcMsg[]): string {
    const e = this.p.esc, found = this.q.trim() ? this.own.find(all.filter((m) => !m.removed).map((m) => ({ id: m.id, conv: m.conv, text: `${this.p.words(m)} ${this.files.get(m.card?.label ?? "")?.name ?? ""}`, at: Math.floor(m.at / OC_MIN), kind: m.card?.kind ?? "text" })), this.q, this.p.lang(), "UTC", this.at(), { photo: this.t("pc_card_photo"), file: this.t("oc_file_word") }) : null, by = new Map(all.map((m) => [m.id, m]));
    const tabs = `<div class="pc-picks oc-lists" role="group" aria-label="${e(this.t("pc_chats"))}" data-order="fixed" data-why="most_used">${OC_LISTS.map((x) => `<button type="button" class="secondary oc-tab" aria-pressed="${this.list === x}" data-act="oc:list:${x}">${e(this.t(`oc_l_${x}`))}</button>`).join("")}</div>`;
    const hits = !found ? "" : found.length ? `<ul class="oc-hits" role="list" aria-live="polite" data-order="fixed" data-why="time_size">${found.map((h) => { const m = by.get(h.msg.id)!; return `<li><button type="button" class="oc-hit" data-act="oc:go:${e(m.conv)}:${e(m.id)}"><strong data-names="off" dir="auto">${e(this.p.by(m, m.conv))}</strong><span class="oc-when">${e(this.p.clock(m.at))}</span><span class="oc-text" dir="auto">${e(this.p.words(m) || this.files.get(m.card?.label ?? "")?.name || this.t("pc_card_photo"))}</span></button></li>`; }).join("")}</ul>` : `<p class="pc-note" role="status">${this.p.icon("ui-info")}<span>${e(this.t("rp_nothing"))}</span></p>`;
    return `<label class="field oc-find" for="oc-q"><span>${e(this.t("oc_search"))}</span><input id="oc-q" type="search" data-in="oc:q" data-draft="oc:q" data-recents="own_chats" value="${e(this.q)}" placeholder="${e(this.t("oc_search_eg"))}" autocomplete="off" enterkeyhint="search"></label>${hits}${found ? "" : tabs}`;
  }

  // ---- one chat ------------------------------------------------------------------------------------------------------------------
  lockedHtml(conv: string): string { return `<p class="pc-note" role="status">${this.p.icon("ui-lock")}<span>${this.p.esc(this.t("oc_locked"))}</span></p><div class="actions">${this.btn(`open:${conv}`, this.t("oc_open"), "primary")}</div>`; }
  /** The marks and quick words a message carries, under its words. */
  noteOf(m: ChatMsg): string {
    const w = this.own.words.get(m.id), e = this.p.esc; if (!w && !this.own.marks.has(m.id)) return "";
    return `<span class="oc-notes">${this.own.marks.has(m.id) ? `<span class="oc-note">${this.p.icon("ui-check")}<span>${e(this.t("oc_l_marked"))}</span></span>` : ""}${w ? `<span class="oc-note">${e(this.t(OC_WORD[w]))}</span>` : ""}</span>`;
  }
  // ---- in the person's own language ------------------------------------------------------------------------------------------------
  /** A message in another language, read in the person's own; the first words are one tap away. A translation that changes a number is never shown. */
  read(id: string, text: string, from: string | undefined): { text: string; note: string } {
    if (!from) return { text, note: "" };
    const to = this.p.lang(), g = crRead(text, from, to, this.p.reads, { original: this.originals.has(id), online: this.p.online() }), e = this.p.esc; if (g.state === "own") return { text: g.text, note: "" };
    const sure = g.state === "translated" || g.state === "original";
    return { text: g.text, note: `<span class="oc-notes"><span class="oc-note">${e(sure ? `${g.state === "original" ? "" : `${this.t("oc_translation")} · `}${crLang(from, to)}` : this.t(g.state === "failed" ? "could_not_translate" : "will_translate_online"))}</span>${sure ? this.btn(`orig:${id}`, this.t(g.state === "original" ? "oc_translation" : "show_original")) : ""}</span>` };
  }
  // ---- a bill, and where the person is ---------------------------------------------------------------------------------------------
  billHtml(id: string, b: OcBill): string {
    const e = this.p.esc, off = this.p.online() ? "" : ` disabled data-why="${e(this.t("pn_needs_net"))}"`;
    return `<span class="pc-card oc-bill"><strong>${e(this.t("oc_bill"))}</strong><span>${e(b.what)}</span><span class="oc-sum">${e(b.amount)}</span>${b.paid ? `<span class="oc-note">${this.p.icon("ui-check")}<span>${e(this.t("oc_paid"))}</span></span>` : this.btn(`pay:${id}`, this.t("pn_pay_now", { amount: b.amount }), "primary", off)}</span>`;
  }
  private clockAt = (min: number): string => this.p.clock(min * OC_MIN);
  isShared(id: string): boolean { const w = this.places.get(id); return !!w && w.ends > this.at(); }
  placeHtml(id: string): string {
    const w = this.places.get(id), e = this.p.esc; if (!w) return "";
    return this.isShared(id) ? `<span class="pc-card oc-bill"><strong>${this.p.icon("ui-locate")}${e(this.t("oc_until", { time: this.clockAt(w.ends) }))}</strong><span>${e(this.t("oc_here_who", { name: w.name }))}</span>${this.btn(`unshare:${id}`, this.t("oc_here_stop"))}</span>` : `<span class="pc-card oc-bill"><span>${e(this.t("oc_here_over"))}</span></span>`;
  }
  /** Sharing stops at once: by the person, when the chat is ended, deleted or the business blocked. */
  stopHere(conv: string, id = ""): void { for (const [k, w] of this.places) if (w.conv === conv && (!id || id === k)) w.ends = Math.min(w.ends, this.at()); }
  private hereHtml(): string {
    const e = this.p.esc, unit = (n: number): string => new Intl.NumberFormat(this.p.lang(), { style: "unit", unit: n < 60 ? "minute" : "hour", unitDisplay: "long" }).format(n < 60 ? n : n / 60);
    return `<div class="oc-box" role="group" aria-label="${e(this.t("oc_here"))}"><p id="oc-why-h"><strong>${e(this.t("oc_here"))}</strong></p><div class="pc-picks" role="group" aria-labelledby="oc-why-h" data-order="fixed" data-why="most_used">${OC_WHERE.map((x) => this.btn(`why:${x}`, this.t(`oc_w_${x}`), "secondary", ` aria-pressed="${this.why === x}"`)).join("")}</div><div class="pc-picks" role="group" aria-label="${e(this.t("oc_here"))}" data-order="fixed" data-why="time_size">${OC_TIMES.map((n) => this.btn(`share:${n}`, unit(n), "primary")).join("")}</div></div>`;
  }
  /** The person says yes first; the place itself is never kept here and never in an event. The host puts the card into the chat. */
  async share(conv: string, name: string, minutes: number): Promise<string> {
    const ok = place(this.why, minutes, this.at()); if (!ok.ok) return ""; const no = await this.p.here(); if (no) { this.bad = no; this.p.draw(); return ""; }
    this.stopHere(conv); const id = `oc-p${++this.n}`; this.places.set(id, { conv, ends: ok.ends!, name }); this.menu = ""; return id;
  }

  /** What may be done with one message, shown with its details. */
  moreFor(m: ChatMsg): string {
    if (m.removed) return ""; const w = this.own.words.get(m.id);
    return `<div class="oc-more">${this.btn(`reply:${m.id}`, this.t("oc_reply"))}${this.btn(`mark:${m.id}`, this.t(this.own.marks.has(m.id) ? "oc_unmark" : "oc_mark"))}</div>${m.out ? "" : `<div class="oc-more" role="group" aria-label="${this.p.esc(this.t("oc_quick"))}">${(Object.keys(OC_WORD) as OwnWord[]).map((x) => this.btn(`word:${m.id}:${x}`, this.t(OC_WORD[x]), "secondary", ` aria-pressed="${w === x}"`)).join("")}</div>`}`;
  }
  /** Above the message box: what is being answered, the photo or file chosen, the choices, and what went wrong. */
  beforeHtml(conv: string, msgs: readonly ChatMsg[]): string {
    const e = this.p.esc, q = msgs.find((m) => m.id === this.answerTo && !m.removed), f = this.file;
    if (this.own.isOver(conv)) return this.rateHtml(conv);
    const pick = (word: string, accept: string, cam = ""): string => `<label class="secondary oc-pick"><span>${e(this.t(word))}</span><input type="file"${accept ? ` accept="${accept}"` : ""}${cam} data-file="oc:file"></label>`;
    const add = this.menu !== "add" ? "" : `<div class="oc-box" role="group" aria-label="${e(this.t("ch_attach"))}"><div class="pc-picks" data-order="fixed" data-why="most_used">${pick("oc_take", "image/*", ' capture="environment"')}${pick("oc_photo", "image/png,image/jpeg,image/webp")}${pick("oc_file", "")}${this.btn("signs", this.t("oc_signs"))}${this.p.online() ? this.btn("here", this.t("oc_here")) : ""}</div><p class="pc-sub">${e(this.t("oc_place_off"))}</p></div>`;
    const signs = this.menu !== "signs" ? "" : `<div class="oc-box oc-signs" role="group" aria-label="${e(this.t("oc_signs"))}">${OC_SIGNS.map(([id, x]) => `<button type="button" class="oc-sign" data-act="oc:sign:${id}" aria-label="${e(this.t(`oc_e_${id}`))}">${x}</button>`).join("")}</div>`;
    const chosen = f ? `<div class="oc-box oc-chosen">${f.kind === "photo" ? this.fileHtml(f) : uploadHtml(f.name, 0, "queued", this.p.t)}${this.btn("drop", this.t("oc_drop"))}</div>` : "";
    return `${this.bad ? noticeHtml(this.p.t, { level: "error", text: this.bad, how: this.t(this.menu === "here" ? "oc_here_else" : "oc_other") }) : ""}${q ? `<p class="pc-fix" role="status"><span><strong>${e(this.t("ch_reply_to"))}</strong> <span dir="auto">${e([...(this.p.words(q) || this.t("pc_card_photo"))].slice(0, 80).join(""))}</span></span> ${this.btn("noreply", this.t("ch_cancel"))}</p>` : ""}${chosen}${add}${signs}${this.menu === "here" ? this.hereHtml() : ""}`;
  }
  private rateHtml(conv: string): string {
    const n = this.own.rates.get(conv) ?? 0, e = this.p.esc;
    return `<div class="oc-box" role="status"><p><strong>${e(this.t("oc_ended"))}</strong> ${e(this.t("oc_reopen"))}</p><p id="oc-rate-h">${e(this.t("oc_rate"))}</p><div class="pc-picks" role="group" aria-labelledby="oc-rate-h" data-order="fixed" data-why="numbered">${[1, 2, 3, 4, 5].map((x) => this.btn(`rate:${conv}:${x}`, this.t(`oc_rate_${x}`), "secondary", ` aria-pressed="${n === x}"`)).join("")}</div>${n ? `<p class="pc-sub">${e(this.t("oc_rated"))}</p>` : ""}</div>`;
  }
  /** A photo or a file inside a message. */
  fileHtml(f: OcFile): string {
    const e = this.p.esc; if (f.kind === "photo" && f.src) return `<span class="pc-card oc-photo">${pictureHtml(f.src, this.t("pc_card_photo"), f.ratio)}</span>`;
    const x = fileTile(ATTACHMENTS, f.name); return `<span class="pc-card oc-file"><span class="oc-tile" aria-hidden="true">${e(x.short)}</span><span><span class="oc-name" dir="auto">${e(f.name)}</span><span class="pc-sub">${e(this.p.bytes(f.size))}</span></span></span>`;
  }
  /** The person's choices for the whole chat, beside mute, block and report. */
  chatHtml(conv: string, name: string, support: boolean): string {
    const e = this.p.esc, locked = this.own.isLocked(conv);
    const ask = this.asking ? noticeHtml(this.p.t, { level: "warning", text: this.t(support ? "oc_delete_support" : "oc_delete_ask", { name }), fix: { label: this.t("oc_delete"), act: `oc:gone:${conv}` }, also: [{ label: this.t("ch_cancel"), act: "oc:nodelete" }] }) : "";
    const copy = this.copying ? `<div class="pc-picks" role="group" aria-label="${e(this.t("oc_copy"))}" data-order="fixed" data-why="most_used">${OUTPUT_KINDS.map((k) => this.btn(`save:${conv}:${k}`, this.t(`of_out_${k}`))).join("")}</div>` : "";
    return `<div class="oc-chat"><div class="pc-picks" data-order="fixed" data-why="most_used">${this.own.isOver(conv) ? "" : this.btn(`end:${conv}`, this.t("oc_end"))}${this.btn("copy", this.t("oc_copy"), "secondary", ` aria-expanded="${this.copying}"`)}${this.btn(`away:${conv}`, this.t(this.own.isAway(conv) ? "oc_unarchive" : "oc_archive"))}${this.btn(`lock:${conv}`, this.t(locked ? "oc_unlock" : "oc_lock"))}${this.btn("delete", this.t("oc_delete"))}</div>${copy}${ask}</div>`;
  }
  doc(conv: string, name: string, msgs: readonly ChatMsg[]): OutDoc {
    const rows = msgs.filter((m) => !m.line).map((m) => [this.p.clock(m.at), this.p.by(m, conv), [m.removed ? this.t("ch_removed") : this.p.words(m), this.files.get(m.card?.label ?? "")?.name ?? (m.card ? this.t(`pc_card_${m.card.kind}`) : "")].filter(Boolean).join(" · ")]);
    return { title: name, about: [this.p.clock(this.p.now())], sections: [{ heading: this.t("pc_chats"), table: { head: [this.t("ch_d_written"), this.t("oc_from"), this.t("ch_write")], rows } }], lang: this.p.lang(), dir: this.p.dir(), file: name };
  }

  // ---- a photo or a file ---------------------------------------------------------------------------------------------------------
  /** Looks at a chosen file by its bytes, on the device. A photo is drawn again, which leaves out where and with what it was taken. */
  async take(f: { name: string; size: number; type: string; arrayBuffer: () => Promise<ArrayBuffer> }, redraw: (f: Blob) => Promise<{ src: string; ratio: string }> = ocRedraw): Promise<void> {
    this.bad = ""; this.file = null; const max = attachLimitMb(ATTACHMENTS, "person"), big = f.size > max * 1024 * 1024;
    const bytes = big ? new Uint8Array() : new Uint8Array(await f.arrayBuffer()), pic = !big && !("refused" in sniffPicture(bytes.slice(0, 16))), j = big ? { result: "refused", why: "too_big" } : judgeFile(ATTACHMENTS, f.name, bytes.slice(0, 4096), f.size, max);
    if (!pic && j.result !== "safe" && j.result !== "warned") { this.bad = j.why === "too_big" ? this.t("oc_big", { n: max }) : this.t("oc_refused"); this.p.draw(); return; }
    const print = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((x) => x.toString(16).padStart(2, "0")).join("");
    let look = { src: "", ratio: "" }; if (pic) { try { look = await redraw(f as unknown as Blob); } catch { this.bad = this.t("oc_refused"); this.p.draw(); return; } }
    this.file = { id: `oc-f${++this.n}`, kind: pic ? "photo" : "file", name: f.name, size: f.size, ...look, print }; this.menu = ""; this.p.draw();
  }
  /** What goes with the next message; the host sends it and nothing stays chosen. */
  takeOut(): { file: OcFile | null; replyTo: string } { const x = { file: this.file, replyTo: this.answerTo }; if (this.file) this.files.set(this.file.id, this.file); this.file = null; this.answerTo = ""; this.menu = ""; this.here = ""; return x; }

  /** True when the page must be drawn again; what the host does itself comes back as words. */
  act(a: string, conv: string): { go?: { conv: string; msg: string }; put?: string; back?: true; save?: OutputKind } {
    const [k = "", x = "", y = ""] = a.split(":"); this.bad = "";
    switch (k) {
      case "list": this.list = OC_LISTS.find((l) => l === x) ?? "all"; break;
      case "go": this.leave(); this.here = y; return { go: { conv: x, msg: y } };
      case "reply": this.answerTo = x; this.menu = ""; break; case "noreply": this.answerTo = ""; break;
      case "mark": this.own.mark(x, conv); break;
      case "word": this.own.quick(x, y as OwnWord); break;
      case "add": this.menu = this.menu === "add" ? "" : "add"; break; case "signs": this.menu = "signs"; break;
      case "here": this.menu = "here"; break; case "why": this.why = OC_WHERE.find((w) => w === x) ?? this.why; break; case "unshare": this.stopHere(conv, x); break;
      case "orig": if (!this.originals.delete(x)) this.originals.add(x); break;
      case "sign": return { put: OC_SIGNS.find(([id]) => id === x)?.[1] ?? "" };
      case "drop": this.file = null; break;
      case "copy": this.copying = !this.copying; break; case "save": this.copying = false; return { save: OUTPUT_KINDS.find((o) => o === y) };
      case "away": this.own.archive(conv); break;
      case "lock": if (this.own.isLocked(conv)) this.own.free(conv, this.at()); else { this.own.lock(conv); return { back: true }; } break;
      case "open": this.p.check(x); break;
      case "delete": this.asking = true; break; case "nodelete": this.asking = false; break;
      case "gone": this.stopHere(conv); if (this.own.remove(conv, this.p.now() / OC_MIN).ok) { this.leave(); return { back: true }; } break;
      case "end": this.leave(); this.stopHere(conv); this.own.end(conv); this.p.emit("ConversationClosed", "device", { conversation_id: conv, reason: "customer_left" }); break;
      case "rate": this.own.rate(conv, Number(y)); break;
    }
    return {};
  }
}
/** The picture drawn again at a size for reading: a new file with the picture alone, nothing of where, when or with what. */
export async function ocRedraw(f: Blob): Promise<{ src: string; ratio: string }> {
  const b = await createImageBitmap(f), k = Math.min(1, OC_SIDE / Math.max(b.width, b.height)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k));
  c.getContext("2d")!.drawImage(b, 0, 0, c.width, c.height); b.close(); return { src: c.toDataURL("image/webp", 0.82), ratio: `${c.width} / ${c.height}` };
}
