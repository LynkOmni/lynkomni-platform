/** A business's own photos on "Your page" (LynkBooking section 8; blueprint 64.12.12 and 106), drawn inside BookView: of a service and its earlier work, a place, its rooms, a vehicle class or an event.
 *  The device checks a photo first (ts/src/picturefile.ts) and only the cloud's answer counts (services/booking_photos.py). A photo is shown to customers once somebody wrote what is to be seen.
 *  Nothing waits here to be sent later: without internet a photo is not added. Words bo_ph_ (web/office) and bd_ (web/shell). */
import type { BdAnswer } from "./bookcloud.js";
import { BRANDING } from "./branding.generated.js";
import { markedPictureHtml, pictureProblemsHtml, pictureRulesHtml } from "./brandview.js";
import type { PicProblem } from "./brandview.js";
import type { BookView } from "./bookview.js";
import { pfFix, pfRead } from "./picturefile.js";
import type { PfRead } from "./picturefile.js";
import { pictureHtml, uploadHtml } from "./placeholder.js";

/** One photo at a desk. `src`: its address, or the small copy of this device until pictures have one. */
export interface PhCard { id: string; of: string; at: number; alt: string; state: "confirmed" | "accepted" | "failed"; src: string | null }
export interface PhThing { of: string; name: string }
const phxEsc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!), PHX = "booking_photo" as const, PHX_MOST = BRANDING.pictures.kinds.booking_photo.count;
export class PhotoEdit {
  private last: PfRead | null = null; private why: { problems: readonly PicProblem[]; src: string } | null = null; private prints = new Map<string, string>(); /** Small copies of what was added here. */ private shown = new Map<string, string>(); private of = ""; private n = 0; private bytes: Uint8Array | null = null; private busy = false;
  constructor(private v: BookView) {}
  private t = (k: string, x?: Record<string, string | number>): string => this.v.t(k, x);
  private list(of: string): PhCard[] { return this.v.more.photos.filter((p) => p.of === of && p.state !== "failed").sort((a, b) => a.at - b.at); }
  html(things: readonly PhThing[]): string {
    const v = this.v; if (!things.length) return ""; if (!things.some((x) => x.of === this.of)) { this.of = things[0]!.of; this.why = null; } const l = this.list(this.of), pick = things.length > 1 ? `<div class="acl-form"><label class="of-field" for="bo_phof"><span>${phxEsc(this.t("bo_ph_of"))}</span><select id="bo_phof" data-in="of:bo:phof">${things.map((x) => `<option value="${phxEsc(x.of)}"${x.of === this.of ? " selected" : ""}>${phxEsc(x.name)}</option>`).join("")}</select></label></div>` : "";
    const one = (p: PhCard, i: number): string => { const key = `pha_${p.id}`, src = p.src ?? this.shown.get(p.id) ?? "", word = v.f[key] ?? p.alt; return `<li>${src ? pictureHtml(src, p.alt || this.t("bo_ph_new"), "3 / 2") : ""}${i ? "" : `<strong>${phxEsc(this.t("bo_ph_cover"))}</strong>`}${p.state === "accepted" ? `<p class="note">${phxEsc(this.t("bd_asked"))}</p>` : p.alt ? "" : `<p class="note">${phxEsc(this.t("bo_ph_wait"))}</p>`}<label class="of-field" for="bo_${key}"><span>${phxEsc(this.t("bo_ph_alt"))}</span><input id="bo_${key}" maxlength="250" autocomplete="off" data-in="of:bo:f:${key}" value="${phxEsc(word)}" placeholder="${phxEsc(this.t("of_grid_eg", { x: this.t("bo_ph_eg") }))}"></label>${v.acts(v.btn(`phsay:${p.id}`, "acl_save", p.alt ? "secondary" : "primary"), i ? v.btn(`phfirst:${p.id}`, "bo_ph_first") : "", v.btn(`phdrop:${p.id}`, "bd_remove"))}</li>`; };
    const why = this.why ? `${this.why.src ? markedPictureHtml(this.t, this.why.src, this.why.problems) : ""}${pictureProblemsHtml(this.t, this.why.problems, "of:bo:phfix", "boPhoto")}` : "";
    return v.section(this.t("bo_ph_title"), `${pick}${l.length ? `<ul class="bk-photos" data-order="fixed" data-why="most_used">${l.map(one).join("")}</ul>` : ""}${why}${l.length < PHX_MOST ? `${pictureRulesHtml(this.t, PHX)}<div class="bd-acts"><input class="bd-file" id="boPhoto" type="file" accept="image/png,image/jpeg,image/webp" data-file="of:bo:photo" aria-describedby="boPhoto-msg"><label class="secondary bd-upload" for="boPhoto"><span>${phxEsc(this.t("bd_add"))}</span></label></div>${this.busy ? uploadHtml(this.t("bo_ph_title"), 100, "sent", this.t) : ""}` : ""}`, "bo_ph_rule");
  }
  /** One question to the cloud of a real business; a sample keeps its photos on the page. */
  private async cloud(op: string, a: Record<string, unknown>): Promise<BdAnswer | null> { const c = this.v.deskCloud; if (!c) return { ok: true }; try { const r = await c.ask(op, a); if (r.ok) await c.flush(); return r; } catch { this.v.said({ ok: false, why: "offline" }); return null; } }
  fileIn(key: string, bytes: Uint8Array): boolean { if (key !== "of:bo:photo") return false; this.read(new Blob([bytes as BlobPart])); return true; }
  private read(b: Blob): void { pfRead(PHX, b, "", this.list(this.of).flatMap((p) => this.prints.get(p.id) ?? []), (r) => void this.got(r, b)); }
  private got = async (r: PfRead, b?: Blob): Promise<void> => {
    if (r.problems.length || !b) { if (r.problems.length) { this.last = r; this.bytes = b ? new Uint8Array(await b.arrayBuffer()) : null; this.why = { problems: r.problems, src: r.src }; this.v.redraw(); return; } }
    this.bytes = b ? new Uint8Array(await b.arrayBuffer()) : this.bytes; await this.send(r, false);
  };
  private async send(r: PfRead, ask: boolean): Promise<void> {
    if (this.busy || !this.bytes) return; this.busy = true; this.v.redraw(); const of = this.of; let s = ""; for (let i = 0; i < this.bytes.length; i += 0x8000) s += String.fromCharCode(...this.bytes.subarray(i, i + 0x8000));
    const x = await this.cloud("photo_add", { of, data: btoa(s), ...(ask ? { ask } : {}) }); this.busy = false; if (!x) { this.v.redraw(); return; } if (!x.ok) { this.last = r; this.why = { problems: (x["problems"] as PicProblem[] | undefined) ?? [{ reason: "damaged" }], src: r.src }; this.v.redraw(); return; }
    const id = (x["id"] as string | undefined) ?? `ph-${++this.n}`, L = this.v.more; this.shown.set(id, r.src); if (r.print) this.prints.set(id, r.print); if (!L.photos.some((p) => p.id === id)) L.photos.push({ id, of, at: this.list(of).length, alt: "", state: ask ? "accepted" : ((x["state"] as PhCard["state"] | undefined) ?? "confirmed"), src: null }); this.last = this.why = this.bytes = null; this.v.said({ ok: true }, "bo_ph_added"); this.v.redraw();
  }
  act(k: string, x: string[]): boolean {
    if (!k.startsWith("ph")) return false; const v = this.v, id = x[0] ?? "", p = v.more.photos.find((y) => y.id === id), done = (r: BdAnswer | null, f: () => void, word?: string): void => { if (r?.ok) f(); if (r) v.said(r, word); v.redraw(); };
    if (k === "phfix") { const L = this.last; if (!L) return true; if (id === "ask") { void this.send(L, true); return true; } pfFix(PHX, id, L, this.list(this.of).flatMap((y) => this.prints.get(y.id) ?? []), (r, b) => void this.got(r, b)); return true; }
    if (!p) return true; if (!v.manages()) { v.said({ ok: false, why: "not_allowed" }); return true; }
    if (k === "phsay") { const w = (v.f[`pha_${id}`] ?? p.alt).trim(); if (!w) { v.said({ ok: false, why: "name" }); return true; } void this.cloud("photo_say", { id, alt: w }).then((r) => done(r, () => { p.alt = w; delete v.f[`pha_${id}`]; }, "acl_ok_kept")); return true; }
    if (k === "phfirst") { void this.cloud("photo_first", { id }).then((r) => done(r, () => { this.list(p.of).filter((y) => y !== p).forEach((y, i) => { y.at = i + 1; }); p.at = 0; })); return true; }
    if (k === "phdrop") { void this.cloud("photo_drop", { id }).then((r) => done(r, () => { v.more.photos = v.more.photos.filter((y) => y !== p); this.shown.delete(id); this.prints.delete(id); })); return true; } return true;
  }
  input(k: string, value: string): boolean { if (k !== "phof") return false; this.of = value; this.why = this.last = null; return true; }
}
