/** Saved addresses and delivery wishes (MAP 120.12 with TRACKING 72.3, build section 7; account.lynkomni.com/addresses). The rules are
 *  catalog/my-data.v1.json follow.addresses (core/my_data.py is the reference; `python3 tools/my_data_vectors.py` after a change) and the
 *  cloud keeps them (identity/follow.py). A pin and one thing a stranger can look for are as good as a street name. The shop sees only the
 *  distance; whoever brings the order sees the address while they carry it. Where the person is, is asked for only by a tap, through the
 *  one gate. Words ad_ and pd_; acts and typing carry the host's prefix. */
import { mask } from "./chat.js";
import { CHAT } from "./chat.generated.js";
import { noticeHtml } from "./errorbox.js";
import { MY_DATA } from "./mydata.generated.js";
import { TD_LABELS, tdAddressProblem, type TdAddress } from "./takedata.js";

const AD = MY_DATA.follow.addresses.details;
export type AdPin = readonly [number, number];
export type AdText = "look_for" | "floor" | "note";
const AD_TEXTS = Object.keys(AD.longest) as AdText[];
export interface AdDetails { look_for: string; floor: string; note: string; pin: AdPin | null; wishes: string[] }
export interface AdAddress extends TdAddress, Partial<AdDetails> {}

const adOne = (s: unknown): string => String(s ?? "").split(/\s+/).filter(Boolean).join(" ");
export const adPinOk = (p: unknown): p is AdPin => Array.isArray(p) && p.length === 2 && p.every(Number.isSafeInteger) && Math.abs(p[0] as number) <= 90_000_000 && Math.abs(p[1] as number) <= 180_000_000;
/** The details as they are kept: single spaces, each wish once in the register's order, nothing unknown. */
export function adDetails(m: Partial<Record<keyof AdDetails, unknown>>): AdDetails {
  const asked = (m.wishes ?? []) as readonly string[];
  return { look_for: adOne(m.look_for), floor: adOne(m.floor), note: adOne(m.note), pin: (m.pin as AdPin | null | undefined) ?? null, wishes: AD.wishes.filter((w) => asked.includes(w)) };
}
/** Everything to fix at once; [] when the address may be kept (core/my_data.py address_problems). */
export function adProblems(label: string, text: string, m: Partial<Record<keyof AdDetails, unknown>>, held: number): string[] {
  const d = adDetails(m), out: string[] = [], one = tdAddressProblem(label, text.trim() || "-", held), asked = (m.wishes ?? []) as readonly string[];
  if (one) out.push(one);
  if (d.pin !== null && !adPinOk(d.pin)) out.push("pin");
  if (!text.trim() && d.pin === null) out.push("where"); else if (!text.trim() && !(d.look_for || d.note)) out.push("look_for");
  for (const k of AD_TEXTS) if (d[k].length > AD.longest[k]) out.push(`long_${k}`);
  if (AD.not_together.some(([a, b]) => asked.includes(a!) && asked.includes(b!))) out.push("wishes");
  if (!out.includes("secret") && AD_TEXTS.some((k) => mask(CHAT, d[k]).found.length)) out.push("secret");
  return out;
}
/** What an order's address shows: the buyer all of it, whoever brings it everything but its label and only while carrying it, the shop nothing. */
export const adSeen = (who: string, step: string): string[] => { const parts = ["text", ...AD_TEXTS, "pin", "wishes"]; return who === "buyer" ? [...parts, "label"] : who === "deliverer" && step === AD.carried_at ? parts : []; };
/** One line that says where it is: the street, else what to look for. */
export const adLine = (a: AdAddress): string => [a.text || a.look_for || a.note || "", a.floor ?? ""].filter(Boolean).join(", ");

export interface AdLook {
  t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; prefix: string; online: () => boolean; draw: () => void;
  /** Reads a place code or coordinates (ts/src/mapgeo.ts mpRead). */ read: (text: string) => AdPin | null;
  /** Where the person is now, through the one gate; the reason in words when it cannot be said. */ here: () => Promise<{ pin: AdPin } | { why: string }>;
}
const adEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const adBlank = (): AdAddress & AdDetails => ({ id: "", label: TD_LABELS[0]!, text: "", ...adDetails({}) });

