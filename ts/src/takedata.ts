/** Take your data with you, choices that follow you and saved addresses (LynkID, build section 7; catalog/my-data.v1.json download and
 *  follow, account.lynkomni.com/privacy). The rules are core/my_data.py, identity/take_data.py and identity/follow.py: the cloud makes the
 *  file when the person fetches it, after a fresh check, and keeps none; only the person's own storage says that a copy arrived. Words: the
 *  account site's own (prefix pd_); acts are `${prefix}...`. */
import { mask } from "./chat.js";
import { CHAT } from "./chat.generated.js";
import { noticeHtml } from "./errorbox.js";
import { MY_DATA } from "./mydata.generated.js";
import { zip } from "./outputs.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
interface TdChoice { id: string; is: string; of?: readonly string[]; storage: string | null }
export interface TdAddress { id: string; label: string; text: string }
const TD_FOLLOW = MY_DATA.follow, TD_CHOICES = TD_FOLLOW.choices as readonly TdChoice[];
export const TD_PARTS = MY_DATA.download.parts as readonly string[];
export const TD_LABELS = TD_FOLLOW.addresses.labels as readonly string[];
const tdSorted = (v: unknown): string => JSON.stringify(v, (_k, x: unknown) => x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x);

export function tdChoiceProblem(key: string, value: unknown, languages: readonly string[]): string | null {
  const c = TD_CHOICES.find((x) => x.id === key); if (!c) return "choice";
  if (c.is === "language") return typeof value === "string" && languages.includes(value) ? null : "value";
  if (c.is === "one_of") return typeof value === "string" && !!c.of?.includes(value) ? null : "value";
  if (!value || typeof value !== "object" || Array.isArray(value)) return "value";
  const text = tdSorted(value); return new TextEncoder().encode(text).length > TD_FOLLOW.most_bytes ? "size" : mask(CHAT, text).found.length ? "secret" : null;
}
/** The later change counts, and on a tie the same one on every device. */
export const tdNewer = (old: { at: number; device: string } | null, at: number, device: string): boolean => !old || at > old.at || (at === old.at && device > old.device);
export function tdAddressProblem(label: string, text: string, held: number): string | null {
  const a = TD_FOLLOW.addresses; if (!TD_LABELS.includes(label)) return "label"; if (!text.trim()) return "empty"; if (text.length > a.most_letters) return "long";
  return held >= a.most ? "full" : mask(CHAT, text).found.length ? "secret" : null;
}
export const tdPartsProblem = (parts: readonly string[]): string | null => (!parts.length || parts.some((p) => !TD_PARTS.includes(p)) || new Set(parts).size !== parts.length ? "parts" : null);

const tdEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const tdHex = async (b: Uint8Array): Promise<string> => [...new Uint8Array(await crypto.subtle.digest("SHA-256", b as BufferSource))].map((x) => x.toString(16).padStart(2, "0")).join("");
function tdShow(v: unknown): string {
  if (Array.isArray(v)) return v.length ? `<ul>${v.map((x) => `<li>${tdShow(x)}</li>`).join("")}</ul>` : "0";
  return v && typeof v === "object" ? `<dl>${Object.entries(v).map(([k, x]) => `<dt>${tdEsc(k)}</dt><dd>${tdShow(x)}</dd>`).join("")}</dl>` : tdEsc(v);
}
/** The file itself, built the same way as identity/take_data.py build: a page to read, one data file for each part and the list with fingerprints. */
export async function tdFile(rows: Record<string, unknown>, parts: readonly string[], name: (part: string) => string, lang: string, dir: string, madeAt: string): Promise<Uint8Array> {
  const mine = TD_PARTS.filter((p) => parts.includes(p)), files: [string, string][] = mine.map((p) => [`data/${p}.json`, JSON.stringify({ part: p, made_at: madeAt, data: rows[p] ?? [] }, null, 1)]);
  files.push(["read-me.html", `<!doctype html><html lang="${tdEsc(lang)}" dir="${tdEsc(dir)}"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>LynkOmni</title><style>body{font:16px/1.5 sans-serif;margin:2rem auto;max-width:50rem;padding:0 1rem;overflow-wrap:anywhere}dt{font-weight:700}dd{margin:0 0 .5rem}</style><h1>LynkOmni</h1>${mine.map((p) => `<h2>${tdEsc(name(p))}</h2>${tdShow(rows[p] ?? [])}`).join("")}</html>`]);
  const enc = new TextEncoder(), list = await Promise.all(files.map(async ([n, x]) => { const b = enc.encode(x); return { name: n, bytes: b.length, sha256: await tdHex(b) }; }));
  return zip([...files, ["list.json", JSON.stringify({ kind: "lynkomni.my-data", version: 1, made_at: madeAt, files: list }, null, 1)]]);
}
/** The settings inside an earlier file, or null when it is not one or was changed. The cloud checks it again. */
export async function tdSettings(bytes: Uint8Array): Promise<Record<string, unknown> | null> {
  try {
    if (bytes.length > MY_DATA.download.most_bytes) return null;
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), got: Record<string, Uint8Array> = {}; let end = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { end = i; break; }
    if (end < 0) return null; let p = dv.getUint32(end + 16, true);
    for (let k = dv.getUint16(end + 10, true); k > 0; k--) {
      const how = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true), n = dv.getUint16(p + 28, true), at = dv.getUint32(p + 42, true), name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + n));
      if (name === "list.json" || name === "data/settings.json") { const from = at + 30 + dv.getUint16(at + 26, true) + dv.getUint16(at + 28, true), raw = bytes.slice(from, from + size); got[name] = how === 0 ? raw : new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer()); }
      p += 46 + n + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
    }
    const s = got["data/settings.json"], l = got["list.json"]; if (!s || !l) return null;
    const want = (JSON.parse(new TextDecoder().decode(l)) as { files: { name: string; sha256: string }[] }).files.find((f) => f.name === "data/settings.json")?.sha256;
    return want === await tdHex(s) ? (JSON.parse(new TextDecoder().decode(s)) as { data: Record<string, unknown> }).data : null;
  } catch { return null; }
}

