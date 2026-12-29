/** Chat between a shared screen and the counter (build section 13, blueprint 74.9). The person at LynkKiosk writes to the staff of the
 *  place without an account; the counter's devices ring once and again until somebody opens the chat (chat register, counter_new_chat).
 *  Drawn only with the shared chat part. A shared screen sends no files and no voice, masks card numbers and codes before anything is
 *  queued, and forgets the chat when the visit ends (VisitEnd); the chat can go on, on the person's own phone, with a code that works once
 *  and travels only after the # of the address. Nobody is named: the staff see which screen it came from. */
import { chatDigest, inboxRowHtml, playChat, prepareSend, threadHtml } from "./chatview.js";
import type { ChatLook, ChatMsg } from "./chatview.js";
import type { ChatRegister } from "./chat.js";
import type { SoundSet } from "./keytones.js";
import { qrSvg } from "./qr.js";

export const PL_MAX = 500;
/** Seconds between two rings of the counter while a chat waits to be opened (a placeholder, like the other seconds of a shared screen). */
export const PL_RING_S = 12;
export type PlEmit = (type: string, payload: Record<string, unknown>, origin: "device" | "server") => void;
const plE = (x: unknown): string => String(x).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const plBtn = (act: string, word: string, cls = "ghost"): string => `<button type="button" class="${cls}" data-act="${act}">${plE(word)}</button>`;

