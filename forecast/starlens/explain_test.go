package starlens

import (
	"math"
	"testing"
)

func TestExplainMissingContinuousIsUnavailableNotFail(t *testing.T) {
	row := fixture()[1]
	got, err := Explain(row, []Clause{Continuous(FieldMFEATR, CmpGTE, 0)})
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 || got[0].Result != VerdictUnavailable {
		t.Fatalf("%+v", got)
	}
	holds, err := Continuous(FieldMFEATR, CmpGTE, 0).holds(row)
	if err != nil {
		t.Fatal(err)
	}
	if holds {
		t.Fatal("membership still fails a missing observation")
	}
}

func TestExplainNoRAndNoStopAreUnavailable(t *testing.T) {
	row := fixture()[2]
	got, err := Explain(row, []Clause{
		REvent(1, "reached"),
		StopEvent("touched"),
	})
	if err != nil {
		t.Fatal(err)
	}
	if got[0].Result != VerdictUnavailable || got[1].Result != VerdictUnavailable {
		t.Fatalf("%+v", got)
	}
}

func TestExplainObservedFailAndPass(t *testing.T) {
	row := fixture()[3]
	got, err := Explain(row, []Clause{
		Continuous(FieldMFEATR, CmpGTE, 6),
		Continuous(FieldMFEATR, CmpGT, 6),
		Side("up"),
		Side("down"),
		REvent(1, "reached"),
		REvent(1, "not_reached"),
	})
	if err != nil {
		t.Fatal(err)
	}
	want := []string{VerdictPass, VerdictFail, VerdictPass, VerdictFail, VerdictPass, VerdictFail}
	for i, w := range want {
		if got[i].Result != w {
			t.Fatalf("%d %s want %s", i, got[i].Result, w)
		}
	}
}

func TestExplainSameDirectionZeroIsFailUnknownSideIsUnavailable(t *testing.T) {
	zero := Row{
		Index: 9, DecisionAt: 1, Side: "up",
		coords: map[string]Observed{"M15.Slope": {Value: 0, OK: true}},
	}
	got, err := Explain(zero, []Clause{SameDirection("M15.Slope")})
	if err != nil {
		t.Fatal(err)
	}
	if got[0].Result != VerdictFail {
		t.Fatalf("zero %s", got[0].Result)
	}
	nan := zero
	nan.coords = map[string]Observed{"M15.Slope": {Value: math.NaN(), OK: true}}
	got, err = Explain(nan, []Clause{SameDirection("M15.Slope")})
	if err != nil {
		t.Fatal(err)
	}
	if got[0].Result != VerdictUnavailable {
		t.Fatalf("nan %s", got[0].Result)
	}
	noside := Row{Index: 9, DecisionAt: 1, Side: "", coords: map[string]Observed{"M15.Slope": {Value: 1, OK: true}}}
	got, err = Explain(noside, []Clause{SameDirection("M15.Slope")})
	if err != nil {
		t.Fatal(err)
	}
	if got[0].Result != VerdictUnavailable {
		t.Fatalf("side %s", got[0].Result)
	}
}

func TestExplainUnattachedCoordinateIsUnavailable(t *testing.T) {
	row := Row{Index: 0, DecisionAt: 1, Side: "up"}
	got, err := Explain(row, []Clause{SameDirection("M15.Slope")})
	if err != nil {
		t.Fatal(err)
	}
	if got[0].Result != VerdictUnavailable {
		t.Fatalf("%+v", got)
	}
}

func TestExplainPassMatchesHoldsOnFixture(t *testing.T) {
	table := fixture()
	clauses := []Clause{
		Continuous(FieldMFEATR, CmpGTE, 0),
		REvent(1, "reached"),
		Side("up"),
		StopEvent("not_touched"),
		Status("survived"),
	}
	for _, row := range table {
		views, err := Explain(row, clauses)
		if err != nil {
			t.Fatal(err)
		}
		for i, c := range clauses {
			holds, err := c.holds(row)
			if err != nil {
				t.Fatal(err)
			}
			if holds && views[i].Result != VerdictPass {
				t.Fatalf("row %d clause %d holds but %s", row.Index, i, views[i].Result)
			}
			if !holds && views[i].Result == VerdictPass {
				t.Fatalf("row %d clause %d fail-hold but pass", row.Index, i)
			}
		}
	}
}

func TestInParentUsesStarRef(t *testing.T) {
	parent := fixtureParent(t)
	row := fixture()[3]
	if !InParent(parent, row) {
		t.Fatal("expected member")
	}
	wrong := row
	wrong.DecisionAt = 1
	if InParent(parent, wrong) {
		t.Fatal("time mismatch is not a member")
	}
}
