package market

import (
	"fmt"

	"trading_bot/indicators"
)

// MAMaxLines is the collection cap. The menu adds lines; it does not show empty rows.
const MAMaxLines = 12

// MAType is the average a line computes.
type MAType string

const (
	MATypeSMA MAType = "sma"
	MATypeEMA MAType = "ema"
)

// MALine is one configured average. Identity is ID, not the slice index.
// Source stays close and Offset stays 0 until a later stage reads them.
type MALine struct {
	ID      string
	Type    MAType
	Length  int
	Source  string
	Offset  int
	Color   string
	Width   int
	Style   string
	Enabled bool
}

// MAPoint is one ready value for a line. Unready samples are omitted.
type MAPoint struct {
	ID    string
	Value float64
}

// MABar is the ready points for one source sample, in collection order.
type MABar struct {
	Points []MAPoint
}

type maCalc interface {
	Update(float64) float64
	Value() float64
	Ready() bool
	SaveState()
	RestoreState()
}

// MABook is one chart's moving-average collection. Another chart uses another book.
type MABook struct {
	lines []MALine
	calc  map[string]maCalc
	next  int
}

// Lines returns a copy of the collection in display order.
func (b *MABook) Lines() []MALine {
	if b == nil {
		return nil
	}
	out := make([]MALine, len(b.lines))
	copy(out, b.lines)
	return out
}

// Add appends one SMA or EMA line and returns it. The new line is enabled.
func (b *MABook) Add(kind MAType) (MALine, error) {
	if b == nil {
		return MALine{}, fmt.Errorf("nil book")
	}
	if kind != MATypeSMA && kind != MATypeEMA {
		return MALine{}, fmt.Errorf("bad ma type")
	}
	if len(b.lines) >= MAMaxLines {
		return MALine{}, fmt.Errorf("ma line limit %d", MAMaxLines)
	}
	if b.calc == nil {
		b.calc = map[string]maCalc{}
	}
	b.next++
	id := fmt.Sprintf("ma-%d", b.next)
	for b.has(id) {
		b.next++
		id = fmt.Sprintf("ma-%d", b.next)
	}
	line := normalizeLine(MALine{
		ID:      id,
		Type:    kind,
		Length:  9,
		Enabled: true,
	})
	b.lines = append(b.lines, line)
	b.calc[id] = newMACalc(line)
	return line, nil
}

// Put inserts a caller-chosen line. Used when a chart already has stable ids.
func (b *MABook) Put(line MALine) error {
	if b == nil {
		return fmt.Errorf("nil book")
	}
	if line.ID == "" {
		return fmt.Errorf("ma id required")
	}
	if b.has(line.ID) {
		return fmt.Errorf("duplicate ma id")
	}
	if len(b.lines) >= MAMaxLines {
		return fmt.Errorf("ma line limit %d", MAMaxLines)
	}
	if line.Type != MATypeSMA && line.Type != MATypeEMA {
		return fmt.Errorf("bad ma type")
	}
	if line.Length < 1 {
		return fmt.Errorf("bad ma length")
	}
	if b.calc == nil {
		b.calc = map[string]maCalc{}
	}
	line = normalizeLine(line)
	b.lines = append(b.lines, line)
	if line.Enabled {
		b.calc[line.ID] = newMACalc(line)
	}
	return nil
}

// Remove deletes one line. Other lines keep their engines.
func (b *MABook) Remove(id string) bool {
	if b == nil {
		return false
	}
	for i, line := range b.lines {
		if line.ID != id {
			continue
		}
		b.lines = append(b.lines[:i], b.lines[i+1:]...)
		delete(b.calc, id)
		return true
	}
	return false
}

// SetLength rebuilds only that line. Pass the source history the chart already has.
// lastForming is true when the final sample is the open bar.
func (b *MABook) SetLength(id string, length int, history []float64, lastForming bool) error {
	return b.rebuild(id, func(line *MALine) error {
		if length < 1 {
			return fmt.Errorf("bad ma length")
		}
		line.Length = length
		return nil
	}, history, lastForming)
}

// SetType rebuilds only that line.
func (b *MABook) SetType(id string, kind MAType, history []float64, lastForming bool) error {
	return b.rebuild(id, func(line *MALine) error {
		if kind != MATypeSMA && kind != MATypeEMA {
			return fmt.Errorf("bad ma type")
		}
		line.Type = kind
		return nil
	}, history, lastForming)
}

// SetEnabled turns calculation on or off. Re-enabling replays history into a new engine.
func (b *MABook) SetEnabled(id string, on bool, history []float64, lastForming bool) error {
	line, ok := b.line(id)
	if !ok {
		return fmt.Errorf("unknown ma id")
	}
	if line.Enabled == on {
		return nil
	}
	line.Enabled = on
	b.store(line)
	if !on {
		delete(b.calc, id)
		return nil
	}
	return b.replayOne(id, history, lastForming)
}

// ApplyClosed updates every enabled line once and commits that state.
func (b *MABook) ApplyClosed(sample float64) {
	if b == nil {
		return
	}
	for _, line := range b.lines {
		if !line.Enabled {
			continue
		}
		calc := b.calc[line.ID]
		if calc == nil {
			continue
		}
		calc.Update(sample)
		calc.SaveState()
	}
}

// ApplyForming restores each enabled line, then applies the open-bar sample once.
func (b *MABook) ApplyForming(sample float64) MABar {
	bar := MABar{}
	if b == nil {
		return bar
	}
	for _, line := range b.lines {
		if !line.Enabled {
			continue
		}
		calc := b.calc[line.ID]
		if calc == nil {
			continue
		}
		calc.RestoreState()
		calc.Update(sample)
		if calc.Ready() {
			bar.Points = append(bar.Points, MAPoint{ID: line.ID, Value: calc.Value()})
		}
	}
	return bar
}

