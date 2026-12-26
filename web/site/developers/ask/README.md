# LynkSurvey on your own website

A small card asks some of your visitors if they have a moment. Yes opens your survey. No closes the card.

## Add it

Copy the line from LynkSurvey (Surveys, Ask on your website), or write it yourself, once, before `</body>`:

```html
<script src="https://lynkomni.com/developers/ask/lynk-ask.js" integrity="sha384-37LoVWcopjZE3wg7GJ9Lm2Eq/rrD4ONYMsxUlRK8mepzhP5h6T9f0qFDr+pcWcNl" crossorigin="anonymous" defer
  data-survey="https://shop.lynkomni.com/yourshop/surveys/..." data-ask="May we ask you one question?" data-yes="Yes" data-no="No"
  data-share="20" data-after="30"></script>
```

- `data-survey`: your survey's address at shop.lynkomni.com.
- `data-ask`, `data-yes`, `data-no`: your own words, in your visitors' language.
- `data-share`: how many of 100 visitors are asked. Normally 20.
- `data-after`: the seconds before it asks. Normally 30.
- `data-rest`: the days before the same visitor is asked again, at least 30. Normally 90.

## Ask at your own moment

Add `data-when="call"` and call it when something is finished, for example after an order:

```js
window.LynkAsk?.ask();   // false when it does not ask now
```

## What it never does

- It never covers the page, takes the keyboard or asks while somebody types.
- It never shows on a page with a password, a card field or a one-time code. Put `data-lynk-quiet` on any other page part where it should stay away.
- It sets no cookie, sends nothing and knows nobody. It keeps one thing on the visitor's device: the day until which it does not ask again.
- It never leaves out No, and No is as large as Yes.

To open the survey in its own window over your page, add `lynk-window.js` too (developers/window).
