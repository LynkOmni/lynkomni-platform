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
        return (self.look(text) or []) if rian_guard.heard(lang) else []

    def check(self, text, language):
        if not isinstance(text, str) or not isinstance(language, str) or not language:
            return {"ok": False, "reason": "text_needed"}
        if not rian_guard.heard(language):
            return {"ok": False, "reason": "language"}
        found = self.look(text)
        return {"ok": False, "reason": "no_answer"} if found is None else {"ok": True, "categories": found, "status": "own_model"}
