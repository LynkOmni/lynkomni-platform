# LynkSupport

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| support:tickets.read | Reads only |
| support:tickets.write | Makes changes |
| support:articles.read | Reads only |
| support:articles.write | Makes changes |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/support/tickets | support:tickets.read |
| GET /v1/support/tickets/{record} | support:tickets.read |
| POST /v1/support/tickets | support:tickets.write |
| PATCH /v1/support/tickets/{record} | support:tickets.write |
| GET /v1/support/articles | support:articles.read |
| GET /v1/support/articles/{record} | support:articles.read |
| POST /v1/support/articles | support:articles.write |
| PATCH /v1/support/articles/{record} | support:articles.write |

```
curl "https://api.lynkomni.com/v1/support/tickets" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
