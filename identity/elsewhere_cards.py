"""Memberships, tickets and certificates as signed cards in the person's own wallet (point 39; build section 11; rules core/credentials.py and
catalog/sign-in-elsewhere.v1.json "cards"): OpenID4VCI with a pre-authorised code and a typed code, and OpenID4VP for an app that asks to see one.

Closed: nothing is offered until `open` is set after the security review, and only by a service that joined with `source`. Kept here: a card carries no
name, no contact and no number LynkOmni knows the person by; LynkOmni keeps only that a card was given and its place in the list, never its facts. An
answer to whoever asked waits sealed until they read it, once and within five minutes, and is gone. What is needed and what is only wished for are asked
apart, so the person leaves out what they like; a lost phone or a cancelled ticket takes the card back at once.

A business gives passes only after its owner or a manager switched that kind on, cancels one with a reason, and never learns who holds which phone. Anyone
on its team may check a pass at a door. The pages are ts/src/passview.ts."""
import hmac, json, secrets

from core import credentials as C, elsewhere as E, secretbox
from core.secrethash import code_hash, code_matches, lookup_digest
from identity.elsewhere_more import _now

R = E.REG["cards"]
LISTED = 100_000                                                      # places in one status list


class Cards:
    def __init__(s, e):
        s.e, s.a, s.db, s.from_, s.of_ = e, e.a, e.db, {}, {}
        s.db.executescript("""create table if not exists el_cards(place integer primary key autoincrement, person text, kind text, ref text, wallet text, at real, taken real);
        create table if not exists el_offers(digest text primary key, person text, kind text, ref text, pin text, tries int, at real, used int);
        create table if not exists el_card_tokens(digest text primary key, offer text, nonce text, at real);
        create table if not exists el_card_asks(id text primary key, app text, kind text, facts text, wants text, nonce text, at real, used int, answer blob);
        create table if not exists el_card_keys(kid text primary key, sealed blob, since real);
        create table if not exists el_card_gives(org text, kind text, by text, at real, primary key(org, kind));
        create table if not exists el_card_log(org text, kind text, ref text, by text, what text, why text, at real);""")
    def source(s, kind, fn, of=None):
        """A service that gives cards joins with its own function: fn(person, ref) -> the facts as they are now, or None when it is not theirs.
        of(ref) -> the business whose thing it is, so its owner decides whether such passes are given; without it, LynkOmni itself gives them."""
        if kind not in R["kinds"]: raise ValueError("kind")
        s.from_[kind] = fn; s.of_[kind] = of
    def keys(s, now=None):
        """Cards last longer than a sign-in, so their keys are their own and stay published as long as a card may live."""
        t = _now(now); s.e._key(t, "el_card_keys"); longest = max(k["days"] for k in R["kinds"].values()) * 86400
        return {"keys": [E.public(secretbox.unseal(k)) for k, since in s.db.execute("select sealed,since from el_card_keys order by since").fetchall() if t < since + E.LIM["key_days"] * 86400 + longest]}
    def _need(s):
        if not R["open"]: raise PermissionError("closed until the security review")

    # ---- into the wallet
    def offer(s, person, session, kind, ref, now=None):
        """The person asks for a card of something that is theirs. Gives the wallet's offer and a six-digit code shown only on LynkOmni's own page."""
        s._need(); t = _now(now); s.e._ready(person, session, True, now)
        if kind not in s.from_ or not s.from_[kind](person, ref): raise KeyError("there is no such thing of yours")
        if s.of_[kind] and not s.gives(s.of_[kind](ref), kind): raise s.e.plus._refuse("access_denied", "this business does not give such passes")
        code, pin = secrets.token_urlsafe(32), f"{secrets.randbelow(10 ** 6):06d}"; s.db.execute("insert into el_offers values(?,?,?,?,?,0,?,0)", (lookup_digest(code), person, kind, ref, code_hash(pin), t)); s.db.commit()
        return {"credential_issuer": E.ISSUER, "credential_configuration_ids": [kind], "grants": {"urn:ietf:params:oauth:grant-type:pre-authorized_code": {"pre-authorized_code": code, "tx_code": {"input_mode": "numeric", "length": 6}}}}, pin
    def token(s, code, pin, now=None):
        s._need(); t = _now(now); d = lookup_digest(code or ""); r = s.db.execute("select pin,tries,at,used from el_offers where digest=?", (d,)).fetchone(); no = s.e.plus._refuse("invalid_grant", "this offer is over: ask for a new one")
        if not r or r[3] or t >= r[2] + R["offer_s"] or r[1] >= 3: raise no
        if not code_matches(pin or "", r[0]): s.db.execute("update el_offers set tries=tries+1 where digest=?", (d,)); s.db.commit(); raise no
        if s.db.execute("update el_offers set used=1 where digest=? and used=0", (d,)).rowcount != 1: raise no
        access, nonce = "lkc_" + secrets.token_urlsafe(32), secrets.token_urlsafe(16); s.db.execute("insert into el_card_tokens values(?,?,?,?)", (lookup_digest(access), d, nonce, t)); s.db.commit()
        return {"access_token": access, "token_type": "Bearer", "expires_in": R["offer_s"], "c_nonce": nonce}
    def card(s, access, proof, now=None):
        """The wallet proves its own key and gets the card. The facts are read from the service at this moment."""
        s._need(); t = _now(now); d = lookup_digest(access or ""); r = s.db.execute("select o.person,o.kind,o.ref,c.nonce,c.at from el_card_tokens c join el_offers o on o.digest=c.offer where c.digest=?", (d,)).fetchone(); no = s.e.plus._refuse("invalid_token", "this offer is over: ask for a new one")
        if not r or t >= r[4] + R["offer_s"]: raise no
        try: head = json.loads(E.unb64(proof.split(".")[0])); jwk = head["jwk"]
        except (AttributeError, KeyError, TypeError, ValueError): raise s.e.plus._refuse("invalid_proof", "send the wallet's own key") from None
        c = E._checked(proof, jwk) if E.thumb(jwk) else None
        if not c or head.get("typ") != "openid4vci-proof+jwt" or c.get("aud") != E.ISSUER or not hmac.compare_digest(str(c.get("nonce")), r[3]): raise s.e.plus._refuse("invalid_proof", "this is not the wallet's proof for this offer")
        facts = s.from_[r[1]](r[0], r[2])
        if not facts: raise no
        if s.db.execute("select count(distinct wallet) from el_cards where person=? and kind=? and ref=? and taken is null and wallet<>?", (r[0], r[1], r[2], E.thumb(jwk))).fetchone()[0] >= R["wallets"]: raise s.e.plus._refuse("access_denied", "this card is on enough phones: take one back first")
        s.db.execute("delete from el_card_tokens where digest=?", (d,)); i = s.db.execute("insert into el_cards(person,kind,ref,wallet,at) values(?,?,?,?,?)", (r[0], r[1], r[2], E.thumb(jwk), t)).lastrowid; s.db.commit()
        return C.make(s.e._key(t, "el_card_keys"), r[1], facts, jwk, t, {"uri": f"{E.ISSUER}/cards/status/{i // LISTED}", "idx": i % LISTED})
    def mine(s, person): return [{"id": i, "kind": k, "ref": f, "since": at} for i, k, f, at in s.db.execute("select place,kind,ref,at from el_cards where person=? and taken is null order by place", (person,)).fetchall()]
    def take_back(s, person, i, now=None):
        n = s.db.execute("update el_cards set taken=? where place=? and person=? and taken is null", (_now(now), i, person)).rowcount; s.db.commit()
        if not n: raise KeyError("no such card")
    def ended(s, kind, ref, now=None):
        """The service says it is over (a cancelled ticket, an ended membership): every card of it stops."""
        n = s.db.execute("update el_cards set taken=? where kind=? and ref=? and taken is null", (_now(now), kind, ref)).rowcount; s.db.commit(); return n
    def status(s, n, now=None):
        """The public list, signed. It names nobody and says only which places are taken back."""
        s._need(); t = _now(now); rows = s.db.execute("select place from el_cards where place>=? and place<? and taken is not null", (n * LISTED, (n + 1) * LISTED)).fetchall()
        return E.sign(s.e._key(t, "el_card_keys"), {"sub": f"{E.ISSUER}/cards/status/{n}", "iat": int(t), "exp": int(t) + 86400, "ttl": 3600, "status_list": C.status_list(LISTED, [p - n * LISTED for (p,) in rows])}, "statuslist+jwt")

    # ---- the business that gives them
    def _leads(s, org, by):
        if s.a.idp.role_of(by, org) not in ("owner", "manager"): raise PermissionError("only the owner or a manager")
    def _log(s, org, kind, ref, by, what, why, t): s.db.execute("insert into el_card_log values(?,?,?,?,?,?,?)", (org, kind, ref, by, what, why, t)); s.db.commit()
    def give(s, org, by, kind, on, now=None):
        """On: its customers may add this kind to their phone. Off: no new ones; the ones already out go on until they end or are cancelled."""
        s._need(); s._leads(org, by); t = _now(now)
        if kind not in s.from_: raise ValueError("no service gives this kind yet")
        if on: s.db.execute("insert or ignore into el_card_gives values(?,?,?,?)", (org, kind, by, t))
        else: s.db.execute("delete from el_card_gives where org=? and kind=?", (org, kind))
        s._log(org, kind, "", by, "on" if on else "off", "", t)
    def gives(s, org, kind): return s.db.execute("select 1 from el_card_gives where org=? and kind=?", (org, kind)).fetchone() is not None
    def out(s, org, by):
        """The passes of this business that are on a phone: which ticket, membership or certificate, on how many phones and since when. Never whose phone."""
        s._leads(org, by); mine = lambda k, ref: s.of_.get(k) and s.of_[k](ref) == org
        return [{"kind": k, "ref": f, "phones": n, "since": at} for k, f, n, at in s.db.execute("select kind,ref,count(*),min(at) from el_cards where taken is null group by kind,ref order by min(at) desc, ref").fetchall() if mine(k, f)]
    def cancel(s, org, by, kind, ref, why, now=None):
        """A reason first; then every phone's pass for it stops. The person sees it is over; the reason stays with the business."""
        s._leads(org, by); t = _now(now)
        if not (why or "").strip(): raise ValueError("say why")
        if not (s.of_.get(kind) and s.of_[kind](ref) == org): raise KeyError("no such pass of yours")
        n = s.ended(kind, ref, t); s._log(org, kind, ref, by, "cancelled", why.strip()[:200], t); return n
    def history(s, org, by): s._leads(org, by); return [dict(zip(("kind", "ref", "by", "what", "why", "at"), r)) for r in s.db.execute("select kind,ref,by,what,why,at from el_card_log where org=? order by at desc, rowid desc", (org,)).fetchall()]

    # ---- shown to whoever asks
    def _ask(s, who, kind, facts, wants, t):
        need, may = sorted(set(facts)), sorted(set(wants) - set(facts))
        if kind not in R["kinds"] or not need or set(need + may) - set(R["kinds"][kind]["facts"]): raise s.e.plus._refuse("invalid_request", "ask for facts this kind of card has")
        i, nonce = secrets.token_urlsafe(16), secrets.token_urlsafe(16); s.db.execute("insert into el_card_asks values(?,?,?,?,?,?,?,0,null)", (i, who, kind, json.dumps(need), json.dumps(may), nonce, t)); s.db.commit()
        want = {"id": kind, "format": "dc+sd-jwt", "meta": {"vct_values": [R["kinds"][kind]["type"]]}, "claims": [{"id": f, "path": [f]} for f in need + may]}
        if may: want["claim_sets"] = [need + may, need]
        return {"id": i, "client_id": who, "response_type": "vp_token", "response_mode": "direct_post", "response_uri": f"{E.ISSUER}/cards/answer", "state": i, "nonce": nonce, "dcql_query": {"credentials": [want]}}
    def ask(s, client_id, secret, kind, facts, now=None, wants=()):
        """An app LynkOmni looked at asks to see a card: which kind, which facts it needs and which it only wishes for; one answer within five minutes."""
        s._need(); t = _now(now); s.e._client(client_id, secret, t)
        if not s.e.looked(client_id): raise s.e.plus._refuse("invalid_request", "LynkOmni has not looked at this app yet")
        return s._ask(client_id, kind, facts, wants, t)
    def check(s, org, by, kind, facts, now=None, wants=()):
        """Someone on a business's team checks a pass at the door: the same question, asked in the business's own name."""
        s._need()
        if s.a.idp.role_of(by, org) is None: raise PermissionError("only this business's team")
        return s._ask(f"org:{org}", kind, facts, wants, _now(now))
    def question(s, i, now=None):
        """What the person's page shows before anything is told: who asks, for which kind, what is needed and what is only wished for."""
        s._need(); r = s.db.execute("select app,kind,facts,wants,at from el_card_asks where id=? and used=0", (i,)).fetchone()
        if not r or _now(now) >= r[4] + R["ask_s"]: raise s.e.plus._refuse("access_denied", "this question is over")
        who = s.db.execute("select name from orgs where internal=?", (r[0][4:],)).fetchone()[0] if r[0].startswith("org:") else s.e.dev._app(r[0])["name"]
        return {"who": who, "business": r[0].startswith("org:"), "kind": r[1], "needs": json.loads(r[2]), "wants": json.loads(r[3])}
    def shown(s, i, vp, now=None):
        """The answer, once: what was needed must be there, what was wished for may be, anything else refuses it."""
        s._need(); t = _now(now); r = s.db.execute("select app,kind,facts,wants,nonce,at from el_card_asks where id=? and used=0", (i,)).fetchone()
        if not r or t >= r[5] + R["ask_s"] or s.db.execute("update el_card_asks set used=1 where id=? and used=0", (i,)).rowcount != 1: raise s.e.plus._refuse("access_denied", "this question is over")
        s.db.commit(); lists = lambda where: s.db.execute("select 1 from el_cards where place=? and taken is null", (int(where["uri"].rsplit("/", 1)[1]) * LISTED + where["idx"],)).fetchone() is None
        c = C.read(vp or "", s.keys(t)["keys"], r[0], r[4], t, lists); need = set(json.loads(r[2]))
        if not c or c["type"] != R["kinds"][r[1]]["type"] or not need <= set(c["facts"]) <= need | set(json.loads(r[3])): raise s.e.plus._refuse("access_denied", "this card does not answer the question")
        return c["facts"]
    def answer(s, i, vp, now=None):
        """The wallet sends it here (direct_post). The answer waits sealed for whoever asked; a card that does not hold up waits as a plain no."""
        from identity.elsewhere import Refused
        s.question(i, now)
        try: got, bad = s.shown(i, vp, now), None
        except Refused as x: got, bad = None, x
        s.db.execute("update el_card_asks set answer=? where id=?", (secretbox.seal(json.dumps(got)), i)); s.db.commit()
        if bad: raise bad
    def _read(s, who, i, now):
        s._need(); r = s.db.execute("select at,used,answer from el_card_asks where id=? and app=?", (i, who)).fetchone()
        if not r or r[1] and r[2] is None or _now(now) >= r[0] + R["ask_s"]: raise s.e.plus._refuse("access_denied", "this question is over")
        if r[2] is None: return {"state": "waiting"}
        got = json.loads(secretbox.unseal(r[2])); s.db.execute("update el_card_asks set answer=null where id=?", (i,)); s.db.commit()
        return {"state": "no"} if got is None else {"state": "real", "facts": got}
    def result(s, client_id, secret, i, now=None): s.e._client(client_id, secret, _now(now)); return s._read(client_id, i, now)
    def checked(s, org, by, i, now=None):
        if s.a.idp.role_of(by, org) is None: raise PermissionError("only this business's team")
        return s._read(f"org:{org}", i, now)
    def tick(s, t):
        s.db.execute("delete from el_card_asks where at<?", (t - R["ask_s"],))      # an answer nobody read is gone with its question
        for table in ("el_offers", "el_card_tokens"): s.db.execute(f"delete from {table} where at<?", (t - 86400,))
        s.db.commit()
