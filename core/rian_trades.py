"""LynkRian's word lists by trade (improvement 11; catalog/rian-trades.v1.json): the assistant calls things by the same names as LynkOmni's own
screens, in every finished language. The Python reference; ts/src/riantrades.ts must agree (contract/vectors/rian-trades.v1.json)."""
import json, os

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "catalog", "rian-trades.v1.json"), encoding="utf-8") as _f:
    TRADES = json.load(_f)


def tell(trade, lang, say):
    """What is added to a model's instructions: each thing of the trade in English with its word in the person's language. say(term) gives the
    word of the screens. "" in English and for a trade without a list."""
    if lang.split("-")[0] == "en":
        return ""
    out = [f"{t.replace('_', ' ')} = {say(t)}" for t in TRADES["trades"].get(trade, [])[:TRADES["words_max"]]]
    return TRADES["tell"].replace("{{words}}", "; ".join(out)) if out else ""
