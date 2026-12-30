package main

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"reflect"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"

	lynkomni "lynkomni.com/kit"
)

type cmd struct {
	Op, Api, Rec, Id, Repeat, Method, Path, File, Secret, Header, Body string
	Query                                                             map[string]string
	Fields                                                            map[string]any
	Now                                                               int64
	N, Tries                                                          int
	Business, Proxy, App                                              string
}

type counted func(*http.Request) (*http.Response, error)

func (f counted) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func camel(s string) string {
	out := ""
	for _, w := range regexp.MustCompile(`[._-]`).Split(s, -1) {
		out += strings.ToUpper(w[:1]) + w[1:]
	}
	return out
}
func main() {
	ms := func(k string) time.Duration { n, _ := strconv.Atoi(os.Getenv(k)); return time.Duration(n) * time.Millisecond }
	tries, _ := strconv.Atoi(os.Getenv("TRIES"))
	kit, err := lynkomni.New(lynkomni.Options{Base: os.Getenv("BASE"), Business: os.Getenv("BUSINESS"), Tries: tries, FirstWait: ms("FIRST_WAIT"), Timeout: ms("TIMEOUT_MS")})
	if err != nil {
		panic(err)
	}
	ctx := context.Background()
	in := bufio.NewScanner(os.Stdin)
	in.Buffer(nil, 1<<24)
	out := json.NewEncoder(os.Stdout)
	for in.Scan() {
		var c cmd
		d := json.NewDecoder(bytes.NewReader(in.Bytes()))
		d.UseNumber()
		if err := d.Decode(&c); err != nil {
			panic(err)
		}
		q := url.Values{}
		for k, v := range c.Query {
			q.Set(k, v)
		}
		var r lynkomni.Records
		if c.Api != "" && c.Rec != "" {
			r = reflect.ValueOf(kit.Apis).FieldByName(camel(c.Api)).FieldByName(camel(c.Rec)).Interface().(lynkomni.Records)
		}
		var ok any
		var err error
		switch c.Op {
		case "list":
			var p lynkomni.Page
			p, err = r.List(ctx, q)
			m := map[string]any{"records": p.Records, "next": nil}
			if p.Next != "" {
				m["next"] = p.Next
			}
			ok = m
		case "get":
			ok, err = r.Get(ctx, c.Id, q)
		case "read":
			ok, err = r.Read(ctx, q)
		case "make":
			ok, err = r.Make(ctx, c.Fields, c.Repeat)
		case "change":
			ok, err = r.Change(ctx, c.Id, c.Fields, c.Repeat)
		case "each":
			ids := []any{}
			for x, e := range r.Each(ctx, q) {
				if err = e; e != nil {
					break
				}
				ids = append(ids, x["id"])
			}
			ok = ids
		case "float":
			ok, err = r.Make(ctx, map[string]any{"price_minor": 1.5}, "")
		case "big":
			ok, err = r.Make(ctx, map[string]any{"lines": []any{map[string]any{"n": 1 << 53}}}, "")
		case "put":
			ok, err = kit.Outbox(c.File).Put(c.Method, c.Path, c.Fields)
		case "send":
			var s lynkomni.Sent
			s, err = kit.Outbox(c.File).Send(ctx)
			l := []any{}
			for _, a := range s.Accepted {
				l = append(l, map[string]any{"repeat": a.Repeat, "answer": a.Answer})
			}
			ok = map[string]any{"accepted": l, "waiting": s.Waiting, "refused": s.Refused}
		case "box":
			w, no, e := kit.Outbox(c.File).Look()
			ok, err = map[string]any{"waiting": w, "refused": no}, e
		case "trusted":
			ok = lynkomni.Trusted(c.Secret, c.Header, []byte(c.Body), time.Unix(c.Now, 0))
		case "notice":
			ok, err = lynkomni.Notice(c.Secret, c.Header, []byte(c.Body), time.Unix(c.Now, 0))
		case "show":
			ok = fmt.Sprintf("%v %+v %#v %s", kit, kit, kit, kit)
		case "sign":
			ok = lynkomni.Sign(c.Secret, []byte(c.Body), time.Unix(c.Now, 0))
		case "raw":
			var f any
			if c.Fields != nil {
				f = c.Fields
			}
			ok, err = kit.Request(ctx, c.Method, c.Path, q, f, "")
		case "proxied":
			k, e := kit.With(func(o *lynkomni.Options) { o.Proxy = c.Proxy })
			if err = e; e == nil {
				var p lynkomni.Page
				p, err = k.Pos.Sales.List(ctx, nil)
				ok = len(p.Records)
			}
		case "own":
			n := 0
			k, _ := kit.With(func(o *lynkomni.Options) {
				o.App, o.HTTP = c.App, &http.Client{Transport: counted(func(r *http.Request) (*http.Response, error) { n++; return http.DefaultTransport.RoundTrip(r) })}
			})
			var p lynkomni.Page
			p, err = k.Pos.Sales.List(ctx, nil)
			ok = []any{n, len(p.Records)}
		case "watched":
			l := []any{}
			k, _ := kit.With(func(o *lynkomni.Options) {
				o.Business, o.Tries = c.Business, c.Tries
				o.Watch = func(t lynkomni.Tried) {
					l = append(l, []any{t.Method, t.Path, t.Status, t.Try, t.RequestID != "", t.Took >= 0})
					panic("a watcher that breaks")
				}
			})
			k.Pos.Sales.List(ctx, nil)
			ok = l
		case "many":
			var g sync.WaitGroup
			var mu sync.Mutex
			n := 0
			for range c.N {
				g.Add(1)
				go func() {
					defer g.Done()
					if _, e := r.List(ctx, q); e == nil {
						mu.Lock()
						n++
						mu.Unlock()
					}
				}()
			}
			g.Wait()
			ok = n
		}
		var e *lynkomni.Error
		if errors.As(err, &e) {
			f := e.Fields
			if f == nil {
				f = []string{}
			}
			out.Encode(map[string]any{"error": map[string]any{"status": e.Status, "code": e.Code, "message": e.Message, "fix": e.Fix, "fields": f, "request_id": e.RequestID, "text": fmt.Sprintf("%v %+v", e, *e)}})
		} else if err != nil {
			panic(err)
		} else {
			out.Encode(map[string]any{"ok": ok})
		}
	}
}
