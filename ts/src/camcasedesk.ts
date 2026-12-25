/** LynkCCTV's cases and own-word alerts on the desk (CCTV UPDATE, master blueprint section 89; improvements 7, 8, 13 to 16 and 34): the
 *  screens of camcaselive.ts and camownlive.ts, used only by camdesk.ts, which hands in its own helpers. Words in web/cctv. */
import { noticeHtml } from "./errorbox.js";
import { ckEmpty, ckRead, type CkQuery } from "./camask.js";
import { CCTV_RULES } from "./cctv.generated.js";
import type { CmRes } from "./camlive.js";
import type { CwSeen, LiveCameraWatch } from "./camwatchlive.js";
import type { CsCase, CsFact, CsOutcome, CsPart, LiveCameraCases } from "./camcaselive.js";
import type { LiveOwnAlerts } from "./camownlive.js";
import { VoiceBox, voWav } from "./camvoice.js";

export interface CamCaseHost {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; icon: (id: string) => string; num: (n: number) => string; clock: (s: number) => string; when: (s: number) => string; now: () => number; me: () => string; boss: () => boolean; owner: () => boolean; name: (id: string) => string; staff: () => readonly { id: string; name: string }[]; lang: () => string;
  cam: (id: string) => string; what: (s: CwSeen) => string; colour: (s: CwSeen) => string; picture: (s: CwSeen) => string; said: (q: CkQuery) => string; hours: (m: number) => string;
  btn: (a: string, word: string, main?: boolean, off?: boolean) => string; field: (id: string, key: string, word: string, hint: string, value: string, mode?: string) => string; choose: (id: string, key: string, word: string, value: string, opts: readonly (readonly [string, string])[], order?: string) => string; facts: (...l: string[]) => string;
  /** Opens the microphone, once AccessGate said yes, and records into the box; missing where a device has none. */
  voice?: (box: VoiceBox) => void;
  F: Record<string, string | number>; tell: (at: string, word: string, how: string) => void; no: (at: string, r: CmRes) => void; error: (at: string, id: string) => string;
  /** Which case is open: kept where the screen keeps its place, so Back goes to it. */
  at: () => string; open: (id: string) => void;
  W: () => { watch: LiveCameraWatch; cases: LiveCameraCases; own: LiveOwnAlerts };
}
const PART: Record<CsPart, string> = { reported_by: "cv_j_told", saw_it: "cv_j_saw", lost_something: "cv_j_lost", unknown: "cv_j_unknown" };
const END: Record<CsOutcome, string> = { solved: "cv_j_solved", not_solved: "cv_j_unsolved", nothing: "cv_was_false" };

