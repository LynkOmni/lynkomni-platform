/** A person's own picture, and their own ideas and ratings (LynkID and LynkFeedback, build section 7; account.lynkomni.com/profile and
 *  /ideas). The picture: every rule checked on the device (ts/src/picturefile.ts) and again by the cloud (services/images.py), moved and
 *  zoomed before it is kept, shown to nobody else before the safety scan, and seen only by whom the person chose. The ideas come from the
 *  shared LynkFeedback part (ts/src/ideasview.ts). Words: web/shell (bd_me_) and web/ideas (fk_); styles web/shell/rewards.css. */
import { markedPictureHtml, pictureProblemsHtml, pictureRulesHtml, type PicProblem } from "./brandview.js";
import { avatarHtml } from "./avatar.js";
import { IDEAS, IDEA_SERVICES } from "./ideas.generated.js";
import { ideasSheetHtml, type IdeasHost } from "./ideasview.js";
import { menuRecentOn, setMenuRecentOn } from "./menuorder.js";
import { rwDay, rwEsc } from "./myrewards.js";
import { pfCrop, pfFix, pfPreview, pfRead, type PfRead } from "./picturefile.js";
import { uploadHtml } from "./placeholder.js";
import type { UserState } from "./pos.js";

export type OwnLook = { t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; lang: () => string; online: () => boolean; chip: (s: UserState) => string; later: (fn: () => void) => void; draw: () => void };
/** Who may see the picture (catalog/branding.v1.json avatar_visibility) and the word for each. */
const OWN_SEE = [["everyone", "pd_vis_everyone"], ["businesses", "pd_vis_businesses"], ["nobody", "bd_me_nobody"]] as const;
const OWN_MOVES = [["zoom", "bd_zoom", 100, 400], ["x", "bd_me_x", 0, 100], ["y", "bd_me_y", 0, 100]] as const;
/** A picture too big or of the wrong shape is no fault here: the crop puts it right. */
const ownCrops = (p: readonly PicProblem[]): boolean => p.every((x) => x.reason === "wrong_shape" || x.reason === "too_big");

export class MyPicture {
  src = ""; see: (typeof OWN_SEE)[number][0] = "businesses"; state: UserState | "" = ""; sample = false;
  private pick: PfRead | null = null; private at = { zoom: 100, x: 50, y: 50 }; private bad: PfRead | null = null; private asked = false;
  constructor(private readonly c: OwnLook, private readonly name: () => string) {}
  private btn(act: string, word: string, cls = "secondary"): string { return `<button type="button" class="${cls}" data-act="op:${act}"><span>${rwEsc(this.c.t(word))}</span></button>`; }
  private shot(): string { return this.pick?.img ? pfPreview("avatar", this.pick.img, this.at.zoom, this.at.x, this.at.y) : ""; }