// Commit saves every enabled line. Call it when the forming bar closes.
func (b *MABook) Commit() {
	if b == nil {
		return
	}
	for _, line := range b.lines {
		if !line.Enabled {
			continue
		}
		if calc := b.calc[line.ID]; calc != nil {
			calc.SaveState()
		}
	}
}

// Value returns the current value when the line is ready.
func (b *MABook) Value(id string) (float64, bool) {
	calc := b.calc[id]
	if calc == nil || !calc.Ready() {
		return 0, false
	}
	return calc.Value(), true
}

// MAPrice is one candle the chart already loaded.
type MAPrice struct {
	Open  float64
	High  float64
	Low   float64
	Close float64
}

// MASourceValue reads one price. An empty source is the close.
func MASourceValue(source string, bar MAPrice) (float64, error) {
	switch source {
	case "", "close":
		return bar.Close, nil
	case "open":
		return bar.Open, nil
	case "high":
		return bar.High, nil
	case "low":
		return bar.Low, nil
	default:
		return 0, fmt.Errorf("bad ma source")
	}
}

// MAPlotIndex shifts a computed value onto another bar. The value itself is
// unchanged. An index outside the loaded window is not plotted.
func MAPlotIndex(i, offset, n int) (int, bool) {
	if offset > 500 {
		offset = 500
	}
	if offset < -500 {
		offset = -500
	}
	j := i + offset
	if j < 0 || j >= n {
		return 0, false
	}
	return j, true
}

// ReplayMAPrices runs each line on its own source. Lines do not share a sample.
func ReplayMAPrices(lines []MALine, bars []MAPrice, lastForming bool) ([]MABar, error) {
	out := make([]MABar, len(bars))
	for _, line := range lines {
		samples := make([]float64, len(bars))
		for i, bar := range bars {
			v, err := MASourceValue(line.Source, bar)
			if err != nil {
				return nil, err
			}
			samples[i] = v
		}
		part, err := ReplayMA([]MALine{line}, samples, lastForming)
		if err != nil {
			return nil, err
		}
		for i, bar := range part {
			out[i].Points = append(out[i].Points, bar.Points...)
		}
	}
	return out, nil
}

// Replay runs history through a fresh book built from lines.
// When lastForming is set, the last sample is applied once on top of the closed snapshot.
func ReplayMA(lines []MALine, samples []float64, lastForming bool) ([]MABar, error) {
	book := &MABook{}
	for _, line := range lines {
		if err := book.Put(line); err != nil {
			return nil, err
		}
	}
	if len(samples) == 0 {
		return nil, nil
	}
	closed := samples
	if lastForming {
		if len(samples) == 1 {
			return []MABar{book.ApplyForming(samples[0])}, nil
		}
		closed = samples[:len(samples)-1]
	}
	out := make([]MABar, 0, len(samples))
	for _, sample := range closed {
		book.ApplyClosed(sample)
		out = append(out, book.snapshot())
	}
	if lastForming {
		out = append(out, book.ApplyForming(samples[len(samples)-1]))
	}
	return out, nil
}

func (b *MABook) rebuild(id string, edit func(*MALine) error, history []float64, lastForming bool) error {
	line, ok := b.line(id)
	if !ok {
		return fmt.Errorf("unknown ma id")
	}
	if err := edit(&line); err != nil {
		return err
	}
	b.store(line)
	delete(b.calc, id)
	if !line.Enabled {
		return nil
	}
	return b.replayOne(id, history, lastForming)
}

func (b *MABook) replayOne(id string, history []float64, lastForming bool) error {
	line, ok := b.line(id)
	if !ok {
		return fmt.Errorf("unknown ma id")
	}
	calc := newMACalc(line)
	b.calc[id] = calc
	if len(history) == 0 {
		return nil
	}
	closed := history
	if lastForming && len(history) > 0 {
		closed = history[:len(history)-1]
	}
	for _, sample := range closed {
		calc.Update(sample)
		calc.SaveState()
	}
	if lastForming && len(history) > 0 {
		calc.RestoreState()
		calc.Update(history[len(history)-1])
	}
	return nil
}

func (b *MABook) snapshot() MABar {
	bar := MABar{}
	for _, line := range b.lines {
		if !line.Enabled {
			continue
		}
		calc := b.calc[line.ID]
		if calc == nil || !calc.Ready() {
			continue
		}
		bar.Points = append(bar.Points, MAPoint{ID: line.ID, Value: calc.Value()})
	}
	return bar
}

func (b *MABook) has(id string) bool {
	_, ok := b.line(id)
	return ok
}

func (b *MABook) line(id string) (MALine, bool) {
	for _, line := range b.lines {
		if line.ID == id {
			return line, true
		}
	}
	return MALine{}, false
}

func (b *MABook) store(line MALine) {
	for i := range b.lines {
		if b.lines[i].ID == line.ID {
			b.lines[i] = line
			return
		}
	}
}

func normalizeLine(line MALine) MALine {
	if line.Source == "" {
		line.Source = "close"
	}
	if line.Width <= 0 {
		line.Width = 2
	}
	if line.Style == "" {
		line.Style = "solid"
	}
	if line.Color == "" {
		line.Color = "#2962FF"
	}
	if line.Length < 1 {
		line.Length = 1
	}
	return line
}

func newMACalc(line MALine) maCalc {
	if line.Type == MATypeEMA {
		return indicators.NewEMA(line.Length)
	}
	return indicators.NewSMA(line.Length)
}
