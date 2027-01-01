package server

import (
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"trading_bot/forecast/starlens"
	"trading_bot/market"
)

const (
	lensSourceAll       = "all"
	lensSourceUp        = "up"
	lensSourceDown      = "down"
	lensSourceSurvived  = "survived"
	lensSourceStopFirst = "stop_first"
	lensSourceUnordered = "unordered"
	lensSourceDiscovery = "discovery"
	lensSourceHoldout   = "holdout"
)

type lensStore struct {
	rows    []starlens.Row
	digest  string
	sources map[string]starlens.Population
	saved   []starlens.Population
	entries starlens.EntryIndex
}

var (
	lensOnce  sync.Once
	lensBody  *lensStore
	lensErr   error
	lensSaved sync.Mutex
)

func loadLens() (*lensStore, error) {
	lensOnce.Do(func() {
		lensBody, lensErr = readLens()
	})
	return lensBody, lensErr
}

func readLens() (*lensStore, error) {
	path, err := starlens.FindOutcomeFile()
	if err != nil {
		return nil, err
	}
	digest, rows, err := starlens.ReadOutcomeFile(path)
	if err != nil {
		return nil, err
	}
	if digest != starlens.OutcomeDigest {
		return nil, fmt.Errorf("star lens: outcome digest %s", digest)
	}
	if err := starlens.AttachFrozenCoordinates(rows); err != nil {
		return nil, err
	}
	universe, err := starlens.ResearchUniverse(rows)
	if err != nil {
		return nil, err
	}
	sources := map[string]starlens.Population{lensSourceAll: universe}
	named := []struct {
		id      string
		clauses []starlens.Clause
	}{
		{lensSourceUp, []starlens.Clause{starlens.Side("up")}},
		{lensSourceDown, []starlens.Clause{starlens.Side("down")}},
		{lensSourceSurvived, []starlens.Clause{starlens.Status("survived")}},
		{lensSourceStopFirst, []starlens.Clause{starlens.Status("stop first")}},
		{lensSourceUnordered, []starlens.Clause{starlens.Status("unordered")}},
	}
	for _, item := range named {
		got, err := starlens.Evaluate(universe, rows, item.clauses)
		if err != nil {
			return nil, err
		}
		sources[item.id] = starlens.Population{
			ID:         "source:" + item.id,
			ParentID:   universe.ID,
			Operation:  "source",
			Provenance: universe.Provenance,
			Members:    got.Pass,
		}
	}
	var discovery, holdout []starlens.StarRef
	for _, member := range universe.Members {
		if member.DecisionAt < market.DiscoveryHoldoutAt {
			discovery = append(discovery, member)
		} else {
			holdout = append(holdout, member)
		}
	}
	sources[lensSourceDiscovery] = starlens.Population{
		ID: "source:discovery", ParentID: universe.ID, Operation: "source",
		Provenance: universe.Provenance, Members: discovery,
	}
	sources[lensSourceHoldout] = starlens.Population{
		ID: "source:holdout", ParentID: universe.ID, Operation: "source",
		Provenance: universe.Provenance, Members: holdout,
	}
	store := &lensStore{rows: rows, digest: digest, sources: sources}
	if err := store.loadSaved(); err != nil {
		return nil, err
	}
	return store, nil
}

func (s *lensStore) loadSaved() error {
	dir := filepath.Join(filepath.Dir(inspectionArtifact("star_sl_outcome.json")), "populations")
	entries, err := os.ReadDir(dir)
	if err != nil {
		if os.IsNotExist(err) {
			return nil
		}
		return err
	}
	for _, entry := range entries {
		if entry.IsDir() || entry.Name() == starlens.EntryIndexFile {
			continue
		}
		pop, err := starlens.LoadPopulation(filepath.Join(dir, entry.Name()))
		if err != nil {
			return err
		}
		s.saved = append(s.saved, pop)
	}
	return s.ensureEntries()
}

func (s *lensStore) ensureEntries() error {
	path := starlens.EntryIndexPath(savedPopulationDir())
	rawV := 0
	if body, err := os.ReadFile(path); err == nil {
		var probe struct {
			V int `json:"v"`
		}
		_ = json.Unmarshal(body, &probe)
		rawV = probe.V
	} else if !os.IsNotExist(err) {
		return err
	}
	idx, err := starlens.LoadEntryIndex(path)
	if err != nil {
		return err
	}
	idx, changed, err := starlens.SyncEntryIndex(idx, s.saved, nil)
	if err != nil {
		return err
	}
	if changed || rawV != starlens.EntryIndexVersion {
		if err := starlens.WriteEntryIndex(path, idx); err != nil {
			return err
		}
	}
	s.entries = idx
	return nil
}

func (s *lensStore) evalSource(parentID string) (string, error) {
	uni := s.sources[lensSourceAll]
	if parentID == "" || parentID == uni.ID {
		return lensSourceAll, nil
	}
	for key, pop := range s.sources {
		if pop.ID == parentID {
			return key, nil
		}
	}
	for _, pop := range s.saved {
		if pop.ID == parentID {
			return pop.ID, nil
		}
	}
	return "", fmt.Errorf("star lens: missing parent %s", parentID)
}

func (s *lensStore) snapshotByID(id string) (starlens.Population, bool) {
	for _, pop := range s.saved {
		if pop.ID == id {
			return pop, true
		}
	}
	return starlens.Population{}, false
}

