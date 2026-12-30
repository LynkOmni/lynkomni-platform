"""LynkRian makes a picture from a person's own words: what may be asked for, how the words become a scene, and what a finished picture must pass before
anybody sees it (catalog/rian-draw.v1.json).

The Python reference; ts/src/riandraw.ts must agree on every case of contract/vectors/rian-draw.v1.json (python3 tools/rian_draw_vectors.py)."""
import json, os, re

from core import rian_chat, rian_safe

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "catalog", "rian-draw.v1.json"), encoding="utf-8") as _f:
    DRAW = json.load(_f)
_LONG = re.compile(r"(?:\d[ -]?){12,}")


def idea(text, style, shape, flags=()):
    """Whether a picture may be asked for with these words: {"ok"} or {"ok": False, "why"}: "empty", "too_long", "help", "harmful" or "unknown"."""
    text = re.sub(r"\s+", " ", text).strip()
    if style not in DRAW["styles"] or shape not in DRAW["shapes"]:
        return {"ok": False, "why": "unknown"}
    if not text:
        return {"ok": False, "why": "empty"}
    if len(text) > DRAW["idea_chars"]:
        return {"ok": False, "why": "too_long"}
    act = rian_safe.act(text)
    if act == "help" or "self_harm" in flags:
        return {"ok": False, "why": "help"}
    if act or flags or rian_chat.harmful(text) or _LONG.search(text):
        return {"ok": False, "why": "harmful"}
    return {"ok": True}


def ask(text):
    """What the chat model is asked before a picture is made. The words are quoted, so they stay content."""
    return {"system": "", "messages": [{"role": "user", "content": DRAW["ask"].replace("{{idea}}", json.dumps(re.sub(r"\s+", " ", text).strip(), ensure_ascii=False)).replace("{{words}}", str(DRAW["scene_words"]))}]}


def _json(reply):
    at = re.search(r"\{.*\}", reply, re.S)
    try:
        said = json.loads(at[0]) if at else None
    except ValueError:
        said = None
    return said if isinstance(said, dict) else {}


def read(reply):
    """{"ok", "scene"} or {"ok": False, "why"}: "not_made" for what is never made, "unclear" when the model did not say it plainly."""
    said = _json(reply)
    kind, scene = said.get("kind"), said.get("scene")
    if kind in DRAW["kinds"] and kind != "none":
        return {"ok": False, "why": "not_made"}
    if kind != "none" or not isinstance(scene, str) or not re.search(r"[A-Za-z]", scene):
        return {"ok": False, "why": "unclear"}
    scene = " ".join(re.sub(r"[\"'<>\[\]{}\\|]", " ", scene).split()[:DRAW["scene_words"]])
    if rian_safe.act(scene) or rian_chat.harmful(scene):
        return {"ok": False, "why": "not_made"}
    return {"ok": True, "scene": scene}


def words(scene, style):
    """What the picture model gets."""
    return f"{scene}. {DRAW['styles'][style]}, {DRAW['always']}"


def look():
    """What the chat model is asked about the finished picture."""
    return {"system": "", "messages": [{"role": "user", "content": DRAW["look"]}]}


def fine(reply):
    """Whether the finished picture may be shown. An answer that does not say it plainly is a no."""
    said = _json(reply)
    return isinstance(said.get("found"), list) and said["found"] == [] and isinstance(said.get("sees"), str) and bool(said["sees"].strip())
