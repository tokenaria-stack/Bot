package starlens

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
	"unicode/utf8"
)

func TestNormalizeName(t *testing.T) {
	got, err := NormalizeName("  MTF VWEMA Confirmation  ")
	if err != nil || got != "MTF VWEMA Confirmation" {
		t.Fatalf("trim %q %v", got, err)
	}
	if _, err := NormalizeName("   "); err == nil {
		t.Fatal("empty")
	}
	long := strings.Repeat("a", maxPopulationNameRunes+1)
	if utf8.RuneCountInString(long) != maxPopulationNameRunes+1 {
		t.Fatal("rune count")
	}
	if _, err := NormalizeName(long); err == nil {
		t.Fatal("too long")
	}
	ok80 := strings.Repeat("я", maxPopulationNameRunes)
	if _, err := NormalizeName(ok80); err != nil {
		t.Fatal(err)
	}
	if _, err := NormalizeName("bad\nname"); err == nil {
		t.Fatal("control")
	}
	if _, err := NormalizeName("bad\x7fname"); err == nil {
		t.Fatal("del")
	}
}

func TestNameIsNotPopulationID(t *testing.T) {
	parent := fixtureParent(t)
	table := fixture()
	dir := t.TempDir()
	clauses := []Clause{Side("up")}
	a, err := SaveChild(parent, table, clauses, filepath.Join(dir, "a.json"), time.Unix(1, 0).UTC(), "")
	if err != nil {
		t.Fatal(err)
	}
	b, err := SaveChild(parent, table, clauses, filepath.Join(dir, "b.json"), time.Unix(2, 0).UTC(), "Research Hypothesis 01")
	if err != nil {
		t.Fatal(err)
	}
	if a.ID != b.ID {
		t.Fatalf("id changed with name %s %s", a.ID, b.ID)
	}
	if b.Name != "Research Hypothesis 01" || a.Name != "" {
		t.Fatalf("names %q %q", a.Name, b.Name)
	}
}

func TestRenamePopulationPreservesIdentity(t *testing.T) {
	parent := fixtureParent(t)
	table := fixture()
	dir := t.TempDir()
	path := filepath.Join(dir, "child.json")
	child, err := SaveChild(parent, table, []Clause{Side("up")}, path, time.Unix(3, 0).UTC(), "First")
	if err != nil {
		t.Fatal(err)
	}
	before := child
	got, err := RenamePopulation(path, "  Strong Daily Alignment  ")
	if err != nil {
		t.Fatal(err)
	}
	if got.Name != "Strong Daily Alignment" {
		t.Fatalf("name %q", got.Name)
	}
	if got.ID != before.ID || got.ParentID != before.ParentID || got.Operation != before.Operation ||
		got.SavedAt != before.SavedAt || got.Provenance != before.Provenance {
		t.Fatalf("identity %+v vs %+v", got, before)
	}
	if !sameRefs(got.Members, before.Members) {
		t.Fatal("members")
	}
	if len(got.Clauses) != len(before.Clauses) || got.Clauses[0] != before.Clauses[0] {
		t.Fatal("clauses")
	}
	if err := Certify(parent, table, got); err != nil {
		t.Fatal(err)
	}
}

func TestLoadPopulationWithoutName(t *testing.T) {
	parent := fixtureParent(t)
	dir := t.TempDir()
	path := filepath.Join(dir, "legacy.json")
	raw := Population{
		ID: "legacyid", ParentID: parent.ID, Operation: "lens",
		SavedAt: SavedAtTime(time.Unix(4, 0).UTC()), Provenance: parent.Provenance,
		Members: []StarRef{{Index: 0, DecisionAt: 1000, Side: "up"}},
	}
	body, err := json.Marshal(raw)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, body, 0o644); err != nil {
		t.Fatal(err)
	}
	got, err := LoadPopulation(path)
	if err != nil {
		t.Fatal(err)
	}
	if got.Name != "" || got.ID != "legacyid" {
		t.Fatalf("%+v", got)
	}
}

func TestRenamePopulationRejectsBadNames(t *testing.T) {
	parent := fixtureParent(t)
	table := fixture()
	path := filepath.Join(t.TempDir(), "child.json")
	if _, err := SaveChild(parent, table, []Clause{Side("up")}, path, time.Unix(5, 0).UTC(), "Ok"); err != nil {
		t.Fatal(err)
	}
	if _, err := RenamePopulation(path, "  "); err == nil {
		t.Fatal("empty")
	}
	if _, err := RenamePopulation(path, strings.Repeat("x", 81)); err == nil {
		t.Fatal("long")
	}
	if _, err := RenamePopulation(path, "a\tb"); err == nil {
		t.Fatal("tab")
	}
}
