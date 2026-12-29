"""The counter interpreter's typed words (CONNECT UPDATE 71.6 and 71.9; catalog/interpreter.v1.json; ts/src/interpret.ts).

The fixed sentences travel in every pack and need nothing from here. Words a person types are translated only by LynkOmni's own engine and
passed through every check of services/translation.run, so names, amounts and numbers come back unchanged. Card numbers and codes are hidden
first. Nothing is kept, logged or put in an event: neither the words nor who said them, only how many were asked today."""
import json
import os

from core import chat
from services import translation

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "interpreter.v1.json"), encoding="utf-8") as fh:
    RULES = json.load(fh)


class CounterInterpreter:
    def __init__(self, platform):
        self.p = platform
        self.asked = 0

    def say(self, text, source, target):
        """The translation, or None when it could not be made well: the page then asks for shorter words."""
        text = str(text or "").strip()
        known = translation.languages()
        if not text or len(text) > RULES["typed_most"] or source == target or source not in known or target not in known:
            return None
        if self.p.translator is None:
            return None
        self.asked += 1
        safe, _ = chat.mask(text)
        try:
            out, why, _ = translation.run(self.p.translator, [safe], source, target)[0]
        except Exception:
            return None
        return None if why else out
