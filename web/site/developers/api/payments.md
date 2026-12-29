# LynkMPay

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| payments:payments.request | Makes changes |
| payments:payments.read | Reads only |
| payments:refunds.request | Makes changes |
| payments:tracking.read | Reads only |
| payments:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| POST /v1/payments/payments | payments:payments.request |
| PATCH /v1/payments/payments/{record} | payments:payments.request |
| GET /v1/payments/payments | payments:payments.read |
| GET /v1/payments/payments/{record} | payments:payments.read |
| POST /v1/payments/refunds | payments:refunds.request |
| PATCH /v1/payments/refunds/{record} | payments:refunds.request |

```
curl "https://api.lynkomni.com/v1/payments/payments" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

## Make a list shorter

| Field | Request |
|---|---|
| after | GET /v1/payments/payments?after= |
| only | GET /v1/payments/payments?only= |

## payments:payments.read

| Field | Type | Optional |
|---|---|---|
| id | text | No |
| sale | text | Yes |
| method | text | No |
| amount_minor | money | No |
| currency | text | No |
| state | text | No |
| made_at | time | No |
| changed_at | time | No |

## What your server can hear about

| Notice | Record |
|---|---|
| PaymentStatusChanged | payment_id |
| PayoutConfirmed | payout_id |
| PayoutFailed | payout_id |

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md https://lynkomni.com/developers/docs/notices.md
