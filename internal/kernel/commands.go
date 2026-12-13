package kernel

import (
	"context"
	"encoding/json"
)

// IntegrateMod is one mod to merge into mods_P.pak (in priority order).
type IntegrateMod struct {
	Name     string `json:"name"`
	URL      string `json:"url"`
	Path     string `json:"path"`
	Required bool   `json:"required"`
	Approval string `json:"approval"` // verified | approved | sandbox
	Version  string `json:"version"`
	Author   string `json:"author"`
}

type IntegrateResult struct {
	ModsPak  string `json:"modsPak"`
	HookPath string `json:"hookPath"`
	Count    int    `json:"count"`
}

func (k *Kernel) Integrate(ctx context.Context, gamePak string, mods []IntegrateMod, moddedTag bool, onEvent func(Event)) (*IntegrateResult, error) {
	var res IntegrateResult
	err := k.Call(ctx, map[string]any{"cmd": "integrate", "gamePak": gamePak, "mods": mods, "moddedTag": moddedTag}, &res, onEvent)
	return &res, err
}

// Uninstall removes mods_P.pak and the hook. modioIDs are re-enabled for the
// official in-game integration (the rest are explicitly disabled, as upstream does).
func (k *Kernel) Uninstall(ctx context.Context, gamePak string, modioIDs []int) error {
	if modioIDs == nil {
		modioIDs = []int{}
	}
	return k.Call(ctx, map[string]any{"cmd": "uninstall", "gamePak": gamePak, "modioIds": modioIDs}, nil, nil)
}

type InspectResult struct {
	Path             string   `json:"path"`
	HasInitSpacerig  bool     `json:"hasInitSpacerig"`
	HasInitCave      bool     `json:"hasInitCave"`
	HasAssetRegistry bool     `json:"hasAssetRegistry"`
	PakCount         int      `json:"pakCount"`
	FileCount        int      `json:"fileCount"`
	MountPoint       string   `json:"mountPoint"`
	PakVersion       string   `json:"pakVersion"`
	SamplePaths      []string `json:"samplePaths"`
	Error            string   `json:"error"`
}

func (k *Kernel) Inspect(ctx context.Context, paths []string) ([]InspectResult, error) {
	var res struct {
		Results []InspectResult `json:"results"`
	}
	err := k.Call(ctx, map[string]any{"cmd": "inspect", "paths": paths}, &res, nil)
	return res.Results, err
}

// ExtractPak writes the (single) pak inside a mod archive to dest.
func (k *Kernel) ExtractPak(ctx context.Context, src, dest string) error {
	return k.Call(ctx, map[string]any{"cmd": "extract-pak", "path": src, "dest": dest}, nil, nil)
}

type LintMod struct {
	URL  string `json:"url"`
	Path string `json:"path"`
}

// LintReport is kept as raw JSON per lint id; the UI renders it.
type LintReport map[string]json.RawMessage

func (k *Kernel) Lint(ctx context.Context, gamePak string, mods []LintMod, lints []string, onEvent func(Event)) (LintReport, error) {
	var res LintReport
	err := k.Call(ctx, map[string]any{"cmd": "lint", "gamePak": gamePak, "mods": mods, "lints": lints}, &res, onEvent)
	return res, err
}

type VersionInfo struct {
	Version string `json:"version"`
	Hook    bool   `json:"hook"`
}

func (k *Kernel) Version(ctx context.Context) (*VersionInfo, error) {
	var v VersionInfo
	err := k.Call(ctx, map[string]any{"cmd": "version"}, &v, nil)
	return &v, err
}

// AllLints lists the lint ids the kernel understands.
var AllLints = []string{
	"conflicting",
	"asset_registry_bin",
	"shader_files",
	"outdated_pak_version",
	"empty_archive",
	"archive_only_non_pak_files",
	"archive_with_multiple_paks",
	"non_asset_files",
	"split_asset_pairs",
	"unmodified_game_assets",
}