/** What the panel beside the screen offers. */
export const CAM_CASE_STATES = ["case_name_empty", "case_offers", "case_facts", "case_story", "case_wrong", "case_ready", "case_signed", "case_ending", "case_done", "own_empty", "own_tried", "own_on", "own_signed_wrong", "own_signed_other", "own_voice_now", "own_voice_ready", "own_voice_quiet", "own_voice_first"] as const;
export function camCaseDesk(h: CamCaseHost) {
  const { t, esc, btn, field, choose, facts, F, me } = h; let TRY = ""; const VOICE = new VoiceBox();
  const seen = (id: string | null): CwSeen | undefined => h.W().watch.seen.find((s) => s.id === id);
  const mine = (): CsCase | undefined => h.W().cases.cases.find((c) => c.id === h.at());
  /** One fact as a sentence. */
  function says(f: CsFact): string {
    if (f.kind === "note") return f.text; const s = seen(f.seen), cam = f.camera ? h.cam(f.camera) : "";
    if (f.kind === "seen") return t("cv_j_first", { camera: cam }) + (s ? ` · ${[h.what(s), h.colour(s)].filter(Boolean).join(" · ")}` : ""); if (f.kind === "went") return t("cv_j_went", { from: h.cam(f.from!), to: cam });
    if (f.kind === "alarm") return t("cv_b_alarm", { text: cam }); return `${t(f.kind === "sale" ? "cv_j_sale" : f.kind === "gate" ? "cv_j_gate" : "cv_j_door")} · ${cam} · ${f.ref}`;
  }
  const tile = (s: CwSeen, extra: string): string => `<div class="cv-hit"><button type="button" class="cv-tile" data-act="show:${s.id}">${h.picture(s)}</button><div><strong>${esc(h.what(s))}</strong><span class="sub">${facts(h.cam(s.camera), h.when(s.from), h.colour(s))}</span>${extra}</div></div>`;
  function listHtml(): string {
    const all = h.W().cases.cases, live = all.filter((c) => !c.closed), done = all.filter((c) => c.closed).slice(-10).reverse();
    const row = (c: CsCase): string => `<div class="row"><div><strong>${esc(c.title)}</strong><span class="sub">${facts(h.when(c.opened), h.name(c.by), c.closed ? t(END[c.closed.outcome]) : "")}</span></div>${btn(`case:${c.id}`, "cv_m_open")}</div>`;
    return `<h2>${esc(t("cv_j_title"))}</h2><p class="sub">${esc(t("cv_j_how"))}</p><section class="card" aria-labelledby="j_n"><h3 id="j_n">${esc(t("cv_j_new"))}</h3>${h.error("case", "cCase")}${field("cCase", "case_title", "cv_j_name", t("cv_j_title_hint"), String(F["case_title"]))}<div class="acts">${btn("case_new", "cv_j_new", true)}</div></section>
      <section class="card" aria-labelledby="j_l"><h3 id="j_l">${esc(t("cv_j_title"))}</h3>${live.map(row).join("") || `<p class="sub">${esc(t("cv_j_none"))}</p>`}${done.map(row).join("")}</section>`;
  }
  function caseHtml(c: CsCase): string {
    const Q = h.W().cases, on = !c.closed, offers = on ? Q.offers(c.id, me()) : [], near = on ? Q.around(c.id) : [], S = c.story, left = S?.some((l) => !l.right), genuine = Q.genuine(c.id), two = h.W().watch.a.c.site(c.site)!.two;
    const fact = (f: CsFact): string => `<li><span class="sub">${esc(h.when(f.t))}</span><span>${esc(says(f))}</span></li>`;
    const line = (f: CsFact): string => { const l = S!.find((q) => q.fact === f.id); if (!l) return ""; const s = seen(f.seen);
      return `<div class="cv-line"><p><span class="sub">${esc(h.when(f.t))}</span> ${l.changed ? `<bdi>${esc(l.changed)}</bdi>` : esc(says(f))}${l.right ? ` ${h.icon("ui-check")}<span class="sub">${esc(h.name(l.by ?? ""))}</span>` : ""}</p>${F["ask"] === `fix:${f.id}` ? `${h.error("fix", "cFix")}${field("cFix", "case_fix", "cv_j_happened", t("cv_j_note_hint"), String(F["case_fix"]))}<div class="acts">${btn(`case_fixed:${f.id}`, "cv_j_save", true)}${btn("ask:", "cancel")}</div>` : l.right || !on ? "" : `<div class="acts">${s ? btn(`show:${s.id}`, "cv_see") : ""}${btn(`case_right:${f.id}`, "cv_j_right", true)}${btn(`ask:fix:${f.id}`, "cv_j_happened")}${btn(`case_out:${f.id}`, "cv_j_leave")}</div>`}</div>`; };
    return `<button class="link" data-act="case:">${h.icon("ui-arrow-left")}${esc(t("back"))}</button><h2>${esc(c.title)}</h2><p class="sub">${facts(h.when(c.opened), h.name(c.by), c.closed ? t(END[c.closed.outcome]) : "")}</p>${c.closed ? noticeHtml(t, { level: "info", text: `${t(END[c.closed.outcome])}: ${c.closed.note}` }) : ""}
      ${offers.length ? `<section class="card" aria-labelledby="j_o"><h3 id="j_o">${esc(t("cv_j_could"))}</h3><p class="sub">${esc(t("cv_j_could_how"))}</p>${offers.map((o) => tile(seen(o.id)!, `<div class="acts">${btn(`case_yes:${o.id}`, "cv_j_same", true)}${btn(`case_no:${o.id}`, "cv_j_other")}</div>`)).join("")}</section>` : on && c.trail.length ? `<p class="sub" role="status">${esc(t("cv_j_wait"))}</p>` : ""}
      ${c.facts.length ? `<section class="card" aria-labelledby="j_w"><h3 id="j_w">${esc(t("cv_j_order"))}</h3>${h.error("story", "j_w")}${S ? `${left ? `<p class="sub">${esc(t("cv_j_story_how"))}</p>` : ""}${c.facts.map(line).join("")}${c.signed ? `<p>${h.icon("ui-check")} ${esc(t("cv_j_signed", { name: [c.signed.by, c.signed.second].filter(Boolean).map((x) => h.name(x!)).join(", "), time: h.when(c.signed.t) }))}</p>${genuine ? "" : noticeHtml(t, { level: "warning", text: t("cv_changed"), how: t("fd_ask_manager") })}` : !left && on ? (h.boss() ? `${two ? choose("cTwo", "case_second", "cv_j_second", String(F["case_second"]), [["", "–"], ...h.staff().filter((p) => p.id !== me()).map((p) => [p.id, p.name] as const)]) : ""}<div class="acts">${btn("case_sign", "cv_j_sign", true)}</div>` : `<p class="sub">${esc(t("fd_ask_manager"))}</p>`) : ""}` : `<ol class="cv-story" data-order="fixed" data-why="steps">${c.facts.map(fact).join("")}</ol>${on ? `<div class="acts">${btn("case_draft", "cv_j_story", true)}${c.trail.length > 1 ? btn(`case_back:${c.trail.at(-1)!}`, "cv_j_not") : ""}</div>` : ""}`}</section>` : ""}
      ${near.length ? `<section class="card" aria-labelledby="j_a"><h3 id="j_a">${esc(t("cv_j_near"))}</h3>${near.map((o) => `<div class="row"><div><strong>${esc(t(o.kind === "sale" ? "cv_j_sale" : o.kind === "gate" ? "cv_j_gate" : "cv_j_door"))}</strong><span class="sub">${facts(h.cam(o.camera), h.when(o.t), o.ref)}</span></div>${btn(`case_add:${o.kind}:${o.ref}`, "cv_j_add")}</div>`).join("")}</section>` : ""}
      ${on ? `<section class="card" aria-label="${esc(t("cv_j_note"))}">${h.error("note", "cNote")}${field("cNote", "case_note", "cv_j_note", t("cv_j_note_hint"), String(F["case_note"]))}<div class="acts">${btn("case_noted", "cv_j_save")}</div></section>` : ""}
      <section class="card" aria-labelledby="j_p"><h3 id="j_p">${esc(t("cv_j_people"))}</h3>${c.people.map((p) => `<div class="row"><div><strong>${esc(p.name)}</strong><span class="sub">${esc(t(PART[p.part]))}</span></div></div>`).join("")}${on ? `${h.error("person", "cPerson")}<div class="two">${field("cPerson", "case_person", "cv_j_pname", "Kofi Mensah", String(F["case_person"]))}${choose("cPart", "case_part", "cv_kind", String(F["case_part"]), CCTV_RULES.cases.parts.map((p) => [p, t(PART[p])] as const))}</div><div class="acts">${btn("case_joined", "cv_j_padd")}</div>` : c.people.length ? "" : `<p class="sub">${esc(t("ga_none"))}</p>`}</section>
      ${on && h.boss() ? `<section class="card" aria-labelledby="j_c"><h3 id="j_c">${esc(t("cv_j_close"))}</h3>${h.error("keep", "j_c")}${c.facts.some((f) => f.camera) ? (c.packs.length ? `<p>${h.icon("ui-check")} ${esc(t("cv_kept"))}</p>` : `<div class="acts">${btn("case_keep", "cv_j_keep")}</div>`) : ""}${F["ask"] === "case_close" ? `${h.error("end", "cEnd")}<div class="two">${choose("cOutc", "case_end", "cv_j_ended", String(F["case_end"]), CCTV_RULES.cases.outcomes.map((o) => [o, t(END[o])] as const))}${field("cEnd", "case_why", "cv_j_note", t("cv_j_note_hint"), String(F["case_why"]))}</div><div class="acts">${btn("case_closed", "cv_j_close", true)}${btn("ask:", "cancel")}</div>` : `<div class="acts">${btn("ask:case_close", "cv_j_close")}</div>`}</section>` : ""}`;
  }

  /** The words of the spoken warning, in the owner's own voice. */
  function voiceHtml(site: string): string {
    const v = h.W().own.voices[site], B = VOICE, saved = v ? `<p>${h.icon("ui-check")} ${esc(t("cv_vo_by", { name: h.name(v.by), n: h.num(Math.round(v.ms / 1000)) }))}</p>` : `<p>${esc(t("cv_vo_none"))}</p>`; if (!h.owner() || !h.voice) return saved;
    if (B.state === "speaking") return `<p role="status"><strong>${esc(t("cv_vo_now", { n: h.num(CCTV_RULES.own.voice_s) }))}</strong></p><p class="sub">${esc(t("cv_vo_say"))}</p><div class="acts">${btn("vo_stop", "cv_vo_stop", true)}</div>`;
    if (B.state === "ready") return `<div class="acts">${btn("vo_use", "cv_vo_use", true)}${btn("vo_hear", "cv_vo_hear")}${btn("vo_rec", "cv_vo_again")}</div>`;
    const first = h.error("voice", "x_s"); return `${saved}${first ? "" : `<p class="sub">${esc(t("cv_vo_say"))}</p>`}${B.state === "quiet" ? noticeHtml(t, { level: "error", text: t("cv_vo_quiet"), how: t("cv_vo_quiet_how") }) : ""}${first}<div class="acts">${btn("vo_rec", v ? "cv_vo_again" : "cv_vo_rec", !v)}</div>`;
  }

  // ---- alerts in the owner's own words, on the site's page
  function ownHtml(site: string): string {
    const { own: O, watch: Q } = h.W(), C = Q.a.c; if (!h.boss()) return ""; const H = O.hours.find((x) => x.site === site), clockOf = (m: number | null | undefined): string => (m === null || m === undefined ? "" : `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
    const times: [string, string][] = [["", "–"], ...Array.from({ length: 48 }, (_, i): [string, string] => [clockOf(i * 30), h.hours(i * 30)])], pick = (key: string, was: number | null | undefined): string => (F[key] === "" ? clockOf(was) : String(F[key]));
    const taught = Q.a.taught.filter((x) => x.wrong >= CCTV_RULES.own.wrong_before && C.camera(x.camera)?.site === site), speakers = C.cameras.filter((c) => c.site === site && c.tools.includes("talk"));
    return `<section class="card" aria-labelledby="x_t"><h3 id="x_t">${esc(t("cv_x_title"))}</h3><p class="sub">${esc(t("cv_x_how"))}</p>${h.error("own", "cOwn")}${field("cOwn", "own_words", "cv_x_label", t("cv_q_hint"), String(F["own_words"]))}<div class="acts">${btn("own_try", "cv_x_try", true)}</div>
      ${O.rules.filter((r) => r.site === site).map((r) => { const n = r.tried?.hits.length ?? 0, many = n > CCTV_RULES.own.many_a_day * CCTV_RULES.own.try_days; return `<div class="cv-line"><p><strong><bdi>${esc(r.text)}</bdi></strong> <span class="sub">${facts(t("cv_q_got", { what: h.said(r.q) }), t(r.on ? "cv_x_is_on" : "cv_x_is_off"))}</span></p>${r.tried ? `<p>${esc(t("cv_x_would", { n: h.num(n) }))}</p>` : ""}${many && !r.on ? `<p>${esc(t("cv_x_many"))}</p>` : ""}${TRY === r.id ? r.tried!.hits.slice(0, 4).map((x) => tile(seen(x)!, "")).join("") : ""}<div class="acts">${r.on ? btn(`own_off:${r.id}`, "cv_x_off") : r.tried ? btn(`own_on:${r.id}`, "cv_x_on", true) : ""}${btn(`own_again:${r.id}`, "cv_x_try")}${btn(`own_del:${r.id}`, "cv_x_remove")}</div></div>`; }).join("")}</section>
      <section class="card" aria-labelledby="x_h"><h3 id="x_h">${esc(t("cv_x_hours"))}</h3><div class="two">${choose("cOpenBy", "own_open", "cv_x_open_by", pick("own_open", H?.open_by), times, 'data-order="fixed" data-why="time_size"')}${choose("cCloseBy", "own_close", "cv_x_close_by", pick("own_close", H?.close_by), times, 'data-order="fixed" data-why="time_size"')}</div><div class="acts">${btn("own_hours", "cv_j_save")}</div></section>
      ${speakers.length ? `<section class="card" aria-labelledby="x_s"><h3 id="x_s">${esc(t("cv_x_speak"))}</h3><p class="sub">${esc(t("cv_x_speak_how"))}</p>${voiceHtml(site)}${speakers.map((c) => `<div class="row"><div><strong>${esc(h.cam(c.id))}</strong><span class="sub">${esc(t(O.speak[c.id] ? "cv_x_is_on" : "cv_x_is_off"))}</span></div>${h.owner() ? btn(`own_speak:${c.id}`, O.speak[c.id] ? "cv_x_off" : "cv_x_on") : ""}</div>`).join("")}</section>` : ""}
      ${taught.length ? `<section class="card" aria-labelledby="x_l"><h3 id="x_l">${esc(t("cv_x_learn"))}</h3><p class="sub">${esc(t("cv_x_learn_how"))}</p>${taught.map((x) => `<div class="row"><div><strong>${esc(h.cam(x.camera))}</strong><span class="sub">${facts(t("cv_was_false"), t("cv_times", { n: h.num(x.wrong) }))}</span></div>${btn(`own_forget:${x.camera}`, "cv_x_forget")}</div>`).join("")}</section>` : ""}`;
  }
  const minutes = (v: string): number | null => (/^\d\d:\d\d$/.test(v) ? Number(v.slice(0, 2)) * 60 + Number(v.slice(3)) : null);
  const wipe = (...k: string[]): void => { for (const x of k) F[x] = ""; };
  /** True when the button was one of these. site: the site the desk is on. */
  function act(k: string, v: string, x: string, site: string): boolean {
    const { cases: Q, own: O } = h.W(), done = (at: string, r: CmRes, ...clean: string[]): void => { if (r.ok) { wipe(...clean); F["ask"] = ""; } else h.no(at, r); };
    if (k === "case") { h.open(v); F["ask"] = ""; wipe("case_note", "case_person", "case_fix", "case_why", "case_second"); }
    else if (k === "case_new") { const r = Q.start({ site, title: String(F["case_title"]) }, me()); if (r.ok) { h.open(r.id!); wipe("case_title"); } else h.no("case", r); }
    else if (k === "case_yes" || k === "case_no") Q.answer(h.at(), v, k === "case_yes", me());
    else if (k === "case_back") Q.back(h.at(), v, me());
    else if (k === "case_add") Q.add(h.at(), { kind: v as "sale", ref: x }, me());
    else if (k === "case_noted") done("note", Q.note(h.at(), String(F["case_note"]), me()), "case_note");
    else if (k === "case_joined") done("person", Q.person(h.at(), { name: String(F["case_person"]), part: F["case_part"] as CsPart, note: "" }, me()), "case_person");
    else if (k === "case_draft") Q.draft(h.at(), me());
    else if (k === "case_right") Q.check(h.at(), v, true, "", me());
    else if (k === "case_fixed") done("fix", Q.check(h.at(), v, false, String(F["case_fix"]), me()), "case_fix");
    else if (k === "case_out") Q.leaveOut(h.at(), v, me());
    else if (k === "case_sign") done("story", Q.sign(h.at(), me(), String(F["case_second"]) || null), "case_second");
    else if (k === "case_keep") done("keep", Q.keep(h.at(), me()));
    else if (k === "case_closed") done("end", Q.close(h.at(), F["case_end"] as CsOutcome, String(F["case_why"]), me()), "case_why");
    else if (k === "own_try") { const q = ckRead(String(F["own_words"]), h.lang()); if (ckEmpty(q)) h.tell("own", "cv_q_none", "cv_q_none_how"); else { const r = O.add({ site, text: String(F["own_words"]), lang: h.lang() }, me()); if (r.ok) { O.try(r.id!, me()); TRY = r.id!; wipe("own_words"); } else if (r.why === "not_understood") h.tell("own", "cv_q_none", "cv_q_none_how"); else h.no("own", r); } }
    else if (k === "own_again") { O.try(v, me()); TRY = TRY === v ? "" : v; }
    else if (k === "own_on") { O.turn(v, true, me(), true); TRY = ""; }          // the number of calls and the warning are shown beside this button
    else if (k === "own_off") O.turn(v, false, me());
    else if (k === "own_del") O.remove(v, me());
    else if (k === "own_speak") { if (O.setSpeak(v, !O.speak[v], me()).why === "record_first") h.tell("voice", "cv_vo_first", "cv_vo_say"); }
    else if (k === "vo_rec") { VOICE.drop(); h.voice?.(VOICE); } else if (k === "vo_stop") VOICE.end(); else if (k === "vo_hear") VOICE.play();
    else if (k === "vo_use") { if (VOICE.wav && O.setVoice(site, { ms: VOICE.ms, wav: VOICE.wav }, me()).ok) VOICE.drop(); }
    else if (k === "own_forget") h.W().watch.a.forget(v, me());
    else if (k === "own_hours") { const was = O.hours.find((q) => q.site === site), val = (key: string, old: number | null | undefined): number | null => (F[key] === "" ? old ?? null : minutes(String(F[key]))); O.setHours(site, val("own_open", was?.open_by), val("own_close", was?.close_by), me()); wipe("own_open", "own_close"); }
    else return false;
    return true;
  }
  /** Follow a sighting: a case of its own begins with it. */
  function follow(id: string): boolean { const s = seen(id); if (!s) return false; const C = h.W().watch.a.c, r = h.W().cases.start({ site: C.camera(s.camera)!.site, title: [h.what(s), h.colour(s), h.clock(s.from)].filter(Boolean).join(" · "), seen: id }, me()); if (r.ok) h.open(r.id!); return r.ok; }
  /** Puts the desk in a state to look at, on the sample (the panel beside every LynkCCTV screen). */
  function stage(k: string, site: string): void {
    const { cases: Q, own: O, watch: W } = h.W(), s = W.seen.find((x) => x.kind === "person")!, yes = (): void => { for (let i = 0; i < 3; i++) { const o = Q.offers(h.at(), me())[0]; if (o) Q.answer(h.at(), o.id, true, me()); } };
    if (k === "case_name_empty") act("case_new", "", "", site);
    else if (k.startsWith("case_")) { follow(s.id); if (k === "case_offers") return; yes(); for (const o of Q.around(h.at())) Q.add(h.at(), o, me()); Q.note(h.at(), t("cv_j_note_hint"), me()); Q.person(h.at(), { name: "Kofi Mensah", part: "saw_it", note: "" }, me()); if (k === "case_facts") return; Q.draft(h.at(), me()); const c = mine()!; if (k === "case_story") return; if (k === "case_wrong") { F["ask"] = `fix:${c.facts[0]!.id}`; act("case_fixed", c.facts[0]!.id, "", site); return; }
      c.facts.forEach((f, i) => Q.check(c.id, f.id, i !== 1, i === 1 ? t("cv_j_note_hint") : "", me())); if (k === "case_ready") return; Q.keep(c.id, me()); Q.sign(c.id, me(), h.staff().find((p) => p.id !== me())?.id ?? null); if (k === "case_signed") return; F["ask"] = "case_close"; if (k === "case_ending") { act("case_closed", "", "", site); return; } F["case_why"] = t("cv_j_note_hint"); act("case_closed", "", "", site); }
    else if (k === "own_signed_wrong" || k === "own_signed_other") {
      const C = W.a.c, c = C.cameras.find((x) => x.signer)!, end = Math.floor(Date.now() / 1000), code = "0f".repeat(32);
      C.piece({ camera: c.id, start: end - 60, end, bytes: 10, digest: code, signed: k === "own_signed_wrong" ? "changed" : "right" }); if (k === "own_signed_other") { C.trustSigner(c.id, c.signer!.certificate, me() === "g1" ? "o1" : me()); c.signer = { ...c.signer!, certificate: code }; }
    }
    else if (k.startsWith("own_voice_")) {
      delete O.voices[site]; const c = W.a.c.cameras.find((x) => x.tools.includes("talk")); if (k === "own_voice_first" && c) act("own_speak", c.id, "", site); if (k === "own_voice_now") VOICE.state = "speaking"; if (k === "own_voice_quiet") VOICE.state = "quiet";
      if (k === "own_voice_ready") { VOICE.wav = voWav([new Float32Array(8000)], 8000); VOICE.ms = 4000; VOICE.state = "ready"; }
    }
    else if (k === "own_empty") { F["own_words"] = "…"; act("own_try", "", "", site); }
    else { F["own_words"] = `${t("ga_c_car")}`; act("own_try", "", "", site); if (k === "own_on") { act("own_on", O.rules[0]!.id, "", site); W.a.taught = [{ camera: s.camera, kind: "person", cell: "5:8", wrong: 3, most: 68 }]; } }
  }
  return { view: (): string => { const c = mine(); return c ? caseHtml(c) : listHtml(); }, ownHtml, act, follow, reset: (): void => { TRY = ""; VOICE.drop(); }, stage,
    live: (): unknown => { const c = mine(); return c ? h.W().cases.offers(c.id, me()).map((o) => o.id) : 0; } };
}
