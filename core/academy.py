"""LynkAcademy's cloud rules (build section 11, catalog/academy.v1.json standards.cloud): which records an organisation's devices may send, when a course from
another tool can come in, and what a certificate says on a day. Pure functions; the store is services/academy.py."""
import datetime as dt
import json
import os
import re

REG = json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "academy.v1.json"), encoding="utf-8"))
CLOUD = REG["standards"]["cloud"]
SAYS = {"lang": "lang is one of LynkOmni's languages, such as en or fr", "title": "a course has a title of 1 to 120 characters", "lessons": f"a course has 1 to {CLOUD['most_lessons']} lessons, each with a title and its words", "minutes": "a lesson takes 1 to 600 minutes"}


def course_problem(title, lessons):
    """Why a course cannot come in, for real and practice alike, or None."""
    if not 1 <= len(title.strip()) <= 120: return "title"
    if not 1 <= len(lessons) <= CLOUD["most_lessons"] or any(not 1 <= len(x["title"].strip()) <= 120 or not 1 <= len(x["text"].strip()) <= CLOUD["most_letters"] for x in lessons): return "lessons"
    return "minutes" if any(x.get("minutes") is not None and not 1 <= x["minutes"] <= 600 for x in lessons) else None


def _day(x):
    if x is None: return True
    try: return dt.date.fromisoformat(x).isoformat() == x
    except (TypeError, ValueError): return False
def _whole(x, most): return isinstance(x, int) and not isinstance(x, bool) and 0 <= x <= most
_CHECK = {"id": lambda v: isinstance(v, str) and re.fullmatch(r"[A-Za-z0-9._-]{1,80}", v), "code": lambda v: isinstance(v, str) and re.fullmatch(r"[0-9a-f]{12,40}", v), "text": lambda v: isinstance(v, str) and 1 <= len(v) <= 200, "day": lambda v: isinstance(v, str) and _day(v), "day?": _day,
          "bp": lambda v: _whole(v, 10000), "whole": lambda v: _whole(v, 10**6), "yesno": lambda v: isinstance(v, bool), "langs": lambda v: isinstance(v, list) and 0 < len(v) <= 60 and all(isinstance(x, str) and len(x) <= 12 for x in v),
          "course_state": lambda v: v in REG["course"]["states"], "cert_state": lambda v: v in ("valid", "withdrawn")}


def record_ok(kind, fields):
    want = CLOUD["records"].get(kind); return want is not None and isinstance(fields, dict) and set(fields) == set(want) and all(_CHECK[t](fields[k]) for k, t in want.items())


def certificate_state(state, until, today):
    if state == "withdrawn": return "withdrawn"
    if until and until < today: return "expired"
    return "expiring" if until and (dt.date.fromisoformat(until) - dt.date.fromisoformat(today)).days <= REG["compliance"]["renew_open_days"] else "valid"
