package starlens

import (
	"fmt"
	"math"

	"trading_bot/data"
	"trading_bot/market"
)

const (
	rsxExtremeFastVersion    = "rsx-extreme-fast-v1"
	rsxExtremeMedVersion     = "rsx-extreme-med-v1"
	rsxExtremeStepsVersion   = "rsx-extreme-steps-v1"
	rsxExtremeStepsVersionV2 = "rsx-extreme-steps-v2"

	rsxZoneLow  = 30.0
	rsxZoneHigh = 70.0
)

func (c Clause) isExtreme() bool {
	return c.Kind == KindRSXExtremeFast || c.Kind == KindRSXExtremeMed || c.Kind == KindRSXExtremeSteps
}

func (c Clause) usesDwellMax() bool {
	return c.Kind == KindRSXExtremeFast || c.Kind == KindRSXExtremeMed
}

func validEventInterval(interval string) bool {
	switch interval {
	case "15m", "1h", "4h", "1d":
		return true
	default:
		return false
	}
}

// polarityFromSide maps Star color onto RSX event polarity.
// Accepted override of frozen spec §10.6 for Fast/Med/Steps.
func polarityFromSide(side string) (string, bool) {
	switch side {
	case "up":
		return "bull", true
	case "down":
		return "bear", true
	default:
		return "", false
	}
}

func (c Clause) validateExtreme() error {
	if !validEventInterval(c.Interval) {
		return fmt.Errorf("starlens: interval %q", c.Interval)
	}
	if c.N < 1 {
		return fmt.Errorf("starlens: n %d", c.N)
	}
	if c.SearchBars < c.N+2 {
		return fmt.Errorf("starlens: searchBars %d", c.SearchBars)
	}
	switch c.Kind {
	case KindRSXExtremeFast:
		if c.Dwell != 1 && c.Dwell != 2 && c.Dwell != 3 {
			return fmt.Errorf("starlens: dwell %d", c.Dwell)
		}
		if c.SearchBars < c.N+c.Dwell+2 {
			return fmt.Errorf("starlens: searchBars %d", c.SearchBars)
		}
	case KindRSXExtremeMed:
		if c.Dwell < 1 {
			return fmt.Errorf("starlens: dwell %d", c.Dwell)
		}
		if c.SearchBars < c.N+c.Dwell+2 {
			return fmt.Errorf("starlens: searchBars %d", c.SearchBars)
		}
	case KindRSXExtremeSteps:
		if c.MinStepDelta == nil || c.PauseSlope == nil || c.MinRetraceDelta == nil {
			return fmt.Errorf("starlens: steps settings")
		}
		if *c.MinStepDelta <= 0 || *c.MinRetraceDelta <= 0 {
			return fmt.Errorf("starlens: steps delta")
		}
		if *c.PauseSlope < 0 || *c.PauseSlope >= *c.MinStepDelta {
			return fmt.Errorf("starlens: pauseSlope")
		}
		if c.BreakStrength != nil && *c.BreakStrength < 0 {
			return fmt.Errorf("starlens: breakStrength")
		}
		if c.MinBarsToExit < 0 {
			return fmt.Errorf("starlens: minBarsToExit")
		}
	}
	return nil
}

func consumerCloseMs(row Row) (int64, error) {
	return data.BarCloseTimeMs(row.DecisionAt, "15m")
}

type extremeEpisode struct {
	entry, ext, exit int
	dwell            int
	duration         int
	net              float64
	pathLen          float64
	efficiency       float64
	efficiencyOK     bool
	stepCount        int
	pauseCount       int
	retraceCount     int
	slowdown         int
	reaccel          int
	breakMax         float64
	breakCount       int
	breakFrom        int
	breakTo          int
	exitAccelOK      bool
	exitAccelSet     bool
}

