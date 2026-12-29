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
| storefront:deliveries.read | Reads only |
| storefront:deliveries.write | Makes changes |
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
| GET /v1/storefront/deliveries | storefront:deliveries.read |
| GET /v1/storefront/deliveries/{record} | storefront:deliveries.read |
| POST /v1/storefront/deliveries | storefront:deliveries.write |
| PATCH /v1/storefront/deliveries/{record} | storefront:deliveries.write |

```
curl "https://api.lynkomni.com/v1/storefront/listings" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

```
curl -X POST "https://api.lynkomni.com/v1/storefront/listings" \
  -H "Authorization: Bearer $LYNKOMNI_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $(openssl rand -hex 16)" \
  -d '{"name":"Sample coffee 250 g","category":"pantry","price_minor":4500,"product":"sample-1","on_hand_thousandths":40000}'
```

## Make a list shorter

| Field | Request |
|---|---|
| state | GET /v1/storefront/deliveries?state= |
| after | GET /v1/storefront/listings?after= |
| only | GET /v1/storefront/listings?only= |

## storefront:listings.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| name | text | No |
| text | text | Yes |
| category | text | No |
| price_minor | money | No |
| currency | text | No |
| live | yesno | No |
| ways | list | No |
| unit | text | Yes |
| product | text | Yes |
| barcode | text | Yes |
| on_hand_thousandths | whole | Yes |

## storefront:listings.write

| Field | Type | Optional |
|---|---|---|
| name | text | No |
| category | text | No |
| price_minor | money | No |
| text | text | Yes |
| ways | list | Yes |
| unit | text | Yes |
| product | text | Yes |
| barcode | text | Yes |
| on_hand_thousandths | whole | Yes |

## storefront:orders.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| code | text | No |
| state | text | No |
| way | text | No |
| pay | text | No |
| total_minor | money | No |
| currency | text | No |
| refund | text | Yes |
| placed_at | time | No |
| lines | list | No |

## storefront:orders.read lines

| Field | Type | Optional |
|---|---|---|
| listing | text | No |
| name | text | No |
| quantity_thousandths | whole | No |
| price_minor | money | No |

## storefront:reviews.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| listing | text | No |
| stars | whole | No |
| text | text | Yes |
| answer | text | Yes |

## storefront:returns.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| order | text | No |
| listing | text | No |
| state | text | No |
| who_pays | text | Yes |

## storefront:problems.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| order | text | No |
| kind | text | No |
| wants | text | No |
| state | text | No |
| listings | list | No |
| answer_by | time | Yes |

## storefront:deliveries.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| state | text | No |
| ready | yesno | No |
| shop | text | No |
| items | whole | No |
| fee_minor | money | No |
| share_minor | money | No |
| cash_minor | money | No |
| currency | text | No |
| rider | text | Yes |
| arrives_at | time | Yes |
| reason | text | Yes |
| made_at | time | No |
| changed_at | time | No |

## What your server can hear about

| Notice | Record |
|---|---|
| DeliveryJobMoved | job |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
