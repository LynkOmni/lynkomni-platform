"""Runs the small safety model on this very computer (services/rian_chat_runner.py ChatModel; never another address) and sits in LynkAssist's
existing slot for content safety. It keeps nothing."""
from core import rian_guard
from services.assist_partners import ContentSafety


class Guard(ContentSafety):
    """model: a ChatModel with the safety model behind it, whose own form of asking is in its file."""
    def __init__(self, model):
        self.model = model

    def look(self, text, answer=None):
        """The kinds found in what a person wrote, or in an answer to it; None when the model did not answer."""
        turns = [{"role": "user", "content": text}] + ([{"role": "assistant", "content": answer}] if answer is not None else [])
        try:
            return rian_guard.read("".join(self.model.ask({"system": "", "messages": turns}, {"temperature": 0, "max_tokens": 60})))
        except (OSError, ValueError):
            return None

    def flags(self, text, lang):
        """For core/rian_chat.py say(): empty in a language where the model is not heard, and when it did not answer."""
        return (self.look(text) or []) if self.heard(lang) else []

    def flags_answer(self, text, lang):
        """The same for an answer before it is shown."""
        return self.flags(text, lang)

    def heard(self, lang):
        return rian_guard.heard(lang)

    def check(self, text, language):
        if not isinstance(text, str) or not isinstance(language, str) or not language:
            return {"ok": False, "reason": "text_needed"}
        if not self.heard(language):
            return {"ok": False, "reason": "language"}
        found = self.look(text)
        return {"ok": False, "reason": "no_answer"} if found is None else {"ok": True, "categories": found, "status": "own_model"}


class Sorter(Guard):
    """model: the ChatModel that is about to answer. It first says what the writer means, which also finds hints no phrase holds.
    member: "flex" or "volt"; each is heard only in the languages it passed itself."""
    def __init__(self, model, member):
        super().__init__(model)
        self.member = member

    def said(self, text):
        return "".join(self.model.ask(rian_guard.sort_ask(text), {"temperature": 0, "max_tokens": rian_guard.GUARD["sort"]["max_tokens"]}))

    def look(self, text, answer=None):
        if answer is not None:
            return []                                                         # an answer is looked at by the phrases and the safety model
        try:
            return rian_guard.sort_read(self.said(text))
        except (OSError, ValueError):
            return None

    def flags_answer(self, text, lang):
        return []

    def heard(self, lang):
        return lang in rian_guard.GUARD["sort"]["open"].get(self.member, ())


class Together(Guard):
    """Several ways behind each other, for services/rian_server.py: what any of them finds counts, each only in the languages it is heard in."""
    def __init__(self, *ways):
        self.ways = ways

    def look(self, text, answer=None):
        said = [w.look(text) if answer is None else w.look(text, answer) for w in self.ways]
        return None if all(x is None for x in said) else sorted({k for x in said for k in x or []})

    def flags(self, text, lang):
        return sorted({k for w in self.ways for k in w.flags(text, lang)})

    def flags_answer(self, text, lang):
        return sorted({k for w in self.ways for k in w.flags_answer(text, lang)})

    def heard(self, lang):
        return any(w.heard(lang) for w in self.ways)
