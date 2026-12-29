# Usernames and public pages

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| usernames:usernames.check | Reads only |
| usernames:shops.read | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/usernames/usernames | usernames:usernames.check |
| GET /v1/usernames/usernames/{record} | usernames:usernames.check |
| GET /v1/usernames/shops | usernames:shops.read |
| GET /v1/usernames/shops/{record} | usernames:shops.read |

```
curl "https://api.lynkomni.com/v1/usernames/usernames" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/usernames/usernames?after= |
| only | GET /v1/usernames/usernames?only= |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