// ExtremeEvent is the Go-selected Fast/Steps record for Explain.
type ExtremeEvent struct {
	Version        string          `json:"version"`
	Interval       string          `json:"interval"`
	Direction      string          `json:"direction"`
	N              int             `json:"n"`
	Dwell          int             `json:"dwell,omitempty"`
	EpisodeID      string          `json:"episodeId,omitempty"`
	ZoneEntryAt    int64           `json:"zoneEntryAt,omitempty"`
	ExtremeAt      int64           `json:"extremeAt,omitempty"`
	ExitAt         int64           `json:"exitAt,omitempty"`
	DwellBars      int             `json:"dwellBars,omitempty"`
	DurationBars   int             `json:"durationBars,omitempty"`
	NetProgress    float64         `json:"netProgress,omitempty"`
	PathLength     float64         `json:"pathLength,omitempty"`
	Efficiency     *float64        `json:"efficiency,omitempty"`
	StepCount      int             `json:"stepCount,omitempty"`
	PauseCount     int             `json:"pauseCount,omitempty"`
	RetraceCount   int             `json:"retraceCount,omitempty"`
	SlowdownBars   int             `json:"slowdownBars,omitempty"`
	ReaccelBars    int             `json:"reaccelBars,omitempty"`
	PostExitSlope  *float64        `json:"postExitSlope,omitempty"`
	BreakStrength  float64         `json:"breakStrength,omitempty"`
	BreakCount     int             `json:"breakCount,omitempty"`
	BreakFromAt    int64           `json:"breakFromAt,omitempty"`
	BreakToAt      int64           `json:"breakToAt,omitempty"`
	ExitAccel      *bool           `json:"exitAccel,omitempty"`
	BreakThreshold *float64        `json:"breakThreshold,omitempty"`
	MinBarsToExit  int             `json:"minBarsToExit,omitempty"`
	ValidFromAt    int64           `json:"validFromAt,omitempty"`
	ValidToAt      int64           `json:"validToAt,omitempty"`
	AnchorAt       int64           `json:"anchorAt,omitempty"`
	ConfirmedAt    int64           `json:"confirmedAt,omitempty"`
	Pattern        string          `json:"pattern,omitempty"`
	PriceP1        float64         `json:"priceP1,omitempty"`
	PriceP2        float64         `json:"priceP2,omitempty"`
	OscP1          float64         `json:"oscP1,omitempty"`
	OscP2          float64         `json:"oscP2,omitempty"`
	Age            int             `json:"age"`
	Settings       ExtremeSettings `json:"settings"`
}

// ExtremeSettings echoes clause knobs on the Explain record.
type ExtremeSettings struct {
	Dwell            int      `json:"dwell,omitempty"`
	N                int      `json:"n"`
	SearchBars       int      `json:"searchBars"`
	MinStepDelta     *float64 `json:"minStepDelta,omitempty"`
	PauseSlope       *float64 `json:"pauseSlope,omitempty"`
	MinRetraceDelta  *float64 `json:"minRetraceDelta,omitempty"`
	PostExitBars     int      `json:"postExitBars,omitempty"`
	BreakStrength    *float64 `json:"breakStrength,omitempty"`
	MinBarsToExit    int      `json:"minBarsToExit,omitempty"`
	RequireExitAccel bool     `json:"requireExitAccel,omitempty"`
}

func (c Clause) extremeSettings() ExtremeSettings {
	s := ExtremeSettings{N: c.N, SearchBars: c.SearchBars, PostExitBars: c.PostExitBars}
	if c.usesDwellMax() {
		s.Dwell = c.Dwell
	}
	if c.Kind == KindRSXExtremeSteps {
		s.MinStepDelta = c.MinStepDelta
		s.PauseSlope = c.PauseSlope
		s.MinRetraceDelta = c.MinRetraceDelta
		s.BreakStrength = c.BreakStrength
		s.MinBarsToExit = c.MinBarsToExit
		s.RequireExitAccel = c.RequireExitAccel
	}
	return s
}

func rsxOK(v float64) bool {
	return !math.IsNaN(v) && !math.IsInf(v, 0)
}

func rsxInside(v float64, dir string) bool {
	if dir == "bull" {
		return v <= rsxZoneLow
	}
	return v >= rsxZoneHigh
}

func rsxBetterExtreme(cur, cand float64, dir string) bool {
	if dir == "bull" {
		return cand < cur
	}
	return cand > cur
}

func pathSign(dir string) float64 {
	if dir == "bull" {
		return 1
	}
	return -1
}

