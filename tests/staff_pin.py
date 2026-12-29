"""Signing in with the sample staff PIN in browser tests (owner, 2026-11-26: the review panel never skips the PIN).

A screen button on a staff device waits on the lock screen; a person types their PIN and the chosen screen opens. Browser tests
that visit screens through the panel do the same with the first person's sample PIN, so every check looks at the real screen."""

# device: the first person's sample PIN (web/emulators/<device>/app.ts STAFF)
PINS = {"counter-tablet": "1234", "stock-scanner": "2468", "rider-phone": "1357", "motion-driver-phone": "1357", "trace-rider-phone": "1357", "motion-drone-pilot": "1357", "motion-crew-phone": "1357", "school-staff-phone": "1357", "property-care-phone": "1357", "property-care-phone": "1357", "motion-bridge": "1357", "guard-gate-post": "1357", "gate-desk": "2580", "gate-control": "2580", "cctv-room": "2580", "cctv-phone": "2580", "cctv-monitor": "1357", "cctv-recorder": "4719", "cctv-camera": "2580", "gate-lane-booth": "1357", "gate-guard": "1357", "check-phone": "1357", "guard-patrol-phone": "1357", "booking-front-desk": "1357", "booking-ticket-checker": "1357", "health-clinic": "2580", "health-pharmacy": "3691", "health-cover": "2580", "health-supply": "2580", "health-ward": "1357", "health-community": "1357", "health-laboratory": "4719", "motion-map": "2580", "motion-tracker-phone": "1357", "sentry-control-room": "2580", "motion-dispatch-desk": "2580", "motion-hangar": "1357", "motion-flight-ops": "1357", "motion-cockpit": "1357", "motion-shore-office": "1357", "kitchen-screen": "3691", "bet-counter": "1234", "partner-hub": "2468", "support-desk": "2468", "control-center": "2468", "blog-desk": "2468"}
# Screens that belong to one role: the lock asks for that person's PIN there.
ROLE_PINS = {("support-desk", "team_board"): "1357", ("support-desk", "practice_to_read"): "1357", ("support-desk", "change_tried"): "1357", ("support-desk", "new_problem_lead"): "1357", ("support-desk", "in_danger"): "8024", ("control-center", "all_is_fine"): "8024", ("control-center", "something_fell"): "8024",
             ("control-center", "saver"): "8024",
             **{("control-center", s): "5937" for s in ("answers_to_read", "answer_could_harm", "scores_got_worse", "switched_off")},
             **{("control-center", s): p for s, p in (("switches", "2795"), ("switch_asked", "6413"), ("switch_emergency", "2795"), ("switch_unconfirmed", "6413"), ("switch_opening", "2795"), ("switch_all_off", "2795"), ("switch_log", "2795"))},     # SWITCHES: Rui asks, Yan agrees
             ("control-center", "next_check"): "9035", ("control-center", "check_open"): "9035", ("control-center", "check_training"): "7418", ("control-center", "checks_board"): "6274",
             **{("control-center", s): p for s, p in (("articles_board", "7153"), ("article_sent_back", "4926"), ("article_new", "4926"), ("article_second_yes", "2860"), ("article_ready", "7153"), ("article_old", "4926"), ("trouble_seen", "6413"), ("trouble_new", "6413"), ("trouble_open", "6413"), ("trouble_over", "2795"), ("work_planned", "6413"), ("safety_first", "1946"), ("check_saw", "1946"), ("brand_waits", "1946"), ("brand_new", "7384"), ("safety_decision", "1946"), ("safety_two_people", "7384"), ("safety_look_again", "7384"), ("safety_year", "7384"))},
             **{("control-center", s): p for s, p in (("health_licences", "9362"), ("health_second_yes", "4175"), ("health_reports", "9362"), ("health_report_answer", "9362"), ("health_file", "6829"), ("health_plus", "4175"))},
             **{("control-center", s): "3479" for s in ("apps_waiting", "app_open", "app_reported", "app_stopped")},
             **{("control-center", s): p for s, p in (("advert_waiting", "3816"), ("advert_new_words", "3816"), ("advert_photo", "3816"), ("advert_video", "3816"), ("odd_clicks", "8024"), ("link_changed", "8024"), ("words_to_look_at", "3816"), ("platform_changed", "3816"), ("country_to_stop", "8024"), ("adverts_board", "3816"), ("fairness", "7206"), ("sender_held", "9035"), ("sender_again", "5812"), ("regulator_view", "6350"), ("report_draft", "6274"), ("legal_new", "6350"), ("legal_second", "8024"), ("legal_answer", "6350"), ("legal_name", "6350"), ("picture_reported", "9035"), ("name_reported", "9035"), ("another_look", "5812"), ("looks_waiting", "6274"), ("report_public", "6274"))}}
# Buttons that only lock, pick a person, ask for the duress PIN or open a manager's approval pad.
NOT_A_SCREEN = {"locked", "lock_screen", "pick_staff", "duress", "approve_second"}


def sign_in(pg, device, state=""):
    """Types the sample PIN when the lock screen is showing; does nothing anywhere else."""
    pin = ROLE_PINS.get((device, state)) or PINS.get(device)
    if not pin or state in NOT_A_SCREEN or pg.locator('[data-act="gate:lock"]').count():
        return
    if pg.locator('[data-act="pin:ok"]').count():
        for d in pin:
            pg.click(f'[data-act="pin:{d}"] >> visible=true', timeout=3000)
        if pg.locator('[data-act="pin:ok"]').count():   # a full PIN is checked at once; OK is only pressed if the pad still shows
            pg.click('[data-act="pin:ok"] >> visible=true', timeout=3000)
    elif pg.locator('.lock [data-act="d1"]').count():   # the counter tablet's own pad opens at the fourth digit
        for d in pin:
            pg.click(f'.lock [data-act="d{d}"]', timeout=3000)


def jump(pg, device, state, timeout=None):
    """Presses a panel screen button, then signs in if the lock asks."""
    kw = {"timeout": timeout} if timeout else {}
    pg.click(f'#stateButtons [data-state="{state}"]', **kw)
    sign_in(pg, device, state)
