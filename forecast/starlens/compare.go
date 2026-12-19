package starlens

import "fmt"

// SideView is one population in a two-sided comparison.
// RetentionOK is false when there is no parent (Universe).
type SideView struct {
	ID          string
	ParentID    string
	Operation   string
	Count       int
	Discovery   int
	Holdout     int
	Retention   float64
	RetentionOK bool
	MFEATR      NumberPicture
	MAEATR      NumberPicture
	MFEPercent  NumberPicture
	MAEPercent  NumberPicture
	R1          EventPicture
	R2          EventPicture
	R3          EventPicture
	Stop        EventPicture
	Status      StatusPicture
}

// Comparison is stored membership of two populations plus existing pictures.
type Comparison struct {
	A             SideView
	B             SideView
	Intersection  int
	AOnly         int
	BOnly         int
}

// PeriodCounts splits members on the existing holdout wall.
// DecisionAt < holdoutAt is discovery. The rest is holdout.
func PeriodCounts(members []StarRef, holdoutAt int64) (discovery, holdout int) {
	for _, member := range members {
		if member.DecisionAt < holdoutAt {
			discovery++
		} else {
			holdout++
		}
	}
	return discovery, holdout
}

// Compare joins two stored populations on StarRef identity.
// Membership is not reevaluated. Pictures use Evaluate with no clauses.
// parentA / parentB are required when that side has a ParentID.
func Compare(a, b Population, parentA, parentB *Population, table []Row, holdoutAt int64) (Comparison, error) {
	if a.ID == "" || b.ID == "" {
		return Comparison{}, fmt.Errorf("starlens: compare needs two population ids")
	}
	if a.ID == b.ID {
		return Comparison{}, fmt.Errorf("starlens: duplicate population %s", a.ID)
	}
	if a.Provenance != b.Provenance {
		return Comparison{}, fmt.Errorf("starlens: provenance differs")
	}
	left, err := sideView(a, parentA, table, holdoutAt)
	if err != nil {
		return Comparison{}, err
	}
	right, err := sideView(b, parentB, table, holdoutAt)
	if err != nil {
		return Comparison{}, err
	}
	inter, aOnly, bOnly := refSets(a.Members, b.Members)
	return Comparison{
		A: left, B: right,
		Intersection: inter, AOnly: aOnly, BOnly: bOnly,
	}, nil
}

func sideView(pop Population, parent *Population, table []Row, holdoutAt int64) (SideView, error) {
	view := SideView{
		ID: pop.ID, ParentID: pop.ParentID, Operation: pop.Operation,
		Count: len(pop.Members),
	}
	view.Discovery, view.Holdout = PeriodCounts(pop.Members, holdoutAt)
	if pop.ParentID != "" {
		if parent == nil {
			return SideView{}, fmt.Errorf("starlens: missing parent %s", pop.ParentID)
		}
		if parent.ID != pop.ParentID {
			return SideView{}, fmt.Errorf("starlens: parent id %s", parent.ID)
		}
		if parent.Provenance != pop.Provenance {
			return SideView{}, fmt.Errorf("starlens: parent provenance differs")
		}
		if len(parent.Members) == 0 {
			return SideView{}, fmt.Errorf("starlens: parent %s has no members", parent.ID)
		}
		view.Retention = float64(len(pop.Members)) / float64(len(parent.Members))
		view.RetentionOK = true
	}
	result, err := Evaluate(pop, table, nil)
	if err != nil {
		return SideView{}, err
	}
	if err := attachPictures(&view, result); err != nil {
		return SideView{}, err
	}
	return view, nil
}

func attachPictures(view *SideView, result Result) error {
	var err error
	if view.MFEATR, err = result.NumberPicture(FieldMFEATR); err != nil {
		return err
	}
	if view.MAEATR, err = result.NumberPicture(FieldMAEATR); err != nil {
		return err
	}
	if view.MFEPercent, err = result.NumberPicture(FieldMFEPercent); err != nil {
		return err
	}
	if view.MAEPercent, err = result.NumberPicture(FieldMAEPercent); err != nil {
		return err
	}
	if view.R1, err = result.RPicture(1); err != nil {
		return err
	}
	if view.R2, err = result.RPicture(2); err != nil {
		return err
	}
	if view.R3, err = result.RPicture(3); err != nil {
		return err
	}
	view.Stop = result.StopPicture()
	view.Status = result.StatusPicture()
	return nil
}

func refSets(a, b []StarRef) (inter, aOnly, bOnly int) {
	inB := make(map[StarRef]struct{}, len(b))
	for _, m := range b {
		inB[m] = struct{}{}
	}
	inA := make(map[StarRef]struct{}, len(a))
	for _, m := range a {
		inA[m] = struct{}{}
		if _, ok := inB[m]; ok {
			inter++
		} else {
			aOnly++
		}
	}
	for _, m := range b {
		if _, ok := inA[m]; !ok {
			bOnly++
		}
	}
	return inter, aOnly, bOnly
}
