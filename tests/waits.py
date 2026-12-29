"""How a screen test waits (v0.475.3). The pages' own safety rule refuses text run as code, so Playwright's wait_for_function works only when the
answer is already there; and a press given back by ts/src/inpage.ts lands a moment later than the browser's own. Both wait here, by asking again."""
import re


def until(pg, js: str, arg=None, timeout: int = 30000) -> None:
    """Waits until the page answers yes to this question."""
    ask = f"(a) => !!({js})(a)" if re.match(r"\s*\(?\w*\)?\s*=>", js) else f"() => !!({js})"
    for _ in range(max(1, timeout // 50)):
        if pg.evaluate(ask, arg): return
        pg.wait_for_timeout(50)
    raise AssertionError(f"never became true in {timeout} ms: {js[:160]}")


LOG = """() => { if (window.__presses) return; window.__presses = []; for (const k of ["pointerdown", "pointerup", "click", "change"]) document.addEventListener(k, (e) =>
  window.__presses.push([k, e.target.tagName, e.target.dataset?.field ?? e.target.dataset?.act ?? "", Math.round(e.clientY ?? 0), e.target.isConnected].join(" ")), true); }"""


def tick(pg, sel: str) -> None:
    """Presses a box to tick as a person does and waits until it is ticked. A press that did not land is pressed once more, as a person would, and
    what the page saw is printed, so the cause can be read (GitHub's slow machine, 29 December 2026)."""
    box = pg.locator(sel)
    if box.is_checked(): return
    pg.evaluate(LOG)
    box.click()
    try: until(pg, "(s) => document.querySelector(s)?.checked === true", sel, 2000)
    except AssertionError:
        print("A press on", sel, "did not land:", pg.evaluate("() => window.__presses.slice(-12)"))
        box.click(); until(pg, "(s) => document.querySelector(s)?.checked === true", sel, 5000)