  html(): string {
    const t = this.c.t, picking = !!this.pick, src = picking ? this.shot() : this.src;
    const moves = picking ? OWN_MOVES.map(([k, w, lo, hi]) => `<label class="bd-range"><span>${rwEsc(t(w))}</span><input type="range" min="${lo}" max="${hi}" step="1" value="${this.at[k]}" data-in="op:${k}" aria-valuetext="${this.at[k]}%"></label>`).join("") : "";
    const why = this.bad ? (this.asked ? `<p class="note" role="status">${rwEsc(t("bd_asked"))}</p>` : (this.bad.src ? markedPictureHtml(t, this.bad.src, this.bad.problems) : "") + pictureProblemsHtml(t, this.bad.problems, "op:file", "opFile")) : "";
    const file = `<label class="secondary bd-upload" for="opFile">${this.c.icon("ui-plus")}<span>${rwEsc(t(this.src ? "bd_change" : "bd_add"))}</span></label><input class="bd-file" id="opFile" type="file" accept="image/png,image/jpeg,image/webp" data-file="op:pic" aria-describedby="opFile-msg">`;
    const state = this.state && !picking ? `${uploadHtml(this.sample ? t("bd_sample") : t("bd_me"), this.state === "queued" ? 0 : 100, this.state, t)}${this.state === "confirmed" ? "" : `<p class="note">${rwEsc(t("bd_me_wait"))}</p>`}` : "";
    const see = `<fieldset class="ow-see"><legend>${rwEsc(t("bd_me_see"))}</legend>${OWN_SEE.map(([k, w]) => `<label class="kd-switch"><input type="radio" name="opSee" value="${k}" data-act="op:see:${k}"${this.see === k ? " checked" : ""}><span>${rwEsc(t(w))}</span></label>`).join("")}</fieldset><p class="note">${rwEsc(t("bd_me_note"))}</p>`;
    return `<section class="card ow-pic" data-item="picture"><h2>${rwEsc(t("bd_me"))}</h2><div class="ow-row"><div class="ow-now" id="opNow">${avatarHtml({ name: this.name(), src: src || null, size: "l", kind: "person", label: t("bd_me") })}</div><div class="ow-side">${picking ? moves : pictureRulesHtml(t, "avatar")}</div></div>${state}${why}
      <div class="actions">${picking ? `${this.btn("save", "bd_save", "primary")}${this.btn("drop", "cancel")}` : `${file}${this.btn("sample", "bd_use_sample")}${this.src ? this.btn("remove", "bd_remove") : ""}`}</div>${see}</section>`;
  }
  private took = (r: PfRead): void => {
    this.asked = false;
    if (r.img && ownCrops(r.problems)) { this.pick = r; this.bad = null; this.at = { zoom: 100, x: 50, y: 50 }; } else { this.bad = r; this.pick = null; }
    this.c.draw();
  };
  private kept = (r: PfRead): void => {
    if (r.problems.length) { this.bad = r; this.pick = null; this.c.draw(); return; }
    this.src = r.src; this.pick = null; this.bad = null; this.state = this.c.online() ? "sent" : "queued"; this.scan(r.src); this.c.draw();
  };
  /** Only the cloud's answer shows the picture to others; offline it waits and goes when the network is back. */
  private scan(src: string): void { this.c.later(() => { if (this.src !== src || this.state === "confirmed" || this.state === "") return; if (!this.c.online()) { this.scan(src); return; } this.state = "confirmed"; this.c.draw(); }); }
  file(f: File): void { this.sample = false; pfRead("avatar", f, f.name, [], this.took); }
  /** A drawn sample, so the crop can be tried without a photo of anyone. */
  private draftSample(): void {
    const css = getComputedStyle(document.documentElement), col = (n: string): string => css.getPropertyValue(n).trim() || "currentColor", img = new Image();
    img.onload = () => { this.sample = true; this.pick = { problems: [], src: img.src, name: "", img, print: "" }; this.bad = null; this.at = { zoom: 120, x: 50, y: 50 }; this.c.draw(); };
    img.src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900"><rect width="1200" height="900" fill="${col("--brand-subtle")}"/><path d="M0 700L330 330L560 600L820 260L1200 700V900H0Z" fill="${col("--brand-primary")}"/><circle cx="560" cy="230" r="90" fill="${col("--status-warning-text")}"/></svg>`)}`;
  }
  act(a: string): void {
    const [, k = "", v = ""] = a.split(":");
    if (k === "sample") { this.draftSample(); return; }
    if (k === "save" && this.pick) { const p = this.pick; if (this.sample) this.kept({ ...p, problems: [], src: this.shot() }); else pfCrop("avatar", p, this.at.zoom, this.at.x, this.at.y, this.kept); return; }
    if (k === "file" && this.bad) { if (v === "ask") { this.asked = true; this.c.draw(); } else pfFix("avatar", v, this.bad, [], this.took); return; }
    if (k === "drop") this.pick = null;
    if (k === "remove") { this.src = ""; this.state = ""; this.sample = false; }
    if (k === "see" && OWN_SEE.some(([x]) => x === v)) this.see = v as MyPicture["see"];
    this.c.draw();
  }
  /** Sliding redraws only the picture, so the slider keeps its focus. */
  input(name: string, value: string): boolean {
    const k = name.slice(3) as "zoom" | "x" | "y"; if (!name.startsWith("op:") || !(k in this.at)) return false;
    this.at[k] = Number(value) || 0; const i = document.querySelector<HTMLImageElement>("#opNow img"); if (i) i.src = this.shot(); return true;
  }
}

