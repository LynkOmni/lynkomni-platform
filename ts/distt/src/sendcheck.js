/** READY TO SEND (the owner, 29 December 2026: "all mandatory conditions must be fulfilled with alerts, warning, errors, attention given
 *  and what to do"): the one gate in front of every Send, Save and Submit. A form is any part with data-form; what must be filled in or
 *  chosen carries data-must (with data-must-if="other=value" when it depends on another answer, data-must-say for its own words); the
 *  button carries data-send. The button can always be pressed: with something missing nothing is sent, every missing field says so at
 *  its place with what to do, the list stands above the button and the cursor goes to the first. A second press of the same button
 *  within a moment is not a second sending. The service's own rules and the cloud check again. Messages are drawn only by errorbox.ts.
 *  Under every form, marked or not, hangs a net: a main button pressed with an empty box beside it, after which nothing on the screen
 *  changed, says what to fill in (data-send="off" where the empty box has nothing to do with the button).
 *  Words: web/fields (prefix fd_must). Styles: web/shell/sendcheck.css. */
import { noticeHtml, summaryHtml } from "./errorbox.js";
export const SEND_AGAIN_MS = 800;
const SF_WORD = { type: "fd_must_type", choose: "fd_must_choose", tick: "fd_must_tick", file: "fd_must_file" };
/** What still stands between this form and sending it, in the order of the form. */
export const sendMissing = (t, fields) => fields.filter((f) => f.applies && f.empty).map((f) => ({ id: f.id, label: f.label, text: f.say ?? t(SF_WORD[f.kind]) }));
/** The list above the button: each line names its field and what to do, and takes the person there. */
export const sendListHtml = (t, missing) => summaryHtml(t, missing.map((m) => ({ field: m.id, text: `${m.label}: ${m.text}` })));
const sfBox = (e) => e.matches("input,select,textarea");
const sfEmpty = (e) => { if (!sfBox(e))
    return !e.querySelector("input:checked,[aria-checked=true],[aria-pressed=true],[aria-selected=true]"); if (e instanceof HTMLInputElement && (e.type === "checkbox" || e.type === "radio"))
    return !e.checked; return !e.value.trim(); };