func (s *lensStore) entryByID(id string) (starlens.Entry, int, bool) {
	for i, e := range s.entries.Entries {
		if e.ID == id {
			return e, i, true
		}
	}
	return starlens.Entry{}, -1, false
}

func snapshotRefCount(entries []starlens.Entry, snapshotID string) int {
	n := 0
	for _, e := range entries {
		if e.SnapshotID == snapshotID {
			n++
		}
	}
	return n
}

func lensSavedName(pop starlens.Population) string {
	if n := strings.TrimSpace(pop.Name); n != "" {
		return n
	}
	if starlens.IsAligned4(pop.Clauses) {
		return "Aligned-4"
	}
	return pop.ID
}

func (s *lensStore) parent(id string) (starlens.Population, error) {
	if pop, ok := s.sources[id]; ok {
		return pop, nil
	}
	for _, pop := range s.saved {
		if pop.ID == id {
			return pop, nil
		}
	}
	return starlens.Population{}, fmt.Errorf("star lens: unknown population %s", id)
}

func periodCounts(members []starlens.StarRef) (discovery, holdout int) {
	return starlens.PeriodCounts(members, market.DiscoveryHoldoutAt)
}

type lensSourceInfo struct {
	ID                       string            `json:"id"`
	PopulationID             string            `json:"populationId,omitempty"`
	Name                     string            `json:"name"`
	Count                    int               `json:"count"`
	Discovery                int               `json:"discovery"`
	Holdout                  int               `json:"holdout"`
	ParentID                 string            `json:"parentId,omitempty"`
	Operation                string            `json:"operation"`
	SavedAt                  string            `json:"savedAt,omitempty"`
	Clauses                  []starlens.Clause `json:"clauses,omitempty"`
	Expression               *starlens.Expr    `json:"expression,omitempty"`
	CompareEligible          bool              `json:"compareEligible"`
	CompareUnavailableReason string            `json:"compareUnavailableReason,omitempty"`
}

type lensEntryInfo struct {
	ID                string            `json:"id"`
	Name              string            `json:"name"`
	SnapshotID        string            `json:"snapshotId"`
	FolderID          string            `json:"folderId,omitempty"`
	Order             int               `json:"order"`
	ParentID          string            `json:"parentId,omitempty"`
	EvalParentSource  string            `json:"evalParentSource,omitempty"`
	Clauses           []starlens.Clause `json:"clauses,omitempty"`
	Expression        *starlens.Expr    `json:"expression,omitempty"`
	Count             int               `json:"count"`
	Operation         string            `json:"operation,omitempty"`
	Available         bool              `json:"available"`
	UnavailableReason string            `json:"unavailableReason,omitempty"`
	DescendantCount   int               `json:"descendantCount,omitempty"`
}

func lensSourceName(id string) string {
	switch id {
	case lensSourceAll:
		return "All Stars"
	case lensSourceUp:
		return "Up"
	case lensSourceDown:
		return "Down"
	case lensSourceSurvived:
		return "Survived"
	case lensSourceStopFirst:
		return "Stop First"
	case lensSourceUnordered:
		return "Unordered"
	case lensSourceDiscovery:
		return "Discovery"
	case lensSourceHoldout:
		return "Holdout"
	default:
		return id
	}
}

func (d *DashboardServer) handleStarLensSources(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	store, err := loadLens()
	if err != nil {
		http.Error(w, "star lens artifact missing", http.StatusNotFound)
		return
	}
	order := []string{
		lensSourceAll, lensSourceUp, lensSourceDown,
		lensSourceSurvived, lensSourceStopFirst, lensSourceUnordered,
		lensSourceDiscovery, lensSourceHoldout,
	}
	out := make([]lensSourceInfo, 0, len(order)+len(store.saved))
	for _, id := range order {
		pop := store.sources[id]
		disc, hold := periodCounts(pop.Members)
		ok, reason := false, "unsupported population type"
		if id == lensSourceAll {
			ok, reason = true, ""
		}
		out = append(out, lensSourceInfo{
			ID: id, PopulationID: pop.ID, Name: lensSourceName(id), Count: len(pop.Members),
			Discovery: disc, Holdout: hold, ParentID: pop.ParentID, Operation: pop.Operation,
			CompareEligible: ok, CompareUnavailableReason: reason,
		})
	}
	lensSaved.Lock()
	if err := store.ensureEntries(); err != nil {
		lensSaved.Unlock()
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	saved := append([]starlens.Population(nil), store.saved...)
	entryIdx := store.entries
	lensSaved.Unlock()
	for _, pop := range saved {
		disc, hold := periodCounts(pop.Members)
		name := lensSavedName(pop)
		if name == pop.ID && len(name) > 8 {
			name = name[:8]
		}
		ok, reason := store.compareSourceEligibility(pop, entryIdx)
		info := lensSourceInfo{
			ID: pop.ID, Name: name, Count: len(pop.Members),
			Discovery: disc, Holdout: hold, ParentID: pop.ParentID,
			Operation: pop.Operation, SavedAt: pop.SavedAt,
			Clauses: pop.Clauses, Expression: pop.Expression, CompareEligible: ok, CompareUnavailableReason: reason,
		}
		out = append(out, info)
	}
	entryOut := make([]lensEntryInfo, 0, len(entryIdx.Entries))
	for _, e := range entryIdx.Entries {
		info := lensEntryInfo{
			ID: e.ID, Name: e.Name, SnapshotID: e.SnapshotID, FolderID: e.FolderID, Order: e.Order,
			Available: false, UnavailableReason: "missing snapshot",
		}
		var pop starlens.Population
		ok := false
		for _, p := range saved {
			if p.ID == e.SnapshotID {
				pop, ok = p, true
				break
			}
		}
		if ok {
			info.Available = true
			info.UnavailableReason = ""
			info.ParentID = pop.ParentID
			info.Clauses = pop.Clauses
			info.Expression = pop.Expression
			info.Count = len(pop.Members)
			info.Operation = pop.Operation
			src, err := store.evalSource(pop.ParentID)
			if err != nil {
				info.Available = false
				info.UnavailableReason = "missing parent"
			} else {
				info.EvalParentSource = src
			}
		}
		info.DescendantCount = starlens.CountDescendantSnapshots(saved, e.SnapshotID)
		entryOut = append(entryOut, info)
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{
		"outcomeDigest":      store.digest,
		"holdoutAt":          market.DiscoveryHoldoutAt,
		"folders":            entryIdx.Folders,
		"populations":        out,
		"entries":            entryOut,
		"retiredSnapshotIDs": entryIdx.RetiredSnapshotIDs,
	})
}

func (d *DashboardServer) handleStarLensCatalog(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	if _, err := loadLens(); err != nil {
		http.Error(w, "star lens artifact missing", http.StatusNotFound)
		return
	}
	cat := starlens.ResearchCatalog()
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{
		"count":       len(cat),
		"coordinates": cat,
	})
}

