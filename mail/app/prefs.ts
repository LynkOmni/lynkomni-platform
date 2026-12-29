/** The settings of the mail app in groups, as people know them from their phone: the name, what is chosen now under it, and a tick where it is only on or off. Only what works stands here. Also the few answers people look for most. */
import { esc, type Look } from "./app.js";
import type { Word } from "./words.js";
type T = (w: Word, x?: Record<string, string | number>) => string;
export interface PrefsHost { t: T; i: (n: string) => string; look: Look; computer: boolean; /** Sign-in, rules and the rest live on the server. */ asks: boolean; email: string; runs: boolean; sort: { how: "tabs" | "first" | "plain"; tabs: string[] } | null; sounds: { notification_sounds: boolean; vibration: boolean }; /** Alerts while the app is closed. */ closed: string; /** What the server says of the automatic answer and the signature, once it is known. */ away: boolean | null; /** Read receipts: ask, always or never; empty while it is not known. */ seen: string; sign: string | null; hours: string; /** Help with writing and reading: whether it can be switched, is on, and what is left. */ smart: { on: boolean; can: boolean; says: string } | null; /** Whether the emails of this person's own mailbox stand on customers' pages; null where there is no such page. */ page: boolean | null; /** Mail kept on this device. */ stay: { days: number; files: boolean; says: string } | null }
const SECS = [5, 10, 20, 30];
/** What can be chosen for each setting, in its order. */
export const CHOICES: Partial<Record<keyof Look, [string, Word][]>> = {
  theme: [["auto", "t_auto"], ["light", "t_light"], ["dark", "t_dark"]], density: [["roomy", "dn_roomy"], ["tight", "dn_tight"]], text: [["small", "tx_small"], ["normal", "tx_normal"], ["large", "tx_large"], ["huge", "tx_huge"]], pane: [["none", "pn_none"], ["right", "pn_right"], ["below", "pn_below"]],
  alerts: [["all", "al_all"], ["vip", "al_vip"], ["none", "al_none"]], pictures: [["ask", "ps_ask"], ["show", "ps_show"]], data: [["auto", "wk_auto"], ["on", "quiet_on"], ["off", "quiet_off"]], answer: [["one", "reply"], ["all", "reply_all"]], undo: SECS.map((n) => [String(n), "secs"]) };
const NAMES: Partial<Record<keyof Look, Word>> = { theme: "theme", density: "density", text: "tx", pane: "pane", alerts: "al", pictures: "pf_images", data: "wk", answer: "pf_answer", undo: "undo_time" }, SAYS: Partial<Record<keyof Look, Word>> = { data: "wk_note", answer: "pf_answer_say" };
const TABS: Record<string, Word> = { main: "ta_main", offers: "ta_offers", social: "ta_social", updates: "ta_updates", forums: "ta_forums" };
export const nameOf = (t: T, k: keyof Look, v: string): string => t(CHOICES[k]!.find(([x]) => x === v)?.[1] ?? CHOICES[k]![0]![1], { n: v });

