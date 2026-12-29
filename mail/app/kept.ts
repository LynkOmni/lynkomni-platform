/** Mail on this device, for the time without internet. It stands between the screens and the server: what was read is locked with a key that can't leave this browser and kept for the days the
 * person chose; what is done meanwhile waits in its order and goes out when the connection is back. Keeping mail is off until the person switches it on; what somebody writes waits here always, so nothing written is lost. Empty again after signing out or when the device is lost. */
import { under } from "./base.js";
import type { Answer, Ask } from "./door.js";
import { plainOf } from "./net.js";
/** Where things lie on the device. A test gives one that lives in memory. */
export interface Drawer { get(k: string): Promise<unknown>; put(k: string, v: unknown): Promise<void>; del(k: string): Promise<void>; keys(from: string): Promise<string[]>; clear(): Promise<void> }
type Put = (path: string, b: Blob) => Promise<Answer>;
type Args = Record<string, unknown>;
interface Mail { id: string; thread: number; at: number; place: string; mine: boolean; read: boolean; star: boolean; from: { name: string; address: string }; subject: string; preview: string; html?: string; labels: number[]; info: { to: { name: string; address: string }[]; cc: { name: string; address: string }[]; files: { name: string; path: string; size: number; inline: boolean }[] } }
interface Row { thread: number; at: number; count: number; unread: number; star: boolean; pin: boolean; muted: boolean; labels: number[]; lies?: string }
interface Talk { row: Row; mails: Mail[] }
/** One thing that waits for the connection. */
export interface Wait { n: number; name: string; args: Args; at: number; stuck?: string }
interface Set_ { days: number; files: boolean; login: string; seen: number; last: number }
export interface KeptState { days: number; files: boolean; emails: number; bytes: number; last: number; busy: boolean }

const DAY = 86_400_000, MOST_AWAY = 30 * DAY, FILES_ROOM = 500 * 1024 * 1024, NONE: Set_ = { days: 0, files: false, login: "", seen: 0, last: 0 };
/** Answers worth keeping as they are. */
const READS = /^(me|labels|mail\.(counts|list|thread|open)|letters?|templates|signatures(\.look)?|sort|searches|steps|settings|contacts|cal(\.range)?|todo|todo\.list|jots)$/;
/** What can wait. Everything else says plainly that it needs the internet. */
const WAITS = new Set(["mail.act", "mail.undo", "mail.react", "mail.unreact", "mail.seen", "remind", "letter.save", "letter.send", "letter.drop", "letter.call_back"]);
const GOES = ["archive", "trash", "spam", "inbox", "mute", "delete", "snooze", "not_spam"];
const hex = (n: number): string => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");

/** Of what was chosen on another device, only what this version knows, in the same kind of value. */
export const onlyKnown = <L extends object>(kept: Record<string, unknown>, all: L): Partial<L> => Object.fromEntries(Object.entries(kept).filter(([k, v]) => Object.prototype.hasOwnProperty.call(all, k) && typeof v === typeof all[k as keyof L])) as Partial<L>;
export function browserDrawer(name = `mail${under("")}`): Drawer {
  let db: Promise<IDBDatabase> | null = null; const open = (): Promise<IDBDatabase> => db ??= new Promise((ok, no) => { const r = indexedDB.open(name, 1); r.onupgradeneeded = () => { r.result.createObjectStore("kept"); }; r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); ok(r.result); }; r.onerror = () => { db = null; no(r.error); }; });
  const run = async <T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction("kept", mode), r = f(t.objectStore("kept")); t.oncomplete = () => ok(r.result); t.onabort = t.onerror = () => no(t.error); }); };
  return { get: (k) => run("readonly", (s) => s.get(k)), put: async (k, v) => { await run("readwrite", (s) => s.put(v, k)); }, del: async (k) => { await run("readwrite", (s) => s.delete(k)); }, keys: async (from) => (await run("readonly", (s) => s.getAllKeys(IDBKeyRange.bound(from, `${from}\uffff`)))).map(String), clear: async () => { await run("readwrite", (s) => s.clear()); } };
}

