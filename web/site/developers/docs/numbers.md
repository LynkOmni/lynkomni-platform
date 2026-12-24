# Money, amounts and time

Money is a whole number in the smallest unit of its currency.

Quantities are whole thousandths: 2000 means 2.

Times are in UTC.

A list shows 50 records at a time. To get the next ones, send the last record's number as after.

```
curl "https://api.lynkomni.com/v1/pos/catalog?after=sample-1" \
  -H "Authorization: Bearer $LYNKOMNI_KEY"
```

Read next: https://lynkomni.com/developers/docs/start.md
