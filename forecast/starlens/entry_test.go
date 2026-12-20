package starlens

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestNextAvailableName(t *testing.T) {
	taken := map[string]struct{}{"aligned-4": {}, "aligned-4 (1)": {}}
	if got := NextAvailableName("aligned-4", taken); got != "aligned-4 (2)" {
		t.Fatalf("got %q", got)
	}
	if got := NextAvailableName("fresh", taken); got != "fresh" {
		t.Fatalf("got %q", got)
	}
}

func TestPlanSavePrecedence(t *testing.T) {
	entries := []Entry{
		{ID: "e1", Name: "Aligned-4", SnapshotID: "snapA", Order: 0},
		{ID: "e2", Name: "Other", SnapshotID: "snapB", Order: 1},
	}
	b, err := PlanSave(entries, "Aligned-4", "snapA")
	if err != nil || b.Kind != SaveKindSameNameAndDef || b.AssignedName != "Aligned-4 (1)" {
		t.Fatalf("B %+v %v", b, err)
	}
	c, err := PlanSave(entries, "New Name", "snapA")
	if err != nil || c.Kind != SaveKindSameDefinition || c.ExistingName != "Aligned-4" || c.AssignedName != "New Name" {
		t.Fatalf("C %+v %v", c, err)
	}
	c2, err := PlanSave(entries, "Other", "snapA")
	if err != nil || c2.Kind != SaveKindSameDefinition || c2.AssignedName != "Other (1)" {
		t.Fatalf("C name clash %+v %v", c2, err)
	}
	a, err := PlanSave(entries, "Aligned-4", "snapC")
	if err != nil || a.Kind != SaveKindCreate || a.AssignedName != "Aligned-4 (1)" {
		t.Fatalf("A %+v %v", a, err)
	}
	n, err := PlanSave(entries, "Unique", "snapC")
	if err != nil || n.Kind != SaveKindCreate || n.AssignedName != "Unique" {
		t.Fatalf("new %+v %v", n, err)
	}
}

func TestSyncEntryIndexMigratesAndKeepsMissing(t *testing.T) {
	parent := fixtureParent(t)
	table := fixture()
	dir := t.TempDir()
	t1 := time.Unix(20, 0).UTC()
	t0 := time.Unix(10, 0).UTC()
	later, err := SaveChild(parent, table, []Clause{Side("down")}, filepath.Join(dir, "later.json"), t1, "Dup")
	if err != nil {
		t.Fatal(err)
	}
	earlier, err := SaveChild(parent, table, []Clause{Side("up")}, filepath.Join(dir, "earlier.json"), t0, "Dup")
	if err != nil {
		t.Fatal(err)
	}
	seq := 0
	newID := func() (string, error) {
		seq++
		return "e" + strings.Repeat(string(rune('0'+seq)), 1), nil
	}
	idx, changed, err := SyncEntryIndex(EntryIndex{}, []Population{later, earlier}, newID)
	if err != nil || !changed || len(idx.Entries) != 2 {
		t.Fatalf("idx %+v changed %v err %v", idx, changed, err)
	}
	if idx.Entries[0].SnapshotID != earlier.ID || idx.Entries[0].Name != "Dup" {
		t.Fatalf("first %+v want earlier %s", idx.Entries[0], earlier.ID)
	}
	if idx.Entries[1].SnapshotID != later.ID || idx.Entries[1].Name != "Dup (1)" {
		t.Fatalf("second %+v", idx.Entries[1])
	}
	id0, id1 := idx.Entries[0].ID, idx.Entries[1].ID
	again, changed, err := SyncEntryIndex(idx, []Population{later, earlier}, newID)
	if err != nil || changed || again.Entries[0].ID != id0 || again.Entries[1].ID != id1 {
		t.Fatalf("stable %+v changed %v", again, changed)
	}
	gone := again.Entries
	kept, changed, err := SyncEntryIndex(EntryIndex{V: 1, Entries: gone}, []Population{earlier}, newID)
	if err != nil || changed || len(kept.Entries) != 2 {
		t.Fatalf("keep missing %+v changed %v %v", kept, changed, err)
	}
	if kept.Entries[1].SnapshotID != later.ID {
		t.Fatalf("missing dropped %+v", kept.Entries[1])
	}
}

func TestTwoEntriesSameSnapshotAndWriteIndex(t *testing.T) {
	dir := t.TempDir()
	path := EntryIndexPath(dir)
	idx := EntryIndex{V: 1, Entries: []Entry{
		{ID: "e1", Name: "A", SnapshotID: "snap", Order: 0},
		{ID: "e2", Name: "A (1)", SnapshotID: "snap", Order: 1},
	}}
	if err := WriteEntryIndex(path, idx); err != nil {
		t.Fatal(err)
	}
	got, err := LoadEntryIndex(path)
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Entries) != 2 || got.Entries[0].SnapshotID != got.Entries[1].SnapshotID {
		t.Fatalf("%+v", got)
	}
	if _, err := os.Stat(path + ".tmp"); !os.IsNotExist(err) && err == nil {
		t.Fatal("tmp left")
	}
}

func TestEnsureChildDoesNotRewrite(t *testing.T) {
	parent := fixtureParent(t)
	table := fixture()
	path := filepath.Join(t.TempDir(), "c.json")
	first, created, err := EnsureChild(parent, table, []Clause{Side("up")}, path, time.Unix(1, 0).UTC(), "One")
	if err != nil || !created {
		t.Fatalf("%+v %v %v", first, created, err)
	}
	body, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	second, created, err := EnsureChild(parent, table, []Clause{Side("up")}, path, time.Unix(9, 0).UTC(), "Two")
	if err != nil || created {
		t.Fatalf("rewrite %v %v", created, err)
	}
	if second.Name != "One" || second.ID != first.ID {
		t.Fatalf("%+v", second)
	}
	after, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if string(body) != string(after) {
		t.Fatal("file changed")
	}
}

func TestChildIDMatchesSaveChild(t *testing.T) {
	parent := fixtureParent(t)
	table := fixture()
	want, err := ChildID(parent, []Clause{Side("up")})
	if err != nil {
		t.Fatal(err)
	}
	got, err := SaveChild(parent, table, []Clause{Side("up")}, filepath.Join(t.TempDir(), "x.json"), time.Unix(1, 0).UTC(), "N")
	if err != nil {
		t.Fatal(err)
	}
	if got.ID != want {
		t.Fatalf("%s %s", got.ID, want)
	}
}

func TestNewEntryID(t *testing.T) {
	a, err := NewEntryID()
	if err != nil {
		t.Fatal(err)
	}
	b, err := NewEntryID()
	if err != nil {
		t.Fatal(err)
	}
	if a == b || !strings.HasPrefix(a, "e") || len(a) != 33 {
		t.Fatalf("%s %s", a, b)
	}
}

func TestLoadEntryIndexMissing(t *testing.T) {
	got, err := LoadEntryIndex(filepath.Join(t.TempDir(), "entries.json"))
	if err != nil || got.V != 1 || got.Entries == nil {
		t.Fatalf("%+v %v", got, err)
	}
}

func TestWriteIndexRoundTripJSON(t *testing.T) {
	dir := t.TempDir()
	path := EntryIndexPath(dir)
	if err := WriteEntryIndex(path, EntryIndex{}); err != nil {
		t.Fatal(err)
	}
	var raw map[string]any
	body, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal(body, &raw); err != nil {
		t.Fatal(err)
	}
	if int(raw["v"].(float64)) != 1 {
		t.Fatalf("%v", raw)
	}
}
