package starlens

import (
	"math"
	"path/filepath"
	"testing"
	"time"
)

func slopeRow(index int, side string, m15, h1, h4, d1 float64, ok [4]bool) Row {
	row := Row{Index: index, DecisionAt: int64(1000 + index), Side: side, coords: map[string]Observed{}}
	put := func(name string, v float64, present bool) {
		if present {
			row.coords[name] = Observed{Value: v, OK: true}
			return
		}
		row.coords[name] = Observed{}
	}
	put("M15.Slope", m15, ok[0])
	put("H1.Slope", h1, ok[1])
	put("H4.Slope", h4, ok[2])
	put("D1.Slope", d1, ok[3])
	return row
}

func aligned4() []Clause {
	return []Clause{
		SameDirection("M15.Slope"),
		SameDirection("H1.Slope"),
		SameDirection("H4.Slope"),
		SameDirection("D1.Slope"),
	}
}

func TestSameDirectionAligned4(t *testing.T) {
	all := [4]bool{true, true, true, true}
	table := []Row{
		slopeRow(0, "up", 1, 2, 3, 4, all),
		slopeRow(1, "down", -1, -2, -3, -4, all),
		slopeRow(2, "up", 1, 2, -3, 4, all),
		slopeRow(3, "up", 0, 2, 3, 4, all),
		slopeRow(4, "down", -1, -2, -3, 0, all),
		slopeRow(5, "up", 1, 2, 3, 4, [4]bool{true, true, true, false}),
		slopeRow(6, "up", math.NaN(), 2, 3, 4, all),
		slopeRow(7, "down", math.Inf(-1), -2, -3, -4, all),
		slopeRow(8, "", 1, 2, 3, 4, all),
		slopeRow(9, "long", -1, -2, -3, -4, all),
	}
	parent, err := OutcomeUniverse(table)
	if err != nil {
		t.Fatal(err)
	}
	got, err := Evaluate(parent, table, aligned4())
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Pass) != 2 || got.Pass[0].Index != 0 || got.Pass[1].Index != 1 {
		t.Fatalf("pass %+v", got.Pass)
	}
	if got.Pass[0].Side != "up" || got.Pass[1].Side != "down" {
		t.Fatalf("sides %+v", got.Pass)
	}

	scalar, err := Evaluate(parent, table, []Clause{Continuous("M15.Slope", CmpGT, 0)})
	if err != nil {
		t.Fatal(err)
	}
	for _, member := range scalar.Pass {
		if member.Index == 3 {
			t.Fatal("zero passed a strict scalar bound")
		}
	}
	flat, err := Evaluate(parent, table, []Clause{Continuous("M15.Slope", CmpGTE, 0)})
	if err != nil {
		t.Fatal(err)
	}
	sawZero := false
	for _, member := range flat.Pass {
		if member.Index == 3 {
			sawZero = true
		}
	}
	if !sawZero {
		t.Fatal("observed zero failed >=")
	}

	dir := t.TempDir()
	child, err := SaveChild(parent, table, aligned4(), filepath.Join(dir, "aligned4.json"), time.Unix(10, 0).UTC(), "")
	if err != nil {
		t.Fatal(err)
	}
	loaded, err := LoadPopulation(filepath.Join(dir, "aligned4.json"))
	if err != nil {
		t.Fatal(err)
	}
	if loaded.ID != child.ID || len(loaded.Clauses) != 4 {
		t.Fatalf("saved %+v", loaded.Clauses)
	}
	if err := Certify(parent, table, loaded); err != nil {
		t.Fatal(err)
	}
}

func TestAligned4OnFrozenUniverse(t *testing.T) {
	path, err := FindOutcomeFile()
	if err != nil {
		t.Skip(err)
	}
	digest, rows, err := ReadOutcomeFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if digest != OutcomeDigest {
		t.Fatalf("outcome %s", digest)
	}
	if err := AttachFrozenCoordinates(rows); err != nil {
		t.Fatal(err)
	}
	parent, err := ResearchUniverse(rows)
	if err != nil {
		t.Fatal(err)
	}
	got, err := Evaluate(parent, rows, Aligned4Clauses())
	if err != nil {
		t.Fatal(err)
	}
	if got.Population != UniverseStars || got.LensPass != 1751 || len(got.Pass) != 1751 {
		t.Fatalf("aligned-4 pop %d pass %d", got.Population, got.LensPass)
	}
	dir := t.TempDir()
	child, err := SaveChild(parent, rows, Aligned4Clauses(), filepath.Join(dir, "aligned4.json"), time.Unix(11, 0).UTC(), "")
	if err != nil {
		t.Fatal(err)
	}
	if err := Certify(parent, rows, child); err != nil {
		t.Fatal(err)
	}
	if !IsAligned4(child.Clauses) {
		t.Fatal("child clauses")
	}
}

func TestAligned4ClausesAreExactlyFourSameDirection(t *testing.T) {
	got := Aligned4Clauses()
	if !IsAligned4(got) || len(got) != 4 {
		t.Fatalf("%+v", got)
	}
	if IsAligned4(nil) || IsAligned4([]Clause{SameDirection("M15.Slope")}) {
		t.Fatal("short list")
	}
	if IsAligned4([]Clause{Continuous("M15.Slope", CmpGT, 0), SameDirection("H1.Slope"), SameDirection("H4.Slope"), SameDirection("D1.Slope")}) {
		t.Fatal("mixed kinds")
	}
}

func TestSameDirectionRejectsUnknownField(t *testing.T) {
	parent, err := OutcomeUniverse([]Row{{Index: 0, DecisionAt: 1, Side: "up"}})
	if err != nil {
		t.Fatal(err)
	}
	_, err = Evaluate(parent, []Row{{Index: 0, DecisionAt: 1, Side: "up"}}, []Clause{SameDirection("not-a-field")})
	if err == nil {
		t.Fatal("unknown field accepted")
	}
}
