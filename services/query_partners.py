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


class PopularityBands:
    """A free public list of the most visited websites in wide steps (1,000, 5,000, 10,000 and so on), new every month."""

    def month(self): raise NotImplementedError

    def bands(self, hosts):
        """{host: step} for the hosts in the list; a host that is not in it is left out."""
        raise NotImplementedError


class SandboxPopularityBands(PopularityBands):
    """SANDBOX: steps that depend only on the name."""
    STEPS = (1_000, 5_000, 10_000, 50_000, 100_000, 500_000, 1_000_000, None)

    def month(self): return "2026-11"

    def bands(self, hosts): return {h: b for h in hosts if (b := self.STEPS[hashlib.sha256(h.encode()).digest()[0] % 8])}
