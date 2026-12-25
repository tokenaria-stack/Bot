package starlens

// StepsPreviewSample is one Long recovery path classified by the same Break V2 rules.
type StepsPreviewSample struct {
	ID            string    `json:"id"`
	RSX           []float64 `json:"rsx"`
	Pass          bool      `json:"pass"`
	BreakStrength float64   `json:"breakStrength"`
	BreakCount    int       `json:"breakCount"`
	DurationBars  int       `json:"durationBars"`
	BreakFrom     int       `json:"breakFrom"`
	BreakTo       int       `json:"breakTo"`
	ExitAccel     *bool     `json:"exitAccel,omitempty"`
}

const previewStart, previewExit = 20.0, 31.0

// minQualifyingRSX is a synthetic Long path whose duration and bend match the
// current sliders. It is a teaching curve, not market data.
func minQualifyingRSX(bars int, wantB float64, exitAccel bool) []float64 {
	if bars < 1 {
		bars = 1
	}
	if bars > 20 {
		bars = 20
	}
	n := bars
	v := make([]float64, n)
	if n < 3 || wantB <= 0 {
		step := (previewExit - previewStart) / float64(n)
		for i := range v {
			v[i] = step
		}
		if exitAccel && n >= 2 && v[n-1] < v[n-2] {
			v[n-1] = v[n-2]
		}
		return speedsToRSX(v)
	}
	vBefore := 2.4
	vmin := vBefore * (1 - wantB)
	peak := 0
	if n >= 5 {
		peak = 1
	}
	for i := 0; i < peak; i++ {
		v[i] = vBefore * float64(i+1) / float64(peak+1)
	}
	v[peak] = vBefore
	after := n - peak - 1
	down := after / 2
	if down < 1 {
		down = 1
	}
	if peak+down >= n-1 {
		down = n - peak - 2
		if down < 1 {
			down = 1
		}
	}
	for k := 1; k <= down; k++ {
		t := float64(k) / float64(down)
		v[peak+k] = vBefore + t*(vmin-vBefore)
	}
	trough := peak + down
	up := n - trough - 1
	if up < 1 {
		up = 1
		trough = n - 2
		v[trough] = vmin
	}
	vResume := vBefore
	if vResume <= vmin {
		vResume = vmin + 0.4
	}
	for k := 1; k <= up; k++ {
		t := float64(k) / float64(up)
		v[trough+k] = vmin + t*(vResume-vmin)
	}
	if exitAccel && n >= 2 && v[n-1] < v[n-2] {
		v[n-1] = v[n-2]
	}
	sum := 0.0
	for _, x := range v {
		sum += x
	}
	need := previewExit - previewStart
	if sum != 0 {
		extra := need - sum
		start := trough + 1
		if start >= n {
			start = n - 1
		}
		share := extra / float64(n-start)
		for i := start; i < n; i++ {
			v[i] += share
		}
	}
	if exitAccel && n >= 2 && v[n-1] < v[n-2] {
		v[n-1] = v[n-2]
	}
	return speedsToRSX(v)
}

func speedsToRSX(v []float64) []float64 {
	rsx := make([]float64, len(v)+1)
	rsx[0] = previewStart
	for i, d := range v {
		rsx[i+1] = rsx[i] + d
	}
	if rsx[len(rsx)-1] <= 30 {
		rsx[len(rsx)-1] = 31
	}
	return rsx
}

func classifyOne(rsx []float64, work Clause) StepsPreviewSample {
	ep := completeEpisode(rsx, "bull", 0, 0, len(rsx)-1, work)
	pass := true
	if work.MinBarsToExit > 0 && ep.duration < work.MinBarsToExit {
		pass = false
	}
	if work.BreakStrength != nil && ep.breakMax < *work.BreakStrength {
		pass = false
	}
	if work.RequireExitAccel && (!ep.exitAccelSet || !ep.exitAccelOK) {
		pass = false
	}
	s := StepsPreviewSample{
		ID:            "min",
		RSX:           rsx,
		Pass:          pass,
		BreakStrength: ep.breakMax,
		BreakCount:    ep.breakCount,
		DurationBars:  ep.duration,
		BreakFrom:     ep.breakFrom,
		BreakTo:       ep.breakTo,
	}
	if work.RequireExitAccel && ep.exitAccelSet {
		ok := ep.exitAccelOK
		s.ExitAccel = &ok
	}
	return s
}

// ClassifyStepsPreview builds the minimum Long teaching path for the current
// sliders and scores it with the live Break V2 detector. Browser paints only.
func ClassifyStepsPreview(c Clause) []StepsPreviewSample {
	work := c
	work.Kind = KindRSXExtremeSteps
	if work.MinStepDelta == nil {
		work.MinStepDelta = f64ptr(1)
		work.PauseSlope = f64ptr(0.15)
		work.MinRetraceDelta = f64ptr(1)
	}
	bars := work.MinBarsToExit
	if bars < 1 {
		bars = 7
	}
	wantB := 0.0
	if work.BreakStrength != nil {
		wantB = *work.BreakStrength
	}
	rsx := minQualifyingRSX(bars, wantB, work.RequireExitAccel)
	s := classifyOne(rsx, work)
	if work.BreakStrength != nil && wantB > 0 && bars >= 3 && !s.Pass {
		for k := 0; k < 8 && !s.Pass; k++ {
			wantB += 0.05
			rsx = minQualifyingRSX(bars, wantB, work.RequireExitAccel)
			s = classifyOne(rsx, work)
		}
	}
	return []StepsPreviewSample{s}
}

func f64ptr(v float64) *float64 { return &v }
