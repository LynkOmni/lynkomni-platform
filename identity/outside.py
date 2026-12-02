"""Continue with Google, Microsoft and Apple (OUTSIDE SIGN-IN UPDATE, owner 2026-11-29, master blueprint 101; rules in
catalog/ways-in.v1.json outside_sign_in through core/ways_in.py; providers behind services/outside_partners.py).

- A provider only brings a name and an email. The username, the neutral age check, the legal name in the vault, the phone and
  its own code, the passkey, recovery and every protection are the same as for any other way in.
- An account is found by the provider's permanent number kept only as a lookup digest (Microsoft work and personal accounts
  apart), never by email, and never joined to another account automatically.
- Check your details: the name set out in LynkOmni's format and the email, confirmed by the person before going on; Google's
  and Apple's verified address counts as proof, otherwise LynkOmni's own email code.
- Linking and unlinking on the Security page need a fresh check and send a security message; recovery never goes through a
  provider alone; deleting the account cancels every link at the providers.
- No Google or Microsoft token is kept; one Apple token is kept (encrypted in the vault) only to cancel the link on deletion.
- Events carry the LynkID and the provider only: never a name, an email, the provider's number or a token."""
import secrets
import time

from core import ways_in as WI
from core.secrethash import lookup_digest
from services.outside_partners import SandboxOutsideProvider, pkce_pair

OUT = WI.OUTSIDE


def _now(n):
    return time.time() if n is None else n


