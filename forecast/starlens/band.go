package starlens

import "strings"

// Presentation bands for Lens and Microscope. Not evaluator identity.
const (
	BandWozduh      = "wozduh"
	BandRSIClose    = "rsi_close"
	BandRSX         = "rsx"
	BandOscillator  = "oscillator"
	BandOther       = "other"
	BandSameTF      = "same_tf"
	BandNeighborLvl = "neighbor_levels"
	BandNeighborWid = "neighbor_widths"
	BandRsxSignal   = "rsx_signal"
)

// BandForSchema3Leaf classifies a native Schema 3 leaf (after the TF prefix).
// Leaf "Slope" is VWEMA slope. RSX IDs must use BandForCatalogID instead.
func BandForSchema3Leaf(name string) string {
	switch name {
	case "Vwema", "ChanMid", "ChanUp", "ChanDn",
		"Slope", "Width", "WidthChange", "Distance",
		"MidSlope", "MidAccel",
		"Ema5", "Ema5Slope", "Ema5Accel",
		"Ema12", "Ema12Slope",
		"VwemaAccel":
		return BandWozduh
	case "RsiClose", "RsiCloseSlope", "RsiCloseAccel",
		"CloseMid", "CloseUp", "CloseDn", "CloseWidth", "CloseWidthChange",
		"Ema7", "Ema7Slope", "Ema7Accel":
		return BandRSIClose
	case "Macd", "MacdSlope", "MacdAccel":
		return BandRSIClose
	case "Value", "Accel", "Signal", "SignalSlope",
		"RSX", "RSXSlope", "RSXAccel", "RSXMinusSignal":
		return BandRSX
	case "TVAge", "TV":
		return BandOther
	default:
		return BandOther
	}
}

// BandForCatalogID uses the Field ID so RSX prefixes are not treated as VWEMA slope.
func BandForCatalogID(id string) string {
	switch {
	case strings.HasPrefix(id, "H1RSX."),
		strings.HasPrefix(id, "H4RSX."),
		strings.HasPrefix(id, "D1RSX."):
		return BandRSX
	case id == "RSX" || id == "RSXSlope" || id == "RSXAccel" ||
		id == "Signal" || id == "SignalSlope" || id == "RSXMinusSignal":
		return BandRSX
	case id == "TVAge":
		return BandOther
	case strings.HasPrefix(id, "M15."):
		return BandForSchema3Leaf(strings.TrimPrefix(id, "M15."))
	case strings.HasPrefix(id, "H1."):
		return BandForSchema3Leaf(strings.TrimPrefix(id, "H1."))
	case strings.HasPrefix(id, "H4."):
		return BandForSchema3Leaf(strings.TrimPrefix(id, "H4."))
	case strings.HasPrefix(id, "D1."):
		return BandForSchema3Leaf(strings.TrimPrefix(id, "D1."))
	default:
		return BandOther
	}
}

// BandForMatrixSection keeps Matrix out of native bands.
func BandForMatrixSection(section string) string {
	switch section {
	case "Same-TF":
		return BandSameTF
	case "Neighboring Levels":
		return BandNeighborLvl
	case "Neighboring Widths":
		return BandNeighborWid
	case "RSX − Signal":
		return BandRsxSignal
	default:
		return BandOther
	}
}

// BandForInspectionID maps microscope IDs (m15.vwema) onto the same native bands.
// Relation IDs stay empty so the UI keeps Matrix buckets.
func BandForInspectionID(id string) string {
	if strings.HasPrefix(id, "rel.") {
		return ""
	}
	stem := id
	if i := strings.LastIndex(id, "."); i >= 0 {
		stem = id[i+1:]
	}
	if stem == "rsx" || strings.HasPrefix(stem, "rsx") {
		return BandRSX
	}
	leaf := inspectionStemToSchema3Leaf(stem)
	if leaf == "" {
		return BandOther
	}
	return BandForSchema3Leaf(leaf)
}

func inspectionStemToSchema3Leaf(stem string) string {
	switch stem {
	case "vwema":
		return "Vwema"
	case "vwemaSlope":
		return "Slope"
	case "vwemaAccel":
		return "VwemaAccel"
	case "orange":
		return "ChanMid"
	case "orangeSlope":
		return "MidSlope"
	case "orangeAccel":
		return "MidAccel"
	case "ema5":
		return "Ema5"
	case "ema5Slope":
		return "Ema5Slope"
	case "ema5Accel":
		return "Ema5Accel"
	case "ema12":
		return "Ema12"
	case "ema12Slope":
		return "Ema12Slope"
	case "rsi":
		return "RsiClose"
	case "rsiSlope":
		return "RsiCloseSlope"
	case "rsiAccel":
		return "RsiCloseAccel"
	case "ema7":
		return "Ema7"
	case "ema7Slope":
		return "Ema7Slope"
	case "ema7Accel":
		return "Ema7Accel"
	case "macd":
		return "Macd"
	case "macdSlope":
		return "MacdSlope"
	case "macdAccel":
		return "MacdAccel"
	case "width":
		return "Width"
	case "closeWidth":
		return "CloseWidth"
	default:
		return ""
	}
}
