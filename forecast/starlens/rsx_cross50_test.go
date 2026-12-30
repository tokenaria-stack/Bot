package starlens

import (
	"encoding/json"
	"testing"

	"trading_bot/data"
)

func cross50Clause(n int) Clause {
	return Clause{Kind: KindRSXCross50, Interval: "15m", N: n}
}

func explainCross(t *testing.T, rsx []float64, i int, side string, n int) ClauseView {
	t.Helper()
	s := src15(rsx)
	row := eventRow(s["15m"], i)
	row.Side = side
	c := cross50Clause(n)
	if err := c.validate(); err != nil {
		t.Fatal(err)
	}
	views, err := ExplainSource(row, []Clause{c}, s)
	if err != nil {
		t.Fatal(err)
	}
	return views[0]
}

func TestCross50LongUpShortDown(t *testing.T) {
	rsx := pad50([]float64{40, 60}, 8)
	v := explainCross(t, rsx, 5, "up", 8)
	if v.Result != VerdictPass || v.Event == nil || v.Event.Direction != "bull" {
		t.Fatalf("%+v", v)
	}
	v = explainCross(t, rsx, 5, "down", 8)
	if v.Result != VerdictFail {
		t.Fatalf("short on up-cross %s", v.Result)
	}
	dn := pad50([]float64{60, 40}, 8)
	v = explainCross(t, dn, 5, "down", 8)
	if v.Result != VerdictPass || v.Event == nil || v.Event.Direction != "bear" {
		t.Fatalf("%+v", v)
	}
	v = explainCross(t, dn, 5, "up", 8)
	if v.Result != VerdictFail {
		t.Fatalf("long on down-cross %s", v.Result)
	}
}

func TestCross50BoundaryAndExact50(t *testing.T) {
	up := pad50([]float64{49.9, 50.1}, 8)
	if explainCross(t, up, 5, "up", 8).Result != VerdictPass {
		t.Fatal("49.9→50.1")
	}
	dn := pad50([]float64{50.1, 49.9}, 8)
	if explainCross(t, dn, 5, "down", 8).Result != VerdictPass {
		t.Fatal("50.1→49.9")
	}
	flat := pad50([]float64{50, 50}, 8)
	if explainCross(t, flat, 5, "up", 8).Result != VerdictFail {
		t.Fatal("50→50")
	}
	if explainCross(t, flat, 5, "down", 8).Result != VerdictFail {
		t.Fatal("50→50 down")
	}
}

func TestCross50StayAboveIsNotANewEvent(t *testing.T) {
	rsx := pad50([]float64{40, 60, 61, 62}, 8)
	v := explainCross(t, rsx, 5, "up", 8)
	if v.Result != VerdictPass || v.Event == nil {
		t.Fatalf("%+v", v)
	}
	s := src15(rsx)
	if v.Event.ExtremeAt != s["15m"].Opens[1] {
		t.Fatalf("event %d want %d", v.Event.ExtremeAt, s["15m"].Opens[1])
	}
}

func TestCross50NIncludesCrossingBar(t *testing.T) {
	rsx := pad50([]float64{40, 60}, 16)
	v0 := explainCross(t, rsx, 1, "up", 8)
	if v0.Result != VerdictPass {
		t.Fatal("age 0")
	}
	if v0.Event == nil || v0.Event.Age != 0 {
		t.Fatalf("age 0 record %+v", v0.Event)
	}
	if explainCross(t, rsx, 2, "up", 8).Result != VerdictPass {
		t.Fatal("age 1")
	}
	if explainCross(t, rsx, 9, "up", 8).Result != VerdictPass {
		t.Fatal("age 8")
	}
	if explainCross(t, rsx, 10, "up", 8).Result != VerdictFail {
		t.Fatal("age 9")
	}
}

func TestCross50LatestCrossingWins(t *testing.T) {
	rsx := pad50([]float64{40, 60, 40, 60}, 8)
	s := src15(rsx)
	v := explainCross(t, rsx, 5, "up", 8)
	if v.Result != VerdictPass {
		t.Fatal(v.Result)
	}
	if v.Event.ExtremeAt != s["15m"].Opens[3] {
		t.Fatalf("want later cross %d got %d", s["15m"].Opens[3], v.Event.ExtremeAt)
	}
	if explainCross(t, rsx, 3, "up", 8).Result != VerdictPass {
		t.Fatal("newer crossing on T is eligible")
	}
}

func TestCross50NeedsTwoClosedBars(t *testing.T) {
	s := src15([]float64{60})
	row := eventRow(s["15m"], 0)
	views, err := ExplainSource(row, []Clause{cross50Clause(8)}, s)
	if err != nil {
		t.Fatal(err)
	}
	if views[0].Result != VerdictUnavailable {
		t.Fatalf("%s", views[0].Result)
	}
}

func TestCross50CausalHTF(t *testing.T) {
	h1 := packSeries("1h", testStart15, pad50([]float64{40, 60}, 6))
	m15 := packSeries("15m", testStart15, make([]float64, 40))
	src := memRSX{"15m": m15, "1h": h1}
	c := Clause{Kind: KindRSXCross50, Interval: "1h", N: 8}
	hitZero, hitPass := false, false
	for i := range m15.Opens {
		closeMs, err := data.BarCloseTimeMs(m15.Opens[i], "15m")
		if err != nil {
			t.Fatal(err)
		}
		t1h := -1
		for j, cl := range h1.Closes {
			if cl <= closeMs {
				t1h = j
			}
		}
		if t1h < 1 {
			continue
		}
		row := eventRow(m15, i)
		views, err := ExplainSource(row, []Clause{c}, src)
		if err != nil {
			t.Fatal(err)
		}
		if t1h == 1 {
			if views[0].Result != VerdictPass {
				t.Fatalf("1h t=1 age 0 got %s", views[0].Result)
			}
			hitZero = true
		}
		if t1h == 2 {
			if views[0].Result != VerdictPass {
				t.Fatalf("1h t=2 want pass got %s", views[0].Result)
			}
			hitPass = true
			break
		}
	}
	if !hitZero || !hitPass {
		t.Fatalf("zero=%v pass=%v", hitZero, hitPass)
	}
}

func TestCross50JSONOmitsDirection(t *testing.T) {
	c := cross50Clause(8)
	body, err := json.Marshal(c)
	if err != nil {
		t.Fatal(err)
	}
	if containsJSON(string(body), "direction") {
		t.Fatalf("%s", body)
	}
}

func TestEventAgeEligibleWindow(t *testing.T) {
	if eventAgeEligible(-1, 8) || !eventAgeEligible(0, 8) || !eventAgeEligible(8, 8) || eventAgeEligible(9, 8) {
		t.Fatal("0 <= age <= N")
	}
}

func TestCross50AgeZeroJSON(t *testing.T) {
	rsx := pad50([]float64{40, 60}, 4)
	v := explainCross(t, rsx, 1, "up", 8)
	body, err := json.Marshal(v.Event)
	if err != nil {
		t.Fatal(err)
	}
	if !containsJSON(string(body), `"age":0`) {
		t.Fatalf("%s", body)
	}
}

func TestCross50InvalidN(t *testing.T) {
	c := cross50Clause(0)
	if err := c.validate(); err == nil {
		t.Fatal("n 0")
	}
}