export class TakeData {
  parts = new Set<string>(TD_PARTS); told: { level: "success" | "error"; word: string; how?: string; n?: number } | null = null;
  storage: "none" | "asked" | "on" = "none"; copy: "" | "sent" | "confirmed" | "failed" = ""; apart = false; label = TD_LABELS[0]!; typed = ""; private n = 0;
  constructor(readonly addresses: TdAddress[] = []) {}
  say(word: string, how?: string, n?: number): void { this.told = { level: how ? "error" : "success", word, ...(how ? { how } : {}), ...(n === undefined ? {} : { n }) }; }
  /** One act of the person; the host makes and delivers the file when it says "make" or "send", after the fresh check. */
  act(a: string, online: boolean): "make" | "send" | "" {
    const [what = "", x = ""] = a.split(":"); this.told = null;
    if (what === "part") { if (TD_PARTS.includes(x) && !this.parts.delete(x)) this.parts.add(x); return ""; }
    if (!online) { this.say("pd_err_online", "fd_go_online"); return ""; }
    if (what === "make" || (what === "send" && this.storage === "on")) return tdPartsProblem([...this.parts]) ? "" : what;
    if (what === "connect" && this.storage === "none") this.storage = "asked";
    if (what === "disconnect") { this.storage = "none"; this.copy = ""; }
    if (what === "apart") this.apart = !this.apart;
    if (what === "addrdrop") { const i = this.addresses.findIndex((v) => v.id === x); if (i >= 0) { this.addresses.splice(i, 1); this.say("pd_ok_deleted"); } }
    if (what === "addradd") {
      const text = this.typed.trim().replace(/\s+/g, " "), same = this.addresses.some((v) => v.text.toLowerCase() === text.toLowerCase()), bad = same ? null : tdAddressProblem(this.label, text, this.addresses.length);
      if (bad) this.say(bad === "secret" ? "pd_err_secret" : "pd_err_empty", "pd_how_address");
      else { if (!same) this.addresses.push({ id: `a${++this.n}`, label: this.label, text }); this.typed = ""; this.say("pd_ok_time"); }
    }
    return "";
  }
  /** Only the storage's own answers, brought by the cloud. */
  answer(kind: "consent" | "file", yes: boolean): void { if (kind === "consent" && this.storage === "asked") this.storage = yes ? "on" : "none"; if (kind === "file" && this.copy === "sent") this.copy = yes ? "confirmed" : "failed"; }
}

