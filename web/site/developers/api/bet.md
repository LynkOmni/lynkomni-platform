# LynkBet

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| bet:shops.read | Reads only |
| bet:bets.read | Reads only |
| bet:tickets.read | Reads only |
| bet:payouts.read | Reads only |
| bet:referrals.read | Reads only |
| bet:settlements.read | Reads only |
| bet:webhooks | Reads only |
| bet:tracking.read | Reads only |
| bet:tracking.events | Reads only |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/bet/shops | bet:shops.read |
| GET /v1/bet/shops/{record} | bet:shops.read |
| GET /v1/bet/bets | bet:bets.read |
| GET /v1/bet/bets/{record} | bet:bets.read |
| GET /v1/bet/tickets | bet:tickets.read |
| GET /v1/bet/tickets/{record} | bet:tickets.read |
| GET /v1/bet/payouts | bet:payouts.read |
| GET /v1/bet/payouts/{record} | bet:payouts.read |
| GET /v1/bet/referrals | bet:referrals.read |
| GET /v1/bet/referrals/{record} | bet:referrals.read |
| GET /v1/bet/settlements | bet:settlements.read |
| GET /v1/bet/settlements/{record} | bet:settlements.read |

```
curl "https://api.lynkomni.com/v1/bet/shops" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
