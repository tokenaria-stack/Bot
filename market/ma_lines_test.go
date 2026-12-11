package market

import (
	"math"
	"testing"
)

func TestReplayMAPrices_SourceAndOffset(t *testing.T) {
	bars := []MAPrice{
		{Open: 1, High: 10, Low: 0, Close: 4},
		{Open: 2, High: 20, Low: 1, Close: 5},
		{Open: 3, High: 30, Low: 2, Close: 6},
	}
	lines := []MALine{{ID: "h", Type: MATypeEMA, Length: 1, Source: "high", Offset: 1, Enabled: true}}
	out, err := ReplayMAPrices(lines, bars, false)
	if err != nil {
		t.Fatal(err)
	}
	if point(out[0], "h") != 10 || point(out[2], "h") != 30 {
		t.Fatalf("high source %+v", out)
	}
	if j, ok := MAPlotIndex(2, 1, 3); ok {
		t.Fatalf("offset past the window plotted at %d", j)
	}
	j, ok := MAPlotIndex(0, 1, 3)
	if !ok || j != 1 {
		t.Fatalf("shift %d %v", j, ok)
	}
	if _, err := MASourceValue("hl2", MAPrice{}); err == nil {
		t.Fatal("unknown source")
	}
}

func TestMABook_AddRemoveAndCap(t *testing.T) {
	t.Parallel()
	var book MABook
	ema, err := book.Add(MATypeEMA)
	if err != nil || ema.Type != MATypeEMA || ema.ID == "" {
		t.Fatalf("add ema: %+v %v", ema, err)
	}
	sma, err := book.Add(MATypeSMA)
	if err != nil || sma.ID == ema.ID {
		t.Fatalf("add sma: %+v", sma)
	}
	if !book.Remove(ema.ID) {
		t.Fatal("remove")
	}
	if _, ok := book.Value(sma.ID); ok {
		t.Fatal("new sma must not be ready")
	}
	left := book.Lines()
	if len(left) != 1 || left[0].ID != sma.ID {
		t.Fatalf("lines after remove: %+v", left)
	}
	for len(book.Lines()) < MAMaxLines {
		if _, err := book.Add(MATypeSMA); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := book.Add(MATypeEMA); err == nil {
		t.Fatal("cap must reject")
	}
	ids := map[string]bool{}
	for _, line := range book.Lines() {
		if ids[line.ID] {
			t.Fatalf("duplicate id %s", line.ID)
		}
		ids[line.ID] = true
	}
}

func TestMABook_IndependentWarmup(t *testing.T) {
	t.Parallel()
	src := []float64{1, 2, 10, 4}
	lines := []MALine{
		{ID: "e3", Type: MATypeEMA, Length: 3, Enabled: true},
		{ID: "e1", Type: MATypeEMA, Length: 1, Enabled: true},
		{ID: "s3", Type: MATypeSMA, Length: 3, Enabled: true},
		{ID: "s1", Type: MATypeSMA, Length: 1, Enabled: true},
	}
	bars, err := ReplayMA(lines, src, false)
	if err != nil {
		t.Fatal(err)
	}
	// EMA length 3, first-source seed, alpha 0.5: 1, 1.5, 5.75, then 0.5*4+0.5*5.75 = 4.875
	wantE3 := []float64{1, 1.5, 5.75, 4.875}
	for i, bar := range bars {
		got := point(bar, "e3")
		if math.Abs(got-wantE3[i]) > 1e-12 {
			t.Fatalf("ema3 bar %d = %v", i, got)
		}
		if point(bar, "e1") != src[i] || point(bar, "s1") != src[i] {
			t.Fatalf("length 1 bar %d = %+v", i, bar.Points)
		}
		_, smaReady := findPoint(bar, "s3")
		if i < 2 && smaReady {
			t.Fatalf("sma ready too early at %d", i)
		}
	}
	if math.Abs(point(bars[2], "s3")-13.0/3) > 1e-12 {
		t.Fatalf("sma3 = %v", point(bars[2], "s3"))
	}
	if math.Abs(point(bars[3], "s3")-(2+10+4)/3.0) > 1e-12 {
		t.Fatalf("sma3 roll = %v", point(bars[3], "s3"))
	}
}

func TestMABook_RebuildOneLineKeepsTheOther(t *testing.T) {
	t.Parallel()
	var book MABook
	if err := book.Put(MALine{ID: "a", Type: MATypeEMA, Length: 1, Enabled: true}); err != nil {
		t.Fatal(err)
	}
	if err := book.Put(MALine{ID: "b", Type: MATypeSMA, Length: 2, Enabled: true}); err != nil {
		t.Fatal(err)
	}
	book.ApplyClosed(1)
	book.ApplyClosed(3)
	before, ok := book.Value("a")
	if !ok || before != 3 {
		t.Fatalf("ema length 1 = %v ok=%v", before, ok)
	}
	if err := book.SetLength("b", 3, []float64{1, 3, 5}, false); err != nil {
		t.Fatal(err)
	}
	after, ok := book.Value("a")
	if !ok || after != before {
		t.Fatalf("line a changed %v -> %v", before, after)
	}
	got, ok := book.Value("b")
	if !ok || math.Abs(got-3) > 1e-12 {
		t.Fatalf("rebuilt sma = %v ok=%v", got, ok)
	}
}

func TestMABook_FormingDoesNotAccumulate(t *testing.T) {
	t.Parallel()
	var book MABook
	if err := book.Put(MALine{ID: "s", Type: MATypeSMA, Length: 3, Enabled: true}); err != nil {
		t.Fatal(err)
	}
	book.ApplyClosed(1)
	book.ApplyClosed(2)
	book.ApplyClosed(3)
	first := book.ApplyForming(100)
	second := book.ApplyForming(200)
	if math.Abs(point(first, "s")-(2+3+100)/3.0) > 1e-9 {
		t.Fatalf("first forming %v", first)
	}
	if math.Abs(point(second, "s")-(2+3+200)/3.0) > 1e-9 {
		t.Fatalf("second forming accumulated: %v", second)
	}
	book.Commit()
	closed, ok := book.Value("s")
	if !ok || math.Abs(closed-(2+3+200)/3.0) > 1e-9 {
		t.Fatalf("commit = %v", closed)
	}
}

func TestMABook_DisableSkipsWorkAndReenableReplays(t *testing.T) {
	t.Parallel()
	var book MABook
	if err := book.Put(MALine{ID: "s", Type: MATypeSMA, Length: 2, Enabled: true}); err != nil {
		t.Fatal(err)
	}
	if err := book.Put(MALine{ID: "e", Type: MATypeEMA, Length: 1, Enabled: true}); err != nil {
		t.Fatal(err)
	}
	book.ApplyClosed(4)
	book.ApplyClosed(8)
	if err := book.SetEnabled("s", false, nil, false); err != nil {
		t.Fatal(err)
	}
	bar := book.ApplyForming(20)
	if _, ok := findPoint(bar, "s"); ok {
		t.Fatal("disabled line produced a point")
	}
	if point(bar, "e") != 20 {
		t.Fatalf("ema forming = %v", bar)
	}
	if err := book.SetEnabled("s", true, []float64{4, 8, 20}, true); err != nil {
		t.Fatal(err)
	}
	got, ok := book.Value("s")
	if !ok || math.Abs(got-(8+20)/2.0) > 1e-12 {
		t.Fatalf("reenabled = %v ok=%v", got, ok)
	}
	if v, _ := book.Value("e"); v != 20 {
		t.Fatalf("ema moved on sma reenable: %v", v)
	}
}

func TestMABook_ChartsDoNotShareState(t *testing.T) {
	t.Parallel()
	var a, b MABook
	if err := a.Put(MALine{ID: "ma-1", Type: MATypeEMA, Length: 1, Enabled: true}); err != nil {
		t.Fatal(err)
	}
	if err := b.Put(MALine{ID: "ma-1", Type: MATypeSMA, Length: 2, Enabled: true}); err != nil {
		t.Fatal(err)
	}
	a.ApplyClosed(10)
	b.ApplyClosed(1)
	b.ApplyClosed(3)
	av, _ := a.Value("ma-1")
	bv, ok := b.Value("ma-1")
	if av != 10 || !ok || math.Abs(bv-2) > 1e-12 {
		t.Fatalf("a=%v b=%v ok=%v", av, bv, ok)
	}
	if err := a.SetLength("ma-1", 1, []float64{10, 12}, false); err != nil {
		t.Fatal(err)
	}
	if v, _ := b.Value("ma-1"); math.Abs(v-2) > 1e-12 {
		t.Fatalf("chart b changed: %v", v)
	}
}

func point(bar MABar, id string) float64 {
	v, ok := findPoint(bar, id)
	if !ok {
		return math.NaN()
	}
	return v
}

func findPoint(bar MABar, id string) (float64, bool) {
	for _, p := range bar.Points {
		if p.ID == id {
			return p.Value, true
		}
	}
	return 0, false
}