export function prefsHtml(h: PrefsHost): string {
  const { t, look } = h, say = (s: string): string => s ? `<small>${s}</small>` : "";
  const go = (act: string, v: string, name: string, under = "", cls = ""): string => `<button type="button" class="setrow ${cls}" data-act="${act}" data-v="${v}"><span><b>${name}</b>${say(under)}</span></button>`;
  const pick = (k: keyof Look): string => go("choose", k, t(NAMES[k]!), nameOf(t, k, String(look[k])));
  const tick = (act: string, v: string, on: boolean, name: string, under = ""): string => `<button type="button" class="setrow" role="switch" aria-checked="${on}" data-act="${act}" data-v="${v}"><span><b>${name}</b>${say(under)}</span><span class="onoff">${on ? h.i("check") : ""}</span></button>`;
  const group = (w: Word, rows: string[]): string => { const l = rows.filter(Boolean); return l.length ? `<section class="setgroup" data-order="fixed" data-why="most_used"><h3>${t(w)}</h3>${l.join("")}</section>` : ""; };
  const sort = h.sort, how: Word = sort?.how === "tabs" ? "td_tabs" : sort?.how === "first" ? "td_first" : "td_plain", s = (k: "notification_sounds" | "vibration"): string => `${k}:${h.sounds[k] ? 0 : 1}`;
  if (look.simple) return [
    group("pf_look", [tick("fewer", "0", true, t("sm"), t("sm_say")), pick("theme"), pick("text")]),
    group("pf_alerts", [pick("alerts"), tick("sound", s("notification_sounds"), h.sounds.notification_sounds, t("snd_sound"), t("pf_sound"))]),
    group("sd_help", [go("helpme", "", t("pf_help"), t("pf_help_say")), h.asks ? go("security", "", t("security"), t("security_say")) : ""]),
  ].join("");
  return [
    group("account", [h.asks ? go("security", "", t("security"), t("security_say")) : "", h.asks ? go("tools", "home", t("tl_title"), t("tl_say"), "toolsgo") : "", h.asks && h.runs ? go("firm", "", t("fm_title"), t("pf_firm")) : ""]),
    group("pf_look", [tick("fewer", look.simple ? "0" : "1", look.simple, t("sm"), t("sm_say")), pick("theme"), pick("text"), pick("density"), h.computer ? pick("pane") : ""]),
    group("inbox", !h.asks ? [] : [go("tidy", "sorting", t("pf_type"), sort ? t(how) : ""), sort?.how === "tabs" ? go("tidy", "sorting", t("pf_tabs"), sort.tabs.map((x) => t(TABS[x] ?? "ta_main")).join(", ")) : "", go("tools", "labels", t("pf_labels"), t("tl_labels_say")), go("tools", "rules", t("tl_rules"), t("tl_rules_say")), go("tidy", "news", t("sd_news"), t("td_news_say"))]),
    group("pf_alerts", [pick("alerts"), h.closed === "on" || h.closed === "off" ? tick("closed", h.closed === "on" ? "0" : "1", h.closed === "on", t("cl"), t("cl_say")) : h.closed && h.closed !== "off_server" ? `<p class="hint">${t(`cl_${h.closed}` as Word)}</p>` : "", tick("sound", s("notification_sounds"), h.sounds.notification_sounds, t("snd_sound"), t("pf_sound")), tick("sound", s("vibration"), h.sounds.vibration, t("snd_buzz")), tick("set", `quiet:${look.quiet ? 0 : 1}`, look.quiet, t("quiet"), t("quiet_note")), look.quiet ? h.hours : "", look.quiet ? tick("set", `hold:${look.hold ? 0 : 1}`, look.hold, t("hush_set")) : ""]),
    group("pf_write", [pick("answer"), h.asks ? go("tools", "signs", t("signature"), h.sign === null ? t("tl_signs_say") : h.sign ? esc(h.sign) : t("pf_not_set")) : "", h.asks ? go("tools", "templates", t("tl_templates"), t("tl_templates_say")) : "", h.asks ? go("tools", "auto", t("tl_auto"), h.away === null ? t("tl_auto_say") : t(h.away ? "quiet_on" : "quiet_off")) : "", pick("undo"), tick("set", `spell:${look.spell === false ? 1 : 0}`, look.spell !== false, t("sk_spell"), t("sk_spell_say")), h.seen ? go("seenpick", "", t("rr_set"), t(h.seen === "ask" ? "rr_ask_me" : `rr_${h.seen}` as Word)) : ""]),
    group("ht_title", [!h.smart ? "" : h.smart.can ? tick("ht_set", h.smart.on ? "0" : "1", h.smart.on, t("ht_on"), h.smart.says) : `<p class="hint">${h.smart.says}</p>`, h.smart?.on ? `<p class="hint">${t("ht_private")}</p>` : ""]),
    group("pf_data", [h.stay ? go("keptpick", "", t("kp"), h.stay.says) : "", h.stay?.days ? tick("keptfiles", h.stay.files ? "0" : "1", h.stay.files, t("kp_files"), t("kp_files_say")) : "", pick("pictures"), pick("data"), h.page === null ? "" : tick("mypage", h.page ? "0" : "1", h.page, t("oz_page_me"), t("oz_page_me_say"))]),
    group("sd_help", [go("helpme", "", t("pf_help"), t("pf_help_say"))]),
    h.computer ? `<section class="setgroup"><h3>${t("keys")}</h3><dl class="keys">${([["C", "k_c"], ["/", "k_s"], ["J K", "k_jk"], ["Enter", "k_o"], ["U", "k_u"], ["E", "k_e"], ["#", "k_d"], ["R", "k_r"], ["A", "k_a"], ["F", "k_f"], ["X", "k_x"], ["S", "k_star"]] as [string, Word][]).map(([a, w]) => `<dt>${a}</dt><dd>${t(w)}</dd>`).join("")}</dl></section>` : "",
  ].join("");
}
/** One setting with everything that can be chosen for it. */
export function choiceHtml(t: T, i: (n: string) => string, look: Look, k: keyof Look): string {
  return `<div class="menu pickone" data-k="${k}" role="menu" aria-label="${t(NAMES[k]!)}" data-order="fixed" data-why="${k === "text" || k === "undo" ? "time_size" : "most_used"}"><h2>${t(NAMES[k]!)}</h2>${SAYS[k] ? `<p class="hint">${t(SAYS[k]!)}</p>` : ""}${CHOICES[k]!.map(([v, w]) => { const on = String(look[k]) === v; return `<button type="button" role="menuitemradio" aria-checked="${on}" data-act="set" data-v="${k}:${v}">${on ? i("check") : `<span class="i"></span>`}<span>${t(w, { n: v })}</span></button>`; }).join("")}</div>`;
}
/** Whether a sender who asks learns that the email was read. */
export const seenHtml = (t: T, i: (n: string) => string, now: string): string => `<div class="menu pickone" data-k="seen" role="menu" aria-label="${t("rr_set")}" data-order="fixed" data-why="most_used"><h2>${t("rr_set")}</h2><p class="hint">${t("rr_set_say")}</p>${(["ask", "always", "never"] as const).map((v) => `<button type="button" role="menuitemradio" aria-checked="${v === now}" data-act="seenset" data-v="${v}">${v === now ? i("check") : `<span class="i"></span>`}<span>${t(v === "ask" ? "rr_ask_me" : `rr_${v}`)}</span></button>`).join("")}</div>`;
const HELP = ["find", "undo", "news", "late", "away", "lost"] as const;
export const helpHtml = (t: T): string => HELP.map((k) => `<details class="helpq"><summary>${t(`hp_${k}`)}</summary><p>${t(`hp_${k}_a`)}</p></details>`).join("");
