package starlens

import "testing"

func TestOutcomeIDsKeepExistingOrder(t *testing.T) {
	want := []string{
		FieldEntryPrice, FieldMFEPrice, FieldMAEPrice, FieldMFEATR, FieldMAEATR,
		FieldMFEPercent, FieldMAEPercent, FieldStopPrice, FieldStopDistance,
		FieldStopDistanceATR, FieldR, FieldR1DistancePercent,
	}
	if len(outcomeIDs) != len(want) {
		t.Fatalf("outcome IDs %d want %d", len(outcomeIDs), len(want))
	}
	for i := range want {
		if outcomeIDs[i] != want[i] {
			t.Fatalf("outcome ID %d %q want %q", i, outcomeIDs[i], want[i])
		}
	}
}

func TestConvertRowR1DistancePercentLongAndShort(t *testing.T) {
	entry := 100.0
	longDist := 0.5
	shortDist := 0.8
	longRow, err := convertRow(0, rawRow{
		DecisionAt: 1, Side: "up", Status: "SURVIVED_WINDOW",
		EntryOK: true, EntryPrice: &entry, StopDistance: &longDist, R: &longDist, Hit1R: true,
	})
	if err != nil {
		t.Fatal(err)
	}
	if !longRow.R1DistancePercent.OK || longRow.R1DistancePercent.Value != 0.005 {
		t.Fatalf("long %+v", longRow.R1DistancePercent)
	}
	shortRow, err := convertRow(1, rawRow{
		DecisionAt: 2, Side: "down", Status: "STOP_FIRST",
		EntryOK: true, EntryPrice: &entry, StopDistance: &shortDist, R: &shortDist, Hit1R: true,
	})
	if err != nil {
		t.Fatal(err)
	}
	if !shortRow.R1DistancePercent.OK || shortRow.R1DistancePercent.Value != 0.008 {
		t.Fatalf("short %+v", shortRow.R1DistancePercent)
	}
	n, ok := longRow.Number(FieldR1DistancePercent)
	if !ok || n.Value != 0.005 {
		t.Fatalf("Number %+v ok %v", n, ok)
	}
}

func TestConvertRowR1DistancePercentUnavailable(t *testing.T) {
	entry := 100.0
	dist := 0.5
	noStop, err := convertRow(0, rawRow{
		DecisionAt: 1, Side: "up", Status: "NO_STRUCTURE",
		EntryOK: true, EntryPrice: &entry,
	})
	if err != nil {
		t.Fatal(err)
	}
	if noStop.R1DistancePercent.OK {
		t.Fatal("missing stop must stay unavailable")
	}
	noEntry, err := convertRow(1, rawRow{
		DecisionAt: 2, Side: "down", Status: "NO_ENTRY",
		StopDistance: &dist, R: &dist,
	})
	if err != nil {
		t.Fatal(err)
	}
	if noEntry.R1DistancePercent.OK {
		t.Fatal("missing entry must stay unavailable")
	}
	zero := 0.0
	zeroEntry, err := convertRow(2, rawRow{
		DecisionAt: 3, Side: "up", Status: "INVALID_GEOMETRY",
		EntryOK: true, EntryPrice: &zero, StopDistance: &dist,
	})
	if err != nil {
		t.Fatal(err)
	}
	if zeroEntry.R1DistancePercent.OK {
		t.Fatal("non-positive entry must stay unavailable")
	}
}

func TestR1DistancePercentThresholds(t *testing.T) {
	table := []Row{
		r1DistRow(0, 1000, "up", 0.002, NotReachedValidR),
		r1DistRow(1, 2000, "up", 0.002, Reached),
		r1DistRow(2, 3000, "down", 0.005, Reached),
		r1DistRow(3, 4000, "up", 0.008, Reached),
		{
			Index: 4, DecisionAt: 5000, Side: "up", Status: "NO_STRUCTURE",
			R1: NoR,
		},
	}
	parent, err := OutcomeUniverse(table)
	if err != nil {
		t.Fatal(err)
	}
	got, err := Evaluate(parent, table, []Clause{Continuous(FieldR1DistancePercent, CmpGTE, 0.005)})
	if err != nil {
		t.Fatal(err)
	}
	if len(got.Pass) != 2 || got.Pass[0].Index != 2 || got.Pass[1].Index != 3 {
		t.Fatalf("distance pass %+v", got.Pass)
	}
	and, err := Evaluate(parent, table, []Clause{
		REvent(1, "reached"),
		Continuous(FieldR1DistancePercent, CmpGTE, 0.005),
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(and.Pass) != 2 || and.Pass[0].Index != 2 || and.Pass[1].Index != 3 {
		t.Fatalf("and pass %+v", and.Pass)
	}
	tiny, err := Evaluate(parent, table, []Clause{
		REvent(1, "reached"),
		Continuous(FieldR1DistancePercent, CmpGTE, 0.005),
	})
	if err != nil {
		t.Fatal(err)
	}
	for _, ref := range tiny.Pass {
		if ref.Index == 1 {
			t.Fatal("0.20% reached 1R must fail the 0.5% distance clause")
		}
		if ref.Index == 4 {
			t.Fatal("missing geometry must fail closed")
		}
	}
}

func r1DistRow(index int, at int64, side string, frac float64, r1 RState) Row {
	return Row{
		Index: index, DecisionAt: at, Side: side, Status: "SURVIVED_WINDOW",
		EntryPrice:        Observed{Value: 100, OK: true},
		StopDistance:      Observed{Value: frac * 100, OK: true},
		R:                 Observed{Value: frac * 100, OK: true},
		R1DistancePercent: Observed{Value: frac, OK: true},
		R1:                r1,
	}
}
