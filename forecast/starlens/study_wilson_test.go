package starlens

import "testing"

func TestWilson95ZeroN(t *testing.T) {
	_, _, _, ok := wilson95(0, 0)
	if ok {
		t.Fatal("n=0 must not be ok")
	}
}

func TestWilson95Bounds(t *testing.T) {
	p, lo, hi, ok := wilson95(0, 10)
	if !ok || p != 0 || lo < 0 || hi > 1 || !(lo <= p && p <= hi) {
		t.Fatalf("p=0 %+v %v %v %v", p, lo, hi, ok)
	}
	p, lo, hi, ok = wilson95(10, 10)
	if !ok || p != 1 || lo < 0 || hi > 1 || !(lo <= p && p <= hi) {
		t.Fatalf("p=1 %+v %v %v %v", p, lo, hi, ok)
	}
}
