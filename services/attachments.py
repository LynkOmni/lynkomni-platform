"""The attachment engine in the cloud (ATTACH UPDATE, master blueprint 94; build section 6), on the rules of core/attachments.py
(catalog/attachments.v1.json). Every chat, case and comment sends and keeps its files here.

- The journey: a file comes in pieces; a piece sent twice counts once; the file goes on only when every piece is here and its fingerprint
  is the one the device named. Its own id makes sending again after a lost connection harmless.
- The check: before anyone else sees it, the whole file is judged by its bytes (kind attachment.scan of core/checks.py), read for card
  numbers when it is text, and shown to the scanner. A picture loses its hidden data, the place included, unless the sender keeps it.
- Held: never lost and never shown to the other side; a person who may decide lets it through or refuses it, never the one who sent it.
- The sender's control: view only, no download, an end day, stop at any time, take back within the edit window. Every opening is written down.
- New versions stand in the place of the old one, which stays listed. A seal is a code that proves the exact content and when.
- Requests: what is needed, thing by thing, done only when each file passed; answered in the chat, by a link that needs no account and
  always ends, or by email. Papers that prove who someone is are never asked for here.

A conversation is LynkSupport's (services/support.py), a customer's with a business (services/office_chat.py) or a ticket of a business's own
help desk (services/own_help.py); who may see its files
follows from it. `who` is {"id", "side": "person" or "staff", "role"}. Events carry ids, states and reasons only: never a file's name, its
content, a caption or who sent it (the contract's own attachment events join with its next version). PLACEHOLDER
(ledger later item chat_file_storage): the pieces and files are in the platform's database; in production they live in LynkOmni's own
storage in the business's data region."""
import base64, hashlib, hmac, secrets, time, uuid

from core import attachments as A
from core import chat as CH
from core import checks as CK
from core import files as F
from core import secrethash
from services.improvements import Table

SUPPORT = "lynksupport"
DAY = 86400
PICTURES = ("png", "jpeg", "webp")
HIDES_DATA = ("heic", "heif", "mp4", "mov", "m4v", "3gp", "tif", "tiff", "dng", "raw")      # kinds that may hold a place we cannot remove yet
OPEN = ("safe", "warned")
TRACK = {"asked": "asked", "partly": "asked", "looking": "received", "done": "checked", "ended": "closed", "cancelled": "closed"}   # the tracker of a requested document (catalog/tracking.v1.json)


def _sha(data):
    return hashlib.sha256(data).hexdigest()