type lensEvalRequest struct {
	Source            string            `json:"source"`
	Clauses           []starlens.Clause `json:"clauses"`
	Expression        *starlens.Expr    `json:"expression,omitempty"`
	SelectedField     string            `json:"selectedField"`
	ViewFrom          int64             `json:"viewFrom"`
	ViewTo            int64             `json:"viewTo"`
	ValidationContext string            `json:"validationContext,omitempty"`
}

type lensHistBin struct {
	From     float64 `json:"from"`
	To       float64 `json:"to"`
	Count    int     `json:"count"`
	OpenLow  bool    `json:"openLow,omitempty"`
	OpenHigh bool    `json:"openHigh,omitempty"`
}

type lensNumberWire struct {
	Field    string        `json:"field"`
	Base     int           `json:"base"`
	Missing  int           `json:"missing"`
	Observed int           `json:"observed"`
	Min      float64       `json:"min"`
	Max      float64       `json:"max"`
	RangeOK  bool          `json:"rangeOk"`
	Hist     []lensHistBin `json:"hist"`
}

type lensEventWire struct {
	Name       string  `json:"name"`
	Base       int     `json:"base"`
	Reached    int     `json:"reached"`
	NotReached int     `json:"notReached"`
	Undefined  int     `json:"undefined"`
	Rate       float64 `json:"rate"`
	RateOK     bool    `json:"rateOk"`
}

func wireNumber(field string, pic starlens.NumberPicture) (lensNumberWire, error) {
	out := lensNumberWire{Field: field, Base: pic.Base, Missing: pic.Missing, Observed: len(pic.Values)}
	if len(pic.Values) == 0 {
		return out, nil
	}
	out.Min, out.Max = pic.Values[0], pic.Values[0]
	for _, v := range pic.Values {
		if v < out.Min {
			out.Min = v
		}
		if v > out.Max {
			out.Max = v
		}
	}
	out.RangeOK = true
	hist, err := starlens.DisplayHistogram(pic.Values)
	if err != nil {
		return out, err
	}
	out.Hist = make([]lensHistBin, len(hist))
	sum := 0
	for i, b := range hist {
		out.Hist[i] = lensHistBin{From: b.From, To: b.To, Count: b.Count, OpenLow: b.OpenLow, OpenHigh: b.OpenHigh}
		sum += b.Count
	}
	if sum != out.Observed {
		return out, fmt.Errorf("starlens: histogram sum %d observed %d", sum, out.Observed)
	}
	return out, nil
}

func wireEvent(name string, pic starlens.EventPicture) lensEventWire {
	return lensEventWire{
		Name: name, Base: pic.Base, Reached: pic.Reached, NotReached: pic.NotReached,
		Undefined: pic.Undefined, Rate: pic.Rate, RateOK: pic.RateOK,
	}
}

func (d *DashboardServer) handleStarLensStepsPreview(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	var c starlens.Clause
	if err := json.NewDecoder(r.Body).Decode(&c); err != nil {
		http.Error(w, "bad request", http.StatusBadRequest)
		return
	}
	c.Kind = starlens.KindRSXExtremeSteps
	if c.Interval == "" {
		c.Interval = "15m"
	}
	if c.N < 1 {
		c.N = 8
	}
	if c.SearchBars < c.N+2 {
		c.SearchBars = c.N + 2
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{"samples": starlens.ClassifyStepsPreview(c)})
}

