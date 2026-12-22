package starlens

import (
	"fmt"
	"sort"
)

type patternHit struct {
	ref    StarRef
	cohort string
	cell   StudyParentCell
}

func analyzeSignTuple(pat StudyPattern, table []Row, parent *parentReplayResult, def StudyDefinition) (StudyPatternResult, error) {
	out := StudyPatternResult{
		ID: pat.ID, Kind: pat.Kind, Transform: pat.Transform, Fields: append([]string(nil), pat.Fields...),
		P0Den: "unique parent A∪B with pattern available",
	}
	byCode := map[string][]patternHit{}
	var unav []patternHit
	okA, okB := map[StarRef]struct{}{}, map[StarRef]struct{}{}
	for _, m := range parent.membership {
		ref := StarRef{Index: m.Index, DecisionAt: m.DecisionAt, Side: m.Side}
		row, err := rowAt(table, ref)
		if err != nil {
			return StudyPatternResult{}, err
		}
		code, ok, err := signTupleCode(row, pat.Fields)
		if err != nil {
			return StudyPatternResult{}, err
		}
		h := patternHit{ref: ref, cohort: m.Cohort, cell: StudyParentCell{IX: m.ParentIX, IY: m.ParentIY}}
		if !ok {
			unav = append(unav, h)
			if m.Cohort == "A" {
				out.NMissingA++
			} else {
				out.NMissingB++
			}
			continue
		}
		byCode[code] = append(byCode[code], h)
		if m.Cohort == "A" {
			out.NOkA++
			okA[ref] = struct{}{}
		} else {
			out.NOkB++
			okB[ref] = struct{}{}
		}
	}
	nOk := uniqueDen(len(okA), len(okB), setOverlap(okA, okB))
	if nOk > 0 {
		out.P0 = float64(len(okA)) / float64(nOk)
	}
	codes := make([]string, 0, len(byCode))
	for c := range byCode {
		codes = append(codes, c)
	}
	sort.Strings(codes)
	listed := def.Parent.Cells
	for _, c := range codes {
		out.Codes = append(out.Codes, patternCodeStats(c, byCode[c], listed, out.P0, true))
	}
	out.Unavailable = patternCodeStats("", unav, listed, 0, false)
	return out, nil
}

func signTupleCode(row Row, fields []string) (string, bool, error) {
	buf := make([]byte, len(fields))
	for i, id := range fields {
		v, ok, err := alignedValue(row, id, false)
		if err != nil {
			return "", false, err
		}
		if !ok {
			return "", false, nil
		}
		switch {
		case v > 0:
			buf[i] = '+'
		case v < 0:
			buf[i] = '-'
		default:
			buf[i] = '0'
		}
	}
	return string(buf), true, nil
}

func patternCodeStats(code string, hits []patternHit, cells []StudyParentCell, p0 float64, withRate bool) StudyPatternCode {
	a := map[StarRef]struct{}{}
	b := map[StarRef]struct{}{}
	cellA := map[string]map[StarRef]struct{}{}
	cellB := map[string]map[StarRef]struct{}{}
	for _, c := range cells {
		key := fmt.Sprintf("%d,%d", c.IX, c.IY)
		cellA[key] = map[StarRef]struct{}{}
		cellB[key] = map[StarRef]struct{}{}
	}
	for _, h := range hits {
		key := fmt.Sprintf("%d,%d", h.cell.IX, h.cell.IY)
		if h.cohort == "A" {
			a[h.ref] = struct{}{}
			if cellA[key] != nil {
				cellA[key][h.ref] = struct{}{}
			}
		} else {
			b[h.ref] = struct{}{}
			if cellB[key] != nil {
				cellB[key][h.ref] = struct{}{}
			}
		}
	}
	na, nb := len(a), len(b)
	n := uniqueDen(na, nb, setOverlap(a, b))
	out := StudyPatternCode{Code: code, NA: na, NB: nb, N: n}
	if withRate {
		out.PDen = "unique A∪B with this code"
		p, lo, hi, wok := wilson95(na, n)
		out.P, out.PLo, out.PHi, out.WilsonOK = p, lo, hi, wok
		out.P0 = p0
		if p0 > 0 && wok {
			out.Lift = p / p0
		}
	}
	for _, c := range cells {
		key := fmt.Sprintf("%d,%d", c.IX, c.IY)
		cna, cnb := len(cellA[key]), len(cellB[key])
		cn := uniqueDen(cna, cnb, setOverlap(cellA[key], cellB[key]))
		out.Cells = append(out.Cells, StudyParentCellStat{IX: c.IX, IY: c.IY, NA: cna, NB: cnb, N: cn})
	}
	return out
}
