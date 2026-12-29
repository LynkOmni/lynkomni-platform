#!/usr/bin/env python3
"""How many cameras can this computer watch? First it measures one look and takes a number to try (core/eyes.py cameras_for), then that many
cameras look at once for some seconds. When looks come too late it tries fewer, until a number holds. Only that number is shown.
    python3 tools/eyes/keeper_test.py yolox-nano FOLDER [cameras] [seconds]"""
import os
import sys
import threading
import time

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
from core import eyes as E  # noqa: E402
from services.camera_eyes import Eyes  # noqa: E402


def prove(eyes, picture, cameras, seconds, cores):
    """Every camera asks for one look each every_ms. Returns how many looks were done and how many started more than one turn late."""
    step, start, lock, done, late = E.LOOK["every_ms"] / 1000, time.perf_counter(), threading.Lock(), [0], [0]
    jobs = sorted((n * step + c * step / cameras) for c in range(cameras) for n in range(int(seconds / step)))
    at = [0]

    def work(mine):
        while True:
            with lock:
                if at[0] == len(jobs):
                    return
                due = jobs[at[0]]
                at[0] += 1
            wait = start + due - time.perf_counter()
            if wait > 0:
                time.sleep(wait)
            elif -wait > step:
                with lock:
                    late[0] += 1
            mine.look(picture)
            with lock:
                done[0] += 1
    T = [threading.Thread(target=work, args=(e,)) for e in eyes[:cores]]
    [t.start() for t in T]
    [t.join() for t in T]
    return done[0], late[0]


def main(mid, folder, cameras=None, seconds=10):
    import numpy as np
    cores = os.cpu_count() or 1
    eyes = [Eyes(mid, folder) for _ in range(cores)]
    picture = np.random.default_rng(7).integers(0, 255, (720, 1280, 3), dtype=np.uint8)
    ms = eyes[0].test(picture)
    n = first = cameras or E.cameras_for(ms, cores)
    while n:
        done, late = prove(eyes, picture, n, seconds, cores)
        print(f"  {n} cameras for {seconds} s: {done} looks, {late} too late")
        if not late:
            break
        n = min(n - 1, n * 4 // 5)
    print(f"{mid}: one look {ms} ms on {cores} cores, so {first} was tried first. This computer can watch {n} cameras.")
    return n


if __name__ == "__main__":
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2], *(int(x) for x in sys.argv[3:5]))