func (d *DashboardServer) handleStarLensEvaluate(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	store, err := loadLens()
	if err != nil {
		http.Error(w, "star lens artifact missing", http.StatusNotFound)
		return
	}
	var req lensEvalRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "bad request", http.StatusBadRequest)
		return
	}
	if req.Source == "" {
		req.Source = lensSourceAll
	}
	parent, err := store.parent(req.Source)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	ctx, err := starlens.NormalizeValidationContext(req.ValidationContext)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	expr, clauses, err := requestExprContext(req.Expression, req.Clauses, ctx)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	src := lensSourceFor(clauses)
	got, err := starlens.EvaluateExprSourceContext(parent, store.rows, expr, src, ctx)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	result := got.Result
	fields := []string{
		starlens.FieldMFEATR, starlens.FieldMAEATR,
		starlens.FieldMFEPercent, starlens.FieldMAEPercent,
	}
	numbers := make([]lensNumberWire, 0, len(fields))
	for _, field := range fields {
		pic, err := result.NumberPicture(field)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		wire, err := wireNumber(field, pic)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		numbers = append(numbers, wire)
	}
	if req.SelectedField != "" {
		extra := true
		for _, field := range fields {
			if field == req.SelectedField {
				extra = false
				break
			}
		}
		if extra {
			pic, err := result.NumberPicture(req.SelectedField)
			if err != nil {
				http.Error(w, err.Error(), http.StatusBadRequest)
				return
			}
			wire, err := wireNumber(req.SelectedField, pic)
			if err != nil {
				http.Error(w, err.Error(), http.StatusInternalServerError)
				return
			}
			numbers = append(numbers, wire)
		}
	}
	r1, err := result.RPicture(1)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	r2, err := result.RPicture(2)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	r3, err := result.RPicture(3)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	discPop, holdPop := periodCounts(parent.Members)
	discPass, holdPass := periodCounts(result.Pass)
	view := 0
	if req.ViewTo > req.ViewFrom {
		view = starlens.ViewCount(result.Pass, req.ViewFrom, req.ViewTo)
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{
		"source":        req.Source,
		"parentId":      parent.ID,
		"population":    result.Population,
		"lensPass":      result.LensPass,
		"chartView":     view,
		"discovery":     discPop,
		"holdout":       holdPop,
		"passDiscovery": discPass,
		"passHoldout":   holdPass,
		"numbers":       numbers,
		"events": []lensEventWire{
			wireEvent("1R / 0.15", r1),
			wireEvent("2R / 0.15", r2),
			wireEvent("3R / 0.15", r3),
			wireEvent("stop / 0.15", result.StopPicture()),
		},
		"status":   result.StatusPicture().Counts,
		"pass":     result.Pass,
		"nodes":    got.Nodes,
		"retained": retainedPct(result.LensPass, result.Population),
	})
}

func retainedPct(pass, parent int) float64 {
	if parent <= 0 {
		return 0
	}
	return 100 * float64(pass) / float64(parent)
}

func requestExpr(expr *starlens.Expr, clauses []starlens.Clause) (starlens.Expr, []starlens.Clause, error) {
	return requestExprContext(expr, clauses, starlens.ContextLens)
}

func requestExprContext(expr *starlens.Expr, clauses []starlens.Clause, ctx string) (starlens.Expr, []starlens.Clause, error) {
	ctx, err := starlens.NormalizeValidationContext(ctx)
	if err != nil {
		return starlens.Expr{}, nil, err
	}
	if expr != nil {
		if err := exprValidateContext(*expr, ctx); err != nil {
			return starlens.Expr{}, nil, err
		}
		flat := expr.Flatten()
		return *expr, flat, nil
	}
	got := starlens.ExprFromClauses(clauses)
	if err := exprValidateContext(got, ctx); err != nil {
		return starlens.Expr{}, nil, err
	}
	return got, clauses, nil
}

func exprValidateContext(expr starlens.Expr, ctx string) error {
	if ctx == starlens.ContextStrategyEntry {
		return expr.ValidateStrategyEntry()
	}
	return nil
}

type lensExplainRequest struct {
	Source            string            `json:"source"`
	Clauses           []starlens.Clause `json:"clauses"`
	Expression        *starlens.Expr    `json:"expression,omitempty"`
	Index             int               `json:"index"`
	ValidationContext string            `json:"validationContext,omitempty"`
}

func (d *DashboardServer) handleStarLensExplain(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	store, err := loadLens()
	if err != nil {
		http.Error(w, "star lens artifact missing", http.StatusNotFound)
		return
	}
	var req lensExplainRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "bad request", http.StatusBadRequest)
		return
	}
	if req.Source == "" {
		req.Source = lensSourceAll
	}
	parent, err := store.parent(req.Source)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	if req.Index < 0 || req.Index >= len(store.rows) {
		http.Error(w, "bad index", http.StatusBadRequest)
		return
	}
	row := store.rows[req.Index]
	ctx, err := starlens.NormalizeValidationContext(req.ValidationContext)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	expr, clauses, err := requestExprContext(req.Expression, req.Clauses, ctx)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	root, views, nodes, err := starlens.ExplainExprContext(row, expr, lensSourceFor(clauses), ctx)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	inParent := starlens.InParent(parent, row)
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{
		"index":      row.Index,
		"decisionAt": row.DecisionAt,
		"side":       row.Side,
		"source":     req.Source,
		"parentId":   parent.ID,
		"inParent":   inParent,
		"inLens":     inParent && root == starlens.VerdictPass,
		"root":       root,
		"clauses":    views,
		"nodes":      nodes,
	})
}

