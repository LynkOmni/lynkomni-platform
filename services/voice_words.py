"""A voice message shown as words, on LynkOmni's own free parts (catalog/rian-speech.v1.json messages; claude/lynkomni-assist-own-ai.md).

Whoever may open the message in the chat (services/attachments.py decides, on every single look) may ask for its words. They are written down once,
kept beside the message and gone as soon as the message is. They are always labelled as LynkAssist's writing, their figures are marked to be
heard again, and only the speaker corrects them. A reader of another language gets a translation beside the original, never instead of it.
LynkAssist reads them as content: a sentence that gives it orders is left out. No event holds a word of it.

hear(samples, lang) gives the words: services/rian_speech.py on the business's own computer first, else LynkOmni's server while its ceiling
allows. Nobody is charged for it and nothing is counted. Without a reader the message is simply there to listen to."""
import io, shutil, struct, subprocess, wave

from core import attachments, rian, rian_speech
from services.improvements import Table
from services.translation import ContentTranslator

M, RATE = rian_speech.SPEECH["messages"], rian_speech.SPEECH["rate"]


def first_of(*ways):
    """One hear() out of several, in order: the business's own computer, then LynkOmni's server. The next one is asked only when one has no reader, no
    place or stopped; what a reader said about the sound itself ("nothing", "language") stands."""
    def hear(samples, lang):
        said = {"ok": False, "why": "no_reader"}
        for way in ways:
            try:
                said = way(samples, lang)
            except (OSError, ValueError):                                     # switched off, or out of the shop's Wi-Fi
                said = {"ok": False, "why": "machine"}
            if said["ok"] or said["why"] not in ("no_reader", "busy", "paused", "machine"):
                break
        return said
    return hear


def samples_of(data, program="ffmpeg"):
    """The sound of a recording as 16-bit samples at 16,000 a second, one channel; None when it holds none or cannot be read. It is passed
    through memory only. One second more than allowed is read, so a longer one is seen as too long."""
    try:
        with wave.open(io.BytesIO(data)) as w:
            if (w.getnchannels(), w.getsampwidth(), w.getframerate()) == (1, 2, RATE):
                raw = w.readframes((M["seconds_max"] + 1) * RATE)
                return list(struct.unpack(f"<{len(raw) // 2}h", raw[:len(raw) // 2 * 2])) or None
    except (wave.Error, EOFError, struct.error):
        pass
    exe = shutil.which(program)
    if not exe:
        return None
    try:
        done = subprocess.run([exe, "-v", "error", "-nostdin", "-protocol_whitelist", "pipe", "-i", "pipe:0", "-map", "0:a:0", "-t", str(M["seconds_max"] + 1), "-ac", "1", "-ar", str(RATE), "-f", "s16le", "pipe:1"],
                              input=data, capture_output=True, timeout=60)
    except (OSError, subprocess.TimeoutExpired):
        return None
    raw = done.stdout
    return list(struct.unpack(f"<{len(raw) // 2}h", raw[:len(raw) // 2 * 2])) or None if not done.returncode else None


class VoiceWords:
    def __init__(s, p, hear=None, engine=None):
        s.p, s.hear, s.words, s.tr = p, hear, Table(p.c.store.db, "voice_words"), ContentTranslator(engine)

    def _heard(s, aid, who):
        """The message, for somebody who may open it now. When it was taken back or has ended, its words go too."""
        f = s.p.attachments._file(aid)
        if s.p.attachments._gone(f):
            s.words.pop(aid)
        return s.p.attachments.open(aid, who)

    def show(s, aid, who, lang, reads=None, online=True):
        """lang: the language spoken; reads: the reader's own. {"ok", "text", "look", "state", "lang", "by", "translated"} or {"ok": False, "why"}."""
        got = s._heard(aid, who)
        if attachments.family(got["name"]) != "audio" and attachments.ext(got["name"]) != "webm":   # a browser records its voice messages as webm
            return {"ok": False, "why": "not_voice"}
        kept = s.words.get(aid)
        if kept is None:
            if not rian_speech.may_hear(lang):
                return {"ok": False, "why": "language"}
            if s.hear is None:
                return {"ok": False, "why": "no_reader"}
            sound = samples_of(got["data"])
            if sound is None:
                return {"ok": False, "why": "nothing"}
            if len(sound) > M["seconds_max"] * RATE:
                return {"ok": False, "why": "too_long"}
            r = s.hear(sound, lang)
            if not r["ok"]:
                return {"ok": False, "why": r["why"] if r["why"] in M["whys"] else "machine"}
            kept = {"text": r["text"], "lang": lang, "state": "written"}
            s.words.put(aid, kept)
        text = kept["text"]
        out = {"ok": True, "text": text, "look": [list(x) for x in rian_speech.look_at(text)] if kept["state"] == "written" else [], "state": kept["state"], "lang": kept["lang"],
               "by": "lynkassist" if kept["state"] == "written" else "speaker", "translated": None}
        if reads and reads != kept["lang"]:
            t = s.tr.show(text, kept["lang"], reads, online)
            out["translated"] = {"lang": reads, "text": t["text"]} if t["translated"] else None
        return out

    def correct(s, aid, who, text):
        """The speaker puts their own words right; nobody else may, and there must be words to put right."""
        s._heard(aid, who)
        if s.p.attachments._file(aid)["by"] != who["id"]:
            raise PermissionError("only the person who spoke corrects the words")
        kept, text = s.words.get(aid), " ".join(str(text).split())
        if kept is None or not text or len(text) > M["corrected_chars_max"]:
            return {"ok": False, "why": "nothing"}
        s.words.put(aid, {"text": text, "lang": kept["lang"], "state": "corrected"})
        return {"ok": True}

    def for_assistant(s, aid, who):
        """The words as content for LynkAssist, sentence by sentence without any that gives it orders; None when nobody asked for them yet."""
        s._heard(aid, who)
        kept = s.words.get(aid)
        if kept is None:
            return None
        parts = _sentences(kept["text"])
        bad = {i for i, x in enumerate(parts) if rian.orders_in(x)}
        bad |= {k for i in range(len(parts) - 1) if not {i, i + 1} & bad and rian.orders_in(f"{parts[i]} {parts[i + 1]}") for k in (i, i + 1)}   # one order cut in two by a pause
        return " ".join(x for i, x in enumerate(parts) if i not in bad)


def _sentences(text):
    out, now = [], ""
    for c in text:
        now += c
        if c in ".!?。！？؟।።":
            out.append(now.strip())
            now = ""
    return [x for x in out + [now.strip()] if x]
