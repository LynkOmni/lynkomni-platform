#!/usr/bin/env python3
"""What real Python prints for LynkAcademy's practice programs: ts/src/academycode.ts must print the same.
  python3 tools/academy_code_vectors.py          writes contract/vectors/academy-code.v1.json
  python3 tools/academy_code_vectors.py --check  fails when it is out of date"""
import json, os, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "contract", "vectors", "academy-code.v1.json")
WHY = {"ZeroDivisionError": "zero", "NameError": "name", "UnboundLocalError": "name", "TypeError": "kind", "ValueError": "value", "IndexError": "index", "KeyError": "key", "IndentationError": "indent", "SyntaxError": "words", "EOFError": "value"}
RIGHT = [
    ("print('Hello')", []), ("name = input('Name? ')\nprint('Hi', name + '!')", ["Amina"]),
    ("a, b = 7, -2\nprint(a // b, a % b, -a // 2, -a % 3, a / b, a ** 3, 2 ** -1)", []),
    ("print(0.1 + 0.2, 1e16, 1.5e-7, 3.0, 10 / 5, 1 / 3, 123456789.123)", []),
    ("print(7.5 // 2, -7.5 // 2, -7.5 % 2, 7.5 % -2, 0.0 * -1)", []),
    ("print(round(2.5), round(3.5), round(2.675, 2), round(-0.5), round(1.005, 2), round(5))", []),
    ("print(f'{3.14159:.2f} {1234567:,} {7:03d} {1234.5:,.2f} {-5:04d} {2.5:.0f} {0.125:.2f}')", []),
    ("total = 0\nfor i in range(1, 11):\n    if i % 2 == 0:\n        continue\n    total += i\nprint(total)", []),
    ("n = int(input())\nwhile n != 1:\n    print(n, end=' ')\n    n = n // 2 if n % 2 == 0 else 3 * n + 1\nprint(n)", ["6"]),
    ("def fact(n):\n    if n < 2:\n        return 1\n    return n * fact(n - 1)\nprint(fact(25))", []),
    ("def greet(name, word='Hello'):\n    return word + ', ' + name\nprint(greet('Ben'))\nprint(greet('Ben', word='Hi'))\nprint(greet(word='Hey', name='Cleo'))", []),
    ("x = [3, 1, 2]\nx.append(5)\nx.sort()\nprint(x, len(x), x[-1], x[1:3], x[::-1], sum(x), max(x))\nx.insert(1, 9)\nprint(x.pop(), x, x.index(9), 9 in x, 4 not in x)", []),
    ("words = 'the cat and the dog'.split()\ncount = {}\nfor w in words:\n    count[w] = count.get(w, 0) + 1\nfor w, n in sorted(count.items()):\n    print(w, n)\nprint(count)", []),
    ("print([i * i for i in range(6) if i % 2], [a + b for a, b in zip([1, 2], [3, 4])])\nfor i, c in enumerate('añ中', 1):\n    print(i, c)", []),
    ("print(('a', 1), (2,), {'k': [1, None, True]}, \"it's\", ['it\\'s', 'a\\nb'])", []),
    ("s = 'Kigali'\nprint(s.upper(), s.lower(), s[0], s[-2:], s.find('g'), s.replace('i', 'o'), s.count('i'), s.startswith('Ki'), '-'.join(['a', 'b']), 'ab' * 3)", []),
    ("print(1 < 2 < 3, 1 == 1.0, 'a' < 'b', not 0, None is None, [] or 'empty', 0 and 5, [1, 2] == [1, 2], (1, 2) < (1, 3))", []),
    ("grid = [[0] * 3 for i in range(2)]\ngrid[1][2] = 7\nprint(grid)\na = [1, 2]\nb = a\nb.append(3)\nprint(a)", []),
    ("i = 0\nwhile True:\n    i += 1\n    if i > 3:\n        break\nelse_ = i\nprint(else_)  # done", []),
    ("print(int('42') + 1, float('2.50'), str(5) + '5', bool(''), int(3.9), int(-3.9), abs(-4), min(3, 1, 2), list('ab'))", []),
    ("x = 5\ndef f():\n    x = 9\n    return x\nprint(f(), x)\nprint(sorted([3, 1, 2], reverse=True), 'dog' in 'hotdog', 2 ** 100)", []),
    ("d = {'a': 1}\nd['b'] = 2\nd['a'] += 5\nprint(d, len(d), 'a' in d, list(d.keys()), list(d.values()), d.pop('b'), d)", []),
    ("total = (1 +\n  2 +\n  3)\nif total == 6: print('six')\nprint('a', 'b', sep='-', end='.\\n')", []),
    ("def fib(n):\n    a, b = 0, 1\n    out = []\n    while len(out) < n:\n        out.append(a)\n        a, b = b, a + b\n    return out\nprint(fib(10))", []),
    ("def show(x):\n    print(x)\nprint(show(3))\nprint('Ali'.title(), 'ben ali'.title(), 'x'.capitalize(), '12'.isdigit(), 'a1'.isalpha())", []),
]
WRONG = ["print(1 / 0)", "print(x)", "x = 5\nprint('a' + x)", "print(int('five'))", "a = [1, 2]\n\nprint(a[2])", "print({'a': 1}['b'])", "if True:\nprint(1)", "print('a'", "print('abc)", "x = = 3", "print(5 % 0)", "a, b = [1, 2, 3]", "x = 1\n  y = 2", "print(max([]))", "print(input())", "def f(a):\n    return a\nprint(f(1) + f('b'))", "for i in 5:\n    print(i)", "print([3, 'a'] < [3, 4])"]


def real(src, typed):
    return subprocess.run([sys.executable, "-I", "-c", src], input="".join(t + "\n" for t in typed), capture_output=True, text=True, timeout=20, env={"PYTHONIOENCODING": "utf-8", "PATH": os.environ["PATH"]})


def build():
    right, wrong = [], []
    for src, typed in RIGHT:
        r = real(src, typed); assert r.returncode == 0, r.stderr
        right.append({"src": src, "typed": typed, "out": r.stdout})
    for src in WRONG:
        r = real(src, []); last = r.stderr.strip().splitlines()[-1].split(":")[0]
        line = max(int(x.split("line ")[1].split(",")[0]) for x in r.stderr.splitlines() if x.strip().startswith('File "<string>", line'))
        wrong.append({"src": src, "out": r.stdout, "why": WHY[last], "line": line})
    return {"right": right, "wrong": wrong}


if __name__ == "__main__":
    text = json.dumps(build(), ensure_ascii=False, indent=1) + "\n"
    if "--check" in sys.argv:
        if not os.path.exists(OUT) or open(OUT, encoding="utf-8").read() != text: sys.exit("out of date: run python3 tools/academy_code_vectors.py")
    else:
        with open(OUT, "w", encoding="utf-8") as f: f.write(text)
        print("wrote contract/vectors/academy-code.v1.json")
