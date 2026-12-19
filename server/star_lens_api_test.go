package server

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"

	"trading_bot/forecast/starlens"
)

func TestStarLensEvaluateUsesEvaluator(t *testing.T) {
	store, err := loadLens()
	if err != nil {
		t.Skip(err)
	}
	d := &DashboardServer{}
	mux := http.NewServeMux()
	mux.HandleFunc("/api/research/star-lens/sources", d.handleStarLensSources)
	mux.HandleFunc("/api/research/star-lens/evaluate", d.handleStarLensEvaluate)
	req := httptest.NewRequest(http.MethodGet, "/api/research/star-lens/sources", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != 200 {
		t.Fatalf("sources %d %s", rec.Code, rec.Body.String())
	}
	var src struct {
		Populations []lensSourceInfo `json:"populations"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &src); err != nil {
		t.Fatal(err)
	}
	if len(src.Populations) < 8 || src.Populations[0].Count != starlens.UniverseStars {
		t.Fatalf("sources %+v", src.Populations)
	}
	body, _ := json.Marshal(lensEvalRequest{
		Source:  "all",
		Clauses: []starlens.Clause{starlens.REvent(1, "reached")},
	})
	req = httptest.NewRequest(http.MethodPost, "/api/research/star-lens/evaluate", bytes.NewReader(body))
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != 200 {
		t.Fatalf("eval %d %s", rec.Code, rec.Body.String())
	}
	var got struct {
		Population int `json:"population"`
		LensPass   int `json:"lensPass"`
		Events     []lensEventWire
		Numbers    []lensNumberWire
		Pass       []starlens.StarRef
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got.Population != starlens.UniverseStars || got.LensPass != 4160 || len(got.Pass) != 4160 {
		t.Fatalf("pass %d pop %d", got.LensPass, got.Population)
	}
	if len(got.Events) == 0 || got.Events[0].Reached != 4160 || got.Events[0].Undefined != 47 || got.Events[0].Rate == 1 {
		t.Fatalf("events %+v", got.Events)
	}
	var mfe *lensNumberWire
	for i := range got.Numbers {
		if got.Numbers[i].Field == starlens.FieldMFEATR {
			mfe = &got.Numbers[i]
		}
	}
	if mfe == nil || mfe.Missing != 1 {
		t.Fatalf("mfe %+v", mfe)
	}
	_ = store
}

func TestStarLensViewportDoesNotChangePass(t *testing.T) {
	if _, err := loadLens(); err != nil {
		t.Skip(err)
	}
	d := &DashboardServer{}
	body, _ := json.Marshal(lensEvalRequest{
		Source:   "all",
		Clauses:  []starlens.Clause{starlens.REvent(1, "reached")},
		ViewFrom: 1,
		ViewTo:   2,
	})
	req := httptest.NewRequest(http.MethodPost, "/api/research/star-lens/evaluate", bytes.NewReader(body))
	rec := httptest.NewRecorder()
	d.handleStarLensEvaluate(rec, req)
	var got struct {
		LensPass  int `json:"lensPass"`
		ChartView int `json:"chartView"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got.LensPass != 4160 {
		t.Fatalf("lens %d", got.LensPass)
	}
	if got.ChartView != 0 {
		t.Fatalf("view %d", got.ChartView)
	}
}

func TestStarLensEvaluateAligned4(t *testing.T) {
	if _, err := loadLens(); err != nil {
		t.Skip(err)
	}
	d := &DashboardServer{}
	body, _ := json.Marshal(lensEvalRequest{
		Source:  "all",
		Clauses: starlens.Aligned4Clauses(),
	})
	req := httptest.NewRequest(http.MethodPost, "/api/research/star-lens/evaluate", bytes.NewReader(body))
	rec := httptest.NewRecorder()
	d.handleStarLensEvaluate(rec, req)
	if rec.Code != 200 {
		t.Fatalf("eval %d %s", rec.Code, rec.Body.String())
	}
	var got struct {
		Population int `json:"population"`
		LensPass   int `json:"lensPass"`
		Pass       []starlens.StarRef
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got.Population != starlens.UniverseStars || got.LensPass != 1751 || len(got.Pass) != 1751 {
		t.Fatalf("aligned-4 pop %d pass %d", got.Population, got.LensPass)
	}
	if !starlens.IsAligned4(starlens.Aligned4Clauses()) {
		t.Fatal("template")
	}
}

func TestStarLensCompareUniverseAndAligned4(t *testing.T) {
	store, err := loadLens()
	if err != nil {
		t.Skip(err)
	}
	uni := store.sources[lensSourceAll]
	var child starlens.Population
	for _, pop := range store.saved {
		if starlens.IsAligned4(pop.Clauses) {
			child = pop
			break
		}
	}
	if child.ID == "" {
		child, err = starlens.SaveChild(uni, store.rows, starlens.Aligned4Clauses(),
			filepath.Join(t.TempDir(), "aligned4.json"), time.Unix(1, 0).UTC(), "")
		if err != nil {
			t.Fatal(err)
		}
		rememberSaved(store, child)
	}
	d := &DashboardServer{}
	body, _ := json.Marshal(lensCompareRequest{A: "all", B: child.ID})
	req := httptest.NewRequest(http.MethodPost, "/api/research/star-lens/compare", bytes.NewReader(body))
	rec := httptest.NewRecorder()
	d.handleStarLensCompare(rec, req)
	if rec.Code != 200 {
		t.Fatalf("compare %d %s", rec.Code, rec.Body.String())
	}
	var got struct {
		A            lensCompareSideWire `json:"a"`
		B            lensCompareSideWire `json:"b"`
		Intersection int                 `json:"intersection"`
		AOnly        int                 `json:"aOnly"`
		BOnly        int                 `json:"bOnly"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got.A.Count != starlens.UniverseStars || got.B.Count != 1751 {
		t.Fatalf("counts a=%d b=%d", got.A.Count, got.B.Count)
	}
	if got.Intersection != 1751 || got.AOnly != starlens.UniverseStars-1751 || got.BOnly != 0 {
		t.Fatalf("sets %+v", got)
	}
	if got.A.RetentionOK {
		t.Fatal("universe retention")
	}
	if !got.B.RetentionOK {
		t.Fatal("child retention")
	}
	if got.B.Name != "Aligned-4" {
		t.Fatalf("name %s", got.B.Name)
	}
	if len(got.A.Events) != 4 || got.A.Events[0].Undefined == 0 {
		t.Fatalf("events %+v", got.A.Events)
	}

	dup, _ := json.Marshal(lensCompareRequest{A: "all", B: uni.ID})
	req = httptest.NewRequest(http.MethodPost, "/api/research/star-lens/compare", bytes.NewReader(dup))
	rec = httptest.NewRecorder()
	d.handleStarLensCompare(rec, req)
	if rec.Code != 400 {
		t.Fatalf("duplicate %d", rec.Code)
	}
	ram, _ := json.Marshal(lensCompareRequest{A: "all", B: "up"})
	req = httptest.NewRequest(http.MethodPost, "/api/research/star-lens/compare", bytes.NewReader(ram))
	rec = httptest.NewRecorder()
	d.handleStarLensCompare(rec, req)
	if rec.Code != 400 {
		t.Fatalf("ram %d %s", rec.Code, rec.Body.String())
	}
	unk, _ := json.Marshal(lensCompareRequest{A: "all", B: "missing-id"})
	req = httptest.NewRequest(http.MethodPost, "/api/research/star-lens/compare", bytes.NewReader(unk))
	rec = httptest.NewRecorder()
	d.handleStarLensCompare(rec, req)
	if rec.Code != 400 {
		t.Fatalf("unknown %d", rec.Code)
	}
}

func TestStarLensSourcesCompareEligibility(t *testing.T) {
	store, err := loadLens()
	if err != nil {
		t.Skip(err)
	}
	uni := store.sources[lensSourceAll]
	d := &DashboardServer{}
	req := httptest.NewRequest(http.MethodGet, "/api/research/star-lens/sources", nil)
	rec := httptest.NewRecorder()
	d.handleStarLensSources(rec, req)
	if rec.Code != 200 {
		t.Fatalf("sources %d", rec.Code)
	}
	var src struct {
		Populations []lensSourceInfo `json:"populations"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &src); err != nil {
		t.Fatal(err)
	}
	if src.Populations[0].ID != lensSourceAll || !src.Populations[0].CompareEligible {
		t.Fatalf("universe %+v", src.Populations[0])
	}
	if src.Populations[1].CompareEligible || src.Populations[1].CompareUnavailableReason != "unsupported population type" {
		t.Fatalf("ram %+v", src.Populations[1])
	}
	var current, foreign *lensSourceInfo
	for i := range src.Populations {
		p := &src.Populations[i]
		if p.ID == "957a52bf006c053e46910b17277b1b71482e28654b5c39bba5600af4ed6c68e6" {
			current = p
		}
		if p.ID == "be321c6c847fa465515cd16fcf8cab0c116dad4185acf98be00ef038baa12176" {
			foreign = p
		}
	}
	if current == nil || !current.CompareEligible || current.ParentID != uni.ID {
		t.Fatalf("current child %+v", current)
	}
	if foreign == nil || foreign.CompareEligible || len(foreign.Clauses) == 0 {
		t.Fatalf("foreign child %+v", foreign)
	}
	if foreign.CompareUnavailableReason != "incompatible provenance" && foreign.CompareUnavailableReason != "missing parent" {
		t.Fatalf("reason %q", foreign.CompareUnavailableReason)
	}
}

func TestStarLensPopulationNames(t *testing.T) {
	store, err := loadLens()
	if err != nil {
		t.Skip(err)
	}
	d := &DashboardServer{}
	uni := store.sources[lensSourceAll]
	fake := starlens.Population{
		ID: "slicec-name-ram", Name: "MTF VWEMA Confirmation",
		Operation: "lens", ParentID: uni.ID, Provenance: uni.Provenance,
		Members: []starlens.StarRef{{Index: 0, DecisionAt: 1, Side: "up"}},
	}
	rememberSaved(store, fake)
	t.Cleanup(func() {
		lensSaved.Lock()
		defer lensSaved.Unlock()
		kept := store.saved[:0]
		for _, p := range store.saved {
			if p.ID != fake.ID && p.ID != "slicecnametestid" {
				kept = append(kept, p)
			}
		}
		store.saved = kept
	})

	req := httptest.NewRequest(http.MethodGet, "/api/research/star-lens/sources", nil)
	rec := httptest.NewRecorder()
	d.handleStarLensSources(rec, req)
	if rec.Code != 200 {
		t.Fatalf("sources %d", rec.Code)
	}
	var src struct {
		Populations []lensSourceInfo `json:"populations"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &src); err != nil {
		t.Fatal(err)
	}
	var named *lensSourceInfo
	for i := range src.Populations {
		if src.Populations[i].ID == fake.ID {
			named = &src.Populations[i]
		}
	}
	if named == nil || named.Name != "MTF VWEMA Confirmation" {
		t.Fatalf("named %+v", named)
	}

	var aligned starlens.Population
	for _, p := range store.saved {
		if starlens.IsAligned4(p.Clauses) {
			aligned = p
			break
		}
	}
	if aligned.ID != "" {
		dest, err := savedPopulationFile(savedPopulationDir(), aligned.ID)
		if err == nil {
			if _, err := os.Stat(dest); err == nil {
				keepName := aligned.Name
				body, _ := json.Marshal(lensSaveRequest{
					Source: "all", Clauses: starlens.Aligned4Clauses(), Name: "Should Not Stick",
				})
				req = httptest.NewRequest(http.MethodPost, "/api/research/star-lens/save", bytes.NewReader(body))
				rec = httptest.NewRecorder()
				d.handleStarLensSave(rec, req)
				if rec.Code != 200 {
					t.Fatalf("save %d %s", rec.Code, rec.Body.String())
				}
				var saved lensSaveResult
				if err := json.Unmarshal(rec.Body.Bytes(), &saved); err != nil {
					t.Fatal(err)
				}
				if !saved.AlreadySaved || saved.ID != aligned.ID || saved.Name != keepName {
					t.Fatalf("collision %+v keep %q", saved, keepName)
				}
			}
		}
	}

	for _, id := range []string{lensSourceAll, uni.ID} {
		body, _ := json.Marshal(lensRenameRequest{ID: id, Name: "Nope"})
		req = httptest.NewRequest(http.MethodPost, "/api/research/star-lens/rename", bytes.NewReader(body))
		rec = httptest.NewRecorder()
		d.handleStarLensRename(rec, req)
		if rec.Code != 400 {
			t.Fatalf("universe %s %d", id, rec.Code)
		}
	}
	body, _ := json.Marshal(lensRenameRequest{ID: lensSourceUp, Name: "Nope"})
	req = httptest.NewRequest(http.MethodPost, "/api/research/star-lens/rename", bytes.NewReader(body))
	rec = httptest.NewRecorder()
	d.handleStarLensRename(rec, req)
	if rec.Code != 400 {
		t.Fatalf("builtin %d", rec.Code)
	}
	body, _ = json.Marshal(lensRenameRequest{ID: "missing-id", Name: "Nope"})
	req = httptest.NewRequest(http.MethodPost, "/api/research/star-lens/rename", bytes.NewReader(body))
	rec = httptest.NewRecorder()
	d.handleStarLensRename(rec, req)
	if rec.Code != 400 {
		t.Fatalf("unknown %d", rec.Code)
	}

	dir := savedPopulationDir()
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	childID := "slicecnametestid"
	dest := filepath.Join(dir, childID+".json")
	seed := starlens.Population{
		ID: childID, Name: "Before", Operation: "lens", ParentID: uni.ID,
		Provenance: uni.Provenance, SavedAt: starlens.SavedAtTime(time.Unix(9, 0).UTC()),
		Members: []starlens.StarRef{{Index: 1, DecisionAt: 2, Side: "down"}},
	}
	raw, err := json.MarshalIndent(seed, "", "  ")
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(dest, append(raw, '\n'), 0o644); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = os.Remove(dest) })
	rememberSaved(store, seed)
	body, _ = json.Marshal(lensRenameRequest{ID: childID, Name: "  After Name  "})
	req = httptest.NewRequest(http.MethodPost, "/api/research/star-lens/rename", bytes.NewReader(body))
	rec = httptest.NewRecorder()
	d.handleStarLensRename(rec, req)
	if rec.Code != 200 {
		t.Fatalf("rename %d %s", rec.Code, rec.Body.String())
	}
	var renamed struct {
		ID   string `json:"id"`
		Name string `json:"name"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &renamed); err != nil {
		t.Fatal(err)
	}
	if renamed.ID != childID || renamed.Name != "After Name" {
		t.Fatalf("renamed %+v", renamed)
	}
	req = httptest.NewRequest(http.MethodGet, "/api/research/star-lens/sources", nil)
	rec = httptest.NewRecorder()
	d.handleStarLensSources(rec, req)
	if err := json.Unmarshal(rec.Body.Bytes(), &src); err != nil {
		t.Fatal(err)
	}
	var after *lensSourceInfo
	for i := range src.Populations {
		if src.Populations[i].ID == childID {
			after = &src.Populations[i]
		}
	}
	if after == nil || after.Name != "After Name" {
		t.Fatalf("sources after %+v", after)
	}
}
