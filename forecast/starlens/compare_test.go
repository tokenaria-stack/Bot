package starlens

import (
	"path/filepath"
	"testing"
	"time"
)

func TestCompareStarRefSetsAndRetention(t *testing.T) {
	table := fixture()
	parent := fixtureParent(t)
	dir := t.TempDir()
	child, err := SaveChild(parent, table, []Clause{Side("up")}, filepath.Join(dir, "up.json"), time.Unix(1, 0).UTC(), "")
	if err != nil {
		t.Fatal(err)
	}
	other, err := SaveChild(parent, table, []Clause{Status("SURVIVED_WINDOW")}, filepath.Join(dir, "surv.json"), time.Unix(2, 0).UTC(), "")
	if err != nil {
		t.Fatal(err)
	}
	got, err := Compare(child, other, &parent, &parent, table, 3500)
	if err != nil {
		t.Fatal(err)
	}
	if got.Intersection != 2 || got.AOnly != 1 || got.BOnly != 0 {
		t.Fatalf("sets inter=%d aOnly=%d bOnly=%d", got.Intersection, got.AOnly, got.BOnly)
	}
	if !got.A.RetentionOK || got.A.Retention != 3.0/5.0 {
		t.Fatalf("retention %+v", got.A)
	}
	if got.A.Discovery != 2 || got.A.Holdout != 1 {
		t.Fatalf("periods a %+v", got.A)
	}
}

func TestCompareOmitsUniverseRetention(t *testing.T) {
	table := fixture()
	parent := fixtureParent(t)
	dir := t.TempDir()
	child, err := SaveChild(parent, table, []Clause{Side("up")}, filepath.Join(dir, "up.json"), time.Unix(1, 0).UTC(), "")
	if err != nil {
		t.Fatal(err)
	}
	got, err := Compare(parent, child, nil, &parent, table, 0)
	if err != nil {
		t.Fatal(err)
	}
	if got.A.RetentionOK || got.A.Retention != 0 {
		t.Fatalf("universe retention %+v", got.A)
	}
	if !got.B.RetentionOK {
		t.Fatal("child retention")
	}
}

func TestCompareRejectsProvenanceAndDuplicates(t *testing.T) {
	table := fixture()
	a := fixtureParent(t)
	b, err := ResearchUniverse(table)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := Compare(a, b, nil, nil, table, 0); err == nil {
		t.Fatal("mixed provenance")
	}
	if _, err := Compare(a, a, nil, nil, table, 0); err == nil {
		t.Fatal("duplicate")
	}
	child := Population{
		ID: "c", ParentID: a.ID, Operation: "lens", Provenance: a.Provenance,
		Members: []StarRef{table[0].Ref()},
	}
	if _, err := Compare(a, child, nil, nil, table, 0); err == nil {
		t.Fatal("missing parent")
	}
}

func TestComparePicturesKeepMissingAndUndefined(t *testing.T) {
	table := fixture()
	parent := fixtureParent(t)
	got, err := Compare(parent, Population{
		ID: "subset", ParentID: parent.ID, Operation: "lens", Provenance: parent.Provenance,
		Members: []StarRef{table[2].Ref(), table[3].Ref()},
	}, nil, &parent, table, 0)
	if err != nil {
		t.Fatal(err)
	}
	if got.B.MFEATR.Missing != 1 || len(got.B.MFEATR.Values) != 1 {
		t.Fatalf("mfe %+v", got.B.MFEATR)
	}
	if got.B.R1.Reached != 1 || got.B.R1.Undefined != 1 || got.B.R1.NotReached != 0 {
		t.Fatalf("r1 %+v", got.B.R1)
	}
	if got.A.R1.Base != 5 || got.A.R1.Undefined != 1 || !got.A.R1.RateOK {
		t.Fatalf("universe r1 %+v", got.A.R1)
	}
	want := float64(got.A.R1.Reached) / float64(got.A.R1.Base)
	if got.A.R1.Rate != want {
		t.Fatalf("rate %v want %v", got.A.R1.Rate, want)
	}
	if got.A.R1.Undefined == 0 {
		t.Fatal("undefined folded")
	}
}
