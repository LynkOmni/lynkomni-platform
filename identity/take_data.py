"""Take your data with you (LynkID, build section 7; catalog/my-data.v1.json download): one file with everything, a copy sent straight to
the person's own cloud storage, and the settings brought back from an earlier file.

The file is made when the person fetches it and is kept nowhere. Every fetch and copy needs a fresh check that it is them, waits while the
account is protected (a new device, a recovery, Lock everything) and is told to the person's other devices. A password, key, code or
protection setting is never in it. Only the storage's answer says a copy arrived."""
import hashlib, html, io, json, time, uuid, zipfile

import core.regions as regions
from core import my_data as D
from services.data_copy_partners import SandboxDataCopy

DL = D.REG["download"]


def _now(n): return time.time() if n is None else n
def _iso(t): return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(t))


class TakeData:
    def __init__(s, account, partner=None):
        s.a, s.db, s.partner = account, account.db, partner or SandboxDataCopy()
        s.extra = {}                                                       # part -> rows(person): a service that keeps the person's own records joins with them
        s.db.executescript("""
        create table if not exists td_storage(person text primary key, request text, ref text, at real);
        create table if not exists td_copies(id text primary key, person text, request text, state text, at real, answered real);""")

    def join(s, part, rows):
        if part not in DL["parts"]: raise KeyError(part)
        s.extra[part] = rows

    # ---- asking and fetching
    def ask(s, person, stepup, device=None, now=None):
        """Opens the request; it is ready at once and may be fetched for some days, each time with a fresh check."""
        if not s.a.can_export(person, stepup, device, now): raise PermissionError("a fresh check that it is you comes first")
        r = s.a.open_data_request(person, now)["request_id"]; s.a.mark_data_ready(r, now); return r
    def _open(s, person, request, stepup, device, now):
        if not s.a.can_export(person, stepup, device, now): raise PermissionError("a fresh check that it is you comes first")
        r = s.db.execute("select expires from acct_requests where id=? and person=?", (request, person)).fetchone()
        if not r or r[0] is None: raise PermissionError("there is no such request")
        if _now(now) >= r[0]: raise ValueError("ended")
    def fetch(s, person, request, stepup, parts=None, device=None, words=None, lang="en", now=None):
        s._open(person, request, stepup, device, now); parts = parts or DL["parts"]; data = s.build(person, parts, words, lang, now)
        s._told(person, parts, "download", now); return data
    def _told(s, person, parts, to, now):
        lid = s.a._lynkid(person); s.a.emit(person, "DataTaken", {"lynkid": lid, "parts": sorted(parts), "to": to}, now)
        s.a.emit(person, "SecurityAlertSent", {"lynkid": lid, "kind": "data_request", "channels": ["push", "email"]}, now)

    # ---- the file
    def _rows(s, person, part, now):
        a = s.a; kept = {k["kind"]: k for k in a.my_data.kept(person, now)}
        if part == "profile": return a.own_details(person)
        if part == "settings": return {"choices": a.follow.all(person), "keep_days": {k: a.my_data.days(person, k) for k in D.KINDS if D.KINDS[k]["delete"] == "item" and D.KINDS[k]["days"]}, "assist_memory": a.my_data.memory_on(person)}
        if part == "sharing": return {"consents": [{k: c[k] for k in ("scope", "grantee", "purpose", "granted", "expires", "withdrawn")} for c in a.consents(person, now, True)], "connected": a.outside.linked(person), "legal_name_given_to": a.legal_name_went(person)}
        if part == "sign_ins": return [{k: x[k] for k in ("site", "device_name", "place", "started")} for x in a.sessions(person, now)]
        if part == "addresses": return [{k: x[k] for k in ("label", "text", "at")} for x in a.follow.addresses(person)]
        if part == "checks": return a.p.check_cases.mine(person, now) if hasattr(a.p, "check_cases") else []
        if part == "votes": return [{k: x[k] for k in ("vote", "when", "voted", "opens_at", "closes_at", "receipt")} for x in a.p.vote_voter.mine(person, now)] if hasattr(a.p, "vote_voter") else []
        if part in s.extra: return s.extra[part](person)
        return [{"what": x["what"], "at": x["at"]} for x in kept[part]["lines"]] if part in kept else []

    def build(s, person, parts, words=None, lang="en", now=None):
        """The zip itself. words is the reader's own word list; without one the page names each part by its id."""
        bad = D.parts_problem(parts)
        if bad: raise ValueError(bad)
        now, words = _now(now), words or {}; files = {}
        for p in [x for x in DL["parts"] if x in parts]: files[f"data/{p}.json"] = json.dumps({"part": p, "made_at": _iso(now), "data": s._rows(person, p, now)}, ensure_ascii=False, indent=1, default=str).encode()
        files["read-me.html"] = s._page([(p, json.loads(files[f"data/{p}.json"])["data"]) for p in DL["parts"] if p in parts], words, lang).encode()
        files["list.json"] = json.dumps({"kind": "lynkomni.my-data", "version": 1, "made_at": _iso(now), "files": [{"name": n, "bytes": len(b), "sha256": hashlib.sha256(b).hexdigest()} for n, b in files.items()]}, indent=1).encode()
        out = io.BytesIO()
        with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
            for n, b in files.items(): z.writestr(n, b)
        if len(out.getvalue()) > DL["most_bytes"]: raise ValueError("too_big")
        return out.getvalue()

    @staticmethod
    def _page(sections, words, lang):
        def show(v):
            if isinstance(v, dict): return "<dl>" + "".join(f"<dt>{html.escape(str(k))}</dt><dd>{show(x)}</dd>" for k, x in v.items()) + "</dl>"
            if isinstance(v, list): return "<ul>" + "".join(f"<li>{show(x)}</li>" for x in v) + "</ul>" if v else "0"
            return html.escape("" if v is None else str(v))
        rtl = lang in ("ar", "fa", "ur", "ps", "ckb", "sd", "ug", "he", "yi")
        return (f'<!doctype html><html lang="{html.escape(lang)}" dir="{"rtl" if rtl else "ltr"}"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>LynkOmni</title>'
                "<style>body{font:16px/1.5 sans-serif;margin:2rem auto;max-width:50rem;padding:0 1rem;overflow-wrap:anywhere}dt{font-weight:700}dd{margin:0 0 .5rem}</style><h1>LynkOmni</h1>"
                + "".join(f"<h2>{html.escape(words.get(p, p))}</h2>{show(v)}" for p, v in sections) + "</html>")

    # ---- a copy to the person's own storage
    def ready(s, country): return regions.enabled(country, "data_copy")
    def connect(s, person, now=None):
        r = uuid.uuid4().hex; ans = s.partner.ask(r)
        if ans.get("ok"): s.db.execute("insert or replace into td_storage values(?,?,null,?)", (person, r, _now(now))); s.db.commit()
        return r
    def storage_answer(s, request, ref, now=None):
        """The cloud alone writes the storage's answer: a reference when the person said yes there, None when not."""
        n = s.db.execute("update td_storage set ref=?, at=? where request=? and ref is null", (ref, _now(now), request)).rowcount; s.db.commit(); return bool(n)
    def copy(s, person, request, stepup, country, parts=None, device=None, words=None, lang="en", now=None):
        s._open(person, request, stepup, device, now)
        if not s.ready(country): raise PermissionError("coming_soon")
        r = s.db.execute("select ref from td_storage where person=?", (person,)).fetchone()
        if not r or not r[0]: raise PermissionError("connect your storage first")
        parts = parts or DL["parts"]; data = s.build(person, parts, words, lang, now); i = uuid.uuid4().hex
        if not s.partner.send(r[0], i, "lynkomni-my-data.zip", data, hashlib.sha256(data).hexdigest()).get("ok"): raise ValueError("not_taken")
        s.db.execute("insert into td_copies values(?,?,?,'sent',?,null)", (i, person, request, _now(now))); s.db.commit(); s._told(person, parts, "own_storage", now); return i
    def copy_answer(s, copy_id, arrived, now=None):
        """Only the storage's answer ends a copy, once; a repeat changes nothing."""
        r = s.db.execute("select person from td_copies where id=? and state='sent'", (copy_id,)).fetchone()
        if not r: return False
        st = "confirmed" if arrived else "failed"; s.db.execute("update td_copies set state=?, answered=? where id=?", (st, _now(now), copy_id)); s.db.commit()
        s.a.emit(r[0], "DataCopyAnswered", {"lynkid": s.a._lynkid(r[0]), "copy_id": copy_id, "state": st}, now); return True
    def copies(s, person): return [{"copy_id": i, "state": st, "at": at} for i, st, at in s.db.execute("select id,state,at from td_copies where person=? order by at desc", (person,))]
    def disconnect(s, person): s.db.execute("delete from td_storage where person=?", (person,)); s.db.commit()

    # ---- settings brought back from an earlier file
    def bring_back(s, person, data, device, now=None):
        """Takes only the settings, and only when the file is whole and unchanged. Consents, sign-in and protection never come from a file."""
        if len(data) > DL["most_bytes"] or data[:4] != b"PK\x03\x04": raise ValueError("not_this_file")
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                if sum(i.file_size for i in z.infolist()) > 4 * DL["most_bytes"]: raise ValueError("not_this_file")
                want = {f["name"]: f["sha256"] for f in json.loads(z.read("list.json"))["files"]}; raw = z.read("data/settings.json")
            got = json.loads(raw)["data"]
        except (KeyError, zipfile.BadZipFile, json.JSONDecodeError, TypeError, UnicodeDecodeError): raise ValueError("not_this_file") from None
        if want.get("data/settings.json") != hashlib.sha256(raw).hexdigest(): raise ValueError("changed_file")
        done, left = [], []
        for k, v in (got.get("choices") or {}).items():
            if D.choice_problem(k, v): left.append(k); continue
            (done if s.a.follow.put(person, device, k, v, now=now)["kept"] else left).append(k)
        for k, d in (got.get("keep_days") or {}).items():
            if D.keep_problem(k, d): left.append(k)
            elif s.a.my_data.days(person, k) != d: s.a.my_data.keep_for(person, k, d, now); done.append(k)
        if isinstance(got.get("assist_memory"), bool) and got["assist_memory"] != s.a.my_data.memory_on(person): s.a.my_data.set_memory(person, got["assist_memory"], now); done.append("assist_memory")
        s.a.emit(person, "SettingsBroughtBack", {"lynkid": s.a._lynkid(person), "count": len(done)}, now); return {"done": done, "left": left}

    def gone(s, person):
        for t in ("td_storage", "td_copies"): s.db.execute(f"delete from {t} where person=?", (person,))
        s.db.commit()
