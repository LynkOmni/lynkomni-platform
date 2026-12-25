# Storefront

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| storefront:listings.read | Reads only |
| storefront:listings.write | Makes changes |
| storefront:orders.read | Reads only |
| storefront:reviews.read | Reads only |
| storefront:returns.read | Reads only |
| storefront:problems.read | Reads only |
| storefront:tracking.read | Reads only |
| storefront:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/storefront/listings | storefront:listings.read |
| GET /v1/storefront/listings/{record} | storefront:listings.read |
| POST /v1/storefront/listings | storefront:listings.write |
| PATCH /v1/storefront/listings/{record} | storefront:listings.write |
| GET /v1/storefront/orders | storefront:orders.read |
| GET /v1/storefront/orders/{record} | storefront:orders.read |
| GET /v1/storefront/reviews | storefront:reviews.read |
| GET /v1/storefront/reviews/{record} | storefront:reviews.read |
| GET /v1/storefront/returns | storefront:returns.read |
| GET /v1/storefront/returns/{record} | storefront:returns.read |
| GET /v1/storefront/problems | storefront:problems.read |
| GET /v1/storefront/problems/{record} | storefront:problems.read |

```
curl "https://api.lynkomni.com/v1/storefront/listings" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
