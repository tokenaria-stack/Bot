package starlens

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
)

// ParseStudyDefinition loads a study definition. v0 keeps the frozen
// ignore-unknown-keys behavior. v1 and v2 fail closed on unknown keys.
func ParseStudyDefinition(body []byte) (StudyDefinition, error) {
	var head struct {
		Version string `json:"version"`
	}
	if err := json.Unmarshal(body, &head); err != nil {
		return StudyDefinition{}, fmt.Errorf("definition: %w", err)
	}
	switch head.Version {
	case StudyDefinitionVersion:
		var def StudyDefinition
		if err := json.Unmarshal(body, &def); err != nil {
			return StudyDefinition{}, fmt.Errorf("definition: %w", err)
		}
		def.InteractionBaselineKind = ""
		return def, nil
	case StudyDefinitionVersionV1:
		def, err := decodeStudyDefinitionStrict(body)
		if err != nil {
			return StudyDefinition{}, err
		}
		if err := validateStudyDefinitionV1(applyStudyDefaults(def)); err != nil {
			return StudyDefinition{}, err
		}
		return def, nil
	case StudyDefinitionVersionV2:
		def, err := decodeStudyDefinitionStrict(body)
		if err != nil {
			return StudyDefinition{}, err
		}
		if err := validateStudyDefinitionV2(applyStudyDefaults(def)); err != nil {
			return StudyDefinition{}, err
		}
		return def, nil
	case StudyDefinitionVersionV3:
		def, err := decodeStudyDefinitionStrict(body)
		if err != nil {
			return StudyDefinition{}, err
		}
		if err := validateStudyDefinitionV3(applyStudyDefaults(def)); err != nil {
			return StudyDefinition{}, err
		}
		return def, nil
	case StudyDefinitionVersionV4:
		def, err := decodeStudyDefinitionStrict(body)
		if err != nil {
			return StudyDefinition{}, err
		}
		if err := validateStudyDefinitionV4(applyStudyDefaults(def)); err != nil {
			return StudyDefinition{}, err
		}
		return def, nil
	default:
		return StudyDefinition{}, fmt.Errorf("starlens: study definition version %q", head.Version)
	}
}

func decodeStudyDefinitionStrict(body []byte) (StudyDefinition, error) {
	dec := json.NewDecoder(bytes.NewReader(body))
	dec.DisallowUnknownFields()
	var def StudyDefinition
	if err := dec.Decode(&def); err != nil {
		return StudyDefinition{}, fmt.Errorf("starlens: study definition: %w", err)
	}
	var extra json.RawMessage
	if err := dec.Decode(&extra); err != io.EOF {
		if err == nil {
			return StudyDefinition{}, fmt.Errorf("starlens: study definition trailing content")
		}
		return StudyDefinition{}, fmt.Errorf("starlens: study definition: %w", err)
	}
	return def, nil
}