export interface TdLook { t: Tf; icon: (id: string) => string; prefix: string; soon: string | null; held: string }
export const tdPartWord = (p: string): string => (p === "sharing" || p === "memory" ? `pd_s_${p}` : p === "addresses" ? "pd_addr" : `pd_${p === "profile" || p === "settings" ? "p" : "k"}_${p}`);
export function takeDataHtml(D: TakeData, L: TdLook): string {
  const { t, prefix: p } = L, e = tdEsc, btn = (act: string, word: string, cls = "secondary", say = "", more = ""): string => `<button type="button" class="${cls}" data-act="${e(p + act)}"${say ? ` aria-label="${e(`${t(word)}: ${say}`)}"` : ""}${more}><span>${e(t(word))}</span></button>`;
  const x = D.told, told = !x ? "" : x.how ? noticeHtml(t, { level: "error", text: t(x.word, { n: x.n ?? 0 }), how: t(x.how) }) : noticeHtml(t, { level: "success", text: t(x.word, { n: x.n ?? 0 }) });
  const tick = (act: string, on: boolean, text: string): string => `<label class="switch"><input type="checkbox" data-act="${e(p + act)}"${on ? " checked" : ""}><span>${e(text)}</span></label>`;
  const copy = L.soon ?? (D.storage === "on" ? `${D.copy ? `<p class="md-state" role="status">${L.icon(D.copy === "confirmed" ? "ui-check" : D.copy === "failed" ? "ui-close" : "ui-sync")}<span>${e(t(`pd_copy_${D.copy}`))}</span></p>` : ""}<div class="actions">${btn("send", "pd_send", "primary", "", D.parts.size ? " data-wait" : ` disabled data-why="${e(t("pd_how_parts"))}"`)}${btn("disconnect", "remove", "secondary", t("pd_copy"))}</div>`
    : D.storage === "asked" ? `<p class="md-state" role="status">${L.icon("ui-sync")}<span>${e(t("pd_copy_asked"))}</span></p>` : `<div class="actions">${btn("connect", "pd_connect")}</div>`);
  const list = D.addresses.map((a) => `<li><span class="md-what">${e(t(`pd_l_${a.label}`))}<span class="note"><bdi>${e(a.text)}</bdi></span></span>${btn(`addrdrop:${a.id}`, "pd_delete", "secondary", a.text)}</li>`).join("");
  return `<section class="md md-take">${told}<ul class="md-list">
    <li data-item="take"><h2>${e(t("pd_take"))}</h2><p class="muted">${e(t("pd_take_note"))}</p>${L.held}<div class="md-ticks">${TD_PARTS.map((k) => tick(`part:${k}`, D.parts.has(k), t(tdPartWord(k)))).join("")}</div><div class="actions">${btn("make", "pd_make", "primary", "", D.parts.size ? " data-wait" : ` disabled data-why="${e(t("pd_how_parts"))}"`)}</div></li>
    <li data-item="copy"><h2>${e(t("pd_copy"))}</h2><p class="muted">${e(t("pd_copy_note"))}</p>${copy}</li>
    <li data-item="follow"><h2>${e(t("pd_follow"))}</h2><p class="muted">${e(t("pd_follow_note"))}</p>${tick("apart", D.apart, t("pd_apart"))}</li>
    <li data-item="back"><h2>${e(t("pd_back"))}</h2><p class="muted">${e(t("pd_back_note"))}</p><div class="bd-acts"><input class="bd-file" id="tdFile" type="file" accept=".zip" data-file="${e(p)}back"><label class="secondary bd-upload" for="tdFile">${L.icon("ui-plus")}<span>${e(t("pd_pick"))}</span></label></div></li>
    <li data-item="addresses"><h2>${e(t("pd_addr"))}</h2>${list ? `<ul class="md-lines">${list}</ul>` : ""}
      ${D.addresses.length >= TD_FOLLOW.addresses.most ? `<p class="muted">${e(t("pd_err_full", { n: TD_FOLLOW.addresses.most }))}</p>` : `<label class="md-time" for="tdLabel"><span>${e(t("pd_addr_label"))}</span><select id="tdLabel" data-in="${e(p)}label">${TD_LABELS.map((l) => `<option value="${l}"${l === D.label ? " selected" : ""}>${e(t(`pd_l_${l}`))}</option>`).join("")}</select></label>
      <label class="md-time" for="tdAddr"><span>${e(t("pd_addr_text"))}</span><input id="tdAddr" class="text" data-in="${e(p)}addr" data-draft autocomplete="street-address" maxlength="${TD_FOLLOW.addresses.most_letters}" value="${e(D.typed)}" placeholder="${e(t("pd_eg_addr"))}"></label><div class="actions">${btn("addradd", "pd_addr_add")}</div>`}</li></ul></section>`;
}
