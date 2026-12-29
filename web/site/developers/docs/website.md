# On your own website

Paying or checking a code opens in LynkOmni's own window over your page.

```json
<a href="https://pay.lynkomni.com/link#..." data-lynk>Pay</a>
<script src="https://lynkomni.com/developers/window/lynk-window.js" integrity="..." crossorigin="anonymous" defer></script>

https://lynkomni.com/developers/window/README.md
```

A tracker shows on your page itself, in your own look. Your server asks the API and passes the answer on.

```json
<lynk-tracker src="/my-orders/1042/tracker"></lynk-tracker>
<script src="https://lynkomni.com/developers/tracker/lynk-tracker.en.js" integrity="..." crossorigin="anonymous" defer></script>

https://lynkomni.com/developers/tracker/README.md
```

Neither one sets a cookie or keeps anything.

```json
<lynk-rates src="/rates"></lynk-rates>
<script src="https://lynkomni.com/developers/rates/lynk-rates.en.js" integrity="..." crossorigin="anonymous" defer></script>

https://lynkomni.com/developers/rates/README.md
```

Read next: https://lynkomni.com/developers/docs/keys.md https://lynkomni.com/developers/docs/notices.md
