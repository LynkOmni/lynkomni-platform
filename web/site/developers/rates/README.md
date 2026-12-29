# LynkExchange rates on your own page

The newest exchange rates on your website, in your website's own look.

## Add it

1. On your own server, ask the API for the rates with your key and pass the answer on:

   ```
   GET https://api.lynkomni.com/v1/exchange/rates?from=USD
   ```

   The permission is `exchange:rates.read`. Your key stays on your server. Keep the answer for a few minutes, so every visitor does not become a request.

2. Put the rates where you want them. `src` is the address on your own server:

   ```html
   <lynk-rates src="/rates"></lynk-rates>
   ```

3. Add the file once, before `</body>`, in the language of your page:

   ```html
   <script src="https://lynkomni.com/developers/rates/lynk-rates.en.js" integrity="sha384-1R8kbfrX4MhM3YsC3YfU/CBAuiybcNG5Pun71/Nht7Oo4IrTtWU7ob+BI0nSY62l" crossorigin="anonymous" defer></script>
   ```

   For another language, change `en` in the address and take its fingerprint from `integrity.json` beside the file. All languages: `am`, `ar`, `be`, `bg`, `bn`, `bs`, `ckb`, `de`, `el`, `en`, `es`, `fa`, `fil`, `fr`, `ha`, `he`, `hi`, `hr`, `hu`, `id`, `it`, `ja`, `ko`, `ms`, `nb`, `nl`, `pl`, `ps`, `pt`, `qu`, `ro`, `ru`, `rw`, `sd`, `sm`, `sr`, `sr-Latn`, `sv`, `sw`, `ta`, `th`, `tr`, `ug`, `uk`, `ur`, `vi`, `yi`, `yo`, `zh-Hans`, `zh-Hant`, `zu`.

## Your own look

The rates take the font and the colour of your page. To change a part, name it:

```css
lynk-rates::part(title) { font-size: 1.25rem; }
lynk-rates::part(to) { font-weight: 700; }
```

Parts: `rates`, `title`, `table`, `row`, `from`, `to`, `note`, `time`, `old`. The attribute `name` puts your own title.

## What it does

- It shows what 1, 100 or 1,000 of a currency are worth, so a small currency still has a real figure.
- It says that these are mid-market rates and when they changed. They are for information.
- A rate older than an hour is never shown. When none is fresh, it says so.
- It asks your server again every five minutes while the page is open, and less often when your server does not answer.

## What it does not do

- It sets no cookie, keeps nothing and asks nobody but your own server.
- It works out no price. For a price with everything in it, your server asks `POST /v1/exchange/quotes`; a person then places the order in LynkOmni.
