/** Read this aloud (build section 6; LynkSafety gap safer_words, blueprint 71 read-aloud): one button that reads a text in the reader's
 *  language with the device's own voice, online or offline. It starts only when the person presses it and stops with the same button,
 *  when something else is read or when the page changes. Names are spoken by their spoken form. A device with no voice for the language
 *  says so. It follows the person's own volume (Sounds and vibration).
 *  Nothing is recorded and nothing leaves the device. Words: ra_ (web/shell). Acts: ra:<id>. */
import { speakable } from "./names.js";
import { noticeHtml } from "./errorbox.js";
import { loadPrefs } from "./soundprefs.js";

type RaT = (k: string, v?: Record<string, string | number>) => string;
export interface RaVoice { speak: (text: string, lang: string, done: () => void) => boolean; stop: () => void }
/** The device's voice. speak answers false when it has none for this language. */
export function deviceVoice(): RaVoice {
  const S = typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
  return {
    speak: (text, lang, done) => {
      const base = lang.toLowerCase().split("-")[0]!, voice = S?.getVoices().find((v) => v.lang.toLowerCase().replace("_", "-").split("-")[0] === base);
      if (!S || !voice) return false;
      const u = new SpeechSynthesisUtterance(text); u.voice = voice; u.lang = voice.lang; u.volume = { low: 0.4, medium: 0.7, high: 1 }[loadPrefs().volume]; u.onend = done; u.onerror = done;
      S.cancel(); S.speak(u); return true;
    },
    stop: () => S?.cancel(),
  };
}
export class ReadAloud {
  reading = ""; none = "";
  constructor(private readonly changed: () => void, private readonly voice: RaVoice = deviceVoice()) {}
  press(id: string, text: string, lang: string): void {
    if (this.reading === id) { this.stop(); this.changed(); return; }
    this.stop();
    if (this.voice.speak(speakable(text), lang, () => { if (this.reading === id) { this.reading = ""; this.changed(); } })) this.reading = id; else this.none = id;
    this.changed();
  }
  stop(): void { if (this.reading) this.voice.stop(); this.reading = ""; this.none = ""; }
}
export function readAloudHtml(t: RaT, esc: (s: string) => string, R: ReadAloud, id: string): string {
  return `<button type="button" aria-pressed="${R.reading === id}" data-act="ra:${esc(id)}">${esc(t(R.reading === id ? "ra_stop" : "ra_read"))}</button>`;
}
/** Under the button: said plainly when the device has no voice for the reader's language. */
export const readAloudNote = (t: RaT, R: ReadAloud, id: string): string => (R.none === id ? noticeHtml(t, { level: "info", text: t("ra_none") }) : "");