export interface PlPort {
  now: () => number; id: () => string; online: () => boolean; emit: PlEmit; reg: ChatRegister;
  /** The address of this chat on the person's own phone, with its one-time code after the #. The cloud gives it; null without internet. */
  phone: (conversation: string) => string | null;
  /** The address where the phone sends files straight to the counter (services/attachments.py link; ATTACH UPDATE 94.9). They never touch this screen. */
  files?: (conversation: string) => string | null;
}
/** The person's side, on the shared screen. */
export class PlaceChat {
  id = ""; msgs: ChatMsg[] = []; draft = ""; warn: string[] = []; address = ""; sendTo = ""; got = 0; writing = false;
  constructor(private p: PlPort) {}
  /** The visit is over: nothing of the chat stays on this screen. The staff keep it. */
  clear(): void { this.id = ""; this.msgs = []; this.draft = ""; this.warn = []; this.address = ""; this.sendTo = ""; this.got = 0; this.writing = false; }
  input(k: string, v: string): boolean { if (k !== "chat") return false; this.draft = [...v].slice(0, PL_MAX).join(""); return true; }
  private start(): void { if (!this.id) { this.id = this.p.id(); this.p.emit("ConversationOpened", { conversation_id: this.id, kind: "customer_business", opened_by: "customer" }, "device"); } }
  /** The cloud says a file reached the counter. Only their number shows here: never a name, a picture or the file. */
  fileCame(conversation: string): boolean { if (!this.id || conversation !== this.id) return false; this.got += 1; return true; }
  send(t: ChatLook["t"], masked = false): boolean {
    const r = prepareSend(this.p.reg, t, this.draft); if (!r.text) return false;
    if (r.found.length && !masked) { this.warn = r.found; return false; }
    this.start();
    const at = this.p.now(), m: ChatMsg = { id: this.p.id(), author: "customer", out: true, text: r.text, at, state: "queued", times: { written: at } };
    this.msgs.push(m); this.draft = ""; this.warn = [];
    this.p.emit("MessagePosted", { message_id: m.id, conversation_id: this.id, author: "customer", body: "text", masked: r.found.length > 0, content_sha256: chatDigest(r.text) }, "device");
    this.tick(); return true;
  }
  /** What waits leaves as soon as there is internet; only the cloud says it reached the counter. True when the screen changed. */
  tick(): boolean {
    if (!this.p.online()) return false; const wait = this.msgs.filter((m) => m.out && m.state === "queued"); for (const m of wait) { m.state = "sent"; m.times!.sent = this.p.now(); } return wait.length > 0;
  }
  /** The cloud's word about one message. A state never goes back. */
  told(id: string, state: "accepted" | "confirmed"): void { const m = this.msgs.find((x) => x.id === id); if (m && m.state !== "confirmed") m.state = state; }
  /** An answer from the counter; one that belongs to a visit that is over never shows here. */
  answer(conversation: string, text: string, from: ChatMsg["from"]): boolean {
    if (!this.id || conversation !== this.id) return false; this.writing = false; this.msgs.push({ id: this.p.id(), author: "business", out: false, text, at: this.p.now(), state: "confirmed", from }); return true;
  }
  act(a: string, t: ChatLook["t"]): boolean {
    if (!a.startsWith("pl:")) return false; const what = a.slice(3);
    if (what === "send") this.send(t); else if (what === "sendmasked") this.send(t, true); else if (what === "edit") this.warn = [];
    else if (what === "phone") this.address = this.id ? this.p.phone(this.id) ?? "" : ""; else if (what === "file") { if (this.p.online() && this.p.files) { this.start(); this.sendTo = this.p.files(this.id) ?? ""; } } else if (what === "here") { this.address = ""; this.sendTo = ""; }
    return true;
  }
  html(L: ChatLook & { place: string }): string {
    const { t } = L;
    const got = this.got ? `<p class="pl-left" role="status">${plE(t("pl_f_got", { n: this.got }))}</p>` : "";
    if (this.sendTo) return `<div class="pl"><section class="pl-qr" role="status">${qrSvg(this.sendTo, t("pl_f_send"), plE)}<p>${plE(t("pl_f_scan"))}</p></section>${got}${plBtn("pl:here", t("back"), "primary")}${plBtn("go:home", t("pl_end"))}</div>`;
    if (this.address) return `<div class="pl"><section class="pl-qr" role="status">${qrSvg(this.address, t("pl_phone"), plE)}<p>${plE(t("pl_scan"))}</p></section>${plBtn("go:home", t("pl_end"), "primary")}${plBtn("pl:here", t("back"))}</div>`;
    const wait = this.msgs.filter((m) => m.out && m.state === "queued").length;
    return `<div class="pl">${this.msgs.length ? "" : `<p class="sub">${plE(t("pl_intro"))}</p>`}${threadHtml(this.p.reg, L, { id: this.id || "new", kind: "customer_business", title: L.place, side: "internal", act: "pl", local: true, reader: "business", online: this.p.online(), queued: wait,
      msgs: this.msgs.map((m) => (m.out ? { ...m, noteHtml: L.chip(m.state) } : m)), sign: this.writing ? { sign: "typing", author: "business" } : undefined, draft: this.draft, draftHint: t("ch_hint_message"), warning: this.warn })}
      <p class="sub">${plE(t("pl_private"))}</p>${got}${this.p.files && this.p.online() ? plBtn("pl:file", t("pl_f_send")) : ""}${this.id ? `<div class="pl-two">${this.p.online() ? plBtn("pl:phone", t("pl_phone")) : ""}${plBtn("go:home", t("pl_end"))}</div>` : ""}</div>`;
  }
}

