package starlens

const (
	StudyDefinitionVersion = "study-definition.v0"
	StudyResultVersion     = "study-result.v0"
	StudySplitDiscovery    = "discovery"
	StudyUncertaintyWilson = "wilson95"
	StudyQuantileMethod    = "discovery_rank_v1"
	StudyAssignment        = "right_closed_le"

	defaultQuantileCount = 5
	defaultMinBinN       = 50
	defaultMaxUniCand    = 12
	defaultMaxPairCand   = 6
)

// StudyPair is two catalog field IDs.
type StudyPair struct {
	X string `json:"x"`
	Y string `json:"y"`
}

// StudyTransforms are optional signed and quantile settings.
type StudyTransforms struct {
	SideAlign        bool `json:"sideAlign"`
	WithinTfQuantile bool `json:"withinTfQuantile"`
}

// StudyAnalysis are binning and candidate knobs.
type StudyAnalysis struct {
	QuantileCount             int    `json:"quantileCount"`
	MinBinN                   int    `json:"minBinN"`
	MaxUnivariateCandidates   int    `json:"maxUnivariateCandidates"`
	MaxPairCandidates         int    `json:"maxPairCandidates"`
	Uncertainty               string `json:"uncertainty"`
}

// StudyDefinition is study-definition.v0.
type StudyDefinition struct {
	Version     string          `json:"version"`
	ID          string          `json:"id,omitempty"`
	Name        string          `json:"name,omitempty"`
	Description string          `json:"description,omitempty"`
	ASnapshotID string          `json:"aSnapshotId"`
	BSnapshotID string          `json:"bSnapshotId"`
	Provenance  Provenance      `json:"provenance"`
	Split       string          `json:"split"`
	Fields      []string        `json:"fields"`
	Timeframes  []string        `json:"timeframes,omitempty"`
	Pairs       []StudyPair     `json:"pairs"`
	Measurements []string       `json:"measurements,omitempty"`
	Transforms  StudyTransforms `json:"transforms"`
	Analysis    StudyAnalysis   `json:"analysis"`
}

// StudyResult is study-result.v0.
type StudyResult struct {
	Version            string             `json:"version"`
	QuantileMethod     string             `json:"quantileMethod"`
	Assignment         string             `json:"assignment"`
	DefinitionVersion  string             `json:"definitionVersion"`
	DefinitionHash     string             `json:"definitionHash"`
	ASnapshotID        string             `json:"aSnapshotId"`
	BSnapshotID        string             `json:"bSnapshotId"`
	Provenance         Provenance         `json:"provenance"`
	Split              string             `json:"split"`
	HoldoutAt          int64              `json:"holdoutAt"`
	HoldoutDroppedA    int                `json:"nHoldoutDroppedA"`
	HoldoutDroppedB    int                `json:"nHoldoutDroppedB"`
	Overlap            int                `json:"nOverlap"`
	CohortA            StudyCohort        `json:"cohortA"`
	CohortB            StudyCohort        `json:"cohortB"`
	P0Cohort           float64            `json:"p0Cohort"`
	Fields             []StudyFieldResult `json:"fields"`
	Pairs              []StudyPairResult  `json:"pairs"`
	Candidates         []StudyCandidate   `json:"candidates"`
	Warnings           []string           `json:"warnings"`
}

// StudyCohort is Discovery-restricted membership size.
type StudyCohort struct {
	N int `json:"n"`
}

// StudyFieldResult is one catalog field after Discovery.
type StudyFieldResult struct {
	FieldID         string           `json:"fieldId"`
	Timeframe       string           `json:"timeframe"`
	Kind            string           `json:"kind"`
	NOkA            int              `json:"nOkA"`
	NOkB            int              `json:"nOkB"`
	NMissingA       int              `json:"nMissingA"`
	NMissingB       int              `json:"nMissingB"`
	Summary         StudySummary     `json:"summary"`
	QuantileCount   int              `json:"quantileCount"`
	EffectiveBins   int              `json:"effectiveBins"`
	BinMap          []int            `json:"binMap"`
	Edges           []float64        `json:"edges"`
	CollapsedEdges  int              `json:"collapsedEdges"`
	OmitBins        bool             `json:"omitBins,omitempty"`
	Bins            []StudyBin       `json:"bins,omitempty"`
	WithN           int              `json:"withN,omitempty"`
	AgainstN        int              `json:"againstN,omitempty"`
	FlatN           int              `json:"flatN,omitempty"`
	SignDenominator string           `json:"signDenominator,omitempty"` // membership: nOkA+nOkB
}

