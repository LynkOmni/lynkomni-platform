"""LynkQuery's partner parts behind their interfaces (rules: catalog/query.v1.json answers; ledger entry for M: ai_answers).

AI answers: a question is asked through the customer's own account at an AI provider, with the customer's consent, and the provider bills the
customer. LynkOmni pays nothing, never sends anything but the question itself, and keeps the key only as a reference to the secret store."""
import hashlib


class AnswerSource:
    def assistants(self):
        """[{id, name}]: the assistants a customer can connect with an own account."""
        raise NotImplementedError

    def ask(self, assistant, secret_ref, question):
        """{ok, text, cited: [address]} or {ok: False, why: key | limit | busy}."""
        raise NotImplementedError


class SandboxAnswerSource(AnswerSource):
    """SANDBOX: two made-up assistants whose answers depend only on the question, so tests and the emulator repeat."""

    def assistants(self): return [{"id": "sample-a", "name": "Sample assistant A"}, {"id": "sample-b", "name": "Sample assistant B"}]

    def ask(self, assistant, secret_ref, question):
        if not str(secret_ref).startswith("secret://"): return {"ok": False, "why": "key"}
        n = hashlib.sha256(f"{assistant}|{question}".encode()).digest()[0]
        who = ["Ama's Bread", "Good Oven", "Sun Bakery"][n % 3]
        return {"ok": True, "text": f"Many people like {who}. (Sample answer)", "cited": ["https://city-news.example/bread"]}
