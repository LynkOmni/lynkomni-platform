"""Writes ts/src/trackpass.generated.ts (catalog/tracking-pass.v1.json) and contract/vectors/tracking-pass.v1.json (core/tracking_pass.py);
ts/test/trackpass.test.ts proves the port agrees. Run after any change to the register. The keys are made up and sign nothing real."""
import base64, copy, hashlib, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, ROOT)
from core import tracking_pass as T  # noqa: E402

NOW = 1_798_100_000; at = lambda h: T.stamp(NOW - 86400 * 4 + h * 3600)
KEYS = [base64.b64encode(hashlib.sha256(f"made-up key {i}".encode()).digest()).decode() for i in range(3)]; SHOP, TRUCK, PORT = KEYS; ID = "https://shop.lynkomni.com/track/LOSHP-0000-0000"


def story():
    p = T.start(ID, {"pieces": 3, "weight_g": 12500, "cold_low_tenths": -20, "cold_high_tenths": 80}); p = T.add(p, SHOP, "Boutique Étoile", "created", at(0), country="CM", place="Douala")
    p = T.add(p, SHOP, "Boutique Étoile", "handed_over", at(2), country="CM", to=T.public(TRUCK)); p = T.add(p, TRUCK, "شركة النقل", "on_the_way", at(5), country="CM"); p = T.add(p, TRUCK, "شركة النقل", "customs", at(20), country="TD", place="N'Djamena \"north\" 🚚")
    return T.add(p, TRUCK, "شركة النقل", "delivered", at(30), country="TD")
def resign(p, line, key, **new):
    """A line changed and signed again by the one who holds the key: only the seals after it can tell."""
    q = copy.deepcopy(p); e = q["lines"][line - 1]; e.update(new); e.pop("sig"); e["sig"] = base64.b64encode(T._private(key).sign(T.text(e).encode())).decode(); return q


def cases():
    p = story(); c = [("whole", p)]; w = lambda name, q: c.append((name, q)); ch = lambda f: (lambda q: (f(q), q)[1])(copy.deepcopy(p))
    w("first line only", {**p, "lines": p["lines"][:1]}); w("an older copy", {**p, "lines": p["lines"][:3]}); w("no lines", {**p, "lines": []}); w("not a pass", {"hello": 1}); w("a list", []); w("none", None); w("one more field", {**p, "note": "x"}); w("another format", {**p, "format": "x/1"})
    w("a line out", {**p, "lines": [*p["lines"][:2], *p["lines"][3:]]}); w("a line out, numbered again", ch(lambda q: (q["lines"].pop(2), [e.update(n=i) for i, e in enumerate(q["lines"], 1)]))); w("goods changed", {**p, "goods": {**p["goods"], "pieces": 2}}); w("another id", {**p, "id": ID + "1"}); w("place changed", ch(lambda q: q["lines"][3].update(place="Lagos")))
    w("time changed and signed again", resign(p, 1, SHOP, at=at(1))); w("last line signed again by its own company", resign(p, 5, TRUCK, step="lost")); w("signed by another", ch(lambda q: q["lines"][4]["by"].update(key=T.public(PORT)))); w("last seal changed", resign(p, 5, TRUCK, prev="0" * 64))
    half = {**p, "lines": p["lines"][:4]}; w("a gap", T.add(half, PORT, "Port", "at_hub", at(25))); w("time back", T.add(half, TRUCK, "T", "held", at(1))); w("in the future", T.add(half, TRUCK, "T", "held", at(24 * 9))); w("reported", T.add(half, TRUCK, "T", "at_hub", at(25), source="epcis")); w("history that came late", T.add(half, TRUCK, "T", "at_hub", at(3), source="epcis")); w("reported by a stranger", T.add(half, PORT, "P", "at_hub", at(25), source="epcis"))
    after = {**half, "lines": [*p["lines"]]}; e = {"n": 6, "step": "held", "at": at(31), "by": {"name": "T", "key": T.public(TRUCK)}, "prev": T.seal(p["lines"][-1])}; e["sig"] = base64.b64encode(T._private(TRUCK).sign(T.text(e).encode())).decode(); after["lines"].append(e); w("after the end", after)
    for name, new in (("no such day", {"at": "2026-02-30T00:00:00Z"}), ("no zone", {"at": "2026-12-24T00:00:00"}), ("sixty seconds", {"at": "2026-12-24T00:00:60Z"}), ("unknown step", {"step": "eaten"}), ("inherited step", {"step": "toString"}), ("small country", {"country": "td"}), ("spaces round a place", {"place": " x "}), ("a long place", {"place": "x" * 81}), ("eighty signs", {"place": "🚚" * 80}), ("a new line in a place", {"place": "a\nb"}), ("no-break space", {"place": "a\u00a0b"}), ("a joiner in a word", {"place": "می\u200cروم"}), ("a hidden sign", {"place": "a\u202eb"}), ("hand-over to nobody", {"step": "handed_over"}), ("to without a hand-over", {"to": T.public(PORT)}), ("another field", {"phone": "x"}), ("a number as step", {"step": 5}), ("a true number", {"n": True})): w(name, resign(p, 5, TRUCK, **new))
    for name, g in (("no goods said", {}), ("no weight", {"weight_g": 0}), ("half a cold range", {"cold_low_tenths": 5}), ("cold upside down", {"cold_low_tenths": 5, "cold_high_tenths": 1}), ("yes as pieces", {"pieces": True}), ("a customer", {"customer": "x"})):
        q = {**T.start(ID, g)}; e = {"n": 1, "step": "created", "at": at(0), "by": {"name": "S", "key": T.public(SHOP)}, "prev": T.seal(T.head(q))}; e["sig"] = base64.b64encode(T._private(SHOP).sign(T.text(e).encode())).decode(); w(name, {**q, "lines": [e]})
    for i in ("http://a.example/x", "https://a.example/", "urn:epc:id:sscc:4012345.1234567890", "https://a.example/x y", "x" * 5, "https://A.example/x", "https://a.example/" + "x" * 190): q = T.start(i, {}); e = {"n": 1, "step": "created", "at": at(0), "by": {"name": "S", "key": T.public(SHOP)}, "prev": T.seal(T.head(q))}; e["sig"] = base64.b64encode(T._private(SHOP).sign(T.text(e).encode())).decode(); w(f"id {i[:40]}", {**q, "lines": [e]})
    return c