class Attachments:
    def __init__(s, p, now=time.time, scanner=None):
        s.p, s.now, db = p, now, p.c.store.db
        s.scanner = scanner or p.files.scanner
        s.files, s.bits, s.blobs, s.log = Table(db, "at_files"), Table(db, "at_pieces"), Table(db, "at_blobs"), Table(db, "at_log")
        s.reqs, s.links, s.seals, s.staff, s.rules = Table(db, "at_requests"), Table(db, "at_links"), Table(db, "at_seals"), Table(db, "at_staff"), Table(db, "at_rules")
        s.context = Table(db, "at_context")

    # ---- who is in a conversation -------------------------------------------------------------------------------------------------
    def _conv(s, conv):
        """{owner, place, person}: whose conversation it is. Raises KeyError when there is none."""
        c = s.p.office_chat.convs.get(conv)
        if c: return {"owner": c["merchant"], "place": "storefront" if c["side"] == "external" else "business", "person": c["customer"]}
        t = s.p.own_help.of_ticket(conv) if hasattr(s.p, "own_help") else None
        if t: return {"owner": t[0], "place": "business", "person": t[1]["customer"], "along": [w["who"] for w in t[1].get("with", ()) if w["yes"]], "desk": t[0]}       # along: whoever the customer let in on their ticket
        a = s.p.own_help.of_article(conv) if hasattr(s.p, "own_help") else None
        if a: return {"owner": a[0], "place": "business", "person": None, "desk": a[0], "article": True}                                                      # a file with a help article
        try: v = s.p.support.get(conv)
        except TypeError: raise KeyError("no such conversation") from None
        return {"owner": SUPPORT, "place": "support", "person": v["customer"], "helper": v["owner"], "category": v["category"]}

    def join(s, conv, staff):
        """A business's own staff member is put on a conversation (support's helpers follow the case itself)."""
        if s._conv(conv)["owner"] == SUPPORT: raise PermissionError("LynkSupport's helpers follow the case")
        r = s.staff.get(conv) or {"on": []}
        s.staff.put(conv, {"on": sorted(set(r["on"]) | {staff})})

    def _in(s, conv, who):
        c = s._conv(conv)
        if c.get("article") and who["side"] == "person": ok = s.p.own_help.may_read_file(conv, who["id"])
        elif who["side"] == "person": ok = who["id"] == c["person"] or who["id"] in c.get("along", ())
        elif c.get("desk"): ok = s.p.own_help.reads(c["desk"], who["id"], conv)     # the desk itself says whose ticket it is
        elif c["owner"] == SUPPORT: ok = c["helper"] == who["id"]
        else: ok = who.get("business") == c["owner"] and (who.get("role") in A.REG["review"]["business"] or who["id"] in (s.staff.get(conv) or {"on": []})["on"])
        if not ok: raise PermissionError("only the people in this conversation see its files")
        return c

    def _may_decide(s, c, who):
        if who["side"] != "staff": return False
        if c.get("desk"): return s.p.own_help.leads(c["desk"], who["id"])
        if c["owner"] != SUPPORT: return who.get("business") == c["owner"] and who.get("role") in A.REG["review"]["business"]
        a = s.p.support._agent(who["id"])                                  # a support helper's role is read from the desk, never from the caller
        if not a: return False
        if c["category"] in ("safety", "security"): return a[0] in ("safety", "security")
        return a[0] in A.REG["review"]["support"]

    # ---- small helpers ------------------------------------------------------------------------------------------------------------
    def _emit(s, owner, type_, payload):
        s.p.c.store.append("_support" if owner == SUPPORT else owner, "server", type_, payload)

    def _write(s, aid, what, who):
        s.log.put(uuid.uuid4().hex, {"file": aid, "what": what, "who": who, "at": int(s.now())})

    def history(s, aid):
        return [{"what": x["what"], "who": x["who"], "at": x["at"]} for _, x in s.log.items() if x["file"] == aid]

    def _file(s, aid):
        f = s.files.get(aid)
        if not f: raise KeyError("no such file")
        return f

    def _state(s, aid, f):
        s._emit(f["owner"], "attachment.state", {"attachment_id": aid, "conversation_id": f["conv"], "state": f["state"], "why": f["why"]})
        if hasattr(s.p, "own_help"): s.p.own_help.file_checked(f["conv"], aid, f["state"])
        if hasattr(s.p, "support_mail"): s.p.support_mail.file_checked(f["conv"], aid, f["state"])

    def set_policy(s, m, who, **own):
        """A business's own rules for risky files: only ever stricter than LynkOmni's."""
        if who.get("role") not in A.REG["review"]["business"] or who.get("business") != m: raise PermissionError("the owner or a manager sets this")
        base = A.policy()
        for k, v in own.items():
            if k not in base or v not in A.STRICT: raise ValueError("choose allow, warn, hold or refuse for macros, active or archive")
            if A.STRICT.index(v) < A.STRICT.index(base[k]): raise ValueError("a business can be stricter, never looser")
        s.rules.put(m, {**dict(s.rules.get(m) or {}), **own})
        return A.policy(dict(s.rules.get(m)))

    def used(s, m):
        """The bytes a business's conversations keep: they count toward its LynkFiles storage."""
        return sum(f["size"] for _, f in s.files.items() if f["owner"] == m and f["state"] in OPEN + ("held", "asking"))

    # ---- sending in pieces ----------------------------------------------------------------------------------------------------------
    def start(s, conv, who, aid, name, size, sha256, caption="", replaces=None, need=None, keep_place=False, controls=None, _link=None):
        """Begins a file, or finds it again after a lost connection. Returns where the upload stands, and when the very same file was
        already sent here. aid is made by the device."""
        c = s._conv(conv) if _link else s._in(conv, who)
        was = s.files.get(aid)
        if was:
            if (was["conv"], was["by"], was["sha256_sent"], was["size"]) != (conv, who["id"], sha256, size): raise ValueError("this id belongs to another file")
            return s.where(aid)
        if isinstance(size, bool) or not isinstance(size, int) or not isinstance(sha256, str) or len(sha256) != 64: raise ValueError("a file says its size in bytes and its fingerprint")
        name = CH.mask(" ".join(str(name).replace("\\", "/").split("/")[-1].split()))["text"][:200]
        caption = CH.mask(caption or "")["text"]
        if not name: raise ValueError("a file has a name")
        if replaces is not None:
            old = s.files.get(replaces)
            if not old or old["conv"] != conv or old["by"] != who["id"] or old["state"] not in OPEN: raise ValueError("a new version replaces your own file in this conversation")
            if any(f["replaces"] == replaces and f["state"] != "refused" for _, f in s.files.items()): raise ValueError("that file already has a newer version")
        if need is not None: s._need(conv, need)
        limit = A.limit_mb("person" if who["side"] == "person" or c["owner"] == SUPPORT else "staff", None if c["owner"] == SUPPORT else s.p.billing.tier(c["owner"], "lynkchat"))
        early = "empty" if size <= 0 else "too_big" if size > limit * A.MB else "program" if A.family(name) == "app" else None
        if early is None and who["side"] == "staff" and c["owner"] != SUPPORT and not F.fits(s.p.files.used(c["owner"]), size, s.p.files.ent(c["owner"]).get("storage_gb")): early = "storage_full"
        before = A.sent_before(sha256, [{"sha256": f["sha256_sent"], "at": f["at"]} for _, f in s.files.items() if f["conv"] == conv and f["state"] in OPEN + ("held",)])
        f = {"conv": conv, "owner": c["owner"], "by": who["id"], "side": who["side"], "name": name, "caption": caption, "size": size, "sha256_sent": sha256, "sha256": None, "limit": limit,
             "at": int(s.now()), "state": "uploading", "why": None, "scan": None, "kind": None, "replaces": replaces, "need": list(need) if need else None, "keep_place": bool(keep_place), "place": None,
             "view_only": False, "no_download": False, "until": None, "stopped": False, "sealed": False, "saved": None, "have": []}
        f.update(s._controls(controls or {}))
        if early: f.update(state="refused", why=early)                     # said at once, before a single byte is spent
        s.files.put(aid, f)
        if early: s._state(aid, f); s._answered(aid)
        return {**s.where(aid), "sent_before": before}

    def _controls(s, k):
        if not set(k) <= {"view_only", "no_download", "days"}: raise ValueError("unknown control")
        days = k.get("days")
        if days is not None and not F.share_days_ok(days): raise ValueError("a file ends within a year")
        return {"view_only": bool(k.get("view_only")), "no_download": bool(k.get("no_download") or k.get("view_only")), "until": None if days is None else int(s.now()) // DAY + days}

    def _have(s, aid):
        return list(s._file(aid)["have"])

    def where(s, aid):
        f = s._file(aid)
        if f["state"] != "uploading": return {"state": f["state"], "why": f["why"], "next": [], "percent": 0 if f["state"] == "refused" else 100}
        u = A.upload(f["size"], s._have(aid))
        return {"state": "uploading", "why": None, "next": u["next"], "percent": u["percent"], "pieces": u["pieces"]}

    def piece(s, aid, who, n, data):
        f = s._file(aid)
        if f["by"] != who["id"]: raise PermissionError("not your file")
        if f["state"] != "uploading": return s.where(aid)
        size, last = A.REG["upload"]["piece_kb"] * A.KB, A.pieces(f["size"]) - 1
        if isinstance(n, bool) or not isinstance(n, int) or not 0 <= n <= last or len(data) != (size if n < last else f["size"] - last * size): raise ValueError("that piece does not fit this file")
        if n not in f["have"]:
            s.bits.put(f"{aid}:{n}", {"b64": base64.b64encode(data).decode()})
            f["have"] = sorted(f["have"] + [n])
        got = s.where(aid)
        return got if got["next"] else s._arrived(aid)

    # ---- the check, before anyone else sees it --------------------------------------------------------------------------------------
    def _arrived(s, aid):
        f = s._file(aid)
        data = b"".join(base64.b64decode(s.bits[f"{aid}:{n}"]["b64"]) for n in f["have"])
        for n in f["have"]: s.bits.pop(f"{aid}:{n}")
        f["have"] = []
        if _sha(data) != f["sha256_sent"]:                                 # something changed on the way: the device sends it again
            return {"state": "uploading", "why": "changed_on_the_way", "next": A.upload(f["size"], [])["next"], "percent": 0, "pieces": A.pieces(f["size"])}
        own = None if f["owner"] == SUPPORT else dict(s.rules.get(f["owner"]) or {})
        res = A.judge(f["name"], data[:64], len(data), f["limit"], own)
        f["kind"] = A.kind_of(data[:64])
        if res["result"] != "refused":
            seen = s.scanner.scan(aid, data)["state"]
            f["scan"] = seen
            if seen == "not_clean": res = {"result": "refused", "why": "harmful"}
        if res["result"] != "refused":
            rule = A.secret_rule(f["name"])
            if rule and len(data) <= A.REG["secrets"]["read_mb"] * A.MB and "card" in CH.mask(_text(data))["found"]:
                if rule == "refuse": res = {"result": "refused", "why": "card_number"}
                else: f["then"] = res; res = {"result": "asking", "why": "card_number"}
        if res["result"] != "refused": data = s._clean(f, data); f["sha256"] = _sha(data); s.blobs.put(aid, {"b64": base64.b64encode(data).decode()})
        f["size"] = len(data) if res["result"] != "refused" else f["size"]
        f.update(state=res["result"], why=res["why"])
        s._state(aid, f)
        s._answered(aid)
        return s.where(aid)

    def _clean(s, f, data):
        """A picture without its hidden data. Where that cannot be done yet, the sender is told (place: "may_hold")."""
        if f["kind"] in PICTURES and not f["keep_place"]:
            from services.images import strip
            f["place"] = "removed"
            return strip(f["kind"], data)
        f["place"] = "kept" if f["keep_place"] else "may_hold" if A.ext(f["name"]) in HIDES_DATA else None
        return data

    def answer_card_question(s, aid, who, not_a_card):
        """The sender says whether the long number in a list is a card number. If it is, the file goes no further and nothing of it is kept."""
        f = s._file(aid)
        if f["by"] != who["id"]: raise PermissionError("only the sender answers this")
        if f["state"] != "asking": raise ValueError("nothing is being asked")
        if not_a_card is True: f.update(state=f["then"]["result"], why=f["then"]["why"])
        else: f.update(state="refused", why="card_number"); s.blobs.pop(aid)
        s._write(aid, "said_not_a_card" if not_a_card is True else "said_a_card", who["id"])
        s._state(aid, f)
        s._answered(aid)
        return s.where(aid)

    # ---- held files -------------------------------------------------------------------------------------------------------------------
    def held(s, owner, who):
        """The files a person has to decide on: the reason and the kind of file, oldest first."""
        out = []
        for aid, f in s.files.items():
            if f["owner"] == owner and f["state"] == "held" and f["by"] != who["id"] and s._may_decide(s._conv(f["conv"]), who):
                out.append({"id": aid, "conv": f["conv"], "name": f["name"], "why": f["why"], "size": f["size"], "at": f["at"], "check": CK.result("attachment.scan", "held")})
        return sorted(out, key=lambda x: (x["at"], x["id"]))

    def decide(s, aid, who, let_through, reason=None):
        f = s._file(aid)
        if not s._may_decide(s._conv(f["conv"]), who): raise PermissionError("only a person who may decide on held files")
        if f["by"] == who["id"]: raise PermissionError("whoever sent a file never lets it through")
        if f["state"] != "held": raise ValueError("this file is not held")
        if let_through: f.update(state="warned")                             # the reason stays on it, so the reader is warned
        else: f.update(state="refused", why=reason or f["why"]); s.blobs.pop(aid)
        s._write(aid, "let_through" if let_through else "refused", who["id"])
        s._state(aid, f)
        s._answered(aid)
        return f["state"]

    # ---- seeing and opening ---------------------------------------------------------------------------------------------------------
    def listed(s, conv, who):
        """The files of a conversation as this person sees them, oldest first. A file on its way, held, asked about or refused shows only to
        its sender; a file that was stopped or has ended stays as a line, without its name."""
        s._in(conv, who)
        rows = sorted(((aid, f) for aid, f in s.files.items() if f["conv"] == conv), key=lambda x: (x[1]["at"], x[0]))
        ver = {v["id"]: v for v in A.versions([{"id": a, **({"replaces": f["replaces"]} if f["replaces"] else {})} for a, f in rows if f["state"] in OPEN])}
        today, out = int(s.now()) // DAY, []
        for aid, f in rows:
            mine = f["by"] == who["id"]
            if f["state"] not in OPEN + ("taken_back",) and not mine: continue
            gone = s._gone(f)
            v = ver.get(aid, {"version": 1, "replaced": False})
            out.append({"id": aid, "mine": mine, "side": f["side"], "at": f["at"], "state": f["state"], "gone": gone, "why": f["why"], "name": None if gone and not mine else f["name"],
                        "caption": "" if gone and not mine else f["caption"], "size": f["size"], "tile": A.tile(f["name"]), "version": v["version"], "place": f["place"] if mine else None, "saved": bool(f["saved"]) and who["side"] == "staff",
                        "badges": [] if gone else A.badges({"result": f["state"], "uploading": f["state"] == "uploading", "scan": f["scan"], "view_only": f["view_only"], "no_download": f["no_download"], "until": f["until"],
                                                            "sealed": f["sealed"], "version": v["version"], "replaced": v["replaced"]}, today)})
        return out

    def drop(s, aid):
        """A person asked to be forgotten: the file and its name go, the line of it stays for the figures."""
        f = s.files.get(aid)
        if f: f.update(name="", caption="", state="refused", why="forgotten", have=[]); s.blobs.pop(aid)

    def _gone(s, f):
        return "taken_back" if f["state"] == "taken_back" else "stopped" if f["stopped"] else "ended" if f["until"] is not None and int(s.now()) // DAY >= f["until"] else None

    def open(s, aid, who, download=False):
        f = s._file(aid)
        c = s._conv(f["conv"])
        deciding = f["state"] == "held" and f["by"] != who["id"] and s._may_decide(c, who)
        if not deciding: s._in(f["conv"], who)
        mine = f["by"] == who["id"]
        if f["state"] not in OPEN and not deciding and not (mine and f["state"] in ("held", "asking")): raise PermissionError("this file is not there to open")
        if s._gone(f) and not mine: raise PermissionError("this file is no longer shared")
        if download and f["no_download"] and not mine: raise PermissionError("the sender does not let this file be downloaded")
        s._write(aid, "downloaded" if download else "opened", who["id"])
        return {"name": f["name"], "kind": f["kind"], "sha256": f["sha256"], "watermark": f["view_only"] and not mine, "warn": f["why"] if f["state"] != "safe" else None, "data": base64.b64decode(s.blobs[aid]["b64"])}

    def stop(s, aid, who):
        """Stop sharing, at any time: the other side can no longer open it. What they already downloaded stays with them, and the screen says so."""
        f = s._file(aid)
        if f["by"] != who["id"]: raise PermissionError("only the sender stops a file")
        f["stopped"] = True
        s._write(aid, "stopped", who["id"])
        s._emit(f["owner"], "attachment.state", {"attachment_id": aid, "conversation_id": f["conv"], "state": "stopped", "why": None})
        return any(h["what"] == "downloaded" and h["who"] != who["id"] for h in s.history(aid))

    def take_back(s, aid, who):
        """Deletes a file for both sides, within the chat's edit window."""
        f = s._file(aid)
        if f["by"] != who["id"]: raise PermissionError("only the sender takes a file back")
        if f["state"] not in OPEN + ("held", "asking"): raise ValueError("there is nothing to take back")
        if not CH.edit_allowed("text", f["by"], who["id"], (int(s.now()) - f["at"]) // 60): raise PermissionError("the time to take it back has passed; stop sharing it instead")
        if f["sealed"] or f["saved"]: raise PermissionError("a sealed or kept file is not taken back")
        f.update(state="taken_back", why=None)
        s.blobs.pop(aid)
        s._write(aid, "taken_back", who["id"])
        s._state(aid, f)

    # ---- keeping and sealing --------------------------------------------------------------------------------------------------------
    def keep(s, aid, who, record_kind, record_id, kind="other"):
        """Keeps a file under a record in LynkFiles, with one tap. Its own rules apply there: types, storage, who may see it."""
        f = s._file(aid)
        c = s._in(f["conv"], who)
        if c["owner"] == SUPPORT or who["side"] != "staff": raise PermissionError("a business keeps files in its own LynkFiles")
        if f["state"] not in OPEN or s._gone(f): raise PermissionError("this file is not there to keep")
        if f["no_download"] and f["by"] != who["id"]: raise PermissionError("the sender does not let this file be kept")
        did = s.p.files.store(c["owner"], who["id"], record_kind, record_id, kind, base64.b64decode(s.blobs[aid]["b64"]), side="external" if c["place"] == "storefront" else "internal")
        f["saved"] = did
        s._write(aid, "kept", who["id"])
        return did

    def seal(s, aid, who):
        """A code anyone can check against the file: the exact content and the time LynkOmni sealed it. Only its fingerprint is kept."""
        f = s._file(aid)
        if f["by"] != who["id"]: raise PermissionError("the sender seals a file")
        if f["state"] not in OPEN or s._gone(f): raise PermissionError("this file is not there to seal")
        code = F.format_code(secrets.randbits(60))
        s.seals.put(_sha(code.encode()), {"sha256": f["sha256"], "at": int(s.now())})
        f["sealed"] = True
        s._write(aid, "sealed", who["id"])
        return code

    def check_seal(s, code, data):
        """Anyone may check: same (the content is exactly what was sealed), changed, or unknown. Never who sealed it."""
        if not F.code_ok(code): return {"result": "unknown"}
        r = s.seals.get(_sha(code.upper().encode()))
        if not r: return {"result": "unknown"}
        return {"result": "same" if hmac.compare_digest(r["sha256"], _sha(data)) else "changed", "sealed_at": r["at"]}

    # ---- asking for files ---------------------------------------------------------------------------------------------------------------
    def ask(s, conv, who, needs=None, template=None, days=None, note=""):
        """Asks the person for one to ten things. needs: the things in the asker's own words; template: a ready list of the register."""
        c = s._in(conv, who)
        if who["side"] != "staff": raise PermissionError("the business or LynkSupport asks for files")
        if (needs is None) == (template is None): raise ValueError("choose a ready list or write what you need")
        needs = list(A.REG["requests"]["templates"][template]) if template else [" ".join(str(n).split()) for n in needs]
        if any(not 0 < len(n) <= 80 for n in needs): raise ValueError("name each thing in at most 80 letters")
        if any(n.lower().replace(" ", "_").replace("-", "_") in A.REG["identity_papers"] for n in needs): raise PermissionError("identity papers go through the identity check, never a chat")
        A.request_state(needs, {}, 0, 0)                                     # one to ten different things
        if CH.mask(" ".join(needs) + " " + note)["found"]: raise ValueError("no card number in a request")
        if days is not None and not F.share_days_ok(days): raise ValueError("a request ends within a year")
        rid, today = uuid.uuid4().hex, int(s.now()) // DAY
        s.reqs.put(rid, {"conv": conv, "owner": c["owner"], "by": who["id"], "needs": needs, "template": template, "note": note, "asked": today, "until": None if days is None else today + days, "cancelled": False, "reminded": [], "told": None})
        s._request_moved(rid)
        if c["owner"] == SUPPORT and s.p.support.get(conv)["state"] in ("assigned", "in_progress"): s.p.support._state(conv, "pending_customer")
        s._tell(rid, "document_requested", c["person"], "asked")
        return rid

    def _need(s, conv, need):
        rid, what = need
        r = s.reqs.get(rid)
        if not r or r["conv"] != conv or what not in r["needs"]: raise ValueError("nobody asked for that here")
        if s.request(rid)["state"] in ("done", "ended", "cancelled"): raise PermissionError("this request is closed")

    def request(s, rid):
        """Where a request stands: the newest file for each thing decides. {state, left, again, remind}"""
        r, got = s.reqs[rid], {}
        for _, f in sorted(s.files.items(), key=lambda x: x[1]["at"]):
            if f["need"] and f["need"][0] == rid and f["state"] in OPEN + ("held", "refused"):
                if not (f["state"] == "refused" and got.get(f["need"][1]) in OPEN + ("held",)): got[f["need"][1]] = f["state"]
        return A.request_state(r["needs"], got, r["asked"], int(s.now()) // DAY, r["until"], r["cancelled"])

    def _request_moved(s, rid):
        r, st = s.reqs[rid], s.request(rid)["state"]
        if r["told"] == st: return st
        was, r["told"] = r["told"], st
        if was is None or TRACK[was] != TRACK[st]: s._emit(r["owner"], "document_request.state", {"request_id": rid, "state": TRACK[st]})
        s._emit(r["owner"], "attachment.request_state", {"request_id": rid, "conversation_id": r["conv"], "state": st, "things": len(r["needs"])})
        return st

    def _answered(s, aid):
        f = s._file(aid)
        if not f["need"]: return
        rid = f["need"][0]
        before = s.reqs[rid]["told"]
        if s._request_moved(rid) == "done" and before != "done":
            r = s.reqs[rid]
            s._tell(rid, "document_request_answered", r["by"], "done")
            if r["owner"] == SUPPORT and s.p.support.get(r["conv"])["state"] == "pending_customer": s.p.support._state(r["conv"], "in_progress")

    def _tell(s, rid, kid, person, step):
        r = s.reqs[rid]
        if person: s.p.notifier.notify(kid, person, f"{kid}:{rid}:{step}", int(s.now()), record=rid, business=None if r["owner"] == SUPPORT else r["owner"])

    def cancel(s, rid, who):
        r = s.reqs[rid]
        s._in(r["conv"], who)
        if who["side"] != "staff": raise PermissionError("the side that asked cancels")
        r["cancelled"] = True
        for _, l in s.links.items():
            if l["request"] == rid: l["stopped"] = True
        return s._request_moved(rid)

    def remind(s):
        """The daily look: each open request is reminded on its days, once a day, and one whose time is over says so. Returns the ids reminded."""
        out, today = [], int(s.now()) // DAY
        for rid, r in s.reqs.items():
            st = s.request(rid)
            s._request_moved(rid)
            if st["remind"] and today not in r["reminded"]:
                r = s.reqs[rid]; r["reminded"] = r["reminded"] + [today]
                s._tell(rid, "document_requested", s._conv(r["conv"])["person"], f"day{today}")
                out.append(rid)
        return out

    # ---- a link for someone without an account, and email ----------------------------------------------------------------------------
    def link(s, rid, who, days=None):
        """A private address where someone without an account sends what was asked. It always ends and opens nothing else."""
        r = s.reqs[rid]
        s._in(r["conv"], who)
        if who["side"] != "staff": raise PermissionError("the side that asked makes the link")
        if s.request(rid)["state"] not in ("asked", "partly"): raise PermissionError("this request is closed")
        days = A.REG["requests"]["link_days"] if days is None else days
        if not F.share_days_ok(days): raise ValueError("a link ends within a year")
        token = secrets.token_urlsafe(24)
        s.links.put(uuid.uuid4().hex, {"token": secrethash.lookup_digest(token), "request": rid, "until": int(s.now()) + days * DAY, "stopped": False})
        return token

    def _by_link(s, token):
        d = secrethash.lookup_digest(token or "")
        for lid, l in s.links.items():
            if hmac.compare_digest(l["token"], d):
                if l["stopped"] or int(s.now()) >= l["until"] or s.request(l["request"])["state"] in ("done", "ended", "cancelled"): break
                return lid, l["request"]
        raise PermissionError("this link is no longer open")

    def link_page(s, token):
        """What the page of a link shows: who asks and what is still needed. Never the conversation, a name of the person, or a file sent."""
        _, rid = s._by_link(token)
        r, st = s.reqs[rid], s.request(rid)
        return {"business": None if r["owner"] == SUPPORT else r["owner"], "note": r["note"], "template": r["template"], "needs": r["needs"], "left": st["left"], "again": st["again"]}

    def link_start(s, token, aid, name, size, sha256, need):
        lid, rid = s._by_link(token)
        return s.start(s.reqs[rid]["conv"], {"id": "link:" + lid, "side": "person"}, aid, name, size, sha256, need=(rid, need), _link=True)

    def link_piece(s, token, aid, n, data):
        d = secrethash.lookup_digest(token or "")                          # the last thing asked closes the link; a file already on its way still ends well
        lid = next((k for k, l in s.links.items() if hmac.compare_digest(l["token"], d) and not l["stopped"] and int(s.now()) < l["until"]), None)
        if lid is None: raise PermissionError("this link is no longer open")
        return s.piece(aid, {"id": "link:" + lid, "side": "person"}, n, data)

    def by_email(s, conv, sender, attachments, event_id):
        """Files that came with an answer by email, for the conversation its own reply address belongs to. Each passes the same check; the
        same email arriving twice adds nothing. attachments: [(name, bytes)]. Returns one state for each."""
        c, out = s._conv(conv), []
        for i, (name, data) in enumerate(attachments):
            aid, who = "mail-" + _sha(f"{conv}|{event_id}|{i}".encode())[:32], {"id": "email:" + secrethash.lookup_digest(sender.strip().lower())[:24], "side": "person"}
            fresh = aid not in s.files
            got = s.start(conv, who, aid, name, len(data), _sha(data), _link=True)
            if fresh and got["state"] == "uploading":
                got = s._put_all(aid, who, data)
            out.append({"id": aid, "state": got["state"], "why": got["why"]})
        return out

    def _put_all(s, aid, who, data):
        size = A.REG["upload"]["piece_kb"] * A.KB; got = None
        for n in range(A.pieces(len(data))): got = s.piece(aid, who, n, data[n * size:(n + 1) * size])
        if got["state"] == "asking":                                         # nobody is there to answer: a person decides
            f = s._file(aid); f.update(state="held", why="card_number"); s._state(aid, f); got = s.where(aid)
        return got
    def put_all(s, aid, who, data):
        """A whole file that is here already, such as one that came by email. Returns its state after the check."""
        return s._put_all(aid, who, data)["state"]

    # ---- what a person adds for LynkSupport ------------------------------------------------------------------------------------------
    def add_context(s, conv, who, kind, facts, consent=False):
        """This screen, a payment to talk about, or the device's details: only the register's facts, only what the person saw and sent."""
        c = s._in(conv, who)
        if c["place"] != "support" or who["side"] != "person": raise PermissionError("a person adds this to their own request to LynkSupport")
        bad = A.context_problems(kind, facts, consent)
        if bad: raise ValueError("cannot be added: " + ", ".join(bad))
        cid = uuid.uuid4().hex
        s.context.put(cid, {"conv": conv, "kind": kind, "facts": dict(facts), "at": int(s.now())})
        s._emit(SUPPORT, "attachment.context_added", {"conversation_id": conv, "kind": kind})
        return cid

    def context_of(s, conv, who):
        s._in(conv, who)
        return [{"kind": x["kind"], "facts": x["facts"], "at": x["at"]} for _, x in s.context.items() if x["conv"] == conv]


def _text(data):
    for enc in ("utf-16",) if data[:2] in (b"\xff\xfe", b"\xfe\xff") else ("utf-8", "latin-1"):
        try: return data.decode(enc)
        except UnicodeDecodeError: continue
    return ""
