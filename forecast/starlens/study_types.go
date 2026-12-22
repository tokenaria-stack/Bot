package starlens

const (
	StudyDefinitionVersion   = "study-definition.v0"
	StudyDefinitionVersionV1 = "study-definition.v1"
	StudyDefinitionVersionV2 = "study-definition.v2"
	StudyDefinitionVersionV3 = "study-definition.v3"
	StudyResultVersion       = "study-result.v0"
	StudyResultVersionV1     = "study-result.v1"
	StudyResultVersionV2     = "study-result.v2"
	StudyResultVersionV3     = "study-result.v3"

	InteractionMembershipIndependence = "membership_independence"
	InteractionOutcomeLiftProduct     = "outcome_lift_product"
	InteractionOutcomeOddsProduct     = "outcome_odds_product"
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
	Transforms               StudyTransforms `json:"transforms"`
	Analysis                 StudyAnalysis   `json:"analysis"`
	InteractionBaselineKind  string          `json:"interactionBaselineKind,omitempty"`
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
	Omit            bool                `json:"omit,omitempty"`
	Cells           []StudyPairCell     `json:"cells,omitempty"`
	PairValid               *StudyPairValidPool            `json:"pairValid,omitempty"`
	MembershipIndependence  *StudyMembershipIndependence   `json:"membershipIndependence,omitempty"`
	OutcomeLiftProduct      *StudyOutcomeReference         `json:"outcomeLiftProduct,omitempty"`
	OutcomeOddsProduct      *StudyOutcomeReference         `json:"outcomeOddsProduct,omitempty"`
}

// StudyOutcomeReference is an outcome-class reference on exclusive A/B
// pair-valid Stars. It is not occupancy independence and not joint lift.
type StudyOutcomeReference struct {
	Kind          string                 `json:"interactionBaselineKind"`
	N             int                    `json:"n"`
	NDen          string                 `json:"nDen"`
	CohortOverlap int                    `json:"cohortOverlap"`
	PairOverlap   int                    `json:"pairOverlap"`
	P0            float64                `json:"p0"`
	P0Den         string                 `json:"p0Den"`
	O0            *float64               `json:"o0,omitempty"`
	Unavailable   string                 `json:"unavailable,omitempty"`
	X             []StudyOutcomeMarginal `json:"x,omitempty"`
	Y             []StudyOutcomeMarginal `json:"y,omitempty"`
	Cells         []StudyOutcomeRefCell  `json:"cells,omitempty"`
}

type StudyOutcomeMarginal struct {
	I           int      `json:"i"`
	NA          int      `json:"nA"`
	N           int      `json:"n"`
	P           float64  `json:"p"`
	Lift        float64  `json:"lift"`
	WilsonOK    bool     `json:"wilsonOk"`
	Odds        *float64 `json:"odds,omitempty"`
	LR          *float64 `json:"lr,omitempty"`
	Unavailable string   `json:"unavailable,omitempty"`
	PDen        string   `json:"pDen"`
	LiftDen     string   `json:"liftDen,omitempty"`
}

type StudyOutcomeRefCell struct {
	IX             int      `json:"ix"`
	IY             int      `json:"iy"`
	NA             int      `json:"nA"`
	N              int      `json:"n"`
	PObserved      float64  `json:"pObserved"`
	PExpected      *float64 `json:"pExpected,omitempty"`
	Difference     *float64 `json:"difference,omitempty"`
	WilsonOK       bool     `json:"wilsonOk"`
	Unavailable    string   `json:"unavailable,omitempty"`
	PObservedDen   string   `json:"pObservedDen"`
	PExpectedDen   string   `json:"pExpectedDen,omitempty"`
}

// StudyMembershipIndependence is occupancy vs independent bin membership
// on the unique pair-valid pool. It is not an outcome or lift model.
type StudyMembershipIndependence struct {
	Kind         string                 `json:"interactionBaselineKind"`
	N            int                    `json:"n"`
	NDen         string                 `json:"nDen"`
	NX           []int                  `json:"nX"`
	NY           []int                  `json:"nY"`
	NXDen        string                 `json:"nXDen"`
	NYDen        string                 `json:"nYDen"`
	ObservedDen  string                 `json:"observedDen"`
	ExpectedDen  string                 `json:"expectedDen"`
	Unavailable  string                 `json:"unavailable,omitempty"`
	Cells        []StudyOccupancyCell   `json:"cells,omitempty"`
}

// StudyOccupancyCell is one joint bin's observed vs expected unique occupancy.
type StudyOccupancyCell struct {
	IX                 int      `json:"ix"`
	IY                 int      `json:"iy"`
	NObserved          int      `json:"nObserved"`
	NExpected          float64  `json:"nExpected"`
	Difference         float64  `json:"difference"`
	Ratio              *float64 `json:"ratio,omitempty"`
	RatioUnavailable   string   `json:"ratioUnavailable,omitempty"`
}

// StudyPairValidPool is the shared both-OK population for one named pair (V1).
// Joint cells stay on StudyPairResult.Cells; they use this same pool.
// Field-level univariate bins are a different population and must not be substituted.
type StudyPairValidPool struct {
	NA       int                 `json:"nA"`
	NB       int                 `json:"nB"`
	N        int                 `json:"n"`
	NOverlap int                 `json:"nOverlap"`
	NADen    string              `json:"nADen"`
	NBDen    string              `json:"nBDen"`
	NDen     string              `json:"nDen"`
	P0       float64             `json:"p0"`
	P0Den    string              `json:"p0Den"`
	XBins    []StudyPairValidBin `json:"xBins,omitempty"`
	YBins    []StudyPairValidBin `json:"yBins,omitempty"`
}

// StudyPairValidBin is occupancy and target-first rate of one effective bin
// among pair-valid unique Stars only.
type StudyPairValidBin struct {
	I        int     `json:"i"`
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
	NADen    string  `json:"nADen"`
	NBDen    string  `json:"nBDen"`
	NDen     string  `json:"nDen"`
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
