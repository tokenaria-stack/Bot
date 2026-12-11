package indicators

import "fmt"

// BandCalc is one Bollinger calculation: an SMA or EMA basis, plus the
// population standard deviation of the same source. It is not indicators.BollingerBands.
//
// Nothing is valid until length source samples have been applied. An EMA that
// already has an internal value does not make the bands ready sooner.
// Offset is not applied here.
type BandCalc struct {
	length int
	mult   float64
	basis  string
	sma    *SMA
	ema    *EMA
	sd     *RollingStDev
	seen   int

	snapSeen int
}

// NewBandCalc rejects a length below 1, a multiplier outside 0.001–50, and a
// basis other than sma or ema. Those bounds match the Pine inputs. SMA and EMA
// constructors that clamp a bad period are internal helpers, not this contract.
func NewBandCalc(basis string, length int, mult float64) (*BandCalc, error) {
	if basis != "sma" && basis != "ema" {
		return nil, fmt.Errorf("bad band basis")
	}
	if length < 1 {
		return nil, fmt.Errorf("bad band length")
	}
	if mult < 0.001 || mult > 50 {
		return nil, fmt.Errorf("bad band multiplier")
	}
	c := &BandCalc{
		length: length,
		mult:   mult,
		basis:  basis,
		sd:     NewRollingStDev(length),
	}
	if basis == "ema" {
		c.ema = NewEMA(length)
	} else {
		c.sma = NewSMA(length)
	}
	return c, nil
}

// Update feeds one source sample. Ready is false until length samples exist.
// The returned numbers are not a band when ready is false.
func (b *BandCalc) Update(sample float64) (basis, upper, lower float64, ready bool) {
	if b == nil {
		return 0, 0, 0, false
	}
	b.seen++
	var mid float64
	if b.basis == "ema" {
		mid = b.ema.Update(sample)
	} else {
		mid = b.sma.Update(sample)
	}
	dev := b.sd.Update(sample)
	if b.seen < b.length {
		return 0, 0, 0, false
	}
	distance := dev * b.mult
	return mid, mid + distance, mid - distance, true
}

// SaveState stores the last closed sample. Update does not know bar identity.
func (b *BandCalc) SaveState() {
	if b == nil {
		return
	}
	if b.sma != nil {
		b.sma.SaveState()
	}
	if b.ema != nil {
		b.ema.SaveState()
	}
	b.sd.SaveState()
	b.snapSeen = b.seen
}

// RestoreState rolls back to the last SaveState.
func (b *BandCalc) RestoreState() {
	if b == nil {
		return
	}
	if b.sma != nil {
		b.sma.RestoreState()
	}
	if b.ema != nil {
		b.ema.RestoreState()
	}
	b.sd.RestoreState()
	b.seen = b.snapSeen
}

// BandSource selects one price. An empty name is the close.
func BandSource(name string, open, high, low, close float64) (float64, error) {
	switch name {
	case "", "close":
		return close, nil
	case "open":
		return open, nil
	case "high":
		return high, nil
	case "low":
		return low, nil
	default:
		return 0, fmt.Errorf("bad band source")
	}
}

// BandValue is one finished sample. Ready is false before the full window.
type BandValue struct {
	Basis float64
	Upper float64
	Lower float64
	Ready bool
}

// ReplayBand runs one calculator across samples. Closed samples are saved.
// A forming last sample restores that save and is applied once.
func ReplayBand(basis string, length int, mult float64, samples []float64, lastForming bool) ([]BandValue, error) {
	calc, err := NewBandCalc(basis, length, mult)
	if err != nil {
		return nil, err
	}
	if len(samples) == 0 {
		return nil, nil
	}
	closed := samples
	if lastForming {
		if len(samples) == 1 {
			b, u, l, ready := calc.Update(samples[0])
			return []BandValue{{Basis: b, Upper: u, Lower: l, Ready: ready}}, nil
		}
		closed = samples[:len(samples)-1]
	}
	out := make([]BandValue, 0, len(samples))
	for _, sample := range closed {
		b, u, l, ready := calc.Update(sample)
		calc.SaveState()
		out = append(out, BandValue{Basis: b, Upper: u, Lower: l, Ready: ready})
	}
	if lastForming {
		calc.RestoreState()
		b, u, l, ready := calc.Update(samples[len(samples)-1])
		out = append(out, BandValue{Basis: b, Upper: u, Lower: l, Ready: ready})
	}
	return out, nil
}

// BandPlotIndex shifts a finished point onto another bar. The band values do
// not change. An offset outside ±500, or a landing outside the loaded window,
// is not drawable.
func BandPlotIndex(i, offset, n int) (int, bool) {
	if offset > 500 || offset < -500 || n <= 0 {
		return 0, false
	}
	j := i + offset
	if j < 0 || j >= n {
		return 0, false
	}
	return j, true
}
