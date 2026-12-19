package starlens

import "testing"

func TestResearchCatalog191(t *testing.T) {
	cat := ResearchCatalog()
	if len(cat) != Schema3CoordCount+MatrixCoordCount {
		t.Fatalf("catalog %d", len(cat))
	}
	seen := map[string]struct{}{}
	var vwema, rel bool
	for _, e := range cat {
		if e.ID == "" || e.Label == "" {
			t.Fatalf("empty %+v", e)
		}
		if _, ok := seen[e.ID]; ok {
			t.Fatalf("dup %s", e.ID)
		}
		seen[e.ID] = struct{}{}
		if e.ID == "M15.Vwema" {
			vwema = true
			if e.Group != "Schema 3" || e.Section != "15m" {
				t.Fatalf("vwema meta %+v", e)
			}
			if e.Band != BandWozduh || e.Family != "VWEMA" {
				t.Fatalf("vwema band/family %+v", e)
			}
		}
		if e.ID == "H1RSX.Value" && e.Section != "RSX" {
			t.Fatalf("h1 rsx %+v", e)
		}
		if e.ID == "M15H1Vwema" {
			rel = true
			if e.Group != "Matrix" {
				t.Fatalf("matrix meta %+v", e)
			}
		}
	}
	if !vwema || !rel {
		t.Fatal("required ids missing")
	}
	if _, ok := seen["M15H4Vwema"]; ok {
		t.Fatal("M15H4")
	}
}

func TestCatalogBands(t *testing.T) {
	if BandForSchema3Leaf("Ema5") != BandWozduh {
		t.Fatal("ema5")
	}
	if BandForSchema3Leaf("Ema12") != BandWozduh {
		t.Fatal("ema12")
	}
	if BandForSchema3Leaf("Ema7") != BandRSIClose {
		t.Fatal("ema7")
	}
	if BandForSchema3Leaf("Width") != BandWozduh {
		t.Fatal("width")
	}
	if BandForSchema3Leaf("CloseWidth") != BandRSIClose {
		t.Fatal("close width")
	}
	if BandForSchema3Leaf("Vwema") != BandWozduh {
		t.Fatal("vwema")
	}
	if BandForCatalogID("H1RSX.Value") != BandRSX || BandForCatalogID("H1RSX.Slope") != BandRSX {
		t.Fatal("htf rsx")
	}
	if BandForCatalogID("M15.Slope") != BandWozduh {
		t.Fatal("vwema slope is not rsx")
	}
	if BandForCatalogID("M15.Macd") != BandRSIClose {
		t.Fatal("macd")
	}
	if BandForInspectionID("m15.vwema") != BandWozduh || BandForInspectionID("m15.ema7") != BandRSIClose {
		t.Fatal("inspection ids")
	}
	if BandForInspectionID("h1.rsx") != BandRSX {
		t.Fatal("inspect rsx")
	}
	if BandForInspectionID("rel.m15.ema7Macd") != "" {
		t.Fatal("relation band")
	}
	if BandForMatrixSection("Same-TF") != BandSameTF || BandForMatrixSection("Neighboring Widths") != BandNeighborWid {
		t.Fatal("matrix section")
	}

	native := map[string]struct{}{
		BandWozduh: {}, BandRSIClose: {}, BandRSX: {}, BandOscillator: {}, BandOther: {},
	}
	matrix := map[string]struct{}{
		BandSameTF: {}, BandNeighborLvl: {}, BandNeighborWid: {}, BandRsxSignal: {},
	}
	allowedOther := map[string]struct{}{"TVAge": {}}
	for _, e := range ResearchCatalog() {
		if e.Group == "Matrix" {
			if _, ok := matrix[e.Band]; !ok {
				t.Fatalf("matrix band %s %s", e.ID, e.Band)
			}
			if e.Family != "relation" {
				t.Fatalf("matrix family %s", e.ID)
			}
			continue
		}
		if _, ok := native[e.Band]; !ok {
			t.Fatalf("schema3 band %s %s", e.ID, e.Band)
		}
		if e.Band == BandOther {
			if _, ok := allowedOther[e.ID]; !ok {
				t.Fatalf("unclassified schema3 leaf %s", e.ID)
			}
		}
	}
}