/** Their own ideas and ratings, early access, and what the menus remember. */
export class MyIdeas {
  early = false; private service = "lynkomni"; private gone = "";
  constructor(private readonly c: OwnLook, readonly h: IdeasHost, private readonly services: () => { id: string; name: string }[]) {}
  private name = (id: string): string => this.services().find((s) => s.id === id)?.name ?? "LynkOmni";
  private day(ms: number): string { return rwDay(this.c.lang(), new Date(ms).toISOString().slice(0, 10)); }
  private tick(act: string, on: boolean, word: string): string { return `<label class="kd-switch"><input type="checkbox" data-act="oi:${act}"${on ? " checked" : ""}><span>${rwEsc(this.c.t(word))}</span></label>`; }
  html(): string {
    const t = this.c.t, H = this.h, m = H.L.mine(H.person);
    const ideas = m.ideas.map((i) => { const last = i.notes[i.notes.length - 1], s = H.samples.get(i.id);
      return `<li><div class="ow-line"><strong dir="auto">${rwEsc(s ? t(s) : i.title)}</strong><span class="fk-status st-${i.status}">${rwEsc(t(`fk_status_${i.status}`))}</span></div><p class="note">${rwEsc(this.name(i.service))} · ${rwEsc(this.day(i.createdAt))} · ${rwEsc(t("fk_votes", { n: i.votes.size }))}${s ? ` · ${rwEsc(t("fk_sample"))}` : ""}</p>${last ? `<p>${rwEsc(s ? t("fk_note_sample") : last.note)}</p>` : ""}
        <div class="actions"><button type="button" class="secondary" data-act="oi:${this.gone === i.id ? "really" : "delete"}:${rwEsc(i.id)}">${rwEsc(t(this.gone === i.id ? "fk_my_sure" : "pd_delete"))}</button></div></li>`; }).join("");
    const rated = m.ratings.map((r) => `<li><div class="ow-line"><strong>${rwEsc(this.name(r.service))}</strong><span>${r.stars} / 5 · ${rwEsc(t(`fk_star_${(IDEAS.rating.words as Record<string, string>)[String(r.stars)]!}`))}</span></div><div class="actions"><button type="button" class="secondary" data-act="fk:rate:${rwEsc(r.service)}">${rwEsc(t("change"))}</button></div></li>`).join("");
    const pick = `<label class="field" for="oiService"><span>${rwEsc(t("fk_service"))}</span><select id="oiService" data-in="oi:service">${this.services().map((s) => `<option value="${rwEsc(s.id)}"${s.id === this.service ? " selected" : ""}>${rwEsc(s.name)}</option>`).join("")}</select></label>`;
    const sheet = H.mode ? `<section class="card ow-sheet" aria-live="polite">${ideasSheetHtml(H, t, this.c.icon, this.name)}</section>` : "";
    return `<div class="rw">${sheet}<div class="rw-cards"><section class="card rw-card"><h2>${rwEsc(t("fk_mine"))}</h2>${ideas ? `<ul class="rw-list ow-list" role="list" data-order="fixed" data-why="time_size">${ideas}</ul>` : `<p>${rwEsc(t("fk_my_none"))}</p>`}</section>
      <section class="card rw-card"><h2>${rwEsc(t("fk_my_ratings"))}</h2><p class="note">${rwEsc(t("fk_private_note"))}</p>${rated ? `<ul class="rw-list ow-list" role="list" data-order="fixed" data-why="time_size">${rated}</ul>` : `<p>${rwEsc(t("fk_my_unrated"))}</p>`}</section>
      <section class="card rw-card">${pick}<div class="actions"><button type="button" class="primary" data-act="fk:suggest:${rwEsc(this.service)}">${rwEsc(t("fk_suggest"))}</button><button type="button" class="secondary" data-act="fk:rate:${rwEsc(this.service)}">${rwEsc(t("fk_rate"))}</button></div></section>
      <section class="card rw-card"><h2>${rwEsc(t("fk_early"))}</h2>${this.tick("early", this.early, "fk_early_on")}<p class="note">${rwEsc(t("fk_early_note"))}</p></section>
      <section class="card rw-card"><h2>${rwEsc(t("fk_menus"))}</h2>${this.tick("recent", menuRecentOn(), "fk_menus_recent")}<p class="note">${rwEsc(t("fk_menus_note"))}</p></section></div></div>`;
  }
  act(a: string): void {
    const [, k = "", v = ""] = a.split(":");
    if (k === "early") this.early = !this.early;
    if (k === "recent") setMenuRecentOn(!menuRecentOn());
    if (k === "really") { this.h.L.remove(this.h.person, v); this.gone = ""; }
    if (k === "delete") this.gone = v;
  }
  input(name: string, value: string): boolean { if (name !== "oi:service") return false; if (this.services().some((s) => s.id === value)) this.service = value; return true; }
}