const sfKind = (e) => (!sfBox(e) || e instanceof HTMLSelectElement || e.type === "radio" ? "choose" : e.type === "checkbox" ? "tick" : e.type === "file" ? "file" : "type");
function sfLabel(e, root) {
    const l = e.id ? [...root.querySelectorAll("label")].find((x) => x.htmlFor === e.id) : undefined, from = l ?? e.closest("label") ?? e.querySelector("legend"), own = from?.querySelector(":scope > span") ?? from, copy = own?.cloneNode(true);
    copy?.querySelectorAll(".sf-req,.nm-tip,small,select,input").forEach((x) => x.remove());
    return (copy?.textContent ?? e.getAttribute("aria-label") ?? "").replace(/\s+/g, " ").trim().replace(/[:*]$/, "");
}
function sfApplies(e, form) {
    if (e.disabled || e.closest("[hidden]"))
        return false;
    const on = e.dataset["mustIf"];
    if (!on)
        return true;
    const [id = "", want = ""] = on.split("="), other = form.querySelector(`#${CSS.escape(id)}`);
    return !!other && (other.type === "checkbox" ? String(other.checked) : other.value) === want;
}
let sfN = 0;
export function sendFields(form) {
    return [...form.querySelectorAll("[data-must]")].map((e) => { if (!e.id)
        e.id = `sf-${++sfN}`; const say = e.dataset["mustSay"]; return { id: e.id, label: sfLabel(e, form), kind: sfKind(e), empty: sfEmpty(e), applies: sfApplies(e, form), ...(say ? { say } : {}) }; });
}
const sfAt = (id) => document.getElementById(`${id}-must`);
function sfClear(form) { form.querySelectorAll(".sf-note,.sf-list").forEach((x) => x.remove()); form.querySelectorAll("[data-sf-marked]").forEach((x) => { x.removeAttribute("data-sf-marked"); x.removeAttribute("aria-invalid"); }); }
/** Says before anybody starts which fields are required, in words, beside each label. Called after every draw. */
export function sendMarks(root, t) {
    for (const e of root.querySelectorAll("[data-form] [data-must]")) {
        const l = (e.id ? [...root.querySelectorAll("label")].find((x) => x.htmlFor === e.id) : undefined) ?? e.closest("label") ?? e.querySelector("legend");
        if (!l || l.querySelector(".sf-req"))
            continue;
        const s = document.createElement("span");
        s.className = "sf-req";
        s.textContent = t("fd_must");
        (l.querySelector(":scope > span") ?? l).append(" ", s);
        if (sfBox(e))
            e.setAttribute("aria-required", "true");
    }
}
/** Says at each field what to do, lists them above the button when there are several, and goes to the first. */
function sfSay(missing, b, t) {
    sfClear(b.closest("[data-form]") ?? sfScreen());
    for (const m of missing) {
        const f = document.getElementById(m.id);
        f.setAttribute("aria-invalid", "true");
        f.setAttribute("data-sf-marked", "");
        (f.closest("label,.lo-eyebox,.lf-phone") ?? f).insertAdjacentHTML("afterend", noticeHtml(t, { level: "error", id: `${m.id}-must`, text: m.label || t("fd_must"), how: m.text, cls: "sf-note" }));
    }
    if (missing.length > 1)
        (b.parentElement ?? b).insertAdjacentHTML("beforebegin", `<div class="sf-list">${sendListHtml(t, missing)}</div>`);
    const first = document.getElementById(missing[0].id);
    (sfBox(first) ? first : first.querySelector("input,button,[tabindex]") ?? first).focus();
}
/** The net: how long a button may take to show something, and the boxes that belong to it. */
export const SEND_NET_MS = 400;
const sfScreen = () => document.getElementById("screen") ?? document.body;
const sfSeen = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 || !!e.closest(".lo-chooser"); };
function sfBeside(b) {
    if (!/(^|[\s-])(primary|main|go)(\s|$)/.test(b.className) || b.closest("[role=dialog],nav"))
        return [];
    const S = sfScreen();
    for (let p = b.parentElement, n = 0; p && p !== S && n < 5; p = p.parentElement, n += 1) {
        const all = [...p.querySelectorAll("input:not([type=checkbox],[type=radio],[type=hidden],[type=range],[type=file]),textarea,select")].filter((e) => !e.disabled && !e.closest("[hidden]"));
        if (all.length)
            return all.filter((e) => sfEmpty(e) && !e.dataset["optional"] && !!(e.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) && sfSeen(e));
    }
    return [];
}
function sfNet(b, t) {
    if (!sfBeside(b).length)
        return;
    const S = sfScreen(), act = b.dataset["act"], look = () => `${S.textContent}|${document.querySelectorAll("[role=dialog],dialog[open]").length}|${location.hash}`, was = look();
    setTimeout(() => {
        if (look() !== was)
            return;
        const now = b.isConnected ? b : S.querySelector(`button[data-act="${CSS.escape(act)}"]`);
        if (!now)
            return;
        const empty = sfBeside(now);
        if (!empty.length)
            return;
        empty.forEach((e) => { if (!e.id)
            e.id = `sf-${++sfN}`; });
        sfSay(empty.map((e) => ({ id: e.id, label: sfLabel(e, S), text: t()(SF_WORD[sfKind(e)]) })), now, t());
    }, SEND_NET_MS);
}
/** Once per page. */
export function wireSends(root, t) {
    let last = "", at = 0;
    root.addEventListener("click", (ev) => {
        const b = ev.target?.closest?.("[data-send]"), form = b?.closest("[data-form]");
        if (!b || !form)
            return;
        const stop = () => { ev.preventDefault(); ev.stopImmediatePropagation(); }, missing = sendMissing(t(), sendFields(form));
        sfClear(form);
        if (missing.length) {
            stop();
            sfSay(missing, b, t());
            return;
        }
        const key = b.dataset["act"] ?? b.id, now = Date.now();
        if (key && key === last && now - at < SEND_AGAIN_MS) {
            stop();
            return;
        }
        last = key;
        at = now;
    }, true);
    const mended = (ev) => {
        const e = ev.target?.closest?.("[data-sf-marked]");
        if (!e || sfEmpty(e))
            return;
        const form = e.closest("[data-form]") ?? sfScreen();
        e.removeAttribute("data-sf-marked");
        e.removeAttribute("aria-invalid");
        sfAt(e.id)?.remove();
        const list = form?.querySelector(".sf-list");
        if (!form || !list)
            return;
        const left = form.matches("[data-form]") ? sendMissing(t(), sendFields(form)) : [...form.querySelectorAll("[data-sf-marked]")].map((x) => ({ id: x.id, label: sfLabel(x, form), text: t()(SF_WORD[sfKind(x)]) }));
        if (left.length)
            list.innerHTML = sendListHtml(t(), left);
        else
            list.remove();
    };
    root.addEventListener("click", (ev) => { const b = ev.target?.closest?.("button[data-act]"); if (b && b.dataset["send"] === undefined)
        sfNet(b, t); }, true);
    root.addEventListener("input", mended, true);
    root.addEventListener("change", mended, true);
}
