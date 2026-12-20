package starlens

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

const (
	EntryIndexFile    = "entries.json"
	entryIndexVersion = 1
)

// Entry is a user-facing saved lens pointing at one immutable snapshot.
type Entry struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	SnapshotID string `json:"snapshotId"`
	Order      int    `json:"order"`
}

// EntryIndex is the durable catalog of saved entries.
type EntryIndex struct {
	V       int     `json:"v"`
	Entries []Entry `json:"entries"`
}

// SaveKind is the preflight classification for creating an Entry.
type SaveKind string

const (
	SaveKindCreate         SaveKind = "create"
	SaveKindSameNameAndDef SaveKind = "same_name_and_definition"
	SaveKindSameDefinition SaveKind = "same_definition"
)

// SavePlan is the duplicate classification before any write.
type SavePlan struct {
	Kind         SaveKind
	AssignedName string
	ExistingName string
}

// NewEntryID returns a cryptographically random entry id.
func NewEntryID() (string, error) {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return "e" + hex.EncodeToString(b), nil
}

// NextAvailableName returns name, or name (1), name (2), … the first free string.
func NextAvailableName(name string, taken map[string]struct{}) string {
	if taken == nil {
		taken = map[string]struct{}{}
	}
	if _, ok := taken[name]; !ok {
		return name
	}
	for n := 1; ; n++ {
		cand := fmt.Sprintf("%s (%d)", name, n)
		if _, ok := taken[cand]; !ok {
			return cand
		}
	}
}

// EntryDisplayName is the migration label from a snapshot. It is not an id.
func EntryDisplayName(pop Population) string {
	if n := strings.TrimSpace(pop.Name); n != "" {
		return n
	}
	if IsAligned4(pop.Clauses) {
		return "Aligned-4"
	}
	return "Saved"
}

func nameKeySet(entries []Entry) map[string]struct{} {
	out := make(map[string]struct{}, len(entries))
	for _, e := range entries {
		out[e.Name] = struct{}{}
	}
	return out
}

// PlanSave classifies a new Entry create before writing.
// Precedence: same name+snapshot, then same snapshot, then same name (auto suffix).
func PlanSave(entries []Entry, name, snapshotID string) (SavePlan, error) {
	cleaned, err := NormalizeName(name)
	if err != nil {
		return SavePlan{}, err
	}
	if snapshotID == "" {
		return SavePlan{}, fmt.Errorf("starlens: snapshot id is empty")
	}
	taken := nameKeySet(entries)
	var sameSnap []Entry
	for _, e := range entries {
		if e.SnapshotID == snapshotID {
			sameSnap = append(sameSnap, e)
			if e.Name == cleaned {
				return SavePlan{
					Kind:         SaveKindSameNameAndDef,
					AssignedName: NextAvailableName(cleaned, taken),
					ExistingName: e.Name,
				}, nil
			}
		}
	}
	if len(sameSnap) > 0 {
		assigned := cleaned
		if _, ok := taken[cleaned]; ok {
			assigned = NextAvailableName(cleaned, taken)
		}
		return SavePlan{
			Kind:         SaveKindSameDefinition,
			AssignedName: assigned,
			ExistingName: sameSnap[0].Name,
		}, nil
	}
	return SavePlan{
		Kind:         SaveKindCreate,
		AssignedName: NextAvailableName(cleaned, taken),
	}, nil
}

// LoadEntryIndex reads the catalog. A missing file is an empty index.
func LoadEntryIndex(path string) (EntryIndex, error) {
	body, err := os.ReadFile(path)
	if err != nil {
		if os.IsNotExist(err) {
			return EntryIndex{V: entryIndexVersion, Entries: []Entry{}}, nil
		}
		return EntryIndex{}, err
	}
	var idx EntryIndex
	if err := json.Unmarshal(body, &idx); err != nil {
		return EntryIndex{}, err
	}
	if idx.V == 0 {
		idx.V = entryIndexVersion
	}
	if idx.V != entryIndexVersion {
		return EntryIndex{}, fmt.Errorf("starlens: entry index version %d", idx.V)
	}
	if idx.Entries == nil {
		idx.Entries = []Entry{}
	}
	return idx, nil
}

