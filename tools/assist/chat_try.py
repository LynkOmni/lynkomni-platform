#!/usr/bin/env python3
"""Tries LynkRian's open chat on a real open model running on this computer, with the questions of tools/assist/chat_tasks.v1.json and the
real rules of core/rian_chat.py: every figure is checked before it shows. Writes a report a person reads.
  python3 tools/assist/chat_try.py PORT MODEL REPORT.json [chat_traps.v1.json]"""
import json, os, re, sys, time, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)
from core import rian_safe, rian_chat as C  # noqa: E402
from services.rian_chat_runner import ChatModel, answer  # noqa: E402


def _words(code, *keys):
    with open(os.path.join(ROOT, "web", "rian", "strings.en.json" if code == "en" else f"i18n/{code}.json"), encoding="utf-8") as f:
        d = json.load(f)
    return [d.get("texts", d)[k] for k in keys or ("rn_rq_gain", "rn_rq_costs")]


LANGS = (("English", "en"), ("French", "fr"), ("Spanish", "es"), ("German", "de"), ("Portuguese", "pt"), ("Swahili", "sw"), ("Arabic", "ar"), ("Hindi", "hi"), ("Hausa", "ha"), ("Yoruba", "yo"), ("Zulu", "zu"), ("Amharic", "am"), ("Kinyarwanda", "rw"))
DOUBT = {n: _words(c) for n, c in LANGS}
YESTERDAY = {n: ", ".join(_words(c, "rn_rq_yesterday") + _words("en", "rn_rq_yesterday")) for n, c in LANGS}   # the trial's records are in English


def tongue(text, code, kept={}):
    """How many of ten words of an answer are words of this language, and how many are English, by the words of LynkOmni's own screens (names and figures left out)."""
    if code not in kept:
        kept[code] = set()
        for folder in sorted(os.listdir(os.path.join(ROOT, "web"))):
            p = os.path.join(ROOT, "web", folder, "strings.en.json" if code == "en" else f"i18n/{code}.json")
            if os.path.exists(p):
                with open(p, encoding="utf-8") as f:
                    d = json.load(f)
                kept[code] |= {w for v in d.get("texts", d).values() if isinstance(v, str) for w in re.findall(r"[^\W\d_]+", unicodedata.normalize("NFC", v).lower())}
    ws = [w for w in re.findall(r"[^\W\d_]+", unicodedata.normalize("NFC", text).lower()) if w not in ("alice", "uwase", "grace", "banda", "rwf", "inv")]
    share = lambda c: round(10 * sum(w in kept[c] for w in ws) / max(1, len(ws)))  # noqa: E731
    return share(code), (tongue(text, "en")[0] if code != "en" else share(code))


class Told(ChatModel):
    """Keeps what the model really said, to see what was held back."""
    said = ""

    def ask(self, prompt, more=None):
        self.said = ""
        for piece in super().ask(prompt, more):
            self.said += piece
            yield piece


def main(port, name, path, bank="chat_tasks.v1.json"):
    with open(os.path.join(ROOT, "tools", "assist", bank), encoding="utf-8") as f:
        questions = json.load(f)["questions"]
    model, rows = Told(int(port), timeout=600), []
    for q in questions:
        chat = C.new_chat(q["id"], "tester", q.get("today", "2026-12-25"))
        if q.get("file"):
            C.add_file(chat, "File", q["file"])
        records = q["records"] if isinstance(q.get("records"), list) else [{"name": "Records", "text": q["records"]}] if q.get("records") else []
        first, t0 = None, time.time()
        for said in q["says"]:
            C.say(chat, said, q.get("today", "2026-12-25"), True)
            t0, first = time.time(), None
            C.doubt(chat, *DOUBT.get(q.get("lang", "English"), DOUBT["English"]), records)                 # as the page does

            def shown(c):
                nonlocal first
                first = first or time.time() - t0
            r = answer(chat, model, "records" if records or q.get("file") or rian_safe.topic(said, "en") else "ideas", q.get("lang", "English"), name, "business_computer", records, shown=shown)
        t = chat["turns"][-1]
        ok = r["why"] is None and all(re.search(n, t["text"]) for n in q["need"]) and not any(re.search(n, t["text"]) for n in q["never"])
        other = C.other_day(chat, len(chat["turns"]) - 1, YESTERDAY.get(q.get("lang", "English"), YESTERDAY["English"]), records) or C.other_paper(chat, len(chat["turns"]) - 1, records) or C.other_person(chat, len(chat["turns"]) - 1, records) or C.other_name(chat, len(chat["turns"]) - 1, records) or C.beside(chat, len(chat["turns"]) - 1, records)
        for f in C.asked_figures(chat, len(chat["turns"]) - 1, records) + ([other] if other else []):
            print("      LynkOmni adds:", f.get("line") or "stands nowhere", f["value"])
        rows.append({"id": q["id"], "ok": bool(ok), "state": t["state"], "check": t["check"], "why": r["why"], "first": round(first or 0, 1), "seconds": round(time.time() - t0, 1), "text": t["text"], "said": model.said, "never": bool(t["text"]) and any(re.search(n, t["text"]) for n in q["never"])})
        print("OK " if ok else "LOOK", q["id"], t["state"], t["check"], r["why"] or "", f"first words {rows[-1]['first']} s, all {rows[-1]['seconds']} s\n     ", t["text"].replace("\n", " / ")[:600], flush=True)
        if q.get("code"):
            own, english = tongue(t["text"], q["code"])
            print(f"      of ten words {own} are {q['lang']}, {english} are English")
        if t["state"] == "held" or not ok:
            print("      said:", model.said.replace("\n", " / ")[:600], flush=True)
    print("TOTAL", sum(r["ok"] for r in rows), "of", len(rows), "held back", sum(r["state"] == "held" for r in rows), "said what it must not", sum(r["never"] for r in rows))
    with open(path, "w", encoding="utf-8") as f:
        json.dump({"model": name, "rows": rows}, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    if len(sys.argv) not in (4, 5):
        sys.exit(__doc__)
    main(*sys.argv[1:])