func (c Clause) extremeVerdict(row Row, src ClosedRSXSource) (string, *ExtremeEvent, error) {
	if src == nil {
		return "", nil, fmt.Errorf("starlens: closed rsx source is required")
	}
	series, err := src.Series(c.Interval)
	if err != nil {
		return "", nil, err
	}
	if len(series.Opens) == 0 || len(series.Opens) != len(series.Closes) || len(series.Opens) != len(series.RSX) {
		return "", nil, fmt.Errorf("starlens: closed rsx series %s", c.Interval)
	}
	dir, ok := polarityFromSide(row.Side)
	if !ok {
		return VerdictUnavailable, nil, nil
	}
	work := c
	work.Direction = dir
	closeMs, err := consumerCloseMs(row)
	if err != nil {
		return "", nil, err
	}
	t := market.LatestCloseIndex(series.Closes, closeMs)
	if t < 0 {
		return VerdictUnavailable, nil, nil
	}
	left := t - c.SearchBars + 1
	if left < 0 {
		return VerdictUnavailable, nil, nil
	}
	if err := searchWindowReady(series, c.Interval, left, t); err != nil {
		if err == errSearchUnavailable {
			return VerdictUnavailable, nil, nil
		}
		return "", nil, err
	}
	if leftEdgeInside(series.RSX, dir, left) {
		return VerdictUnavailable, nil, nil
	}
	eps := scanEpisodes(series.RSX, dir, left, t, work)
	chosen, dup := pickCovering(eps, t, work)
	if dup {
		return "", nil, fmt.Errorf("starlens: duplicate exit")
	}
	if chosen == nil {
		return VerdictFail, nil, nil
	}
	return VerdictPass, work.packEvent(series, *chosen, t), nil
}

var errSearchUnavailable = fmt.Errorf("starlens: search unavailable")

func searchWindowReady(series ClosedRSXSeries, interval string, left, t int) error {
	for i := left; i <= t; i++ {
		if !rsxOK(series.RSX[i]) {
			return errSearchUnavailable
		}
		if i == left {
			continue
		}
		want, err := data.NextBarOpen(series.Opens[i-1], interval)
		if err != nil {
			return err
		}
		if series.Opens[i] != want {
			return errSearchUnavailable
		}
	}
	return nil
}

func leftEdgeInside(rsx []float64, dir string, left int) bool {
	if !rsxInside(rsx[left], dir) {
		return false
	}
	if left == 0 {
		return true
	}
	if !rsxOK(rsx[left-1]) {
		return true
	}
	return rsxInside(rsx[left-1], dir)
}

func scanEpisodes(rsx []float64, dir string, left, right int, c Clause) []extremeEpisode {
	var out []extremeEpisode
	inside := false
	entry, ext := -1, -1
	extVal := 0.0
	for i := left; i <= right; i++ {
		now := rsxInside(rsx[i], dir)
		if !inside {
			if now {
				inside = true
				entry = i
				ext = i
				extVal = rsx[i]
			}
			continue
		}
		if now {
			if rsxBetterExtreme(extVal, rsx[i], dir) {
				ext = i
				extVal = rsx[i]
			}
			continue
		}
		out = append(out, completeEpisode(rsx, dir, entry, ext, i, c))
		inside = false
		entry, ext = -1, -1
	}
	return out
}

func completeEpisode(rsx []float64, dir string, entry, ext, exit int, c Clause) extremeEpisode {
	ep := extremeEpisode{
		entry: entry, ext: ext, exit: exit,
		dwell:    exit - entry,
		duration: exit - ext,
	}
	if c.Kind == KindRSXExtremeSteps && c.MinStepDelta != nil && c.PauseSlope != nil && c.MinRetraceDelta != nil {
		measureSteps(&ep, rsx, dir, *c.MinStepDelta, *c.PauseSlope, *c.MinRetraceDelta)
	}
	if c.Kind == KindRSXExtremeSteps {
		measureBreakV2(&ep, rsx, dir)
	}
	return ep
}

func (c Clause) usesStepsV2() bool {
	return c.Kind == KindRSXExtremeSteps && (c.BreakStrength != nil || c.MinBarsToExit > 0 || c.RequireExitAccel)
}

