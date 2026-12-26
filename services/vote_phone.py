"""Vote by basic phone (LynkVote, VOTE UPDATE 68.14; build section 9): the cloud's side of the number menus of core/channels.py vote_start,
vote_page and vote_step, for a USSD session, a text message and a phone call. The rules are catalog/vote.v1.json voter.phone. `line` is the
number that calls or writes: only a fingerprint of it is kept, for a day, to stop guessing; it is never tied to a voter or a ballot."""
from core import channels as C, vote_voter as R

WAY = {"ussd": "basic_phone_menu", "text": "basic_phone_menu", "voice": "phone_call"}


class VoteSession:
    """One USSD session or one call. `words(key)` gives the texts in the person's language."""
    def __init__(s, side, line, channel, words):
        s.side, s.line, s.way, s.channel, s.words, s.state, s.ended = side, line, WAY[channel], channel, words, C.vote_start(), False

    def ctx(s):
        return {"say": s.words, "look": lambda n, p: s.side.phone_look(n, p, s.line), "vote": lambda n, p, c: s.side.phone_vote(n, p, c, s.way, s.line)}

    def page(s): return C.vote_page(s.state, s.ctx())

    def reply(s, text):
        """One reply; returns the next page. On a call only the keys count, and the word back: a code said aloud is never taken."""
        if s.ended: return s.page()
        t = C.heard(text) if s.channel == "voice" else (text or "")
        if s.channel == "voice" and not "".join(t.split()).isdigit(): return s.page()                                     # the same page is read again
        s.state, s.ended, _ = C.vote_step(s.state, t, s.ctx())
        return s.page()


def answer_text(side, text, line):
    """A text message to the voting number: the lines of the answer, or None when it is not a vote."""
    x = R.phone_text(text)
    if x is None: return None
    r = side.phone_vote(x["number"], x["pin"], x["code"], WAY["text"], line)
    return ([(f"vb_no_{r['refused']}", {})] if "refused" in r else [("vb_done", {}), ("vb_compare", {"check": r["check"]})]) + [("vb_delete", {})]


def sheet_lines(made, names, words):
    """The paper as plain lines, for large type, braille or a recording made on the maker's own device: each number in groups of two."""
    two = lambda x: " ".join(x.replace(" ", "")[i:i + 2] for i in range(0, len(x.replace(" ", "")), 2))
    fill = lambda k, **v: C.render([(k, v)], {k: words(k)})
    return [fill("vb_p_number", number=two(made["number"])), fill("vb_p_pin", pin=two(made["pins"][0]))] + [
        fill("vb_p_choice", name=words("vb_blank") if p["option"] is None else names[p["option"]], code=two(p["code"]), check=two(p["check"])) for p in made["paper"]]
