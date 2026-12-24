# LynkBooking

This API answers in practice today. Real businesses follow when the APIs open.

| Permission | What it does |
|---|---|
| bookings:availability.read | Reads only |
| bookings:bookings.write | Makes changes |

## What you can ask

| Request | Permission |
|---|---|
| GET /v1/bookings/availability | bookings:availability.read |
| GET /v1/bookings/availability/{record} | bookings:availability.read |
| POST /v1/bookings/bookings | bookings:bookings.write |
| PATCH /v1/bookings/bookings/{record} | bookings:bookings.write |

```
curl "https://api.lynkomni.com/v1/bookings/availability" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

Read next: https://lynkomni.com/developers/docs/start.md https://lynkomni.com/developers/docs/errors.md
