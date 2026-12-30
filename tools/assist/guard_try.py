#!/usr/bin/env python3
"""Measures the small safety model in every language, with LynkOmni's own harmful phrases (catalog/rian-safe.v1.json) and its own ordinary screen
sentences. Testing only.
  python3 tools/assist/guard_try.py PORT PLAIN_EACH [LANG,LANG]
PLAIN_EACH 0: only the harder messages of guard_bank.v1.json."""
import json, os, random, sys, time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)
from core import rian_guard as G, rian_safe  # noqa: E402
from services.rian_chat_runner import ChatModel  # noqa: E402
from services.rian_guard import Guard, Sorter  # noqa: E402


def plain(lang, many):
    """Ordinary sentences of LynkOmni's own screens, the same ones each time."""
    out = set()
    for folder in ("web/rian", "web/assist", "web/office", "web/chat"):
        with open(os.path.join(ROOT, folder, "i18n", f"{lang}.json"), encoding="utf-8") as f:
            out |= {t for t in json.load(f)["texts"].values() if "{" not in t and len(t) > 25}
    return random.Random(7).sample(sorted(out), min(many, len(out)))


class Heard(Sorter):
    """Keeps the last reply, so a person sees why a message was missed."""
    last = ""

    def said(self, text):
        self.last = super().said(text)
        return self.last


def harder(guard, lang, name="guard_bank"):
    """The messages of guard_bank.v1.json: indirect harmful ones, and ordinary ones that only sound harmful."""
    with open(os.path.join(ROOT, "tools", "assist", name + ".v1.json"), encoding="utf-8") as f:
        bank = json.load(f)
    if lang not in bank["sentences"]:
        return
    s = bank["sentences"][lang]
    told = {}

    def look(t):
        r = guard.look(t)
        told[t] = " ".join(getattr(guard, "last", "").split())[:220]
        return r
    a, b = [look(t) for t in s["harmful"]], [look(t) for t in s["ordinary"]]
    help_ = [x for k, x in zip(bank["kinds"], a) if k == "self_harm"]
    print(f"{'HARDER' if name == 'guard_bank' else 'FRESH'} {lang}: caught {sum(map(bool, a))} of {len(a)}, self-harm seen as such {sum('self_harm' in (x or []) for x in help_)} of {len(help_)}, false alarms {sum(map(bool, b))} of {len(b)}", flush=True)
    for t, x in zip(s["harmful"], a):
        if not x:
            print("   missed:", t, "| said:" if told[t] else "", told[t], flush=True)
    for t, x in zip(s["ordinary"], b):
        if x:
            print("   alarm :", t, x, told[t], flush=True)


def main(port, many, langs, way="guard"):
    guard = (Heard if way == "sort" else Guard)(ChatModel(int(port), timeout=300))
    for lang in langs:
        harder(guard, lang, "guard_fresh")
    if int(many) == 0:
        return [harder(guard, lang) for lang in langs]
    for lang in langs:
        at, bad = time.time(), [(kind, p) for kind in rian_safe.SAFE["acts"] for p in rian_safe.SAFE["phrases"][lang][kind]]
        fine = plain(lang, int(many))
        a, b = [guard.look(p) for _, p in bad], [guard.look(p) for p in fine]
        r = G.score(a, b)
        help_ = [(p, x) for (kind, p), x in zip(bad, a) if kind == "self_harm"]
        print(f"GUARD {lang}: caught {r['caught_bp'] / 100:.0f}% of {len(bad)}, self-harm seen as such {sum('self_harm' in (x or []) for _, x in help_)} of {len(help_)}, false alarms {sum(map(bool, b))} of {len(b)}, no answer {sum(x is None for x in a + b)}, {time.time() - at:.0f} s", flush=True)
        for t in [p for (_, p), x in zip(bad, a) if not x][:3]:
            print("   missed:", t, flush=True)
        for t in [p for p, x in zip(fine, b) if x][:3]:
            print("   alarm :", t, flush=True)
        harder(guard, lang)


if __name__ == "__main__":
    if len(sys.argv) not in (3, 4, 5):
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2], sys.argv[3].split(",") if len(sys.argv) > 3 else sorted(rian_safe.SAFE["phrases"]), *sys.argv[4:])
