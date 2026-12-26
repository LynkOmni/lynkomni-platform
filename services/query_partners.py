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


class PublicCopy:
    """A free public copy of the web, made new every month or so, in many packed files that list each page's title and links."""

    def latest(self):
        """{id, day}: the newest whole copy."""
        raise NotImplementedError

    def files(self, copy):
        """The names of its files."""
        raise NotImplementedError

    def open(self, copy, name):
        """The packed file as a stream that is read once; nothing of it is kept on disk."""
        raise NotImplementedError


class SandboxPublicCopy(PublicCopy):
    """SANDBOX: a few made-up pages in the very file format of the real copy."""
    PAGES = {"https://city-news.example/bread": ("Where to find fresh bread", ["https://bakery.example/", "https://oven.example/"]), "https://food-map.example/": ("Bakeries on the map", ["https://oven.example/rye"])}

    def latest(self): return {"id": "SAMPLE-2026-50", "day": "2026-12-10"}
    def files(self, copy): return ["part-0"]

    def open(self, copy, name):
        import io
        return io.BytesIO(b"".join(pack(a, t, l) for a, (t, l) in self.PAGES.items()))


def pack(address, title, links, status="200", robots=None):
    """One page as the public copy packs it: a record of its own, squeezed by itself."""
    import gzip
    import json
    head = {"Title": title, "Metas": [{"name": "robots", "content": robots}] if robots else []}
    body = json.dumps({"Container": {"Compressed": True}, "Envelope": {"WARC-Header-Metadata": {"WARC-Target-URI": address}, "Payload-Metadata": {"HTTP-Response-Metadata": {"Response-Message": {"Status": status}, "HTML-Metadata": {"Head": head, "Links": [l if isinstance(l, dict) else {"path": "A@/href", "url": l, "text": "x"} for l in links]}}}}}).encode()
    return gzip.compress(f"WARC/1.0\r\nWARC-Type: metadata\r\nWARC-Target-URI: {address}\r\nContent-Type: application/json\r\nContent-Length: {len(body)}\r\n\r\n".encode() + body + b"\r\n\r\n", 6, mtime=0)


class TopicInterest:
    """How often people read about a topic in a free public encyclopedia, week by week: totals of its public page counts, no person in them."""

    def weeks(self, word, n):
        """The last n whole weeks, oldest first, or None when no article is about it."""
        raise NotImplementedError


class SandboxTopicInterest(TopicInterest):
    """SANDBOX: a calm topic, and one that rises when its name holds "sourdough"."""

    def weeks(self, word, n): return [100] * (n - 2) + ([260, 300] if "sourdough" in word else [100, 100])


class TellEngines:
    """The open way search engines share for being told that a page is new, changed or gone. Free; it needs the website's own key file."""

    def tell(self, host, key, addresses):
        """"told", "refused" (the key or an address does not fit) or "busy" (tried again the next day)."""
        raise NotImplementedError


class SandboxTellEngines(TellEngines):
    """SANDBOX: keeps what it was told."""

    def __init__(self): self.got = []

    def tell(self, host, key, addresses): self.got.append((host, list(addresses))); return "told"


class PageDrawer:
    """A browser of LynkOmni's own that opens a page, lets its scripts run and gives the page as a visitor sees it. It runs on a server of its
    own without any key, reaches public addresses only, keeps the robots file and sends no form. Free but for that server."""

    def draw(self, address):
        """{ok, html} or {ok: False}."""
        raise NotImplementedError


class SandboxPageDrawer(PageDrawer):
    """SANDBOX: puts in what a made-up page keeps for later."""

    def __init__(self, later): self.later, self.asked = later, []

    def draw(self, address): self.asked.append(address); return {"ok": True, "html": self.later[address]} if address in self.later else {"ok": False}


class TextWriter:
    """LynkAssist writes a first draft. It gets the headings of a page plan and the business's own facts, nothing about a person, and keeps
    nothing it was sent. LynkOmni's own model is meant to stand behind it."""

    def write(self, task):
        """task: word, lang, parts, facts [{name, value}], words_low, words_high. {ok, text} or {ok: False, why: busy | language}."""
        raise NotImplementedError

    def line(self, task):
        """A page's title or description. task: part, lang, title, heading, description, facts [{name, value}], letters_low, letters_high. {ok, text} or {ok: False, why}."""
        raise NotImplementedError


class SandboxTextWriter(TextWriter):
    """SANDBOX: a plain frame of the headings and facts, in no language's own style."""

    def write(self, task):
        body = "\n\n".join(f"{p}\n" + (f"{task['facts'][i % len(task['facts'])]['name']}: {task['facts'][i % len(task['facts'])]['value']}." if task["facts"] else "...") for i, p in enumerate(task["parts"]))
        return {"ok": True, "text": f"{task['word']}\n\n{body}"}

    def line(self, task):
        s = " \u2013 ".join(x for x in dict.fromkeys([task["heading"] or task["title"], *(f"{f['name']}: {f['value']}" for f in task["facts"])]) if x)
        return {"ok": True, "text": s[:task["letters_high"]]}