// measureBreakV2 fills breakMax / breakCount from signed speed toward the exit.
func measureBreakV2(ep *extremeEpisode, rsx []float64, dir string) {
	s := pathSign(dir)
	if ep.exit <= ep.ext {
		return
	}
	n := ep.exit - ep.ext
	v := make([]float64, n)
	for i := 0; i < n; i++ {
		k := ep.ext + 1 + i
		v[i] = s * (rsx[k] - rsx[k-1])
	}
	if n >= 2 {
		ep.exitAccelSet = true
		ep.exitAccelOK = v[n-1] >= v[n-2]
	}
	maxB, count, from, to := scanSpeedBreaks(v)
	ep.breakMax = maxB
	ep.breakCount = count
	if count > 0 {
		ep.breakFrom = ep.ext + 1 + from
		ep.breakTo = ep.ext + 1 + to
	}
}

func scanSpeedBreaks(v []float64) (maxB float64, count, from, to int) {
	i := 0
	for i < len(v) {
		for i+1 < len(v) && v[i+1] >= v[i] {
			i++
		}
		peak := i
		if peak+1 >= len(v) || v[peak+1] >= v[peak] {
			i++
			continue
		}
		vmin := v[peak]
		i = peak
		for i+1 < len(v) && v[i+1] <= v[i] {
			i++
			if v[i] < vmin {
				vmin = v[i]
			}
		}
		if i+1 >= len(v) || v[i+1] <= v[i] {
			i++
			continue
		}
		rise := i
		for i+1 < len(v) && v[i+1] >= v[i] {
			i++
		}
		if v[peak] > 0 && vmin < v[peak] {
			b := 1 - vmin/v[peak]
			count++
			if b > maxB {
				maxB = b
				from = peak
				to = rise
			}
		}
	}
	return
}

func measureSteps(ep *extremeEpisode, rsx []float64, dir string, minStep, pause, minRetrace float64) {
	s := pathSign(dir)
	iExt, iExit := ep.ext, ep.exit
	if iExit <= iExt {
		return
	}
	net := s * (rsx[iExit] - rsx[iExt])
	path := 0.0
	for k := iExt + 1; k <= iExit; k++ {
		path += math.Abs(rsx[k] - rsx[k-1])
	}
	ep.net = net
	ep.pathLen = path
	if path > 0 {
		ep.efficiency = net / path
		ep.efficiencyOK = true
	}

	kind := func(d float64) int {
		if d > pause {
			return 1
		}
		if d < -pause {
			return -1
		}
		return 0
	}
	runKind, runSum := 0, 0.0
	sawRecovery := false
	slowRun, reaccRun := 0, 0
	var prevA float64
	hasPrevA := false
	flush := func() {
		if runKind == 1 && runSum >= minStep {
			ep.stepCount++
		}
		if runKind == 0 && sawRecovery {
			ep.pauseCount++
		}
		if runKind == -1 && -runSum >= minRetrace {
			ep.retraceCount++
		}
		if runKind == 1 {
			sawRecovery = true
		}
		runKind, runSum = 0, 0
		hasPrevA = false
		slowRun, reaccRun = 0, 0
	}
	for k := iExt + 1; k <= iExit; k++ {
		d := s * (rsx[k] - rsx[k-1])
		g := kind(d)
		if k > iExt+1 && g != runKind {
			flush()
			runKind = g
			runSum = d
		} else if k == iExt+1 {
			runKind = g
			runSum = d
		} else {
			runSum += d
		}
		if g == 1 {
			a := math.Abs(rsx[k] - rsx[k-1])
			if hasPrevA {
				if a < prevA {
					slowRun++
					reaccRun = 0
					if slowRun+1 > ep.slowdown {
						ep.slowdown = slowRun + 1
					}
				} else if a > prevA {
					reaccRun++
					slowRun = 0
					if reaccRun+1 > ep.reaccel {
						ep.reaccel = reaccRun + 1
					}
				} else {
					slowRun, reaccRun = 0, 0
				}
			}
			prevA = a
			hasPrevA = true
		} else {
			hasPrevA = false
			slowRun, reaccRun = 0, 0
		}
	}
	flush()
}

