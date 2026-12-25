"""Print what is left for each build session: python3 tools/lanes.py [session]."""
import os, sys
from collections import defaultdict

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core import lanes  # noqa: E402

work = defaultdict(lambda: defaultdict(list))
for kind, section, what, who in lanes.open_work():
    work[who][kind].append(f"{section}: {what}")
for who in [sys.argv[1]] if len(sys.argv) > 1 else [*lanes.SESSIONS, None]:
    if who in work or who in lanes.SESSIONS:
        print(f"\n{lanes.SESSIONS[who]['name'] if who else 'NOBODY'}")
        for kind, items in work[who].items():
            print(f"  {kind}, {len(items)}: " + "; ".join(items))
