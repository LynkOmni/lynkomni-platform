// Makes an invoice, even without internet: the change waits in a file and is sent the next time, only once.
package main

import (
	"context"
	"fmt"
	"log"
	"os"
	"strconv"

	"lynkomni.com/kit"
)

func main() {
	customer, amount := "sample-4", int64(1500)
	if len(os.Args) > 1 {
		customer = os.Args[1]
	}
	if len(os.Args) > 2 {
		n, err := strconv.ParseInt(os.Args[2], 10, 64)
		if err != nil {
			log.Fatal(err)
		}
		amount = n
	}
	kit, err := lynkomni.New(lynkomni.Options{Base: os.Getenv("LYNKOMNI_BASE")})
	if err != nil {
		log.Fatal(err)
	}
	box := kit.Outbox("waiting.json")
	_, before, err := box.Look()
	if err != nil {
		log.Fatal(err)
	}
	line := map[string]any{"quantity_thousandths": 1000, "unit_minor": amount}
	if _, err := box.Put("POST", "/v1/invoicing/invoices", map[string]any{"customer": customer, "lines": []any{line}}); err != nil {
		log.Fatal(err)
	}
	sent, err := box.Send(context.Background())
	if err != nil {
		log.Fatal(err)
	}
	for _, done := range sent.Accepted {
		fmt.Printf("Made %v: %v %v\n", done.Answer["number"], done.Answer["total_minor"], done.Answer["currency"])
	}
	_, refused, err := box.Look()
	if err != nil {
		log.Fatal(err)
	}
	for _, no := range refused[len(before):] {
		fmt.Printf("Refused: %s\n", no.Why)
	}
	if sent.Waiting > 0 {
		fmt.Printf("No internet. Kept, and sent next time: %d\n", sent.Waiting)
	}
}
