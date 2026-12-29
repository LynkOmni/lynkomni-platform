/** The screens of the paper table (ts/src/votepaper.ts) on LynkKiosk: scanning a pile, the paper two people look at, and the check by hand. What was
 *  voted is never shown. Words pb_ in web/votestation; acts and inputs start with pb:. */
import { noticeHtml } from "./errorbox.js";
import type { LivePaperTable, PbSay } from "./votepaper.js";
import { PAPER } from "./votepaper.js";
import type { VsLook } from "./votestationview.js";

export interface PbForm { count: string; number: string; bad: string; pick: string; says: PbSay[]; last: boolean | null; checking: boolean }
export const pbForm = (): PbForm => ({ count: "", number: "", bad: "", pick: "", says: [], last: null, checking: false });
const PB_WHO = ["pb_first", "pb_second", "pb_third"] as const;
const pbBtn = (L: VsLook, act: string, word: string, cls = "primary"): string => `<p class="kg-row"><button type="button" class="${cls}" data-act="pb:${act}">${L.esc(L.t(word))}</button></p>`;
const pbRow = (L: VsLook, word: string, n: number, sum = false): string => `<div${sum ? ' class="vs-sum"' : ""}><dt>${L.esc(L.t(word))}</dt><dd>${L.esc(L.num(n))}</dd></div>`;
function pbField(L: VsLook, id: "count" | "number", label: string, how: string, value: string, bad: string): string {
  const { t, esc } = L; return `<label class="fld" for="pb-${id}"><span>${esc(label)}</span><input id="pb-${id}" type="text" inputmode="numeric" autocomplete="off" dir="ltr" data-in="pb:${id}" aria-label="${esc(label)}" placeholder="${id === "count" ? "50" : "4718 2931"}" value="${esc(value)}"></label><p class="note">${esc(how)}</p>${bad ? noticeHtml(t, { level: "error", field: `pb-${id}`, text: bad, how }) : ""}`;
}
/** One person says what is on the paper: a choice, nothing, or why it does not count. */
function pbAsk(L: VsLook, choices: readonly string[], who: number, pick: string, aside: boolean, third: boolean): string {
  const { t, esc } = L, one = (v: string, name: string): string => `<button type="button" class="secondary${pick === v ? " on" : ""}" aria-pressed="${pick === v}" data-act="pb:pick:${v}">${pick === v ? L.icon("ui-check") : ""}<span dir="auto">${esc(name)}</span></button>`;
  return `${third ? noticeHtml(t, { level: "warning", text: t("pb_not_agree"), how: t("pb_third") }) : ""}<h3>${esc(t(PB_WHO[Math.min(who, 2)]!))}</h3><div class="pb-picks" role="group" aria-label="${esc(t(PB_WHO[Math.min(who, 2)]!))}">${choices.map((c, i) => one(String(i), c)).join("")}${one("blank", t("pb_blank"))}</div>
    ${aside ? `<div class="pb-picks" role="group" aria-label="${esc(t("vs_aside"))}">${PAPER.aside.map((a) => one(a, t(`pb_a_${a}`))).join("")}</div>` : ""}${pick ? pbBtn(L, "say", "pb_confirm") : ""}`;
}
export function pbTableHtml(T: LivePaperTable, f: PbForm, choices: readonly string[], L: VsLook): string {
  const { t, esc, num } = L, wrap = (h: string): string => `<div class="vs vs-sheet" data-wait-area data-shape="form">${h}</div>`, p = T.pile(), g = T.figures();
  if (f.checking) {
    if (!T.seed) return wrap(pbField(L, "number", t("pb_number"), t("pb_number_how", { n: num(PAPER.draw_least) }), f.number, f.bad ? t("pb_number") : "") + pbBtn(L, "draw", "pb_draw"));
    const id = T.todo()[0], said = f.last === null ? "" : f.last ? noticeHtml(t, { level: "success", text: t("pb_same") }) : noticeHtml(t, { level: "warning", text: t("pb_wrong"), how: t("pb_wrong_how") });
    if (!id) return wrap(T.again.size ? noticeHtml(t, { level: "warning", text: t("pb_wrong"), how: t("pb_held") }) : noticeHtml(t, { level: "success", text: t("pb_all_same", { n: num(T.read.size) }) }));
    const [pile = "", n = ""] = id.split("|"); return wrap(`${said}<p><strong>${esc(t("pb_take", { n: num(Number(n)), pile: num(Number(pile)) }))}</strong></p>${pbAsk(L, choices, f.says.length, f.pick, false, f.says.length === 2)}`);
  }
  if (p?.state === "open") {
    const at = `<h3>${esc(t("pb_paper", { n: num(Math.min(p.papers.length + 1, p.count)), all: num(p.count) }))}</h3>`; if (!T.waiting) return wrap(`${at}<p class="note">${L.icon("ui-lock")}<span>${esc(t("pb_secret"))}</span></p>${pbBtn(L, "run", "pb_go_on")}`);
    return wrap(`${at}<p>${esc(t("pb_look"))}</p>${pbAsk(L, choices, T.says.length, f.pick, true, T.says.length === 2)}`);
  }
  if (p?.state === "differs") return wrap(noticeHtml(t, { level: "warning", text: t("pb_differs", { n: num(p.count), m: num(p.papers.length) }), how: t("pb_again") }) + pbBtn(L, "redo", "pb_redo"));
  const table = `<dl>${pbRow(L, "pb_given", g.given)}${pbRow(L, "pb_counted", g.counted)}${pbRow(L, "vs_aside", g.aside)}${pbRow(L, "pb_back", g.back)}${pbRow(L, "pb_missing", g.missing, true)}</dl>`;
  return wrap(`${p ? noticeHtml(t, { level: "success", text: t("pb_done", { n: num(p.count) }) }) : ""}${table}${g.missing > 0 ? pbField(L, "count", t("pb_pile"), t("pb_pile_how"), f.count, f.bad ? t("pb_pile") : "") + pbBtn(L, "start", "pb_start") : pbBtn(L, "check", "pb_check")}`);
}
export function pbAct(a: string, T: LivePaperTable, f: PbForm, options: number): boolean {
  const [x, what = "", v = ""] = a.split(":"); if (x !== "pb") return false; const clear = (): void => { f.pick = ""; f.bad = ""; };
  const mine = (n: number): PbSay => ({ who: PB_WHO[Math.min(n, 2)]!, values: /^\d+$/.test(f.pick) ? Array.from({ length: options }, (_, i) => (i === Number(f.pick) ? 1 : 0)) : f.pick === "blank" ? Array.from({ length: options }, () => 0) : null, aside: /^\d+$|^blank$/.test(f.pick) ? null : f.pick });
  if (what === "start") { f.bad = /^\d{1,4}$/.test(f.count.trim()) ? T.start(Number(f.count)) ?? "" : "count"; if (!f.bad) f.count = ""; }
  else if (what === "run") T.run(PAPER.batch_most); else if (what === "redo") { T.redo(); clear(); } else if (what === "pick") f.pick = v; else if (what === "check") { f.checking = true; clear(); }
  else if (what === "draw") f.bad = T.throwNumber(f.number) ? "" : "number";
  else if (what === "say" && f.pick && !f.checking) { const r = T.say(...((m) => [m.who, m.values, m.aside] as const)(mine(T.says.length))); clear(); if (r.done) T.run(PAPER.batch_most); }
  else if (what === "say" && f.pick) { const id = T.todo()[0]; f.says.push(mine(f.says.length)); clear(); if (id) { const r = T.hand(id, f.says); if (r !== null) { f.last = r; f.says = []; } else if (f.says.length > 2) f.says = []; else f.last = null; } }
  return true;
}
export const pbInput = (f: PbForm, k: string, v: string): boolean => { if (k === "pb:count") f.count = v.slice(0, 4); else if (k === "pb:number") f.number = v.slice(0, 24); else return false; return true; };
