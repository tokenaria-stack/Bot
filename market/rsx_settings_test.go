package market

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
)

func TestApplyRSXSettings_JSONZeroFloatsSurvive(t *testing.T) {
	ResetRSXSettings()
	SetRSXSettingsPath(filepath.Join(t.TempDir(), "rsx.json"))
	t.Cleanup(func() {
		ResetRSXSettings()
		SetRSXSettingsPath("")
	})

	ApplyRSXSettings(RSXSettings{
		Length: 14, SignalLength: 9, Source: "hlc3", PivotRadius: 6,
		MinPriceDeltaRatio: 0.001, MinOscDelta: 0.1,
		PriceEqualTolerance: 0.0072, OscEqualTolerance: 0.001,
	})
	var req RSXSettings
	raw := []byte(`{"length":14,"signal_length":9,"source":"hlc3","pivot_radius":6,"div_lookback":90,"min_price_delta_ratio":0,"min_osc_delta":0,"price_equal_tolerance":0,"osc_equal_tolerance":0}`)
	if err := json.Unmarshal(raw, &req); err != nil {
		t.Fatal(err)
	}
	got := ApplyRSXSettings(req).Settings
	if got.MinPriceDeltaRatio != 0 || got.MinOscDelta != 0 {
		t.Fatalf("min deltas must keep 0: %+v", got)
	}
	if got.PriceEqualTolerance != 0 || got.OscEqualTolerance != 0 {
		t.Fatalf("equal tols must keep 0: %+v", got)
	}
	reload := GetRSXSettings()
	if reload.MinPriceDeltaRatio != 0 || reload.MinOscDelta != 0 || reload.OscEqualTolerance != 0 {
		t.Fatalf("reload %+v", reload)
	}
	rawDisk, err := os.ReadFile(rsxSettingsFilePath())
	if err != nil {
		t.Fatal(err)
	}
	var disk RSXSettings
	if err := json.Unmarshal(rawDisk, &disk); err != nil {
		t.Fatal(err)
	}
	if disk.MinPriceDeltaRatio != 0 || disk.MinOscDelta != 0 || disk.OscEqualTolerance != 0 {
		t.Fatalf("disk zeros %+v %s", disk, rawDisk)
	}
}

func TestApplyRSXSettings_PartialDoesNotWipeZeros(t *testing.T) {
	ResetRSXSettings()
	SetRSXSettingsPath(filepath.Join(t.TempDir(), "rsx.json"))
	t.Cleanup(func() {
		ResetRSXSettings()
		SetRSXSettingsPath("")
	})
	ApplyRSXSettings(RSXSettings{Length: 14, MinPriceDeltaRatio: 0.001, MinOscDelta: 0.1})
	got := ApplyRSXSettings(RSXSettings{Length: 21}).Settings
	if got.Length != 21 {
		t.Fatalf("length %d", got.Length)
	}
	if got.MinPriceDeltaRatio != 0.001 || got.MinOscDelta != 0.1 {
		t.Fatalf("partial apply wiped floats %+v", got)
	}
	if got.PriceEqualTolerance != DefaultRSXEqualTol {
		t.Fatalf("equality default %+v", got)
	}
}

func TestApplyRSXSettings_Clamp(t *testing.T) {
	ResetRSXSettings()
	SetRSXSettingsPath(filepath.Join(t.TempDir(), "rsx.json"))
	t.Cleanup(func() {
		ResetRSXSettings()
		SetRSXSettingsPath("")
	})

	got := ApplyRSXSettings(RSXSettings{
		DivLookback:  500,
		SignalLength: 99,
		Length:       200,
	}).Settings
	if got.DivLookback != MaxRSXDivLookback {
		t.Fatalf("DivLookback = %d, want %d", got.DivLookback, MaxRSXDivLookback)
	}
	if got.SignalLength != MaxRSXSignalLength {
		t.Fatalf("SignalLength = %d, want %d", got.SignalLength, MaxRSXSignalLength)
	}
	if got.Length != MaxRSXLength {
		t.Fatalf("Length = %d, want %d", got.Length, MaxRSXLength)
	}

	got = ApplyRSXSettings(RSXSettings{
		Length:       7,
		DivLookback:  45,
		SignalLength: 12,
		Source:       "hlc3",
		PivotRadius:  3,
	}).Settings
	if got.Length != 7 || got.DivLookback != 45 || got.SignalLength != 12 {
		t.Fatalf("applied = %+v", got)
	}
	if got.Source != "hlc3" || got.PivotRadius != 3 {
		t.Fatalf("source/pivot = %+v", got)
	}
	cur := GetRSXSettings()
	if cur.Length != 7 || cur.DivLookback != 45 || cur.SignalLength != 12 {
		t.Fatalf("globals = %+v", cur)
	}
}