// StudySummary is pooled OK values (aligned when required).
type StudySummary struct {
	Min    float64 `json:"min"`
	P25    float64 `json:"p25"`
	Median float64 `json:"median"`
	P75    float64 `json:"p75"`
	Max    float64 `json:"max"`
	N      int     `json:"n"`
}

// StudyBin is one effective univariate bin.
type StudyBin struct {
	I         int      `json:"i"`
	Lo        *float64 `json:"lo,omitempty"`
	Hi        *float64 `json:"hi,omitempty"`
	OpenLow   bool     `json:"openLow,omitempty"`
	OpenHigh  bool     `json:"openHigh,omitempty"`
	NA        int      `json:"nA"`
	NB        int      `json:"nB"`
	N         int      `json:"n"`
	ShareA    float64  `json:"shareA"`
	ShareB    float64  `json:"shareB"`
	P         float64  `json:"p"`
	P0        float64  `json:"p0"`
	Lift      float64  `json:"lift"`
	PLo       float64  `json:"pLo"`
	PHi       float64  `json:"pHi"`
	WilsonOK  bool     `json:"wilsonOk"`
	ShareDenA string   `json:"shareDenA"`
	ShareDenB string   `json:"shareDenB"`
	PDen      string   `json:"pDen"`
}

// StudyPairResult is one named field pair.
type StudyPairResult struct {
	XField          string         `json:"xField"`
	YField          string         `json:"yField"`
	NBothOkA        int            `json:"nBothOkA"`
	NBothOkB        int            `json:"nBothOkB"`
	NPairMissingA   int            `json:"nPairMissingA"`
	NPairMissingB   int            `json:"nPairMissingB"`
	P0Pair          float64        `json:"p0Pair"`
	XEffectiveBins  int            `json:"xEffectiveBins"`
	YEffectiveBins  int            `json:"yEffectiveBins"`
	Omit            bool           `json:"omit,omitempty"`
	Cells           []StudyPairCell `json:"cells,omitempty"`
}

// StudyPairCell is one effective-bin × effective-bin cell.
type StudyPairCell struct {
	IX       int     `json:"ix"`
	IY       int     `json:"iy"`
	NA       int     `json:"nA"`
	NB       int     `json:"nB"`
	N        int     `json:"n"`
	P        float64 `json:"p"`
	P0       float64 `json:"p0"`
	Lift     float64 `json:"lift"`
	PLo      float64 `json:"pLo"`
	PHi      float64 `json:"pHi"`
	WilsonOK bool    `json:"wilsonOk"`
	PDen     string  `json:"pDen"`
}

// StudyCandidate is a ranked interval or pair cell.
type StudyCandidate struct {
	Kind          string  `json:"kind"`
	Field         string  `json:"field,omitempty"`
	XField        string  `json:"xField,omitempty"`
	YField        string  `json:"yField,omitempty"`
	EffectiveBin  int     `json:"effectiveBin"`
	IX            int     `json:"ix"`
	IY            int     `json:"iy"`
	NA            int     `json:"nA"`
	NB            int     `json:"nB"`
	N             int     `json:"n"`
	ARetained     float64 `json:"aRetained"`
	BRetained     float64 `json:"bRetained"`
	ARetainedDen  string  `json:"aRetainedDen"`
	BRetainedDen  string  `json:"bRetainedDen"`
	P             float64 `json:"p"`
	P0            float64 `json:"p0"`
	Lift          float64 `json:"lift"`
	PLo           float64 `json:"pLo"`
	PHi           float64 `json:"pHi"`
	PDen          string  `json:"pDen"`
}
