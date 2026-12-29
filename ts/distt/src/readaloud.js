/** Read this aloud (build section 6; LynkSafety gap safer_words, blueprint 71 read-aloud): one button that reads a text in the reader's
 *  language with the device's own voice, online or offline. It starts only when the person presses it and stops with the same button,
 *  when something else is read or when the page changes. Names are spoken by their spoken form. A device with no voice for the language
 *  says so. It follows the person's own volume (Sounds and vibration).
 *  Nothing is recorded and nothing leaves the device. Words: ra_ (web/shell). Acts: ra:<id>. */
import { allNames, labelText, speakable } from "./names.js";
import { noticeHtml } from "./errorbox.js";
import { loadPrefs } from "./soundprefs.js";
import { keepValue, keptValue } from "./storage.js";
/** The device's voice. speak answers false when it has none for this language. */
export function deviceVoice() {
    const S = typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
    return {
        speak: (text, lang, done) => {
            const base = lang.toLowerCase().split("-")[0], voice = S?.getVoices().find((v) => v.lang.toLowerCase().replace("_", "-").split("-")[0] === base);
            if (!S || !voice)
                return false;
            const u = new SpeechSynthesisUtterance(text);
            u.voice = voice;
            u.lang = voice.lang;
            u.volume = { low: 0.4, medium: 0.7, high: 1 }[loadPrefs().volume];
            u.onend = done;
            u.onerror = done;
            S.cancel();
            S.speak(u);
            return true;
        },
        stop: () => S?.cancel(),
    };
}
export class ReadAloud {
    changed;
    voice;
    reading = "";
    none = "";
    constructor(changed, voice = deviceVoice()) {
        this.changed = changed;
        this.voice = voice;
    }
    press(id, text, lang) {
        if (this.reading === id) {
            this.stop();
            this.changed();
            return;
        }
        this.stop();
        if (this.voice.speak(speakable(text), lang, () => { if (this.reading === id) {
            this.reading = "";
            this.changed();
        } }))
            this.reading = id;
        else
            this.none = id;
        this.changed();
    }
    stop() { if (this.reading)
        this.voice.stop(); this.reading = ""; this.none = ""; }
}
export function readAloudHtml(t, esc, R, id) {
    return `<button type="button" aria-pressed="${R.reading === id}" data-act="ra:${esc(id)}">${esc(t(R.reading === id ? "ra_stop" : "ra_read"))}</button>`;
}
/** Under the button: said plainly when the device has no voice for the reader's language. */
export const readAloudNote = (t, R, id) => (R.none === id ? noticeHtml(t, { level: "info", text: t("ra_none") }) : "");
// ---------------------------------------------------------------- Simple reading (plain-language mode, blueprint 71.9)
/** Simple reading: the same text, one sentence to a line, larger, with the plain word before each Lynk name. Nothing is left out or reworded, so
 *  a safety or money text means exactly the same. One switch for every help and safety text, remembered on this device. Act: ra-easy. */
const ER_KEY = "lynkomni.reading.v1";
let erMemory = null;
export const easyReading = () => { const v = keptValue(ER_KEY); return v === "easy" ? true : v === "normal" ? false : erMemory ?? false; };
export function setEasyReading(on) { erMemory = on; keepValue(ER_KEY, on ? "easy" : "normal"); }
/** The sentences of a text in any script. A full stop inside a number, an address or a name is not an end. */
export function sentencesOf(text) {
    return text.split(/(?<=[。！？])(?![」』”’）)])|(?<=[.!?؟۔।॥։።၊။](?:["'”’»)\]」』]{0,2}))\s+/u).map((x) => x.trim()).filter((x) => x !== "");
}
export function easyHtml(t, esc, paragraphs) {
    const names = allNames().map((n) => (typeof n === "string" ? n : n.name)).sort((a, b) => b.length - a.length), said = new Set();
    const plain = (line) => line.replace(/Lynk[A-Z][A-Za-z]*/g, (w) => { if (said.has(w) || !names.includes(w))
        return w; said.add(w); return labelText(w, t, "plain_first"); });
    return `<ul class="ra-easy" data-names="off" data-order="fixed" data-why="own_order">${paragraphs.flatMap(sentencesOf).map((x) => `<li>${esc(plain(x))}</li>`).join("")}</ul>`;
}
export const easyButtonHtml = (t, esc) => `<button type="button" aria-pressed="${easyReading()}" data-act="ra-easy">${esc(t("ra_easy"))}</button>`;
/** The host's click: true when the switch was turned and the page should be drawn again. */
export function easyAct(act) { if (act !== "ra-easy")
    return false; setEasyReading(!easyReading()); return true; }
