# The Check with LynkOmni button

Ask your visitor one question, for example whether they are an adult, and get yes or nothing. You never see an ID, a name or a birth date.

## How it goes

1. Your server asks: `POST /v1/check/checks` with `{"question": "adult", "country": "RW"}`.
2. You get an `id` and a `url`. Put the `url` on the button.
3. The visitor opens it, signs in to LynkOmni, sees who asks and what, and says yes or leaves.
4. Your server reads the answer: `GET /v1/check/checks/{id}`. `passed` means yes. `waiting` and `closed` say nothing about the person.

The question lives for a few minutes and is answered once.

```html
<link rel="stylesheet" href="https://lynkomni.com/developers/signin-button/lynk-button.css" integrity="sha384-Lnx2DkTC8Cg8tzT27A5jG+F/4p7NFcFrcUo7tTR79Kwfl/RxCM1IjBvgOkk/sZvW" crossorigin="anonymous">

<a class="lynk-continue" lang="en" href="THE URL FROM STEP 2" target="_blank" rel="noopener">Check with LynkOmni</a>
```

- **Questions:** `adult`, `lives` (in this country), `work` (may work here), `qualified`, `person` (a real, checked person).
- **Languages:** `words.json` holds the words in every language of LynkOmni, each with its reading direction.
- **Always these words.** There is no script and no cookie, and nothing is sent before the visitor taps.

## A whole check

For a new driver, tenant or colleague, use one of your own flows: `{"flow": "New staff", "person": "their.username", "purpose": "New job", "country": "RW"}`. They get the request in their own account and say yes there first. When there is a result, the signed notice `CheckResultRecorded` comes with the check's `id`, never with a name.

## Test people

In a practice place, `person` can be `practice-clear` (passed), `practice-unclear` (a person has to look) or `practice-wrong` (not passed). The result is there the next time you look.

## A software helper

When a program says that it acts for somebody, ask it for its proof with a fresh number of your own and send what it shows to `POST /v1/check/helpers`. You learn for whom it acts, what it may do and whether its owner stopped it. The free tool in [helper-proof](https://lynkomni.com/developers/helper-proof/README.md) checks the same without internet.