/** "Why are you leaving?": one optional question beside the closing, never before it and never holding it up. */
export class Leaving {
  done = false;
  constructor(private readonly c: Pick<OwnLook, "t">, private readonly h: IdeasHost) {}
  html(): string {
    const t = this.c.t; if (this.done) return `<p class="note" role="status">${rwEsc(t("fk_leave_thanks"))}</p>`;
    return `<fieldset class="ow-see"><legend>${rwEsc(t("fk_leave_q"))}</legend><div class="actions" data-order="fixed" data-why="most_used">${IDEAS.leaving.reasons.map((r) => `<button type="button" class="secondary" data-act="ol:${r}">${rwEsc(t(r === "hard_to_use" ? "fk_kind_hard_to_use" : `fk_leave_${r}`))}</button>`).join("")}</div></fieldset><p class="note">${rwEsc(t("fk_leave_note"))}</p>`;
  }
  act(a: string): void { if (this.h.L.leaving("account", a.slice(3)).ok) this.done = true; }
}

/** The services a person can suggest for or rate, LynkOmni as a whole among them, A to Z. */
export const ownServices = (): { id: string; name: string }[] => [{ id: "lynkomni", name: "LynkOmni" }, ...[...new Map(Object.values(IDEA_SERVICES).filter((s) => s.family !== "lynkomni").map((s) => [s.family, s.name]))].map(([id, name]) => ({ id, name }))].sort((a, b) => (a.name < b.name ? -1 : 1));
/** A sample of one own idea on its way and one rating (at in seconds); in use the cloud sends them. */
export function ownSample(h: IdeasHost, en: (k: string) => string, now: number): IdeasHost {
  const day = 86400, at = (now - 20 * day) * 1000, r = h.L.suggest(h.person, { kind: "idea", service: "lynkinv", title: en("fk_s2"), text: "", lang: "en", country: "", public: true }, at);
  if (r.ok && "id" in r.value) { const id = r.value.id; h.samples.set(id, "fk_s2"); h.L.moderate("lynkomni-staff", id, true, at); h.L.setStatus("lynkomni-staff", id, "planned", { note: en("fk_note_sample") }, at + 5 * day * 1000); }
  h.L.rate(h.person, "lynkpos", 4, { service: "lynkpos" }, at); return h;
}
