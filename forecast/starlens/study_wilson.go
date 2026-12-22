package starlens

import "math"

const wilsonZ95 = 1.959963984540054

func wilson95(success, n int) (p, lo, hi float64, ok bool) {
	if n <= 0 {
		return 0, 0, 0, false
	}
	nn := float64(n)
	p = float64(success) / nn
	z := wilsonZ95
	z2 := z * z
	den := 1 + z2/nn
	center := (p + z2/(2*nn)) / den
	margin := z * math.Sqrt(p*(1-p)/nn+z2/(4*nn*nn)) / den
	lo = center - margin
	hi = center + margin
	if lo < 0 {
		lo = 0
	}
	if hi > 1 {
		hi = 1
	}
	if lo > p {
		lo = p
	}
	if hi < p {
		hi = p
	}
	return p, lo, hi, true
}