export class Kept {
  private set: Set_ = NONE; private key: CryptoKey | null = null; private line: Wait[] = []; private vers: Record<string, { told: number; real: number; id?: string }> = {}; private sent = new Map<string, string>(); private near = new Map<string, Mail[]>(); private busy = false; private flushing: Promise<void> | null = null; private size = { emails: 0, bytes: 0 };
  private constructor(private d: Drawer, private net: Ask, private up: Put, private x: { now: () => number; off: () => boolean; tell: (a: Answer) => void; changed: () => void; get?: (href: string) => Promise<{ bytes: Uint8Array; type: string } | null>; patience?: number }) {}
  static async open(d: Drawer, net: Ask, up: Put, x: Kept["x"]): Promise<Kept> { const k = new Kept(d, net, up, x); try { k.set = { ...NONE, ...(await d.get("set") as Set_ | undefined) }; if (k.set.login) { k.key = await d.get("key") as CryptoKey; if (!k.key) await k.wipe(); else { k.line = (await k.read<Wait[]>("line")) ?? []; k.vers = (await k.read<Kept["vers"]>("vers")) ?? {}; k.size = (await k.read<Kept["size"]>("size")) ?? k.size; } } } catch { k.set = NONE; } return k; }

  state(): KeptState { return { days: this.set.days, files: this.set.files, ...this.size, last: this.set.last, busy: this.busy }; }
  /** What waits to go out, the newest last. */
  waiting(): { letters: { id: string; box: string; subject: string; to: string[] }[]; more: number } { const s = this.line.filter((w) => w.name === "letter.send"); return { letters: s.map((w) => { const l = this.letterOf(String(w.args["id"])); return { id: String(w.args["id"]), box: String(w.args["box"]), subject: String(l?.["subject"] ?? ""), to: (l?.["to"] as { address: string }[] | undefined ?? []).map((p) => p.address) }; }), more: this.line.length - s.length }; }
  private texts = new Map<string, Args>(); private letterOf(id: string): Args | undefined { return this.line.filter((w) => w.name === "letter.save" && w.args["id"] === id).at(-1)?.args["letter"] as Args | undefined ?? this.texts.get(id); }
  private async save(): Promise<void> { await this.d.put("set", this.set); }