type lensSaveRequest struct {
	Source     string            `json:"source"`
	Clauses    []starlens.Clause `json:"clauses"`
	Expression *starlens.Expr    `json:"expression,omitempty"`
	Name       string            `json:"name"`
}

type lensSaveResult struct {
	starlens.Population
	AlreadySaved bool `json:"alreadySaved,omitempty"`
}

type lensRenameRequest struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

type lensCompareRequest struct {
	A string `json:"a"`
	B string `json:"b"`
}

type lensCompareSideWire struct {
	ID          string           `json:"id"`
	Name        string           `json:"name"`
	ParentID    string           `json:"parentId,omitempty"`
	Operation   string           `json:"operation"`
	Count       int              `json:"count"`
	Discovery   int              `json:"discovery"`
	Holdout     int              `json:"holdout"`
	Retention   float64          `json:"retention,omitempty"`
	RetentionOK bool             `json:"retentionOk"`
	Numbers     []lensNumberWire `json:"numbers"`
	Events      []lensEventWire  `json:"events"`
	Status      map[string]int   `json:"status"`
}

func (s *lensStore) compareSourceEligibility(pop starlens.Population, idx starlens.EntryIndex) (bool, string) {
	if starlens.IsRetired(idx, pop.ID) {
		return false, "retired snapshot"
	}
	return s.compareEligibility(pop)
}

func (s *lensStore) compareEligibility(pop starlens.Population) (bool, string) {
	uni := s.sources[lensSourceAll]
	if pop.Operation == "universe" || pop.ID == uni.ID {
		return true, ""
	}
	if pop.Operation != "lens" {
		return false, "unsupported population type"
	}
	if pop.Provenance != uni.Provenance {
		return false, "incompatible provenance"
	}
	parent, err := s.compareParentOf(pop)
	if err != nil || (pop.ParentID != "" && parent == nil) {
		return false, "missing parent"
	}
	return true, ""
}

func (s *lensStore) resolveCompare(id string) (starlens.Population, error) {
	if id == "" {
		return starlens.Population{}, fmt.Errorf("star lens: unknown population")
	}
	uni := s.sources[lensSourceAll]
	if id == lensSourceAll || id == uni.ID {
		return uni, nil
	}
	switch id {
	case lensSourceUp, lensSourceDown, lensSourceSurvived, lensSourceStopFirst,
		lensSourceUnordered, lensSourceDiscovery, lensSourceHoldout:
		return starlens.Population{}, fmt.Errorf("star lens: unsupported source %s", id)
	}
	if len(id) > 7 && id[:7] == "source:" {
		return starlens.Population{}, fmt.Errorf("star lens: unsupported source %s", id)
	}
	lensSaved.Lock()
	defer lensSaved.Unlock()
	for _, pop := range s.saved {
		if pop.ID == id {
			if pop.Operation != "lens" {
				return starlens.Population{}, fmt.Errorf("star lens: unsupported source %s", id)
			}
			return pop, nil
		}
	}
	return starlens.Population{}, fmt.Errorf("star lens: unknown population %s", id)
}

func compareSideName(reqID string, pop starlens.Population) string {
	if reqID == lensSourceAll || pop.Operation == "universe" {
		return lensSourceName(lensSourceAll)
	}
	name := lensSavedName(pop)
	if name == pop.ID && len(name) > 8 {
		return name[:8]
	}
	return name
}

func (s *lensStore) compareParentOf(child starlens.Population) (*starlens.Population, error) {
	if child.ParentID == "" {
		return nil, nil
	}
	uni := s.sources[lensSourceAll]
	if child.ParentID == uni.ID {
		p := uni
		return &p, nil
	}
	for _, pop := range s.sources {
		if pop.ID == child.ParentID {
			p := pop
			return &p, nil
		}
	}
	lensSaved.Lock()
	defer lensSaved.Unlock()
	for _, pop := range s.saved {
		if pop.ID == child.ParentID {
			p := pop
			return &p, nil
		}
	}
	return nil, fmt.Errorf("star lens: missing parent %s", child.ParentID)
}

func wireCompareSide(view starlens.SideView) (lensCompareSideWire, error) {
	out := lensCompareSideWire{
		ID: view.ID, ParentID: view.ParentID, Operation: view.Operation,
		Count: view.Count, Discovery: view.Discovery, Holdout: view.Holdout,
		RetentionOK: view.RetentionOK,
	}
	if view.RetentionOK {
		out.Retention = view.Retention
	}
	fields := []struct {
		id  string
		pic starlens.NumberPicture
	}{
		{starlens.FieldMFEATR, view.MFEATR},
		{starlens.FieldMAEATR, view.MAEATR},
		{starlens.FieldMFEPercent, view.MFEPercent},
		{starlens.FieldMAEPercent, view.MAEPercent},
	}
	out.Numbers = make([]lensNumberWire, 0, len(fields))
	for _, field := range fields {
		wire, err := wireNumber(field.id, field.pic)
		if err != nil {
			return lensCompareSideWire{}, err
		}
		out.Numbers = append(out.Numbers, wire)
	}
	out.Events = []lensEventWire{
		wireEvent("1R / 0.15", view.R1),
		wireEvent("2R / 0.15", view.R2),
		wireEvent("3R / 0.15", view.R3),
		wireEvent("stop / 0.15", view.Stop),
	}
	out.Status = view.Status.Counts
	return out, nil
}

