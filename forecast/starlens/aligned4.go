package starlens

// Aligned4Fields are the four Schema 3 VWEMA slopes on the Star row.
var Aligned4Fields = []string{"M15.Slope", "H1.Slope", "H4.Slope", "D1.Slope"}

// Aligned4Clauses is one Lens: same_direction on each Aligned-4 field, AND.
func Aligned4Clauses() []Clause {
	out := make([]Clause, len(Aligned4Fields))
	for i, field := range Aligned4Fields {
		out[i] = SameDirection(field)
	}
	return out
}

// IsAligned4 is true when the clause list is exactly those four directional comparisons.
func IsAligned4(clauses []Clause) bool {
	if len(clauses) != len(Aligned4Fields) {
		return false
	}
	seen := map[string]bool{}
	for _, c := range clauses {
		if c.Kind != KindSameDirection {
			return false
		}
		ok := false
		for _, field := range Aligned4Fields {
			if c.Field == field {
				ok = true
				break
			}
		}
		if !ok || seen[c.Field] {
			return false
		}
		seen[c.Field] = true
	}
	return len(seen) == len(Aligned4Fields)
}
