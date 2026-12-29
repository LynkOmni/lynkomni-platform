// Adds up every sale since a day, for each currency. Money stays a whole number in the smallest unit.
package main

import (
	"context"
	"fmt"
	"log"
	"maps"
	"net/url"
	"os"
	"slices"

	"lynkomni.com/kit"
)

func main() {
	kit, err := lynkomni.New(lynkomni.Options{Base: os.Getenv("LYNKOMNI_BASE")})
	if err != nil {
		log.Fatal(err)
	}
	since := url.Values{}
	if len(os.Args) > 1 {
		since.Set("from", os.Args[1])
	}
	sales, totals := map[string]int64{}, map[string]int64{}
	for record, err := range kit.Pos.Sales.Each(context.Background(), since) {
		if err != nil {
			log.Fatal(err)
		}
		sale, err := lynkomni.To[lynkomni.PosSales](record)
		if err != nil {
			log.Fatal(err)
		}
		if !sale.Voided {
			sales[sale.Currency]++
			totals[sale.Currency] += sale.TotalMinor
		}
	}
	for _, currency := range slices.Sorted(maps.Keys(sales)) {
		fmt.Printf("%s: %d sales, %d in the smallest unit\n", currency, sales[currency], totals[currency])
	}
}