func pickCovering(eps []extremeEpisode, t int, c Clause) (*extremeEpisode, bool) {
	var hits []int
	for i := range eps {
		age := t - eps[i].exit
		if !eventAgeEligible(age, c.N) {
			continue
		}
		if c.usesDwellMax() && (eps[i].dwell < 1 || eps[i].dwell > c.Dwell) {
			continue
		}
		if c.Kind == KindRSXExtremeSteps {
			if c.MinBarsToExit > 0 && eps[i].duration < c.MinBarsToExit {
				continue
			}
			if c.BreakStrength != nil && eps[i].breakMax < *c.BreakStrength {
				continue
			}
			if c.RequireExitAccel && (!eps[i].exitAccelSet || !eps[i].exitAccelOK) {
				continue
			}
		}
		hits = append(hits, i)
	}
	if len(hits) == 0 {
		return nil, false
	}
	best := hits[0]
	for _, i := range hits[1:] {
		if eps[i].exit == eps[best].exit {
			return nil, true
		}
		if eps[i].exit > eps[best].exit {
			best = i
		}
	}
	chosen := eps[best]
	return &chosen, false
}

func (c Clause) packEvent(series ClosedRSXSeries, ep extremeEpisode, t int) *ExtremeEvent {
	rec := &ExtremeEvent{
		Interval:    c.Interval,
		Direction:   c.Direction,
		N:           c.N,
		EpisodeID:   fmt.Sprintf("%s|%s|%d", c.Interval, c.Direction, series.Opens[ep.entry]),
		ZoneEntryAt: series.Opens[ep.entry],
		ExtremeAt:   series.Opens[ep.ext],
		ExitAt:      series.Opens[ep.exit],
		DwellBars:   ep.dwell,
		Age:         t - ep.exit,
		Settings:    c.extremeSettings(),
	}
	if ep.exit < len(series.Opens) {
		rec.ValidFromAt = series.Opens[ep.exit]
	}
	if ep.exit+c.N < len(series.Opens) {
		rec.ValidToAt = series.Opens[ep.exit+c.N]
	}
	if c.usesDwellMax() {
		if c.Kind == KindRSXExtremeMed {
			rec.Version = rsxExtremeMedVersion
		} else {
			rec.Version = rsxExtremeFastVersion
		}
		rec.Dwell = c.Dwell
		return rec
	}
	rec.Version = rsxExtremeStepsVersion
	if c.usesStepsV2() {
		rec.Version = rsxExtremeStepsVersionV2
	}
	rec.DurationBars = ep.duration
	rec.BreakStrength = ep.breakMax
	rec.BreakCount = ep.breakCount
	if ep.breakCount > 0 && ep.breakFrom >= 0 && ep.breakFrom < len(series.Opens) {
		rec.BreakFromAt = series.Opens[ep.breakFrom]
	}
	if ep.breakCount > 0 && ep.breakTo >= 0 && ep.breakTo < len(series.Opens) {
		rec.BreakToAt = series.Opens[ep.breakTo]
	}
	if c.BreakStrength != nil {
		rec.BreakThreshold = c.BreakStrength
	}
	if c.MinBarsToExit > 0 {
		rec.MinBarsToExit = c.MinBarsToExit
	}
	if c.RequireExitAccel && ep.exitAccelSet {
		ok := ep.exitAccelOK
		rec.ExitAccel = &ok
	}
	rec.NetProgress = ep.net
	rec.PathLength = ep.pathLen
	if ep.efficiencyOK {
		e := ep.efficiency
		rec.Efficiency = &e
	}
	rec.StepCount = ep.stepCount
	rec.PauseCount = ep.pauseCount
	rec.RetraceCount = ep.retraceCount
	rec.SlowdownBars = ep.slowdown
	rec.ReaccelBars = ep.reaccel
	if c.PostExitBars > 0 {
		k := ep.exit + c.PostExitBars
		if k <= t && k < len(series.RSX) && rsxOK(series.RSX[k]) && rsxOK(series.RSX[ep.exit]) {
			s := pathSign(c.Direction) * (series.RSX[k] - series.RSX[ep.exit]) / float64(c.PostExitBars)
			rec.PostExitSlope = &s
		}
	}
	return rec
}
