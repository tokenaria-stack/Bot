package server

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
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
	if src.Populations[0].PopulationID != uni.ID {
		t.Fatalf("builtin populationId %+v want %s", src.Populations[0], uni.ID)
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
	if current.ParentID != src.Populations[0].PopulationID {
		t.Fatalf("parent join %q vs builtin %q", current.ParentID, src.Populations[0].PopulationID)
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

func TestStarLensEvalSource(t *testing.T) {
	store, err := loadLens()
	if err != nil {
		t.Skip(err)
	}
	uni := store.sources[lensSourceAll]
	got, err := store.evalSource(uni.ID)
	if err != nil || got != lensSourceAll {
		t.Fatalf("universe %q %v", got, err)
	}
	got, err = store.evalSource("")
	if err != nil || got != lensSourceAll {
		t.Fatalf("empty %q %v", got, err)
	}
	up := store.sources[lensSourceUp]
	got, err = store.evalSource(up.ID)
	if err != nil || got != lensSourceUp {
		t.Fatalf("up %q %v want %s id %s", got, err, lensSourceUp, up.ID)
	}
	var child *starlens.Population
	for i := range store.saved {
		if store.saved[i].ParentID == uni.ID && store.saved[i].Operation == "lens" {
			child = &store.saved[i]
			break
		}
	}
	if child != nil {
		got, err = store.evalSource(child.ID)
		if err != nil || got != child.ID {
			t.Fatalf("nested parent %q %v", got, err)
		}
	}
	if _, err := store.evalSource("missing-parent-id"); err == nil {
		t.Fatal("missing")
	}
}

func TestStarLensCompareEligibilityChildOfBased(t *testing.T) {
	store, err := loadLens()
	if err != nil {
		t.Skip(err)
	}
	uni := store.sources[lensSourceAll]
	survived := store.sources[lensSourceSurvived]
	if survived.ID == "" {
		t.Fatal("survived source")
	}
	child := starlens.Population{
		ID: "child-of-survived", ParentID: survived.ID, Operation: "lens",
		Provenance: uni.Provenance,
	}
	ok, reason := store.compareEligibility(child)
	if !ok || reason != "" {
		t.Fatalf("BASED child should be comparable, got %v %q", ok, reason)
	}
	ram := store.sources[lensSourceSurvived]
	ok, reason = store.compareEligibility(ram)
	if ok || reason != "unsupported population type" {
		t.Fatalf("BASED itself stays out of Compare %+v %q", ok, reason)
	}
}

func TestStarLensRetiredSnapshotNotCompareEligible(t *testing.T) {
	store, err := loadLens()
	if err != nil {
		t.Skip(err)
	}
	uni := store.sources[lensSourceAll]
	child := starlens.Population{
		ID: "retired-child-id", ParentID: uni.ID, Operation: "lens",
		Provenance: uni.Provenance,
	}
	ok, reason := store.compareSourceEligibility(child, starlens.EntryIndex{})
	if !ok || reason != "" {
		t.Fatalf("live child %+v %q", ok, reason)
	}
	ok, reason = store.compareSourceEligibility(child, starlens.EntryIndex{
		RetiredSnapshotIDs: []string{child.ID},
	})
	if ok || reason != "retired snapshot" {
		t.Fatalf("retired child %+v %q", ok, reason)
	}
	ok, reason = store.compareEligibility(child)
	if !ok {
		t.Fatalf("POST resolve path still uses provenance eligibility, got %q", reason)
	}
	basedChild := starlens.Population{
		ID: "based-child-live", ParentID: store.sources[lensSourceSurvived].ID,
		Operation: "lens", Provenance: uni.Provenance,
	}
	ok, reason = store.compareSourceEligibility(basedChild, starlens.EntryIndex{})
	if !ok || reason != "" {
		t.Fatalf("BASED child live %+v %q", ok, reason)
	}
}

func TestStarLensEntriesSourcesAndDuplicates(t *testing.T) {
	store, err := loadLens()
	if err != nil {
		t.Skip(err)
	}
	d := &DashboardServer{}
	req := httptest.NewRequest(http.MethodGet, "/api/research/star-lens/sources", nil)
	rec := httptest.NewRecorder()
	d.handleStarLensSources(rec, req)
	if rec.Code != 200 {
		t.Fatalf("sources %d", rec.Code)
	}
	var src struct {
		Populations []lensSourceInfo `json:"populations"`
		Entries     []lensEntryInfo  `json:"entries"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &src); err != nil {
		t.Fatal(err)
	}
	if src.Populations[0].ID != lensSourceAll || !src.Populations[0].CompareEligible {
		t.Fatalf("compare populations %+v", src.Populations[0])
	}
	if len(src.Entries) == 0 {
		t.Fatal("no entries after migrate")
	}
	uni := store.sources[lensSourceAll]
	var aligned *lensEntryInfo
	for i := range src.Entries {
		e := &src.Entries[i]
		if e.Available && starlens.IsAligned4(e.Clauses) {
			aligned = e
			break
		}
	}
	if aligned != nil {
		if aligned.EvalParentSource != lensSourceAll || aligned.ParentID != uni.ID {
			t.Fatalf("aligned parent %+v", aligned)
		}
	}

	name := "Stage1Dup-" + time.Now().UTC().Format("150405.000")
	clauses := []starlens.Clause{starlens.Side("up")}
	body, _ := json.Marshal(lensEntryWriteRequest{Source: "all", Clauses: clauses, Name: name})
	req = httptest.NewRequest(http.MethodPost, "/api/research/star-lens/entries", bytes.NewReader(body))
	rec = httptest.NewRecorder()
	d.handleStarLensEntries(rec, req)
	if rec.Code != 200 {
		t.Fatalf("create %d %s", rec.Code, rec.Body.String())
	}
	var created lensEntryWriteResult
	if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { removeTestEntry(store, created.EntryID) })

	nBefore := len(store.entries.Entries)
	body, _ = json.Marshal(lensEntryWriteRequest{Source: "all", Clauses: clauses, Name: name})
	req = httptest.NewRequest(http.MethodPost, "/api/research/star-lens/entries", bytes.NewReader(body))
	rec = httptest.NewRecorder()
	d.handleStarLensEntries(rec, req)
	if rec.Code != 409 {
		t.Fatalf("B want 409 got %d %s", rec.Code, rec.Body.String())
	}
	if len(store.entries.Entries) != nBefore {
		t.Fatal("B wrote on 409")
	}
	body, _ = json.Marshal(lensEntryWriteRequest{Source: "all", Clauses: clauses, Name: name, Anyway: true})
	req = httptest.NewRequest(http.MethodPost, "/api/research/star-lens/entries", bytes.NewReader(body))
	rec = httptest.NewRecorder()
	d.handleStarLensEntries(rec, req)
	if rec.Code != 200 {
		t.Fatalf("B anyway %d %s", rec.Code, rec.Body.String())
	}
	var again lensEntryWriteResult
	if err := json.Unmarshal(rec.Body.Bytes(), &again); err != nil {
		t.Fatal(err)
	}
	if again.SnapshotID != created.SnapshotID || again.EntryID == created.EntryID || again.Name != name+" (1)" {
		t.Fatalf("anyway %+v vs %+v", again, created)
	}
	t.Cleanup(func() { removeTestEntry(store, again.EntryID) })

	other := name + "-other"
	body, _ = json.Marshal(lensEntryWriteRequest{Source: "all", Clauses: clauses, Name: other})
	req = httptest.NewRequest(http.MethodPost, "/api/research/star-lens/entries", bytes.NewReader(body))
	rec = httptest.NewRecorder()
	d.handleStarLensEntries(rec, req)
	if rec.Code != 409 {
		t.Fatalf("C want 409 got %d %s", rec.Code, rec.Body.String())
	}
	body, _ = json.Marshal(lensEntryWriteRequest{Source: "all", Clauses: clauses, Name: other, Anyway: true})
	req = httptest.NewRequest(http.MethodPost, "/api/research/star-lens/entries", bytes.NewReader(body))
	rec = httptest.NewRecorder()
	d.handleStarLensEntries(rec, req)
	if rec.Code != 200 {
		t.Fatalf("C anyway %d %s", rec.Code, rec.Body.String())
	}
	var third lensEntryWriteResult
	_ = json.Unmarshal(rec.Body.Bytes(), &third)
	if third.Name != other || third.SnapshotID != created.SnapshotID {
		t.Fatalf("C %+v", third)
	}
	t.Cleanup(func() { removeTestEntry(store, third.EntryID) })

	body, _ = json.Marshal(lensEntryWriteRequest{
		Source: "all", Clauses: []starlens.Clause{starlens.Side("down")}, Name: name,
	})
	req = httptest.NewRequest(http.MethodPost, "/api/research/star-lens/entries", bytes.NewReader(body))
	rec = httptest.NewRecorder()
	d.handleStarLensEntries(rec, req)
	if rec.Code != 200 {
		t.Fatalf("A %d %s", rec.Code, rec.Body.String())
	}
	var auto lensEntryWriteResult
	_ = json.Unmarshal(rec.Body.Bytes(), &auto)
	if auto.Name != name+" (2)" || auto.SnapshotID == created.SnapshotID {
		t.Fatalf("A %+v", auto)
	}
	t.Cleanup(func() { removeTestEntry(store, auto.EntryID) })

	body, _ = json.Marshal(lensEntryUpdateRequest{
		EntryID: created.EntryID, Source: "all", Clauses: clauses, Name: name + "-renamed",
	})
	req = httptest.NewRequest(http.MethodPost, "/api/research/star-lens/entries/update", bytes.NewReader(body))
	rec = httptest.NewRecorder()
	d.handleStarLensEntryUpdate(rec, req)
	if rec.Code != 200 {
		t.Fatalf("name-only %d %s", rec.Code, rec.Body.String())
	}
	var renamed lensEntryWriteResult
	_ = json.Unmarshal(rec.Body.Bytes(), &renamed)
	if renamed.SnapshotID != created.SnapshotID || renamed.EntryID != created.EntryID {
		t.Fatalf("name-only %+v", renamed)
	}

	body, _ = json.Marshal(lensEntryUpdateRequest{
		EntryID: created.EntryID, Source: "all", Clauses: clauses, Name: again.Name,
	})
	req = httptest.NewRequest(http.MethodPost, "/api/research/star-lens/entries/update", bytes.NewReader(body))
	rec = httptest.NewRecorder()
	d.handleStarLensEntryUpdate(rec, req)
	if rec.Code != 400 {
		t.Fatalf("name clash %d", rec.Code)
	}

	oldSnap := created.SnapshotID
	body, _ = json.Marshal(lensEntryUpdateRequest{
		EntryID: created.EntryID, Source: "all",
		Clauses: []starlens.Clause{starlens.Status("survived")}, Name: renamed.Name,
	})
	req = httptest.NewRequest(http.MethodPost, "/api/research/star-lens/entries/update", bytes.NewReader(body))
	rec = httptest.NewRecorder()
	d.handleStarLensEntryUpdate(rec, req)
	if rec.Code != 200 {
		t.Fatalf("retarget %d %s", rec.Code, rec.Body.String())
	}
	var moved lensEntryWriteResult
	_ = json.Unmarshal(rec.Body.Bytes(), &moved)
	if moved.EntryID != created.EntryID || moved.SnapshotID == oldSnap {
		t.Fatalf("retarget %+v", moved)
	}
	if _, err := os.Stat(filepath.Join(savedPopulationDir(), oldSnap+".json")); err != nil {
		t.Fatalf("old snapshot removed: %v", err)
	}
}

func TestStarLensOrganizeFolders(t *testing.T) {
	store, err := loadLens()
	if err != nil {
		t.Skip(err)
	}
	d := &DashboardServer{}
	name := "Stage3A-" + time.Now().UTC().Format("150405.000")
	clauses := []starlens.Clause{starlens.Side("up")}
	body, _ := json.Marshal(lensEntryWriteRequest{Source: "all", Clauses: clauses, Name: name})
	req := httptest.NewRequest(http.MethodPost, "/api/research/star-lens/entries", bytes.NewReader(body))
	rec := httptest.NewRecorder()
	d.handleStarLensEntries(rec, req)
	if rec.Code != 200 {
		t.Fatalf("create %d %s", rec.Code, rec.Body.String())
	}
	var created lensEntryWriteResult
	if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { removeTestEntry(store, created.EntryID) })
	snap := created.SnapshotID

	fid := "f" + strings.Repeat("a", 8)
	org := lensOrganizeRequest{
		Folders: []starlens.Folder{{ID: fid, Name: "Alpha", Order: 0}},
		Entries: organizeAll(store, created.EntryID, fid, 0),
	}
	body, _ = json.Marshal(org)
	req = httptest.NewRequest(http.MethodPost, "/api/research/star-lens/entries/organize", bytes.NewReader(body))
	rec = httptest.NewRecorder()
	d.handleStarLensEntriesOrganize(rec, req)
	if rec.Code != 200 {
		t.Fatalf("organize %d %s", rec.Code, rec.Body.String())
	}

	src := httptest.NewRecorder()
	d.handleStarLensSources(src, httptest.NewRequest(http.MethodGet, "/api/research/star-lens/sources", nil))
	var got struct {
		Folders []starlens.Folder    `json:"folders"`
		Entries []lensEntryInfo      `json:"entries"`
	}
	if err := json.Unmarshal(src.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	found := false
	for _, e := range got.Entries {
		if e.ID == created.EntryID {
			found = true
			if e.FolderID != fid || e.SnapshotID != snap {
				t.Fatalf("moved %+v", e)
			}
		}
	}
	if !found || len(got.Folders) == 0 {
		t.Fatalf("sources folders %+v entries %d", got.Folders, len(got.Entries))
	}

	bad := lensOrganizeRequest{
		Folders: []starlens.Folder{{ID: fid, Name: "Alpha", Order: 0}},
		Entries: []starlens.OrganizeEntry{{ID: "missing", FolderID: fid, Order: 0}},
	}
	body, _ = json.Marshal(bad)
	req = httptest.NewRequest(http.MethodPost, "/api/research/star-lens/entries/organize", bytes.NewReader(body))
	rec = httptest.NewRecorder()
	d.handleStarLensEntriesOrganize(rec, req)
	if rec.Code != 400 {
		t.Fatalf("bad want 400 got %d %s", rec.Code, rec.Body.String())
	}
}

func TestStarLensCopyDeleteEntries(t *testing.T) {
	store, err := loadLens()
	if err != nil {
		t.Skip(err)
	}
	d := &DashboardServer{}
	name := "Stage3B-" + time.Now().UTC().Format("150405.000")
	clauses := []starlens.Clause{starlens.Side("up")}
	body, _ := json.Marshal(lensEntryWriteRequest{Source: "all", Clauses: clauses, Name: name})
	req := httptest.NewRequest(http.MethodPost, "/api/research/star-lens/entries", bytes.NewReader(body))
	rec := httptest.NewRecorder()
	d.handleStarLensEntries(rec, req)
	if rec.Code != 200 {
		t.Fatalf("create %d %s", rec.Code, rec.Body.String())
	}
	var created lensEntryWriteResult
	if err := json.Unmarshal(rec.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { removeTestEntry(store, created.EntryID) })

	body, _ = json.Marshal(lensEntryIDRequest{EntryID: created.EntryID})
	req = httptest.NewRequest(http.MethodPost, "/api/research/star-lens/entries/copy", bytes.NewReader(body))
	rec = httptest.NewRecorder()
	d.handleStarLensEntriesCopy(rec, req)
	if rec.Code != 200 {
		t.Fatalf("copy %d %s", rec.Code, rec.Body.String())
	}
	var copied lensEntryWriteResult
	if err := json.Unmarshal(rec.Body.Bytes(), &copied); err != nil {
		t.Fatal(err)
	}
	if copied.EntryID == created.EntryID || copied.SnapshotID != created.SnapshotID || copied.Name != name+" (1)" {
		t.Fatalf("copy %+v vs %+v", copied, created)
	}
	t.Cleanup(func() { removeTestEntry(store, copied.EntryID) })

	body, _ = json.Marshal(lensEntryIDRequest{EntryID: "missing"})
	req = httptest.NewRequest(http.MethodPost, "/api/research/star-lens/entries/copy", bytes.NewReader(body))
	rec = httptest.NewRecorder()
	d.handleStarLensEntriesCopy(rec, req)
	if rec.Code != 400 {
		t.Fatalf("copy missing %d", rec.Code)
	}

	body, _ = json.Marshal(lensEntryIDRequest{EntryID: copied.EntryID})
	req = httptest.NewRequest(http.MethodPost, "/api/research/star-lens/entries/delete", bytes.NewReader(body))
	rec = httptest.NewRecorder()
	d.handleStarLensEntriesDelete(rec, req)
	if rec.Code != 200 {
		t.Fatalf("delete alias %d %s", rec.Code, rec.Body.String())
	}
	if _, err := os.Stat(filepath.Join(savedPopulationDir(), created.SnapshotID+".json")); err != nil {
		t.Fatalf("snapshot gone %v", err)
	}
}

func organizeAll(store *lensStore, moveID, folderID string, order int) []starlens.OrganizeEntry {
	lensSaved.Lock()
	defer lensSaved.Unlock()
	out := make([]starlens.OrganizeEntry, 0, len(store.entries.Entries))
	for _, e := range store.entries.Entries {
		row := starlens.OrganizeEntry{ID: e.ID, FolderID: e.FolderID, Order: e.Order}
		if e.ID == moveID {
			row.FolderID = folderID
			row.Order = order
		}
		out = append(out, row)
	}
	return out
}

func removeTestEntry(store *lensStore, id string) {
	if store == nil || id == "" {
		return
	}
	lensSaved.Lock()
	defer lensSaved.Unlock()
	kept := store.entries.Entries[:0]
	for _, e := range store.entries.Entries {
		if e.ID != id {
			kept = append(kept, e)
		}
	}
	store.entries.Entries = kept
	_ = starlens.WriteEntryIndex(starlens.EntryIndexPath(savedPopulationDir()), store.entries)
}
