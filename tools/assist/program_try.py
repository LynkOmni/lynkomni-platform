#!/usr/bin/env python3
"""Tries services/rian_program.py on the real llama-server: the key counts, a crash is repaired, and forty different questions do not fill the memory.
  python3 tools/assist/program_try.py MODEL_FILE"""
import os, sys, urllib.error

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)
from services.rian_chat_runner import ChatModel  # noqa: E402
from services.rian_program import Program  # noqa: E402


def used(p):
    """What the program holds for itself in megabytes, without the model file the system may give back."""
    with open(f"/proc/{p.process.pid}/status", encoding="utf-8") as f:
        return next(int(line.split()[1]) // 1024 for line in f if line.startswith("RssAnon"))


def main(model):
    p = Program(model)
    print("start:", p.start(), flush=True)
    m = ChatModel(program=p, max_tokens=24)
    say = lambda i: "".join(m.ask({"system": "Answer in one short sentence.", "messages": [{"role": "user", "content": f"Shop {i} sells {i * 7} kinds of rice, beans and oil. " * 30 + "What does the shop sell?"}]}))  # noqa: E731
    print("answer:", say(1)[:100], flush=True)
    try:
        list(ChatModel(p.port).ask({"system": "", "messages": [{"role": "user", "content": "hi"}]}))
        sys.exit("answered without its key")
    except urllib.error.HTTPError as e:
        print("without the key:", e.code, flush=True)
    before = used(p)
    for i in range(2, 42):
        say(i)
    after = used(p)
    print("memory:", before, "MB, after 40 more questions", after, "MB", flush=True)
    p.process.kill(); p.process.wait()
    print("after a crash:", p.watch(), say(50)[:60], flush=True)
    p.stop()
    if after - before > 500:
        sys.exit("the memory grows")


if __name__ == "__main__":
    main(sys.argv[1])