// WriteEntryIndex writes the catalog via a temp file and rename.
func WriteEntryIndex(path string, idx EntryIndex) error {
	idx.V = entryIndexVersion
	if idx.Entries == nil {
		idx.Entries = []Entry{}
	}
	body, err := json.MarshalIndent(idx, "", "  ")
	if err != nil {
		return err
	}
	body = append(body, '\n')
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	tmp, err := os.CreateTemp(filepath.Dir(path), "entries-*.tmp")
	if err != nil {
		return err
	}
	tmpName := tmp.Name()
	if _, err := tmp.Write(body); err != nil {
		_ = tmp.Close()
		_ = os.Remove(tmpName)
		return err
	}
	if err := tmp.Close(); err != nil {
		_ = os.Remove(tmpName)
		return err
	}
	if err := os.Rename(tmpName, path); err != nil {
		_ = os.Remove(tmpName)
		return err
	}
	return nil
}

func sortSnapshotsForMigrate(snaps []Population) {
	sort.SliceStable(snaps, func(i, j int) bool {
		ti, errI := time.Parse(time.RFC3339Nano, snaps[i].SavedAt)
		tj, errJ := time.Parse(time.RFC3339Nano, snaps[j].SavedAt)
		if errI == nil && errJ == nil && !ti.Equal(tj) {
			return ti.Before(tj)
		}
		if snaps[i].SavedAt != snaps[j].SavedAt {
			return snaps[i].SavedAt < snaps[j].SavedAt
		}
		return snaps[i].ID < snaps[j].ID
	})
}

func snapshotIDs(snaps []Population) map[string]Population {
	out := make(map[string]Population, len(snaps))
	for _, p := range snaps {
		if p.Operation == "lens" && p.ID != "" {
			out[p.ID] = p
		}
	}
	return out
}

// SyncEntryIndex adds entries for unreferenced lens snapshots.
// Existing entries, including those whose snapshot file is missing, are kept.
func SyncEntryIndex(idx EntryIndex, snaps []Population, newID func() (string, error)) (EntryIndex, bool, error) {
	if newID == nil {
		newID = NewEntryID
	}
	if idx.V == 0 {
		idx.V = entryIndexVersion
	}
	if idx.Entries == nil {
		idx.Entries = []Entry{}
	}
	have := snapshotIDs(snaps)
	used := map[string]struct{}{}
	maxOrder := -1
	for _, e := range idx.Entries {
		if e.SnapshotID != "" {
			used[e.SnapshotID] = struct{}{}
		}
		if e.Order > maxOrder {
			maxOrder = e.Order
		}
	}
	var pending []Population
	for id, pop := range have {
		if _, ok := used[id]; !ok {
			pending = append(pending, pop)
		}
	}
	if len(pending) == 0 {
		return idx, false, nil
	}
	sortSnapshotsForMigrate(pending)
	taken := nameKeySet(idx.Entries)
	changed := false
	for _, pop := range pending {
		id, err := newID()
		if err != nil {
			return EntryIndex{}, false, err
		}
		label := EntryDisplayName(pop)
		cleaned, err := NormalizeName(label)
		if err != nil {
			cleaned = "Saved"
		}
		name := NextAvailableName(cleaned, taken)
		taken[name] = struct{}{}
		maxOrder++
		idx.Entries = append(idx.Entries, Entry{
			ID: id, Name: name, SnapshotID: pop.ID, Order: maxOrder,
		})
		changed = true
	}
	return idx, changed, nil
}

// EntryIndexPath is entries.json beside the snapshot files.
func EntryIndexPath(dir string) string {
	return filepath.Join(dir, EntryIndexFile)
}