def joins():
    p = story(); half = {**p, "lines": p["lines"][:4]}; other = T.add(half, TRUCK, "T", "lost", at(29)); out = []
    for a, b in ((p, half), (half, p), (p, p), (p, other), (p, {**p, "id": ID + "2"})):
        try: r = {"lines": len(T.join(a, b)["lines"])}
        except ValueError as e: r = {"why": e.args[0], "line": e.args[1] if len(e.args) > 1 else 0}
        out.append({"a": a, "b": b, "out": r})
    return out


def epcis():
    ev = lambda **k: {"type": "ObjectEvent", "eventTime": "2026-12-20T10:00:00.000+01:00", "eventTimeZoneOffset": "+01:00", "epcList": ["urn:epc:id:sscc:4012345.1234567890"], "action": "OBSERVE", "bizStep": "shipping", "disposition": "in_transit", **k}
    d = lambda *l: {"@context": "x", "type": "EPCISDocument", "schemaVersion": "2.0", "creationDate": "2026-12-20T10:00:00Z", "epcisBody": {"eventList": list(l)}}
    docs = [T.to_epcis(story()), d(ev(), ev(bizStep="https://ref.gs1.org/cbv/BizStep-receiving", disposition="https://ref.gs1.org/cbv/Disp-returned", eventTime="2026-12-19T23:30:00-05:30"), ev(bizStep="urn:epcglobal:cbv:bizstep:loading", disposition=None), ev(bizStep="other"), ev(bizStep="killing"), ev(eventTime="2026-12-20T10:00:00"), ev(epcList=[]), ev(epcList="x"), ev(epcList=["a b", "https://a.example/1", 5]), ev(type="AggregationEvent"), ev(bizStep=None), 5, ev(eventTime="2026-12-20T10:00:00+25:00")), {"type": "x"}, [], d()]; out = []
    for x in docs:
        try: g, left = T.from_epcis(x); r = {"goods": g, "left": left}
        except ValueError as e: r = {"why": str(e)}
        out.append({"doc": x, "out": r})
    return out


def main():
    files = {os.path.join("ts", "src", "trackpass.generated.ts"): "// Generated by tools/tracking_pass_vectors.py from catalog/tracking-pass.v1.json. Do not edit by hand.\nexport const TRACK_PASS = " + json.dumps(T.REG, ensure_ascii=False) + " as const;\n",
             os.path.join("contract", "vectors", "tracking-pass.v1.json"): json.dumps({"note": "GENERATED by tools/tracking_pass_vectors.py. The companies, goods and keys are made up.", "now": NOW, "checks": [{"name": n, "pass": p, "out": T.check(p, NOW)} for n, p in cases()], "joins": joins(), "epcis": epcis(), "written": T.to_epcis(story())}, ensure_ascii=False, separators=(",", ":")) + "\n"}
    old = []
    for f, t in files.items():
        try:
            with open(os.path.join(ROOT, f), encoding="utf-8") as h: same = h.read() == t
        except FileNotFoundError: same = False
        if not same: old.append(f)
        if not same and "--check" not in sys.argv:
            with open(os.path.join(ROOT, f), "w", encoding="utf-8") as h: h.write(t)
    print("tracking pass: " + ("up to date" if not old else ("out of date: " if "--check" in sys.argv else "wrote ") + ", ".join(old))); sys.exit(1 if old and "--check" in sys.argv else 0)


if __name__ == "__main__": main()
