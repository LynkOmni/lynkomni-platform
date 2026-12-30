"""LynkChat for people, the rules the cloud keeps (CHAT step 2; catalog/people-chats.v1.json). ts/src/peoplechat.ts is the same rule on a
device; contract/vectors/people-chats.v1.json holds the shared cases (python3 tools/people_chats_register.py after a change). The cloud never
sees a word: it decides only whether one person's sealed message may reach another."""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "people-chats.v1.json"), encoding="utf-8") as _f:
    RULES = json.load(_f)
REACH = RULES["reach"]


def reach(blocked, friends, child, approved, waiting, new_today, since_no):
    """What happens to a message: ("pass", "") it goes; ("ask", "") it goes as the one request; ("quiet", why) it goes nowhere and the writer is
    told nothing; ("no", why) the writer is told. child: the reader is a child; approved: a parent approved the writer; waiting: messages of the
    writer already waiting for a yes; new_today: new people the writer asked today; since_no: days since the reader said no, or None."""
    if blocked: return "quiet", "blocked"
    if child and not approved: return "quiet", "child"
    if friends: return "pass", ""
    if since_no is not None and since_no < REACH["asks_again_after_days"]: return "quiet", "said_no"
    if waiting >= REACH["messages_before_yes"]: return "no", "wait_for_yes"
    if new_today >= REACH["new_people_a_day"]: return "no", "too_many_new"
    return "ask", ""