  // ---- locked on the device
  private async write(k: string, v: unknown): Promise<number> { const iv = crypto.getRandomValues(new Uint8Array(12)), b = new TextEncoder().encode(JSON.stringify(v)), data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, this.key!, b); await this.d.put(k, { iv, data }); return data.byteLength; }
  private async read<T>(k: string): Promise<T | undefined> { if (!this.key) return undefined; const x = await this.d.get(k) as { iv: Uint8Array<ArrayBuffer>; data: ArrayBuffer } | undefined; if (!x) return undefined; try { return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: x.iv }, this.key!, x.data))) as T; } catch { return undefined; } }

  /** For how many days, and whether attachments too. 0 empties the device. False when something still waits to go out. */
  async choose(days: number, files = this.set.files): Promise<boolean> {
    if (!days) { await this.flush(); if (this.line.length) return false; await this.wipe(); return true; }
    await this.ready(); const less = days < this.set.days, me = await this.net("me"); this.set = { ...this.set, days, files, seen: this.x.now(), ...(me?.v ? { login: (me.v as { login: string }).login } : {}) }; await this.save(); if (me?.v) await this.write("a:me:{}", me.v); if (less || !files) await this.prune(); this.x.changed(); return true;
  }
  private async ready(): Promise<void> { if (this.key) return; this.key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]); await this.d.clear(); await this.d.put("key", this.key); this.set = { ...this.set, login: this.login, seen: this.x.now() }; await this.save(); } private login = "";
  /** Nothing of it is left on this device. */
  async wipe(): Promise<void> { this.set = NONE; this.key = null; this.line = []; this.vers = {}; this.near.clear(); this.texts.clear(); this.size = { emails: 0, bytes: 0 }; try { await this.d.clear(); } catch { /* a browser that keeps nothing has nothing to empty */ } this.x.changed(); }

  // ---- asking
  ask: Ask = async (name, args = {}) => {
    const box = String(args["box"] ?? ""), on = this.set.days > 0; if (!on && !/^(me|me\.out|letters?|letter\.(save|send|drop|call_back))$/.test(name)) return this.net(name, args);
    if (WAITS.has(name)) { if (this.line.length && !this.x.off()) await this.flush(); if (this.line.some((w) => !w.stuck) || this.x.off()) return this.later(name, args); const a = await this.net(name, this.right(name, args)); if (a.error !== "offline") { this.told(name, args, a); return a; } return this.later(name, args); }
    if (name === "me.out") { await this.flush(); if (this.line.length) return { error: "kept_waiting", detail: String(this.line.length) }; const a = await this.net(name, args); if (!a.error) await this.wipe(); return a; }
    const keeps = on && READS.test(name) && !args["next"], a = this.x.off() ? { error: "offline" } as Answer : keeps || name === "mail.search" || name === "mail.search.all" ? await this.soon(name, args) : await this.net(name, args);
    if (a.error === "signed_out" && a.detail === "empty") { await this.wipe(); return a; } if (a.error === "offline") return await this.kept(name, args) ?? a; if (a.error) return a;
    if (name === "me") { const v = a.v as { login: string }; this.login = v.login; if (this.set.login && this.set.login !== v.login) { await this.wipe(); return a; } if (!on) return a; this.set = { ...this.set, login: v.login, seen: this.x.now() }; await this.save(); await this.write("a:me:{}", v); }
    try { if (name === "mail.thread") this.near.set(`${box}:${args["thread"]}`, structuredClone(a.v) as Mail[]); else if (name === "mail.open") await this.seen(box, a.v as Mail); else if (keeps && name !== "me") await this.write(`a:${name}:${JSON.stringify(args)}`, a.v); } catch { /* no room left: what is kept stays, the answer is shown */ } return name === "mail.list" ? { v: this.over(box, String(args["place"]), a.v as { rows: Row[] }) } : a;
  };
  /** On a connection that hangs, what is kept shows after some seconds. */
  private async soon(name: string, args: Args): Promise<Answer> { let t: unknown; const slow = new Promise<null>((r) => { t = setTimeout(() => r(null), this.x.patience ?? 8000); }), asked = this.net(name, args), first = await Promise.race([asked, slow]); clearTimeout(t as number); if (first) return first; return await this.kept(name, args) ?? asked; }
  private async seen(box: string, m: Mail): Promise<void> { const k = `${box}:${m.thread}`, l = this.near.get(k); if (!l) return; const i = l.findIndex((x) => x.id === m.id); if (i < 0) return; l[i] = { ...l[i], ...m }; if (l.some((x) => x.html === undefined)) return; const old = await this.read<Talk>(`t:${k}`); if (old) await this.write(`t:${k}`, { row: { ...old.row, unread: 0 }, mails: l }); }

  /** The answer from this device, or nothing when it doesn't know. */
  private async kept(name: string, args: Args): Promise<Answer | null> {
    if (this.set.days && this.x.now() - this.set.seen > MOST_AWAY) { const q = this.line; for (const k of [...await this.d.keys("t:"), ...await this.d.keys("a:"), ...await this.d.keys("f:")]) await this.d.del(k); this.line = q; return { error: "kept_too_long" }; }
    const box = String(args["box"] ?? ""), got = async (n = name, x = args): Promise<unknown> => this.read(`a:${n}:${JSON.stringify(x)}`);
    switch (name) {
      case "mail.list": { if (args["next"]) return { v: { rows: [], next: "" } }; const v = await got() as { rows: Row[]; next: string } | undefined; return { v: this.over(box, String(args["place"]), v ? { ...v, next: "" } : { rows: await this.derived(box, String(args["place"])), next: "" }) }; }
      case "mail.thread": { const t = await this.read<Talk>(`t:${box}:${args["thread"]}`); if (!t) return { error: "kept_not" }; this.near.set(`${box}:${args["thread"]}`, t.mails); return { v: t.mails }; }
      case "mail.open": { for (const l of this.near.values()) { const m = l.find((x) => x.id === args["id"]); if (m?.html !== undefined) return { v: m }; } return { error: "kept_not" }; }
      case "mail.search": return { v: { rows: await this.find([box], String(args["words"] ?? "")), next: "", wrong: [] } };
      case "mail.search.all": { const me = await got("me", {}) as { boxes: { id: string }[] } | undefined; return { v: { rows: await this.find((me?.boxes ?? []).map((b) => b.id), String(args["words"] ?? "")), next: "" } }; }
      case "letters": return { v: this.drafts(box, String(args["state"]), (await got() ?? []) as LetterRow[]) };
      case "letter": { const w = this.line.filter((y) => y.name === "letter.save" && y.args["id"] === args["id"]).at(-1); if (w) return { v: this.asRow(w) }; const v = await got(); return v === undefined ? null : { v }; }
      default: { if (!READS.test(name)) return null; const v = await got(); return v === undefined ? null : { v }; }
    }
  }
  /** A list made from the conversations themselves, for a place that was never opened with internet. */
  private async derived(box: string, place: string): Promise<Row[]> { const out: Row[] = []; for (const k of await this.d.keys(`t:${box}:`)) { const t = await this.read<Talk>(k); if (!t) continue; const p = (x: string): boolean => t.mails.some((m) => m.place === x); if (place === "all" || (place === "sent" ? t.mails.some((m) => m.mine) : place === "starred" ? t.row.star : place.startsWith("l:") ? t.row.labels.includes(Number(place.slice(2))) : place === "inbox" || place === "snoozed" ? p(place) : false)) out.push(t.row); } return out.sort((a, b) => b.at - a.at); }
  /** What was done meanwhile shows in every list, although the server doesn't know it yet. */
  private over<T extends { rows: Row[] }>(box: string, place: string, v: T): T {
    let rows = v.rows; for (const w of this.line) if (w.name === "mail.act" && w.args["box"] === box) { const l = w.args["threads"] as number[], what = String(w.args["action"]), hit = (r: Row): boolean => l.includes(r.thread); if (GOES.includes(what) && place !== what && !(place === "all" && !["trash", "spam", "delete"].includes(what)) && !(place === "inbox" && (what === "inbox" || what === "not_spam")) && !["starred", "sent"].includes(place) || GOES.includes(what) && ["trash", "spam", "delete"].includes(what) && place !== what) rows = rows.filter((r) => !hit(r)); else rows = rows.map((r) => !hit(r) ? r : what === "read" ? { ...r, unread: 0 } : what === "unread" ? { ...r, unread: Math.max(1, r.unread) } : what === "star" || what === "unstar" ? { ...r, star: what === "star" } : what === "pin" || what === "unpin" ? { ...r, pin: what === "pin" } : what === "label" ? { ...r, labels: [...new Set([...r.labels, Number(w.args["label"])])] } : what === "unlabel" ? { ...r, labels: r.labels.filter((x) => x !== w.args["label"]) } : r); } return { ...v, rows };
  }
  private asRow(w: Wait): LetterRow { return { id: String(w.args["id"]), state: "draft", version: Number(w.args["version"] ?? 0), made: w.at, changed: w.at, due: null, later: false, letter: w.args["letter"] as Args }; }
  private drafts(box: string, state: string, l: LetterRow[]): LetterRow[] { if (state !== "draft") return l; const out = new Map(l.map((x) => [x.id, x])); for (const w of this.line) if (w.args["box"] === box) { const id = String(w.args["id"]); if (w.name === "letter.save") out.set(id, this.asRow(w)); if (w.name === "letter.send" || w.name === "letter.drop") out.delete(id); } return [...out.values()].sort((a, b) => b.changed - a.changed); }
  /** Looks through what is kept: every word must be somewhere in the email; from:, to: and subject: look only there. */
  private async find(boxes: string[], q: string): Promise<(Mail & { box: string })[]> {
    const parts = q.toLowerCase().match(/(?:\w+:)?"[^"]+"|\S+/g) ?? [], out: (Mail & { box: string })[] = []; for (const box of boxes) for (const k of await this.d.keys(`t:${box}:`)) { const t = await this.read<Talk>(k); if (!t) continue;
      const hit = t.mails.filter((m) => { const who = (l: { name: string; address: string }[]): string => l.map((p) => `${p.name} ${p.address}`).join(" ").toLowerCase(), from = who([m.from]), to = who([...m.info.to, ...m.info.cc]), all = `${from} ${to} ${m.subject} ${m.info.files.map((f) => f.name).join(" ")} ${plainOf(m.html ?? m.preview)}`.toLowerCase(); return parts.every((p) => { const [, w = "", x = p] = /^(from|to|subject|has|is|in|newer|newer_than|older_than|before|after|larger|smaller|label):(.*)$/.exec(p) ?? [], v = x.replace(/"/g, ""); return w === "from" ? from.includes(v) : w === "to" ? to.includes(v) : w === "subject" ? m.subject.toLowerCase().includes(v) : w === "has" ? m.info.files.some((f) => !f.inline) : w === "is" ? v === "unread" ? !m.read : v !== "starred" || m.star : w ? true : all.includes(v); }); }).at(-1); if (hit) out.push({ ...hit, box }); }
    return out.sort((a, b) => b.at - a.at).slice(0, 100);
  }

  // ---- waiting for the connection
  /** Several windows of the same browser take turns. */
  private async turn(f: () => Promise<void> | void): Promise<void> { const go = async (): Promise<void> => { this.line = (await this.read<Wait[]>("line")) ?? this.line; await f(); await this.write("line", this.line); await this.write("vers", this.vers); }, l = (globalThis as { navigator?: { locks?: LockManager } }).navigator?.locks; if (l) await l.request("mail-line", go); else await (this.last = this.last.then(go, go)); } private last: Promise<void> = Promise.resolve();
  /** A browser that can keep nothing, as in a private window, says that there is no internet. */
  private async later(name: string, args: Args): Promise<Answer> { try { return await this.waits(name, args); } catch { return { error: "offline" }; } }
  private async waits(name: string, args: Args): Promise<Answer> {
    if (name === "letter.call_back") { let had = false; await this.turn(() => { const i = this.line.findIndex((w) => w.name === "letter.send" && w.args["id"] === args["id"]); had = i >= 0; if (had) this.line.splice(i, 1); }); this.x.changed(); return had ? { v: true } : { error: "offline" }; }
    if (name === "mail.undo" && String(args["undo"]).startsWith("kept-") && !this.sent.has(String(args["undo"]))) { await this.turn(() => { this.line = this.line.filter((w) => `kept-${w.n}` !== args["undo"]); }); this.x.changed(); return { v: 1 }; }
    await this.ready(); let v: unknown = { undo: "" }; await this.turn(() => {
      const n = (this.line.at(-1)?.n ?? 0) + 1, a = structuredClone(args); v = { undo: `kept-${n}` }; if (name === "letter.save") { if (!a["id"]) a["id"] = hex(12); const id = a["id"], i = this.line.findIndex((w) => w.name === "letter.save" && w.args["id"] === id); v = { id, version: Number(a["version"] ?? 0), split: false }; this.texts.set(String(id), a["letter"] as Args); if (i >= 0) { this.line[i] = { ...this.line[i]!, args: { ...a, version: this.line[i]!.args["version"], ...(this.line[i]!.args["copy"] ? { copy: this.line[i]!.args["copy"] } : {}) }, at: this.x.now() }; delete this.line[i]!.stuck; return; } }
      if (name === "letter.drop") { const id = a["id"], mine = this.line.some((w) => w.name === "letter.save" && w.args["id"] === id && !w.args["version"]); this.line = this.line.filter((w) => w.args["id"] !== id || !w.name.startsWith("letter.")); v = null; if (mine) return; } if (name === "letter.send") { if (this.line.some((w) => w.name === name && w.args["id"] === a["id"])) { v = { id: a["id"], due: 0 }; return; } v = { id: a["id"], due: Number(a["at"] ?? 0) }; }
      this.line.push({ n, name, args: a, at: this.x.now() });
    }); this.x.changed(); return { v };
  }
  /** A letter that was saved without internet has a version the screens don't know. */
  private right(name: string, args: Args): Args { if (name === "mail.undo") return { ...args, undo: this.sent.get(String(args["undo"])) ?? args["undo"] }; const v = name.startsWith("letter.") ? this.vers[String(args["id"])] : undefined; if (!v) return args; const id = v.id ?? args["id"]; return name !== "letter.save" ? { ...args, id } : v.told === args["version"] ? { ...args, id, version: v.real } : args; }
  private told(name: string, args: Args, a: Answer): void { if (name === "letter.save" && a.v) { delete this.vers[String(args["id"])]; this.texts.set((a.v as { id: string }).id, args["letter"] as Args); } }
  /** Sends what waited, in its order. A connection that breaks stops it, and the rest stays. */
  flush(): Promise<void> { return this.flushing ??= this.out().finally(() => { this.flushing = null; }); }
  private async out(): Promise<void> {
    if (!this.key || this.x.off() || !this.line.some((w) => !w.stuck)) return; let went = 0;
    for (;;) {
      const w = this.line.find((y) => !y.stuck); if (!w) break; const a = await this.one(w); if (a.error === "offline" || a.error === "signed_out" || a.error === "please_wait" || a.error === "slow_down" || a.error === "second_step_first") { if (a.error === "signed_out" && a.detail === "empty") await this.wipe(); break; } went++;
      const saved = w.name === "letter.save"; await this.turn(() => { const i = this.line.findIndex((y) => y.n === w.n); if (i < 0) return; if (a.error && saved) { this.line[i]!.stuck = a.error; this.line = this.line.filter((y) => y.name !== "letter.send" || y.args["id"] !== w.args["id"]); return; } if (saved && this.line[i]!.at !== w.at) { this.line[i]!.args["version"] = (a.v as { version: number }).version; delete this.line[i]!.args["copy"]; return; } this.line.splice(i, 1); });
      if (a.error) this.x.tell({ ...a, ...(w.name === "letter.send" ? { detail: `${a.detail ?? ""}` } : {}) }); else if (saved) { const v = a.v as { id: string; version: number; split: boolean; sent?: boolean }, was = String(w.args["id"]); await this.turn(() => { this.vers[was] = { told: Number(w.args["version"] ?? 0), real: v.version, ...(v.split ? { id: v.id } : {}) }; if (!v.split) return; if (v.sent) this.line = this.line.filter((y) => y.name !== "letter.send" || y.args["id"] !== was); for (const y of this.line) if (y.args["id"] === was) y.args["id"] = v.id; }); if (v.split) this.x.tell({ error: v.sent ? "letter_went" : "letter_split" }); } else if (w.name === "mail.act") this.sent.set(`kept-${w.n}`, (a.v as { undo: string }).undo);
    } if (!this.set.days && !this.line.length && this.key) { const v = this.vers; await this.wipe(); this.vers = v; } else if (went) this.x.changed();
  }
  private async one(w: Wait): Promise<Answer> {
    if (w.name === "letter.send") { const at = Number(w.args["at"] ?? 0), { at: _at, ...rest } = w.args, a = await this.net(w.name, { ...rest, undo: 0, ...(at > this.x.now() + 60_000 ? { at } : {}) }); return a.error === "letter_unknown" ? { v: null } : a; }          // the answer was lost on the way, the email was not
    if (w.name !== "letter.save") return this.net(w.name, this.right(w.name, w.args));
    const l = structuredClone(w.args["letter"]) as { files?: { key: string }[] }; for (const f of l.files ?? []) if (f.key.startsWith("kept-")) { const had = await this.d.get(`k:${f.key}`) as string | undefined; if (had) { f.key = had; continue; } const b = await this.file(`u:${f.key}`); if (!b) return { error: "kept_file_gone" }; const a = await this.up(`upload?box=${encodeURIComponent(String(w.args["box"]))}`, new Blob([b.bytes as Uint8Array<ArrayBuffer>], { type: b.type })); if (a.error) return a; await this.d.put(`k:${f.key}`, (a.v as { key: string }).key); await this.d.del(`u:${f.key}`); f.key = (a.v as { key: string }).key; }
    let version = Number(this.right(w.name, w.args)["version"] ?? 0); if (!version) { const a = await this.net("letter", { box: w.args["box"], id: w.args["id"] }); if (a.error === "offline") return a; version = (a.v as LetterRow | null)?.version ?? 0; } return this.net(w.name, { ...w.args, version, letter: l });
  }
  /** A file for an email that is written without internet waits here with it. */
  put: Put = async (path, b) => { const a = this.x.off() ? { error: "offline" } as Answer : await this.up(path, b); if (a.error !== "offline" || !path.startsWith("upload?")) return a; const key = `kept-${hex(12)}`; try { await this.ready(); await this.shut(`u:${key}`, new Uint8Array(await b.arrayBuffer()), b.type); } catch { return a; } return { v: { key } }; };
  private async shut(k: string, bytes: Uint8Array, type: string): Promise<void> { const iv = crypto.getRandomValues(new Uint8Array(12)); await this.d.put(k, { iv, type, size: bytes.length, data: await crypto.subtle.encrypt({ name: "AES-GCM", iv }, this.key!, bytes as Uint8Array<ArrayBuffer>) }); }
  async file(k: string): Promise<{ bytes: Uint8Array; type: string } | null> { const x = await this.d.get(k) as { iv: Uint8Array<ArrayBuffer>; type: string; data: ArrayBuffer } | undefined; if (!x || !this.key) return null; try { return { bytes: new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: x.iv }, this.key, x.data)), type: x.type }; } catch { return null; } }

  // ---- fetched ahead
  /** Brings the device up to date, quietly and one step after the other. Only what changed is fetched. `wifi` says whether attachments may come too. */
  async ahead(boxes: string[], places: (box: string) => string[], wifi: boolean): Promise<void> {
    if (!this.set.days || this.busy || this.x.off()) return; this.busy = true; const since = this.x.now() - this.set.days * DAY; try {
      await this.flush(); let whole = true; for (const box of boxes) {
        for (const p of places(box)) if ((await this.ask("mail.list", { box, place: p, next: "", limit: 100 })).error) return; const want = new Map<number, Row>(); let next = "";
        for (let page = 0; page < 20; page++) { const a = await this.net("mail.list", { box, place: "all", next, limit: 100 }); if (a.error) { whole = false; break; } const v = a.v as { rows: Row[]; next: string }; for (const r of v.rows) if (r.at >= since || r.pin) { const old = await this.read<Talk>(`t:${box}:${r.thread}`); if (!old || JSON.stringify(old.row) !== JSON.stringify(r)) want.set(r.thread, r); } next = v.next; if (!next || (v.rows.at(-1)?.at ?? 0) < since) break; }
        while (want.size) { const ids = [...want.keys()].slice(0, 20), a = await this.net("mail.keep", { box, threads: ids }); if (a.error || !this.key) { whole = false; break; } const l = a.v as { thread: number; mails: Mail[] }[]; if (!l.length) break; for (const t of l) { if (t.mails.length) await this.write(`t:${box}:${t.thread}`, { row: want.get(t.thread)!, mails: t.mails } satisfies Talk); want.delete(t.thread); } }
        if (this.set.files && wifi && this.x.get) await this.fetchFiles(box, since);
      } if (this.key) { await this.prune(); if (whole) { this.set.last = this.x.now(); await this.save(); } } } catch { /* a full device keeps what it has */ } finally { this.busy = false; this.x.changed(); }
  }
  private async fetchFiles(box: string, since: number): Promise<void> { let room = FILES_ROOM; for (const k of await this.d.keys("f:")) room -= (await this.d.get(k) as { size: number }).size; for (const k of (await this.d.keys(`t:${box}:`))) { const t = await this.read<Talk>(k); for (const m of t?.mails ?? []) if (m.at >= since) for (const f of m.info.files) { const at = `f:${box}:${m.id}:${f.path}`; if (f.size > room || f.size > 25 * 1024 * 1024 || await this.d.get(at)) continue; const b = await this.x.get!(`${under("/api/file")}?box=${encodeURIComponent(box)}&id=${encodeURIComponent(m.id)}&path=${encodeURIComponent(f.path)}`); if (!b) return; await this.shut(at, b.bytes, b.type); room -= b.bytes.length; } } }
  /** What is older than the person wants goes, and the count of what stays is made anew. */
  private async prune(): Promise<void> { const since = this.x.now() - this.set.days * DAY, ids = new Set<string>(); let emails = 0, bytes = 0; for (const k of await this.d.keys("t:")) { const t = await this.read<Talk>(k); if (!t || (t.row.at < since && !t.row.pin)) { await this.d.del(k); continue; } emails += t.mails.length; bytes += (await this.d.get(k) as { data: ArrayBuffer }).data.byteLength; for (const m of t.mails) ids.add(m.id); } for (const k of await this.d.keys("f:")) { if (!this.set.files || !ids.has(k.split(":")[2] ?? "")) await this.d.del(k); else bytes += (await this.d.get(k) as { size: number }).size; } this.size = { emails, bytes }; await this.write("size", this.size); }
}
interface LetterRow { id: string; state: string; version: number; made: number; changed: number; due: number | null; later: boolean; letter: Args }
