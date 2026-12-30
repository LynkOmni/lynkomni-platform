// Takes the notices LynkOmni sends: checks the signature, answers at once, and does each one only once.
package main

import (
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"sync"
	"time"

	"lynkomni.com/kit"
)

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "4242"
	}
	var seen sync.Map
	http.HandleFunc("POST /notices", func(w http.ResponseWriter, r *http.Request) {
		body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 1<<20))
		if err != nil {
			w.WriteHeader(400)
			return
		}
		told, err := lynkomni.Notice(os.Getenv("LYNKOMNI_SECRET"), r.Header.Get("LynkOmni-Signature"), body, time.Now())
		if err != nil {
			fmt.Println("Refused: not signed by LynkOmni")
			w.WriteHeader(400)
			return
		}
		w.WriteHeader(204)
		if _, old := seen.LoadOrStore(told["id"], true); !old {
			fmt.Printf("New: %v\n", told["type"]) // your own work starts here
		}
	})
	fmt.Printf("Listening at http://localhost:%s/notices\n", port)
	log.Fatal(http.ListenAndServe("localhost:"+port, nil))
}