export class MyAddresses {
  open: (AdAddress & AdDetails) | null = null; private code = ""; private bad: string[] = []; private why = ""; private saved = false; private n = 0; private finding = false;
  constructor(private readonly c: AdLook, readonly list: AdAddress[]) {}
  private btn(act: string, word: string, cls = "secondary", icon = "", say = "", more = ""): string { return `<button type="button" class="${cls}" data-act="${adEsc(this.c.prefix + act)}"${say ? ` aria-label="${adEsc(`${this.c.t(word)}: ${say}`)}"` : ""}${more}>${icon ? this.c.icon(icon) : ""}<span>${adEsc(this.c.t(word))}</span></button>`; }
  private field(key: string, word: string, value: string, hint: string, max: number, extra = ""): string {
    return `<label class="field ad-field" for="ad-${key}"><span>${adEsc(this.c.t(word))}</span><input id="ad-${key}" type="text" data-in="${adEsc(this.c.prefix + key)}" data-draft maxlength="${max}" value="${adEsc(value)}" placeholder="${adEsc(this.c.t(hint))}"${extra}></label>`;
  }
  private fixes(): string {
    if (!this.bad.length) return "";
    const { t } = this.c, one = (b: string): string => b === "full" ? t("pd_err_full", { n: MY_DATA.follow.addresses.most }) : b === "secret" ? t("pd_err_secret") : b === "wishes" ? t("ad_err_ring") : b === "pin" ? t("ad_err_pin") : b === "look_for" ? t("ad_err_look")
      : b.startsWith("long_") ? `${t(`ad_f_${b.slice(5)}`)}: ${t("ad_err_long", { n: AD.longest[b.slice(5) as AdText] })}` : b === "long" ? `${t("pd_addr_text")}: ${t("ad_err_long", { n: MY_DATA.follow.addresses.most_letters })}` : t("ad_err_where");
    return noticeHtml(t, { level: "error", text: t("ad_not_yet"), how: this.bad.map(one).join(" "), cls: "gap" });
  }
  private form(f: AdAddress & AdDetails): string {
    const { t } = this.c;
    return `<section class="card rw-card ad-form"><h2>${adEsc(t(f.id ? "change" : "ad_add"))}</h2>${this.fixes()}
      <label class="field ad-field" for="ad-label"><span>${adEsc(t("pd_addr_label"))}</span><select id="ad-label" data-in="${adEsc(this.c.prefix)}label" data-order="fixed" data-why="most_used">${TD_LABELS.map((l) => `<option value="${l}"${l === f.label ? " selected" : ""}>${adEsc(t(`pd_l_${l}`))}</option>`).join("")}</select></label>
      ${this.field("text", "pd_addr_text", f.text, "pd_eg_addr", MY_DATA.follow.addresses.most_letters, ' autocomplete="street-address"')}
      <div class="ad-pin">${f.pin ? `<p class="ad-set" role="status">${this.c.icon("ui-check")}<span>${adEsc(t("ad_pin_on"))}</span>${this.btn("unpin", "remove")}</p>` : `${this.btn("here", "ad_here", "secondary", "ui-globe", "", this.finding ? ` disabled data-why="${adEsc(t("ph_loading"))}"` : "")}${this.why ? noticeHtml(t, { level: "info", text: this.why }) : ""}<label class="field ad-field" for="ad-code"><span>${adEsc(t("ad_code"))}</span><input id="ad-code" type="text" data-in="${adEsc(this.c.prefix)}code" data-draft autocomplete="off" autocapitalize="characters" value="${adEsc(this.code)}" placeholder="6GCMXX2C+22"></label>`}</div>
      ${this.field("look_for", "ad_f_look_for", f.look_for, "ad_eg_look", AD.longest.look_for)}${this.field("floor", "ad_f_floor", f.floor, "ad_eg_floor", AD.longest.floor)}${this.field("note", "ad_f_note", f.note, "ad_eg_note", AD.longest.note)}
      <fieldset class="ad-wishes" data-order="fixed" data-why="most_used"><legend>${adEsc(t("ad_wishes"))}</legend>${AD.wishes.map((w) => `<label class="switch"><input type="checkbox" data-act="${adEsc(`${this.c.prefix}wish:${w}`)}"${f.wishes.includes(w) ? " checked" : ""}><span>${adEsc(t(`ad_w_${w}`))}</span></label>`).join("")}</fieldset>
      <p class="note">${adEsc(t("ad_no_code"))}</p><div class="actions">${this.btn("save", "pd_addr_add", "primary", "", "", " data-saves")}${this.btn("close", "cancel")}</div></section>`;
  }
  html(): string {
    const { t } = this.c, full = this.list.length >= MY_DATA.follow.addresses.most;
    const one = (a: AdAddress, i: number): string => `<li class="ad-one"><div class="ad-what"><strong>${adEsc(t(`pd_l_${a.label}`))}</strong>${i ? "" : `<span class="ad-first">${this.c.icon("ui-check")}${adEsc(t("ad_first"))}</span>`}<span class="ad-line"><bdi>${adEsc(adLine(a))}</bdi></span>${a.text && a.look_for ? `<span class="note"><bdi>${adEsc(a.look_for)}</bdi></span>` : ""}${a.wishes?.length ? `<span class="note">${a.wishes.map((w) => adEsc(t(`ad_w_${w}`))).join(" · ")}</span>` : ""}</div>
      <div class="actions">${this.btn(`change:${a.id}`, "change", "secondary", "", adLine(a))}${i ? this.btn(`first:${a.id}`, "ad_use_first", "secondary", "", adLine(a)) : ""}${this.btn(`drop:${a.id}`, "pd_delete", "secondary", "", adLine(a))}</div></li>`;
    const list = this.list.length ? `<ul class="rw-list ad-list" role="list" data-order="fixed" data-why="most_used">${this.list.map(one).join("")}</ul>` : `<p>${adEsc(t("pd_err_empty"))}</p>`;
    return `<div class="rw ad">${this.saved ? noticeHtml(t, { level: "success", text: t("pd_ok_time"), cls: "gap" }) : ""}<p class="muted">${adEsc(t("ad_private"))}</p>${this.open ? this.form(this.open) : ""}
      <section class="card rw-card">${list}${this.open ? "" : full ? `<p class="muted">${adEsc(t("pd_err_full", { n: MY_DATA.follow.addresses.most }))}</p>` : `<div class="actions">${this.btn("add", "ad_add", "primary", "ui-plus")}</div>`}</section></div>`;
  }
  act(a: string): boolean {
    if (!a.startsWith(this.c.prefix)) return false;
    const [k = "", v = ""] = a.slice(this.c.prefix.length).split(":"), at = this.list.findIndex((x) => x.id === v), f = this.open; this.saved = false; this.why = "";
    if (k === "add" || (k === "change" && at >= 0)) { const x = this.list[at]; this.open = k === "add" ? adBlank() : { ...x!, ...adDetails(x!) }; this.bad = []; this.code = ""; }
    if (k === "close") { this.open = null; this.bad = []; }
    if (k === "first" && at > 0) this.list.unshift(...this.list.splice(at, 1));
    if (k === "drop" && at >= 0) { this.list.splice(at, 1); if (f?.id === v) this.open = null; }
    if (!f) return true;
    if (k === "wish") f.wishes = f.wishes.includes(v) ? f.wishes.filter((w) => w !== v) : [...f.wishes, v];
    if (k === "unpin") f.pin = null;
    if (k === "here") { this.finding = true; void this.c.here().then((r) => { this.finding = false; if ("pin" in r) f.pin = r.pin; else this.why = r.why; this.c.draw(); }); }
    if (k === "save") this.save(f);
    return true;
  }
  private save(f: AdAddress & AdDetails): void {
    const typed = f.pin ? null : this.code.trim() ? this.c.read(this.code) : null, lost = !f.pin && this.code.trim() && !typed, more = { ...f, pin: f.pin ?? typed };
    this.bad = [...(lost ? ["pin"] : []), ...adProblems(f.label, f.text, more, this.list.length - (f.id ? 1 : 0)).filter((b) => !(lost && b === "where"))]; if (this.bad.length) return;
    const kept: AdAddress = { id: f.id || `n${++this.n}`, label: f.label, text: adOne(f.text), ...adDetails(more) }, at = this.list.findIndex((x) => x.id === f.id);
    const key = (x: AdAddress): string => JSON.stringify([x.text.toLowerCase(), adDetails(x)]), same = this.list.some((x) => key(x) === key(kept));
    if (at >= 0) this.list[at] = kept; else if (!same) this.list.push(kept);   // the same address twice is one
    this.open = null; this.saved = true; this.code = "";
  }
  /** True when the page must be drawn again (a choice), false while typing. */
  input(name: string, value: string): boolean {
    const k = name.slice(this.c.prefix.length), f = this.open; if (!f) return false;
    if (k === "label" && TD_LABELS.includes(value)) { f.label = value; return true; }
    if (k === "code") this.code = value; else if (k === "text" || (AD_TEXTS as string[]).includes(k)) f[k as "text" | AdText] = value;
    return false;
  }
}
