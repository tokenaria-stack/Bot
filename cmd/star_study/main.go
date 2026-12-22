package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"path/filepath"

	"trading_bot/forecast/starlens"
)

func main() {
	defPath := flag.String("def", "", "study definition JSON path (v0–v4 or geometry.v1)")
	outPath := flag.String("out", "", "optional study result JSON path")
	flag.Parse()
	if err := run(*defPath, *outPath); err != nil {
		fmt.Fprintf(os.Stderr, "star_study: %v\n", err)
		os.Exit(1)
	}
}

func run(defPath, outPath string) error {
	if defPath == "" {
		return fmt.Errorf("need -def")
	}
	body, err := os.ReadFile(defPath)
	if err != nil {
		return err
	}
	table, err := loadTable()
	if err != nil {
		return err
	}
	if starlens.IsGeometryDefinition(body) {
		gdef, err := starlens.ParseGeometryDefinition(body)
		if err != nil {
			return err
		}
		a, err := loadPop(gdef.ASnapshotID)
		if err != nil {
			return fmt.Errorf("A: %w", err)
		}
		b, err := loadPop(gdef.BSnapshotID)
		if err != nil {
			return fmt.Errorf("B: %w", err)
		}
		got, err := starlens.RunGeometryStudy(gdef, starlens.GeometryDefinitionHash(body), table, a, b)
		if err != nil {
			return err
		}
		out, err := json.MarshalIndent(got, "", "  ")
		if err != nil {
			return err
		}
		out = append(out, '\n')
		if outPath == "" {
			outDir, err := studiesDir()
			if err != nil {
				return err
			}
			if err := os.MkdirAll(outDir, 0o755); err != nil {
				return err
			}
			outPath = filepath.Join(outDir, got.DefinitionHash+".result.json")
		}
		if err := os.WriteFile(outPath, out, 0o644); err != nil {
			return err
		}
		fmt.Println(outPath)
		return nil
	}
	def, err := starlens.ParseStudyDefinition(body)
	if err != nil {
		return err
	}
	a, err := loadPop(def.ASnapshotID)
	if err != nil {
		return fmt.Errorf("A: %w", err)
	}
	b, err := loadPop(def.BSnapshotID)
	if err != nil {
		return fmt.Errorf("B: %w", err)
	}
	got, err := starlens.RunStudy(def, table, a, b)
	if err != nil {
		return err
	}
	out, err := json.MarshalIndent(got, "", "  ")
	if err != nil {
		return err
	}
	out = append(out, '\n')
	if outPath == "" {
		outDir, err := studiesDir()
		if err != nil {
			return err
		}
		if err := os.MkdirAll(outDir, 0o755); err != nil {
			return err
		}
		outPath = filepath.Join(outDir, got.DefinitionHash+".result.json")
	}
	if err := os.WriteFile(outPath, out, 0o644); err != nil {
		return err
	}
	fmt.Println(outPath)
	return nil
}

func loadTable() ([]starlens.Row, error) {
	path, err := starlens.FindOutcomeFile()
	if err != nil {
		return nil, err
	}
	digest, rows, err := starlens.ReadOutcomeFile(path)
	if err != nil {
		return nil, err
	}
	if digest != starlens.OutcomeDigest {
		return nil, fmt.Errorf("outcome digest %s", digest)
	}
	if err := starlens.AttachFrozenCoordinates(rows); err != nil {
		return nil, err
	}
	return rows, nil
}

func loadPop(id string) (starlens.Population, error) {
	path, err := starlens.FindOutcomeFile()
	if err != nil {
		return starlens.Population{}, err
	}
	return starlens.LoadPopulation(filepath.Join(filepath.Dir(path), "populations", id+".json"))
}

func studiesDir() (string, error) {
	path, err := starlens.FindOutcomeFile()
	if err != nil {
		return "", err
	}
	return filepath.Join(filepath.Dir(path), "studies"), nil
}
