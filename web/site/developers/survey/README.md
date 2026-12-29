# Ask your website's visitors with a LynkOmni survey

A small, quiet card asks for an opinion at the moment you choose. The survey opens in a new tab only when the visitor presses Start.

## Add it

1. In LynkSurvey, open the survey and make sure it is live. Its address ends in your handle and its number, for example `corner.shop/surveys/LOSRV-7K2M-9P4X-Q1A8`.
2. Put this once on the pages where you want to ask:

   ```html
   <lynk-survey at="corner.shop/LOSRV-7K2M-9P4X-Q1A8" name="Corner shop" questions="3" minutes="1" when="seconds:30"></lynk-survey>
   <script src="https://lynkomni.com/developers/survey/lynk-survey.en.js" integrity="sha384-/9kojWljRQKWtoQKOo0iQcU/NahJ416xKlq8DoGUr3vzp3QeuxNMdtz65JJM/YbX" crossorigin="anonymous" defer></script>
   ```

   For another language, change `en` in the address and take its fingerprint from `integrity.json` beside the file. All languages: `am`, `ar`, `be`, `bg`, `bn`, `bs`, `ckb`, `de`, `el`, `en`, `es`, `fa`, `fil`, `fr`, `ha`, `he`, `hi`, `hr`, `hu`, `id`, `it`, `ja`, `ko`, `ms`, `nb`, `nl`, `pl`, `ps`, `pt`, `qu`, `ro`, `ru`, `rw`, `sd`, `sm`, `sr`, `sr-Latn`, `sv`, `sw`, `ta`, `th`, `tr`, `ug`, `uk`, `ur`, `vi`, `yi`, `yo`, `zh-Hans`, `zh-Hant`, `zu`.

## When it asks

| `when` | It asks |
|---|---|
| `seconds:30` | after 30 seconds of looking at the page (5 to 600) |
| `scrolled:60` | when 60 percent of the page was read (10 to 100) |
| `leaving` | when the mouse leaves the page at the top (computers only) |
| `event` | when your page says so: `document.dispatchEvent(new Event("lynk:ask"))`, for example after an order arrived |

- `share="25"` asks one visitor in four. The others are left in peace for a day.
- `days="90"` is how long somebody who answered or said Not now is not asked again. It is never less than 30 days.

## What it never does

- It sends nothing: no request, no cookie, no counting of visitors. One line on the visitor's own device, on your website only, says until when not to ask again. Name it in your own cookie notice where your country asks for that.
- It never asks where people pay or sign in. It knows the usual addresses; put `data-lynk-quiet` on the `<body>` of any other such page.
- It never covers the whole page, takes the cursor, or asks while somebody types. Not now is as large as Start, and Don't ask me again is for good.

## Your own look

It takes your page's letters. Set `--lynk-bg`, `--lynk-text` and `--lynk-radius` on `lynk-survey` for its colours and corners.

Your page hears `lynk:survey` with `started`, `not_now` or `never`.
