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
	EntryIndexFile      = "entries.json"
	entryIndexVersionV1 = 1
	entryIndexVersion   = 2
	EntryIndexVersion   = 2
)

// Folder is a one-level organizational container. It is not a population.
type Folder struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Order int    `json:"order"`
}

// Entry is a user-facing saved lens pointing at one immutable snapshot.
type Entry struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	SnapshotID string `json:"snapshotId"`
	FolderID   string `json:"folderId,omitempty"`
	Order      int    `json:"order"`
}

// EntryIndex is the durable catalog of saved entries.
type EntryIndex struct {
	V                  int      `json:"v"`
	Folders            []Folder `json:"folders"`
	Entries            []Entry  `json:"entries"`
	RetiredSnapshotIDs []string `json:"retiredSnapshotIDs,omitempty"`
}

// OrganizeEntry is an organizational assignment. It must not carry snapshot fields.
type OrganizeEntry struct {
	ID       string `json:"id"`
	FolderID string `json:"folderId"`
	Order    int    `json:"order"`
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
	return randomPrefixedID("e")
}

// NewFolderID returns a cryptographically random folder id.
func NewFolderID() (string, error) {
	return randomPrefixedID("f")
}

func randomPrefixedID(prefix string) (string, error) {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return prefix + hex.EncodeToString(b), nil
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
			return EntryIndex{V: entryIndexVersion, Folders: []Folder{}, Entries: []Entry{}}, nil
		}
		return EntryIndex{}, err
	}
	var idx EntryIndex
	if err := json.Unmarshal(body, &idx); err != nil {
		return EntryIndex{}, err
	}
	if idx.V == 0 {
		idx.V = entryIndexVersionV1
	}
	if idx.V != entryIndexVersionV1 && idx.V != entryIndexVersion {
		return EntryIndex{}, fmt.Errorf("starlens: entry index version %d", idx.V)
	}
	idx, _ = MigrateEntryIndex(idx)
	return idx, nil
}

// MigrateEntryIndex lifts a v1 catalog to v2 in memory. Snapshot and Entry ids are kept.
func MigrateEntryIndex(idx EntryIndex) (EntryIndex, bool) {
	changed := false
	if idx.V != entryIndexVersion {
		idx.V = entryIndexVersion
		changed = true
	}
	if idx.Folders == nil {
		idx.Folders = []Folder{}
		changed = true
	}
	if idx.Entries == nil {
		idx.Entries = []Entry{}
		changed = true
	}
	if idx.RetiredSnapshotIDs == nil {
		idx.RetiredSnapshotIDs = []string{}
	}
	return idx, changed
}

// WriteEntryIndex writes the catalog via a temp file and rename.
func WriteEntryIndex(path string, idx EntryIndex) error {
	idx.V = entryIndexVersion
	if idx.Folders == nil {
		idx.Folders = []Folder{}
	}
	if idx.Entries == nil {
		idx.Entries = []Entry{}
	}
	if idx.RetiredSnapshotIDs == nil {
		idx.RetiredSnapshotIDs = []string{}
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
	idx, _ = MigrateEntryIndex(idx)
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
	retired := retiredSet(idx)
	var pending []Population
	for id, pop := range have {
		if _, ok := used[id]; ok {
			continue
		}
		if _, skip := retired[id]; skip {
			continue
		}
		pending = append(pending, pop)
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
			ID: id, Name: name, SnapshotID: pop.ID, FolderID: "", Order: maxOrder,
		})
		changed = true
	}
	return idx, changed, nil
}

// EntryIndexPath is entries.json beside the snapshot files.
func EntryIndexPath(dir string) string {
	return filepath.Join(dir, EntryIndexFile)
}

func SnapshotRefCount(entries []Entry, snapshotID string) int {
	n := 0
	for _, e := range entries {
		if e.SnapshotID == snapshotID {
			n++
		}
	}
	return n
}

func retiredSet(idx EntryIndex) map[string]struct{} {
	out := map[string]struct{}{}
	for _, id := range idx.RetiredSnapshotIDs {
		if id != "" {
			out[id] = struct{}{}
		}
	}
	return out
}