class OutsideSignIn:
    def __init__(s, account, providers=None):
        s.a = account
        s.providers = providers or {p: SandboxOutsideProvider(p) for p in WI.OUTSIDE_IDS}
        s.flights = {}                                           # state -> what the person's own sign-in keeps while at the provider
        s.tries = []                                             # (network, at) for flood protection
        s.a.db.executescript("""
        create table if not exists acct_outside(digest text primary key, person text, provider text, revoke_ref text, linked real);""")

    @staticmethod
    def _digest(provider, answer):
        return lookup_digest(f"{provider}:{answer.get('tenant') or ''}:{answer['sub']}")

    # ---- the round trip to the provider ---------------------------------------------------------------------------------------
    def start(s, provider, device_kind="own_phone", network=None, now=None):
        """Sends the person to the provider's own page. Never on a shared staff device or a button phone; limited per network."""
        if provider not in WI.OUTSIDE_IDS:
            raise ValueError("unknown provider")
        if not WI.outside_shown(device_kind):
            raise PermissionError("not on a shared staff device or a button phone")
        t = _now(now)
        s.tries = [(n, at) for n, at in s.tries if at > t - 60]
        if network and sum(1 for n, _ in s.tries if n == network) >= OUT["flood"]["per_network_minute"]:
            raise PermissionError("too many sign-ins from here: wait a minute")
        s.tries.append((network, t))
        state, nonce = secrets.token_urlsafe(24), secrets.token_urlsafe(24)
        verifier, challenge = pkce_pair()
        s.flights[state] = {"provider": provider, "nonce": nonce, "verifier": verifier, "at": t}
        url = s.providers[provider].authorize(state, nonce, challenge, OUT["asks"])["url"]
        return {"state": state, "url": url}

    def finish(s, state, code, now=None):
        """The provider sends the person back. The state is used once and lasts state_lifetime_s; the nonce must match. Returns
        {"result": "signed_in", "person"} for a linked account (the person's other checks still follow, as for any sign-in), or
        {"result": "check_details", ...} for someone new: the name in LynkOmni's format and the email, to be confirmed."""
        f = s.flights.pop(state, None)
        if not f or _now(now) - f["at"] > OUT["protocol"]["state_lifetime_s"]:
            raise PermissionError("this sign-in has expired: start again")
        if code is None:
            return {"result": "cancelled"}
        answer = s.providers[f["provider"]].exchange(code, f["verifier"])
        if answer.get("nonce") != f["nonce"]:
            raise PermissionError("the provider's answer does not belong to this sign-in")
        digest = s._digest(f["provider"], answer)
        row = s.a.db.execute("select person from acct_outside where digest=?", (digest,)).fetchone()
        if row and s.a.db.execute("select 1 from acct_people where person=? and status='active'", (row[0],)).fetchone():
            return {"result": "signed_in", "person": row[0], "provider": f["provider"]}
        if row:
            raise PermissionError("this account is closing or closed")
        name = WI.provider_name(answer.get("given_name"), answer.get("family_name"), answer.get("name"))
        ticket = secrets.token_urlsafe(24)
        s.flights[ticket] = {"provider": f["provider"], "digest": digest, "email": answer.get("email"), "revoke": answer.get("revoke_token"),
                             "email_code": WI.email_needs_code(f["provider"], answer.get("email_verified")), "at": _now(now)}
        return {"result": "check_details", "ticket": ticket, "provider": f["provider"], "legal": name["legal"], "display": name["display"],
                "name_problem": name["problem"], "email": answer.get("email"), "email_needs_code": s.flights[ticket]["email_code"],
                "next": WI.sign_up_steps(f["provider"])}

    # ---- links ------------------------------------------------------------------------------------------------------------------
    def _store(s, person, ticket, now):
        f = s.flights.pop(ticket, None)
        if not f or "digest" not in f:
            raise PermissionError("start the sign-in with the provider again")
        if s.a.db.execute("select 1 from acct_outside where digest=?", (f["digest"],)).fetchone():
            raise PermissionError("this provider account is already linked to a LynkOmni account")
        ref = None
        if f.get("revoke"):                                       # Apple only: kept in the vault, used only to cancel the link
            ref = s.a.p.vault.put(person, "outside_revoke", f["revoke"])
        s.a.db.execute("insert into acct_outside values(?,?,?,?,?)", (f["digest"], person, f["provider"], ref, _now(now)))
        s.a.db.commit()
        s.a.emit(person, "OutsideSignInLinked", {"lynkid": s.a._lynkid(person), "provider": f["provider"]}, now)
        return f["provider"]

    def link_after_sign_up(s, person, ticket, now=None):
        """At the end of a sign-up started with a provider (after the phone and its code, the passkey and recovery)."""
        if not s.a.db.execute("select 1 from acct_people where person=? and status='active'", (person,)).fetchone():
            raise PermissionError("finish the sign-up first, with the phone and its code")
        return s._store(person, ticket, now)

    def link(s, person, ticket, stepup_token, now=None):
        """Linking from the Security page needs a fresh check; the person is told on every channel."""
        if not s.a.auth.stepup_valid(stepup_token, now=now):
            raise PermissionError("linking a sign-in needs a fresh check")
        return s._store(person, ticket, now)

    def unlink(s, person, provider, stepup_token, now=None):
        """Unlinking needs a fresh check. The passkey and the other ways in stay, so the account always keeps a way in."""
        if not s.a.auth.stepup_valid(stepup_token, now=now):
            raise PermissionError("unlinking a sign-in needs a fresh check")
        rows = s.a.db.execute("select digest,revoke_ref from acct_outside where person=? and provider=?", (person, provider)).fetchall()
        if not rows:
            raise KeyError("not linked")
        if not s.a.passkeys(person):
            raise PermissionError("add a passkey first, so you keep a way in")
        for digest, ref in rows:
            s._revoke(provider, ref)
            s.a.db.execute("delete from acct_outside where digest=?", (digest,))
            s.a.emit(person, "OutsideSignInUnlinked", {"lynkid": s.a._lynkid(person), "provider": provider}, now)
        s.a.db.commit()
        s.a.emit(person, "OutsideSignInUnlinked", {"lynkid": s.a._lynkid(person), "provider": provider}, now)

    def linked(s, person):
        return sorted({r[0] for r in s.a.db.execute("select provider from acct_outside where person=?", (person,))})

    def _revoke(s, provider, ref):
        tok = s.a.p.vault.get(ref) if ref else None
        if tok:
            s.providers[provider].revoke(tok)

    def account_deleted(s, person, now=None):
        """Deleting the account cancels every link at the providers."""
        for digest, provider, ref in s.a.db.execute("select digest,provider,revoke_ref from acct_outside where person=?", (person,)).fetchall():
            s._revoke(provider, ref)
            s.a.db.execute("delete from acct_outside where digest=?", (digest,))
            s.a.emit(person, "OutsideSignInUnlinked", {"lynkid": s.a._lynkid(person), "provider": provider}, now)
        s.a.db.commit()