func (d *DashboardServer) handleStarLensCompare(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	store, err := loadLens()
	if err != nil {
		http.Error(w, "star lens artifact missing", http.StatusNotFound)
		return
	}
	var req lensCompareRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "bad request", http.StatusBadRequest)
		return
	}
	if req.A == req.B {
		http.Error(w, "star lens: duplicate population", http.StatusBadRequest)
		return
	}
	left, err := store.resolveCompare(req.A)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	right, err := store.resolveCompare(req.B)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	if left.ID == right.ID {
		http.Error(w, "star lens: duplicate population", http.StatusBadRequest)
		return
	}
	parentA, err := store.compareParentOf(left)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	parentB, err := store.compareParentOf(right)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	got, err := starlens.Compare(left, right, parentA, parentB, store.rows, market.DiscoveryHoldoutAt)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	sideA, err := wireCompareSide(got.A)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	sideB, err := wireCompareSide(got.B)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	sideA.Name = compareSideName(req.A, left)
	sideB.Name = compareSideName(req.B, right)
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{
		"a":            sideA,
		"b":            sideB,
		"intersection": got.Intersection,
		"aOnly":        got.AOnly,
		"bOnly":        got.BOnly,
	})
}

func (d *DashboardServer) handleStarLensSave(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	store, err := loadLens()
	if err != nil {
		http.Error(w, "star lens artifact missing", http.StatusNotFound)
		return
	}
	var req lensSaveRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "bad request", http.StatusBadRequest)
		return
	}
	name, err := starlens.NormalizeName(req.Name)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	parent, err := store.parent(req.Source)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	dir := filepath.Join(filepath.Dir(inspectionArtifact("star_sl_outcome.json")), "populations")
	tmp, err := os.CreateTemp(os.TempDir(), "star-lens-*.json")
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	_ = tmp.Close()
	expr, clauses, err := requestExpr(req.Expression, req.Clauses)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	src := lensSourceFor(clauses)
	child, err := starlens.SaveChildExprSource(parent, store.rows, expr, tmp.Name(), time.Now().UTC(), name, src)
	if err != nil {
		_ = os.Remove(tmp.Name())
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	if err := starlens.CertifySource(parent, store.rows, child, src); err != nil {
		_ = os.Remove(tmp.Name())
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	dest, err := savedPopulationFile(dir, child.ID)
	if err != nil {
		_ = os.Remove(tmp.Name())
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	body, err := os.ReadFile(tmp.Name())
	_ = os.Remove(tmp.Name())
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	if _, err := os.Stat(dest); err == nil {
		existing, loadErr := starlens.LoadPopulation(dest)
		if loadErr != nil {
			http.Error(w, loadErr.Error(), http.StatusInternalServerError)
			return
		}
		rememberSaved(store, existing)
		writeSaveResult(w, existing, true)
		return
	}
	if err := os.WriteFile(dest, body, 0o644); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	rememberSaved(store, child)
	writeSaveResult(w, child, false)
}

func writeSaveResult(w http.ResponseWriter, pop starlens.Population, already bool) {
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(lensSaveResult{Population: pop, AlreadySaved: already})
}

func savedPopulationDir() string {
	return filepath.Join(filepath.Dir(inspectionArtifact("star_sl_outcome.json")), "populations")
}

func savedPopulationFile(dir, id string) (string, error) {
	if id == "" || id == "." || id == ".." || strings.ContainsAny(id, `/\`) || filepath.Base(id) != id {
		return "", fmt.Errorf("star lens: invalid population id")
	}
	return filepath.Join(dir, id+".json"), nil
}

func (d *DashboardServer) handleStarLensRename(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	store, err := loadLens()
	if err != nil {
		http.Error(w, "star lens artifact missing", http.StatusNotFound)
		return
	}
	var req lensRenameRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "bad request", http.StatusBadRequest)
		return
	}
	uni := store.sources[lensSourceAll]
	if req.ID == "" || req.ID == lensSourceAll || req.ID == uni.ID {
		http.Error(w, "star lens: universe cannot be renamed", http.StatusBadRequest)
		return
	}
	if _, ok := store.sources[req.ID]; ok {
		http.Error(w, "star lens: built-in source cannot be renamed", http.StatusBadRequest)
		return
	}
	if strings.HasPrefix(req.ID, "source:") {
		http.Error(w, "star lens: built-in source cannot be renamed", http.StatusBadRequest)
		return
	}
	dest, err := savedPopulationFile(savedPopulationDir(), req.ID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	found := false
	lensSaved.Lock()
	for _, pop := range store.saved {
		if pop.ID == req.ID {
			found = true
			if pop.Operation != "lens" {
				lensSaved.Unlock()
				http.Error(w, "star lens: only saved children can be renamed", http.StatusBadRequest)
				return
			}
			break
		}
	}
	lensSaved.Unlock()
	if !found {
		http.Error(w, "star lens: unknown population", http.StatusBadRequest)
		return
	}
	child, err := starlens.RenamePopulation(dest, req.Name)
	if err != nil {
		if os.IsNotExist(err) {
			http.Error(w, "star lens: unknown population", http.StatusBadRequest)
			return
		}
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	rememberSaved(store, child)
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]string{"id": child.ID, "name": child.Name})
}

type lensEntryWriteRequest struct {
	Source     string            `json:"source"`
	Clauses    []starlens.Clause `json:"clauses"`
	Expression *starlens.Expr    `json:"expression,omitempty"`
	Name       string            `json:"name"`
	Anyway     bool              `json:"anyway"`
}

type lensEntryUpdateRequest struct {
	EntryID    string            `json:"entryId"`
	Source     string            `json:"source"`
	Clauses    []starlens.Clause `json:"clauses"`
	Expression *starlens.Expr    `json:"expression,omitempty"`
	Name       string            `json:"name"`
}

type lensEntryWriteResult struct {
	EntryID         string `json:"entryId"`
	Name            string `json:"name"`
	SnapshotID      string `json:"snapshotId"`
	AlreadySnapshot bool   `json:"alreadySnapshot,omitempty"`
}

type lensOrganizeRequest struct {
	Folders []starlens.Folder        `json:"folders"`
	Entries []starlens.OrganizeEntry `json:"entries"`
}

func (d *DashboardServer) handleStarLensEntriesOrganize(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	store, err := loadLens()
	if err != nil {
		http.Error(w, "star lens artifact missing", http.StatusNotFound)
		return
	}
	var req lensOrganizeRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "bad request", http.StatusBadRequest)
		return
	}
	if req.Folders == nil {
		req.Folders = []starlens.Folder{}
	}
	if req.Entries == nil {
		req.Entries = []starlens.OrganizeEntry{}
	}
	lensSaved.Lock()
	defer lensSaved.Unlock()
	if err := store.ensureEntries(); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	before := append([]starlens.Entry(nil), store.entries.Entries...)
	next, err := starlens.ApplyOrganize(store.entries, req.Folders, req.Entries)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	for i := range before {
		found := false
		for _, e := range next.Entries {
			if e.ID != before[i].ID {
				continue
			}
			found = true
			if e.SnapshotID != before[i].SnapshotID || e.Name != before[i].Name {
				http.Error(w, "star lens: organize cannot change identity", http.StatusBadRequest)
				return
			}
			break
		}
		if !found {
			http.Error(w, "star lens: organize dropped an entry", http.StatusBadRequest)
			return
		}
	}
	dir := savedPopulationDir()
	if err := starlens.WriteEntryIndex(starlens.EntryIndexPath(dir), next); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	store.entries = next
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{
		"folders": next.Folders,
		"entries": next.Entries,
	})
}

type lensEntryIDRequest struct {
	EntryID string `json:"entryId"`
}

func (d *DashboardServer) handleStarLensEntriesCopy(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	store, err := loadLens()
	if err != nil {
		http.Error(w, "star lens artifact missing", http.StatusNotFound)
		return
	}
	var req lensEntryIDRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.EntryID == "" {
		http.Error(w, "bad request", http.StatusBadRequest)
		return
	}
	lensSaved.Lock()
	defer lensSaved.Unlock()
	if err := store.ensureEntries(); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	next, ent, err := starlens.CopyEntry(store.entries, req.EntryID, nil)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	if err := starlens.WriteEntryIndex(starlens.EntryIndexPath(savedPopulationDir()), next); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	store.entries = next
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(lensEntryWriteResult{
		EntryID: ent.ID, Name: ent.Name, SnapshotID: ent.SnapshotID, AlreadySnapshot: true,
	})
}

func (d *DashboardServer) handleStarLensEntriesDelete(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	store, err := loadLens()
	if err != nil {
		http.Error(w, "star lens artifact missing", http.StatusNotFound)
		return
	}
	var req lensEntryIDRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.EntryID == "" {
		http.Error(w, "bad request", http.StatusBadRequest)
		return
	}
	lensSaved.Lock()
	defer lensSaved.Unlock()
	if err := store.ensureEntries(); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	ent, _, ok := store.entryByID(req.EntryID)
	if !ok {
		http.Error(w, "star lens: unknown entry", http.StatusBadRequest)
		return
	}
	desc := starlens.CountDescendantSnapshots(store.saved, ent.SnapshotID)
	next, err := starlens.DeleteEntry(store.entries, req.EntryID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	if err := starlens.WriteEntryIndex(starlens.EntryIndexPath(savedPopulationDir()), next); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	store.entries = next
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{
		"entryId":         ent.ID,
		"retired":         starlens.IsRetired(next, ent.SnapshotID),
		"descendantCount": desc,
	})
}

func writeEntryConflict(w http.ResponseWriter, code, existing, message string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusConflict)
	_ = json.NewEncoder(w).Encode(map[string]string{
		"code": code, "existingName": existing, "message": message,
	})
}

func (d *DashboardServer) handleStarLensEntries(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	store, err := loadLens()
	if err != nil {
		http.Error(w, "star lens artifact missing", http.StatusNotFound)
		return
	}
	var req lensEntryWriteRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "bad request", http.StatusBadRequest)
		return
	}
	if req.Source == "" {
		req.Source = lensSourceAll
	}
	parent, err := store.parent(req.Source)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	expr, clauses, err := requestExpr(req.Expression, req.Clauses)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	snapID, err := starlens.ChildIDExpr(parent, expr)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	lensSaved.Lock()
	defer lensSaved.Unlock()
	if err := store.ensureEntries(); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	plan, err := starlens.PlanSave(store.entries.Entries, req.Name, snapID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	if plan.Kind == starlens.SaveKindSameNameAndDef && !req.Anyway {
		writeEntryConflict(w, string(plan.Kind), plan.ExistingName, "The same Name and Conditions already exist.")
		return
	}
	if plan.Kind == starlens.SaveKindSameDefinition && !req.Anyway {
		writeEntryConflict(w, string(plan.Kind), plan.ExistingName,
			"The same Conditions in Population '"+plan.ExistingName+"' already exist.")
		return
	}
	dir := savedPopulationDir()
	dest, err := savedPopulationFile(dir, snapID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	src := lensSourceFor(clauses)
	child, created, err := starlens.EnsureChildExpr(parent, store.rows, expr, dest, time.Now().UTC(), plan.AssignedName, src)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	if created {
		if err := starlens.CertifySource(parent, store.rows, child, src); err != nil {
			_ = os.Remove(dest)
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
	}
	id, err := starlens.NewEntryID()
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	order := starlens.NextOrderInFolder(store.entries.Entries, "")
	ent := starlens.Entry{ID: id, Name: plan.AssignedName, SnapshotID: child.ID, FolderID: "", Order: order}
	store.entries.Entries = append(store.entries.Entries, ent)
	store.entries = starlens.UnretireSnapshot(store.entries, child.ID)
	if err := starlens.WriteEntryIndex(starlens.EntryIndexPath(dir), store.entries); err != nil {
		store.entries.Entries = store.entries.Entries[:len(store.entries.Entries)-1]
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	for i, pop := range store.saved {
		if pop.ID == child.ID {
			store.saved[i] = child
			child = store.saved[i]
			goto wrote
		}
	}
	store.saved = append(store.saved, child)
wrote:
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(lensEntryWriteResult{
		EntryID: ent.ID, Name: ent.Name, SnapshotID: child.ID, AlreadySnapshot: !created,
	})
}

func (d *DashboardServer) handleStarLensEntryUpdate(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	store, err := loadLens()
	if err != nil {
		http.Error(w, "star lens artifact missing", http.StatusNotFound)
		return
	}
	var req lensEntryUpdateRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "bad request", http.StatusBadRequest)
		return
	}
	cleaned, err := starlens.NormalizeName(req.Name)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	if req.Source == "" {
		req.Source = lensSourceAll
	}
	parent, err := store.parent(req.Source)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	expr, clauses, err := requestExpr(req.Expression, req.Clauses)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	snapID, err := starlens.ChildIDExpr(parent, expr)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	lensSaved.Lock()
	defer lensSaved.Unlock()
	if err := store.ensureEntries(); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	ent, idx, ok := store.entryByID(req.EntryID)
	if !ok {
		http.Error(w, "star lens: unknown entry", http.StatusBadRequest)
		return
	}
	for _, e := range store.entries.Entries {
		if e.ID != ent.ID && e.Name == cleaned {
			http.Error(w, "star lens: name is already used", http.StatusBadRequest)
			return
		}
	}
	dir := savedPopulationDir()
	nameOnly := ent.SnapshotID == snapID
	if nameOnly {
		store.entries.Entries[idx].Name = cleaned
		if err := starlens.WriteEntryIndex(starlens.EntryIndexPath(dir), store.entries); err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		if snapshotRefCount(store.entries.Entries, ent.SnapshotID) == 1 {
			dest, err := savedPopulationFile(dir, ent.SnapshotID)
			if err == nil {
				if child, err := starlens.RenamePopulation(dest, cleaned); err == nil {
					for i, pop := range store.saved {
						if pop.ID == child.ID {
							store.saved[i] = child
							break
						}
					}
				}
			}
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(lensEntryWriteResult{
			EntryID: ent.ID, Name: cleaned, SnapshotID: ent.SnapshotID, AlreadySnapshot: true,
		})
		return
	}
	dest, err := savedPopulationFile(dir, snapID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	src := lensSourceFor(clauses)
	child, created, err := starlens.EnsureChildExpr(parent, store.rows, expr, dest, time.Now().UTC(), cleaned, src)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	if created {
		if err := starlens.CertifySource(parent, store.rows, child, src); err != nil {
			_ = os.Remove(dest)
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
	}
	oldSnap := ent.SnapshotID
	store.entries.Entries[idx].Name = cleaned
	store.entries.Entries[idx].SnapshotID = child.ID
	store.entries = starlens.RetireIfUnreferenced(store.entries, oldSnap)
	store.entries = starlens.UnretireSnapshot(store.entries, child.ID)
	if err := starlens.WriteEntryIndex(starlens.EntryIndexPath(dir), store.entries); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	found := false
	for i, pop := range store.saved {
		if pop.ID == child.ID {
			store.saved[i] = child
			found = true
			break
		}
	}
	if !found {
		store.saved = append(store.saved, child)
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(lensEntryWriteResult{
		EntryID: ent.ID, Name: cleaned, SnapshotID: child.ID, AlreadySnapshot: !created,
	})
}

func rememberSaved(store *lensStore, child starlens.Population) {
	lensSaved.Lock()
	defer lensSaved.Unlock()
	for i, pop := range store.saved {
		if pop.ID == child.ID {
			store.saved[i] = child
			return
		}
	}
	store.saved = append(store.saved, child)
}