func IsRetired(idx EntryIndex, snapshotID string) bool {
	_, ok := retiredSet(idx)[snapshotID]
	return ok
}

func RetireSnapshot(idx EntryIndex, snapshotID string) EntryIndex {
	if snapshotID == "" || IsRetired(idx, snapshotID) {
		return idx
	}
	idx.RetiredSnapshotIDs = append(append([]string{}, idx.RetiredSnapshotIDs...), snapshotID)
	return idx
}

func UnretireSnapshot(idx EntryIndex, snapshotID string) EntryIndex {
	if snapshotID == "" || len(idx.RetiredSnapshotIDs) == 0 {
		return idx
	}
	kept := idx.RetiredSnapshotIDs[:0]
	for _, id := range idx.RetiredSnapshotIDs {
		if id != snapshotID {
			kept = append(kept, id)
		}
	}
	idx.RetiredSnapshotIDs = append([]string{}, kept...)
	return idx
}

func RetireIfUnreferenced(idx EntryIndex, snapshotID string) EntryIndex {
	if snapshotID == "" || SnapshotRefCount(idx.Entries, snapshotID) > 0 {
		return idx
	}
	return RetireSnapshot(idx, snapshotID)
}

// CopyEntry appends an alias of source with a new id and unique name.
func CopyEntry(idx EntryIndex, sourceID string, newID func() (string, error)) (EntryIndex, Entry, error) {
	idx, _ = MigrateEntryIndex(idx)
	if newID == nil {
		newID = NewEntryID
	}
	var src Entry
	ok := false
	for _, e := range idx.Entries {
		if e.ID == sourceID {
			src = e
			ok = true
			break
		}
	}
	if !ok {
		return EntryIndex{}, Entry{}, fmt.Errorf("starlens: unknown entry %s", sourceID)
	}
	id, err := newID()
	if err != nil {
		return EntryIndex{}, Entry{}, err
	}
	ent := Entry{
		ID: id, Name: NextAvailableName(src.Name, nameKeySet(idx.Entries)),
		SnapshotID: src.SnapshotID, FolderID: src.FolderID,
		Order: NextOrderInFolder(idx.Entries, src.FolderID),
	}
	idx.Entries = append(idx.Entries, ent)
	idx = UnretireSnapshot(idx, src.SnapshotID)
	return idx, ent, nil
}

// DeleteEntry removes one catalog row. It never deletes snapshot files.
func DeleteEntry(idx EntryIndex, entryID string) (EntryIndex, error) {
	idx, _ = MigrateEntryIndex(idx)
	kept := make([]Entry, 0, len(idx.Entries))
	var snap string
	found := false
	for _, e := range idx.Entries {
		if e.ID == entryID {
			found = true
			snap = e.SnapshotID
			continue
		}
		kept = append(kept, e)
	}
	if !found {
		return EntryIndex{}, fmt.Errorf("starlens: unknown entry %s", entryID)
	}
	idx.Entries = kept
	return RetireIfUnreferenced(idx, snap), nil
}

// CountDescendantSnapshots counts distinct snapshot ids reachable via ParentID.
func CountDescendantSnapshots(snaps []Population, rootID string) int {
	if rootID == "" {
		return 0
	}
	children := map[string][]string{}
	for _, p := range snaps {
		if p.ID == "" || p.ParentID == "" {
			continue
		}
		children[p.ParentID] = append(children[p.ParentID], p.ID)
	}
	seen := map[string]struct{}{}
	var walk func(id string)
	walk = func(id string) {
		for _, c := range children[id] {
			if _, ok := seen[c]; ok {
				continue
			}
			seen[c] = struct{}{}
			walk(c)
		}
	}
	walk(rootID)
	return len(seen)
}

func NextOrderInFolder(entries []Entry, folderID string) int {
	order := 0
	found := false
	for _, e := range entries {
		if e.FolderID != folderID {
			continue
		}
		if !found || e.Order >= order {
			order = e.Order + 1
			found = true
		}
	}
	if !found {
		return 0
	}
	return order
}

