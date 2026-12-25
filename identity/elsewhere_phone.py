"""Continue with LynkOmni from a button phone, by USSD, text or voice menu (point 19; build section 11; catalog/sign-in-elsewhere.v1.json "phone";
the menu itself is identity/basic_phone.py). The person types only their username on the other screen and answers on their own phone.

Kept here: the screen never learns whether a username exists; ten requests in an hour stop the asking; the number on the screen is chosen, never read out;
the account PIN is asked for every yes and counted by the account itself; a PIN under duress signs nothing in and looks the same (the menu's own action raises the silent alert); only facts the app
needs are given, because a small menu cannot show each wished one; it stays off until the text and USSD partner is signed in the person's country."""
import json, os

from core import elsewhere as E
from identity.elsewhere_more import _now


class Phone:
    def __init__(s, e):
        s.e, s.a, s.db = e, e.a, e.db
        s.db.executescript("""create table if not exists el_phone(digest text primary key, person text, at real);""")
    def on(s, country):
        """Is a gateway for basic phones signed in this country? The practice stand-in counts only in the practice place."""
        import providers
        if os.environ.get("LYNK_MODE") == "sandbox": return True
        i = next(x for x in providers.registry()["items"] if x["id"] == "ussd_gateway"); return providers.item_status(i, (country or "").upper()) in providers.OK_STATUS
    def _country(s, person): r = s.db.execute("select country from acct_signup where person=?", (person,)).fetchone(); return r[0] if r else None
    def hint(s, username, digest, app, t):
        """The screen named a person. Nothing is said back: not whether they exist, not whether they were asked."""
        r = s.db.execute("select person from acct_people where username=?", (str(username).strip().lower().lstrip("@"),)).fetchone()
        if not r or not s.on(s._country(r[0])) or not s.e._open(app, r[0]): return
        n = s.db.execute("select count(*) from el_phone where person=? and at>?", (r[0], t - E.LIM["asks_window_s"])).fetchone()[0]
        if n < E.LIM["asks"]: s.db.execute("insert into el_phone values(?,?,?)", (digest, r[0], t)); s.db.commit()
    def _row(s, person, digest, t):
        r = s.db.execute("select d.app,d.facts,d.screen,d.number,d.choices,d.at,d.stay from el_devices d join el_phone p on p.digest=d.digest where p.person=? and d.digest=? and d.state='waiting'", (person, digest)).fetchone()
        return r if r and t < r[5] + E.LIM["device_s"] else None
    def waiting(s, person, now=None):
        """What the menu shows: the newest first, each with the app, its screen, the facts it needs and the numbers to choose from."""
        t, out = _now(now), []
        for (d,) in s.db.execute("select digest from el_phone where person=? order by at desc, rowid desc", (person,)).fetchall():
            r = s._row(person, d, t)
            if r and s.e._open(r[0], person): out.append({"id": d, "app": s.e.dev._app(r[0])["name"], "screen": r[2], "facts": [f for f in json.loads(r[1]) if f != "openid" and f in s.e._reg(r[0])["needs"]], "numbers": json.loads(r[4])})
        return out[:E.REG["phone"]["waiting"]]
    def answer(s, person, digest, number, yes, pin=None, duress=False, now=None):
        """The person's answer from the menu. True when the screen is signed in; every other end says only that it did not work."""
        t = _now(now); r = s._row(person, digest, t)
        if not r or not s.e._open(r[0], person): return False
        good = bool(yes) and not duress and str(number) == r[3] and not s.db.execute("select 1 from prot_locks where person=? and unlocked_at is null", (person,)).fetchone()
        if good:
            try: s.a.idp.sign_in_pin(person, pin or "", "ussd", now)
            except PermissionError: return False                                       # the account counts it; the request still waits for the right PIN
        if s.db.execute("update el_devices set state=?, person=? where digest=? and state='waiting'", ("busy" if good else "refused", person, digest)).rowcount != 1: return False
        s.db.commit(); s.e.plus.count(r[0], "yes" if good else "no", t)
        if not good: return False
        _, given = s.e._agree(person, r[0], json.loads(r[1]), (), t, now); s.db.execute("update el_devices set state='yes', given=?, signed_in=? where digest=?", (json.dumps(given), t, digest)); s.db.commit(); return True
    def tick(s, t): s.db.execute("delete from el_phone where at<?", (t - 86400,)); s.db.commit()