/** A file that came from the person's phone. It opens and prints only once the check says it is safe (services/attachments.py). */
export interface PlFile { id: string; type: string; kb: number; check: "looking" | "safe" | "held"; printed?: boolean }
export interface PlThread { files: PlFile[]; id: string; from: string; at: number; msgs: ChatMsg[]; opened: boolean; /** The person's visit at the screen ended. */ left: boolean }
export interface CcMoment { /** A protected screen is open (paying, counting cash, typing a PIN). */ screen?: string | undefined; tones: boolean; vibration: boolean; /** The manager's own switch for the counter's ring. */ ring: boolean; volume: "low" | "medium" | "high" }
/** The staff side, on a shared counter device: the chats from the place's own screens and the ring until they are opened. */
export class CounterChats {
  threads: PlThread[] = []; open = ""; draft = ""; warn: string[] = []; private rang = -1e12;
  constructor(private p: Omit<PlPort, "phone" | "files"> & { print?: (file: string) => void; view?: (file: string) => void }) {}
  get waiting(): PlThread[] { return this.threads.filter((x) => !x.opened && !x.left); }
  /** A message from a shared screen reached the counter. The same message twice changes nothing. */
  arrive(conversation: string, from: string, id: string, text: string): void {
    let th = this.threads.find((x) => x.id === conversation); if (!th) { th = { id: conversation, from, at: this.p.now(), msgs: [], files: [], opened: false, left: false }; this.threads.unshift(th); }
    if (th.msgs.some((m) => m.id === id)) return;
    th.msgs.push({ id, author: "customer", out: false, text, at: this.p.now(), state: "accepted" }); if (this.open !== th.id) th.opened = false; this.p.emit("MessageStateChanged", { message_id: id, state: "accepted" }, "server"); if (this.open === th.id) this.seen(th);
  }
  /** A file reached the counter, or its check ended. The same file twice is one. */
  file(conversation: string, from: string, f: PlFile): void {
    let th = this.threads.find((x) => x.id === conversation); if (!th) { th = { id: conversation, from, at: this.p.now(), msgs: [], files: [], opened: false, left: false }; this.threads.unshift(th); }
    const old = th.files.find((x) => x.id === f.id); if (old) { if (old.check === "looking") old.check = f.check; return; } th.files.push({ ...f }); if (this.open !== th.id) th.opened = false;
  }
  private one(id: string): PlFile | undefined { return this.threads.find((x) => x.id === this.open)?.files.find((x) => x.id === id && x.check === "safe"); }
  leave(conversation: string): void { const th = this.threads.find((x) => x.id === conversation); if (th) th.left = true; }
  private seen(th: PlThread): void { th.opened = true; for (const m of th.msgs) if (!m.out && m.state === "accepted") { m.state = "confirmed"; this.p.emit("MessageStateChanged", { message_id: m.id, state: "confirmed" }, "server"); } }
  /** Rings when a chat waits: at once, then every PL_RING_S seconds until it is opened. Never on a protected screen, and never the only sign. */
  ring(snd: SoundSet, m: CcMoment): { tone: string | null; vibrate: string | null } | null {
    if (!this.waiting.length || m.screen || this.p.now() - this.rang < PL_RING_S * 1000) return null; this.rang = this.p.now();
    if (!m.ring) return { tone: null, vibrate: null };
    return playChat(this.p.reg, snd, "counter_new_chat", { sounds: m.tones, vibration: m.vibration }, m.volume);
  }
  input(k: string, v: string): boolean { if (k !== "chat") return false; this.draft = [...v].slice(0, PL_MAX).join(""); return true; }
  send(t: ChatLook["t"], text = this.draft, masked = false): boolean {
    const th = this.threads.find((x) => x.id === this.open); if (!th || th.left) return false; const r = prepareSend(this.p.reg, t, text); if (!r.text) return false;
    if (r.found.length && !masked) { this.warn = r.found; return false; }
    const at = this.p.now(), m: ChatMsg = { id: this.p.id(), author: "business", out: true, text: r.text, at, state: this.p.online() ? "sent" : "queued", times: { written: at } }; th.msgs.push(m); this.draft = ""; this.warn = [];
    this.p.emit("MessagePosted", { message_id: m.id, conversation_id: th.id, author: "business", body: "text", masked: r.found.length > 0, content_sha256: chatDigest(r.text) }, "device"); return true;
  }
  tick(): boolean { if (!this.p.online()) return false; let n = 0; for (const th of this.threads) for (const m of th.msgs) if (m.out && m.state === "queued") { m.state = "sent"; n++; } return n > 0; }
  act(a: string, t: ChatLook["t"]): boolean {
    if (!a.startsWith("cc:")) return false; const [, what = "", ...rest] = a.split(":"), id = rest.join(":");
    if (what === "open") { const th = this.threads.find((x) => x.id === id); if (th) { this.open = id; this.draft = ""; this.warn = []; this.seen(th); } }
    else if (what === "all") { this.open = ""; this.draft = ""; this.warn = []; } else if (what === "send") this.send(t); else if (what === "sendmasked") this.send(t, this.draft, true); else if (what === "edit") this.warn = [];
    else if (what === "print") { const x = this.one(id); if (x) { x.printed = true; this.p.print?.(x.id); } } else if (what === "view") { const x = this.one(id); if (x) this.p.view?.(x.id); }
    else if (what === "say" && /^[123]$/.test(id)) this.send(t, t(`pl_r${id}`));
    return true;
  }
  /** The one line every other screen of the counter shows while a chat waits. */
  lineHtml(L: Pick<ChatLook, "t" | "icon">, act: string | null): string {
    const n = this.waiting.length; if (!n) return ""; const in_ = `${L.icon("product-chat")}<span>${plE(L.t("pl_new"))}</span><b>${n}</b>`;
    return act ? `<button type="button" class="pl-line" role="status" data-act="${act}">${in_}</button>` : `<p class="pl-line" role="status">${in_}</p>`;
  }
  html(L: ChatLook & { ring: { on: boolean; may: boolean } }): string {
    const { t } = L, th = this.threads.find((x) => x.id === this.open);
    const files = th?.files.length ? `<ul class="pl-files" data-order="fixed" data-why="time_size">${th.files.map((x) => `<li><span>${L.icon("ui-doc")}<bdi dir="ltr">${plE(x.type.toUpperCase())} · ${x.kb} KB</bdi></span>${x.check === "safe" ? `<span class="pl-say">${plBtn(`cc:view:${x.id}`, t("pl_f_open"))}${plBtn(`cc:print:${x.id}`, t("pl_f_print"))}${x.printed ? `<span role="status">${plE(t("pl_f_printed"))}</span>` : ""}</span>` : `<span role="status">${plE(t(x.check === "held" ? "pl_f_held" : "pl_f_wait"))}</span>`}</li>`).join("")}</ul>` : "";
    if (th) return `<div class="pl cc"><div class="pl-top">${plBtn("cc:all", t("back"))}<h2>${plE(th.from)}</h2></div>${threadHtml(this.p.reg, L, { id: th.id, kind: "customer_business", title: th.from, side: "internal", act: "cc", local: true, teamView: true, reader: "customer", online: this.p.online(),
      queued: th.msgs.filter((m) => m.out && m.state === "queued").length, msgs: th.msgs.map((m) => (m.out ? { ...m, noteHtml: L.chip(m.state) } : m)), draft: this.draft, draftHint: t("ch_hint_message"), warning: this.warn,
      beforeCompose: files + (th.left ? `<p class="pl-left" role="status">${plE(t("pl_left"))}</p>` : `<div class="pl-say" data-order="fixed" data-why="most_used">${[1, 2, 3].map((n) => plBtn(`cc:say:${n}`, t(`pl_r${n}`))).join("")}</div>`) })}</div>`;
    return `<div class="pl cc"><h2>${plE(t("pl_list"))}</h2>${this.threads.length ? `<ul class="pl-rows" data-order="fixed" data-why="time_size">${this.threads.map((x) => { const last = x.msgs[x.msgs.length - 1]; return inboxRowHtml(this.p.reg, L, { id: x.id, name: x.from, last: x.left ? t("pl_left") : last?.text ?? (x.files.length ? t("pl_f_got", { n: x.files.length }) : ""), at: x.at, unread: x.opened ? 0 : x.msgs.filter((m) => !m.out).length + x.files.length }, { online: this.p.online(), act: "cc:open" }); }).join("")}</ul>` : `<p class="sub">${plE(t("pl_none"))}</p>`}
      ${L.ring.may ? `<label class="pl-ring"><input type="checkbox" data-plring ${L.ring.on ? "checked" : ""}><span>${plE(t("pl_ring"))}</span></label>` : ""}</div>`;
  }
}