// ApplyOrganize replaces folder rows and Entry folder/order assignments.
// It preserves Entry id, name, and snapshotId.
func ApplyOrganize(idx EntryIndex, folders []Folder, rows []OrganizeEntry) (EntryIndex, error) {
	idx, _ = MigrateEntryIndex(idx)
	if len(rows) != len(idx.Entries) {
		return EntryIndex{}, fmt.Errorf("starlens: organize must list every entry")
	}
	folderIDs := map[string]struct{}{}
	folderNames := map[string]struct{}{}
	outFolders := make([]Folder, 0, len(folders))
	for _, f := range folders {
		cleaned, err := NormalizeName(f.Name)
		if err != nil {
			return EntryIndex{}, err
		}
		if f.ID == "" {
			return EntryIndex{}, fmt.Errorf("starlens: folder id is empty")
		}
		if _, ok := folderIDs[f.ID]; ok {
			return EntryIndex{}, fmt.Errorf("starlens: duplicate folder %s", f.ID)
		}
		if _, ok := folderNames[cleaned]; ok {
			return EntryIndex{}, fmt.Errorf("starlens: folder name is already used")
		}
		folderIDs[f.ID] = struct{}{}
		folderNames[cleaned] = struct{}{}
		outFolders = append(outFolders, Folder{ID: f.ID, Name: cleaned, Order: f.Order})
	}
	byID := map[string]Entry{}
	for _, e := range idx.Entries {
		byID[e.ID] = e
	}
	seen := map[string]struct{}{}
	outEntries := make([]Entry, 0, len(idx.Entries))
	for _, row := range rows {
		ent, ok := byID[row.ID]
		if !ok {
			return EntryIndex{}, fmt.Errorf("starlens: unknown entry %s", row.ID)
		}
		if _, ok := seen[row.ID]; ok {
			return EntryIndex{}, fmt.Errorf("starlens: duplicate entry %s", row.ID)
		}
		if row.FolderID != "" {
			if _, ok := folderIDs[row.FolderID]; !ok {
				return EntryIndex{}, fmt.Errorf("starlens: unknown folder %s", row.FolderID)
			}
		}
		seen[row.ID] = struct{}{}
		ent.FolderID = row.FolderID
		ent.Order = row.Order
		outEntries = append(outEntries, ent)
	}
	sort.SliceStable(outFolders, func(i, j int) bool {
		if outFolders[i].Order != outFolders[j].Order {
			return outFolders[i].Order < outFolders[j].Order
		}
		return outFolders[i].ID < outFolders[j].ID
	})
	for i := range outFolders {
		outFolders[i].Order = i
	}
	renumberFolderOrders(outEntries, "")
	for _, f := range outFolders {
		renumberFolderOrders(outEntries, f.ID)
	}
	sort.SliceStable(outEntries, func(i, j int) bool {
		if outEntries[i].FolderID != outEntries[j].FolderID {
			return outEntries[i].FolderID < outEntries[j].FolderID
		}
		if outEntries[i].Order != outEntries[j].Order {
			return outEntries[i].Order < outEntries[j].Order
		}
		return outEntries[i].ID < outEntries[j].ID
	})
	idx.Folders = outFolders
	idx.Entries = outEntries
	idx.V = entryIndexVersion
	return idx, nil
}

func renumberFolderOrders(entries []Entry, folderID string) {
	type pair struct {
		i     int
		order int
		id    string
	}
	var rows []pair
	for i, e := range entries {
		if e.FolderID != folderID {
			continue
		}
		rows = append(rows, pair{i: i, order: e.Order, id: e.ID})
	}
	sort.SliceStable(rows, func(a, b int) bool {
		if rows[a].order != rows[b].order {
			return rows[a].order < rows[b].order
		}
		return rows[a].id < rows[b].id
	})
	for n, p := range rows {
		entries[p.i].Order = n
	}
}
