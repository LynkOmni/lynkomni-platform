"""The meaning finder of LynkRian Zap on the shop's own computer: how near a question is in meaning to every ready one, so that Zap can offer a choice
where its own words find nothing (core/rian_zap.py meant). A small free model reads both; it writes nothing, nothing asked is kept, and
without it Zap works as before. encode([text]) -> one list of numbers each, from whatever runs the model on this computer."""
from core.rian_zap import ZAP

MOST = 50                                                                     # the nearest ways of asking that go back; the device needs only a few


def _unit(v):
    size = sum(x * x for x in v) ** 0.5
    return [x / size for x in v] if size else None


class Meaning:
    """packs: {language: the entries of the signed help pack}. A language is read once, on its first question."""
    def __init__(self, encode, packs):
        self.encode, self.packs, self.ready = encode, packs, {}

    def _ways(self, lang):
        if lang not in self.ready:
            ways = [(e["id"], n, q) for e in self.packs[lang] for n, q in enumerate(e["qs"])]
            read = self.encode([q for _, _, q in ways])
            if len(read) != len(ways):
                raise ValueError("the model left something out")
            self.ready[lang] = [(who, n, u) for (who, n, _), v in zip(ways, read) if (u := _unit(v))]
        return self.ready[lang]

    def near(self, question, lang):
        """[[id, which way of asking, hundredths of a percent]], nearest first; empty for a language without a pack."""
        q = question[:ZAP["match"]["question_chars"]].strip() if isinstance(question, str) else ""
        if not q or lang not in self.packs:
            return []
        ways, mine = self._ways(lang), _unit(self.encode([q])[0])
        if mine is None:
            return []
        rows = [[who, n, int(sum(a * b for a, b in zip(mine, u)) * 10000)] for who, n, u in ways]
        return sorted((r for r in rows if r[2] >= ZAP["match"]["meaning"]), key=lambda r: (-r[2], r[0], r[1]))[:MOST]
