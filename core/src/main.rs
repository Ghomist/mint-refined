//! mint-core: the mod integration kernel of mint-refined.
//!
//! Reads one JSON request from stdin, writes one JSON response to stdout and
//! progress/log events as JSON lines to stderr. See internal/kernel in the Go app.

mod integrate;
mod mod_lints;
mod model;
mod progress;

use std::collections::{BTreeMap, BTreeSet, HashSet};
use std::io::{BufReader, Read, Write};
use std::path::PathBuf;

use anyhow::{Context, Result, bail};
use fs_err as fs;
use indexmap::IndexSet;
use mint_lib::DRGInstallation;
use mint_lib::mod_info::{MetaConfig, ModSpecification};
use serde::Deserialize;
use serde_json::{Value, json};

use crate::model::{ModInput, ReadSeek};

fn default_true() -> bool {
    true
}

#[derive(Deserialize)]
#[serde(tag = "cmd", rename_all = "kebab-case")]
enum Request {
    Version,
    #[serde(rename_all = "camelCase")]
    Integrate {
        game_pak: PathBuf,
        mods: Vec<ModInput>,
        #[serde(default = "default_true")]
        modded_tag: bool,
    },
    #[serde(rename_all = "camelCase")]
    Uninstall { game_pak: PathBuf, #[serde(default)] modio_ids: Vec<u32> },
    Inspect { paths: Vec<PathBuf> },
    ExtractPak { path: PathBuf, dest: PathBuf },
    #[serde(rename_all = "camelCase")]
    Lint {
        #[serde(default)]
        game_pak: Option<PathBuf>,
        mods: Vec<LintMod>,
        lints: Vec<String>,
    },
}

#[derive(Deserialize)]
struct LintMod {
    url: String,
    path: PathBuf,
}

fn main() {
    let mut input = String::new();
    let response = match std::io::stdin().read_to_string(&mut input) {
        Err(e) => json!({ "ok": false, "error": format!("failed to read request: {e}") }),
        Ok(_) => match serde_json::from_str::<Request>(&input) {
            Err(e) => json!({ "ok": false, "error": format!("invalid request: {e}") }),
            Ok(req) => match handle(req) {
                Ok(result) => json!({ "ok": true, "result": result }),
                Err(failure) => json!({ "ok": false, "error": failure.message, "modUrl": failure.mod_url }),
            },
        },
    };
    let mut out = std::io::stdout().lock();
    let _ = writeln!(out, "{response}");
    let _ = out.flush();
}

struct Failure {
    message: String,
    mod_url: Option<String>,
}

impl From<anyhow::Error> for Failure {
    fn from(e: anyhow::Error) -> Self {
        Failure { message: format!("{e:#}"), mod_url: None }
    }
}

fn handle(req: Request) -> Result<Value, Failure> {
    match req {
        Request::Version => Ok(json!({
            "version": mint_lib::built_info::version(),
            "hook": cfg!(feature = "hook"),
        })),
        Request::Integrate {
            game_pak,
            mods,
            modded_tag,
        } => {
            let count = mods.len();
            let installation = DRGInstallation::from_pak_path(&game_pak)
                .context("not a Deep Rock Galactic game pak")?;
            integrate::integrate(&game_pak, mods, MetaConfig { modded_tag }).map_err(|e| {
                Failure {
                    mod_url: e.mod_url().map(str::to_owned),
                    message: snafu::Report::from_error(&e).to_string(),
                }
            })?;
            let hook = installation
                .binaries_directory()
                .join(installation.installation_type.hook_dll_name());
            Ok(json!({
                "modsPak": installation.paks_path().join("mods_P.pak"),
                "hookPath": if cfg!(feature = "hook") { Some(hook) } else { None },
                "count": count,
            }))
        }
        Request::Uninstall { game_pak, modio_ids } => {
            integrate::uninstall(&game_pak, modio_ids.into_iter().collect::<HashSet<u32>>())
                .map_err(|e| anyhow::anyhow!(snafu::Report::from_error(&e).to_string()))?;
            Ok(json!({}))
        }
        Request::Inspect { paths } => {
            let total = paths.len();
            let results = paths
                .iter()
                .enumerate()
                .map(|(i, p)| {
                    progress::step("inspect", i + 1, total, p.to_str());
                    inspect(p).unwrap_or_else(|e| {
                        json!({ "path": p, "error": format!("{e:#}") })
                    })
                })
                .collect::<Vec<_>>();
            Ok(json!({ "results": results }))
        }
        Request::ExtractPak { path, dest } => {
            let file = Box::new(BufReader::new(fs::File::open(&path).context("open mod")?));
            let mut pak = integrate::get_pak_from_data(file)
                .map_err(|e| anyhow::anyhow!(snafu::Report::from_error(&e).to_string()))?;
            if let Some(dir) = dest.parent() {
                fs::create_dir_all(dir).context("create destination")?;
            }
            let tmp = dest.with_extension("tmp");
            let mut out = fs::File::create(&tmp).context("create destination")?;
            std::io::copy(&mut pak, &mut out).context("write pak")?;
            drop(out);
            fs::rename(&tmp, &dest).context("move pak into place")?;
            Ok(json!({ "dest": dest }))
        }
        Request::Lint { game_pak, mods, lints } => lint(game_pak, mods, lints).map_err(Failure::from),
    }
}

/// Describe a mod archive: how many paks, and whether it needs integration.
fn inspect(path: &PathBuf) -> Result<Value> {
    let data: Box<dyn ReadSeek> = Box::new(BufReader::new(fs::File::open(path)?));
    let files = mod_lints::lint_get_all_files_from_data(data)
        .map_err(|e| anyhow::anyhow!(snafu::Report::from_error(&e).to_string()))?;
    let mut paks = files
        .into_iter()
        .filter_map(|(_, f)| match f {
            mod_lints::PakOrNotPak::Pak(r) => Some(r),
            mod_lints::PakOrNotPak::NotPak => None,
        })
        .collect::<Vec<_>>();
    let pak_count = paks.len();
    if pak_count == 0 {
        bail!("archive contains no pak file");
    }

    let (mut init_spacerig, mut init_cave, mut asset_registry) = (false, false, false);
    let mut file_count = 0;
    let mut samples = Vec::new();
    let mut mount_point = String::new();
    let mut version = String::new();
    for (i, reader) in paks.iter_mut().enumerate() {
        let pak = repak::PakBuilder::new().reader(reader).context("read pak")?;
        if i == 0 {
            mount_point = pak.mount_point().to_string();
            version = format!("{:?}", pak.version());
        }
        for f in pak.files() {
            file_count += 1;
            let lower = f.to_ascii_lowercase();
            let name = lower.rsplit('/').next().unwrap_or(&lower);
            match name {
                "initspacerig.uasset" => init_spacerig = true,
                "initcave.uasset" => init_cave = true,
                "assetregistry.bin" => asset_registry = true,
                _ => {}
            }
            if samples.len() < 8 {
                samples.push(format!("{}{}", pak.mount_point(), f));
            }
        }
    }
    Ok(json!({
        "path": path,
        "hasInitSpacerig": init_spacerig,
        "hasInitCave": init_cave,
        "hasAssetRegistry": asset_registry,
        "pakCount": pak_count,
        "fileCount": file_count,
        "mountPoint": mount_point,
        "pakVersion": version,
        "samplePaths": samples,
    }))
}

fn lint(game_pak: Option<PathBuf>, mods: Vec<LintMod>, lints: Vec<String>) -> Result<Value> {
    use mod_lints::LintId;
    let all = [
        LintId::CONFLICTING,
        LintId::ASSET_REGISTRY_BIN,
        LintId::SHADER_FILES,
        LintId::OUTDATED_PAK_VERSION,
        LintId::EMPTY_ARCHIVE,
        LintId::ARCHIVE_WITH_ONLY_NON_PAK_FILES,
        LintId::ARCHIVE_WITH_MULTIPLE_PAKS,
        LintId::NON_ASSET_FILES,
        LintId::SPLIT_ASSET_PAIRS,
        LintId::UNMODIFIED_GAME_ASSETS,
    ];
    let wanted: BTreeSet<String> = lints.into_iter().collect();
    let enabled: BTreeSet<LintId> = all
        .into_iter()
        .filter(|l| wanted.contains(&l.to_name_lower()))
        .collect();
    let set: IndexSet<(ModSpecification, PathBuf)> = mods
        .into_iter()
        .map(|m| (ModSpecification::new(m.url), m.path))
        .collect();
    progress::step("lint", 0, enabled.len(), None);
    let r = mod_lints::run_lints(&enabled, set, game_pak)
        .map_err(|e| anyhow::anyhow!(snafu::Report::from_error(&e).to_string()))?;

    fn sets(m: Option<BTreeMap<ModSpecification, BTreeSet<String>>>) -> Option<Value> {
        m.map(|m| {
            Value::Object(
                m.into_iter()
                    .map(|(k, v)| (k.url, json!(v)))
                    .collect(),
            )
        })
    }
    fn list(m: Option<BTreeSet<ModSpecification>>) -> Option<Value> {
        m.map(|m| json!(m.into_iter().map(|s| s.url).collect::<Vec<_>>()))
    }
    let mut out = serde_json::Map::new();
    let mut put = |k: &str, v: Option<Value>| {
        if let Some(v) = v {
            out.insert(k.to_string(), v);
        }
    };
    put(
        "conflicting",
        r.conflicting_mods.map(|m| {
            Value::Object(
                m.into_iter()
                    .map(|(path, specs)| (path, json!(specs.into_iter().map(|s| s.url).collect::<Vec<_>>())))
                    .collect(),
            )
        }),
    );
    put("asset_registry_bin", sets(r.asset_register_bin_mods));
    put("shader_files", sets(r.shader_file_mods));
    put(
        "outdated_pak_version",
        r.outdated_pak_version_mods.map(|m| {
            Value::Object(m.into_iter().map(|(k, v)| (k.url, json!(format!("{v:?}")))).collect())
        }),
    );
    put("empty_archive", list(r.empty_archive_mods));
    put("archive_only_non_pak_files", list(r.archive_with_only_non_pak_files_mods));
    put("archive_with_multiple_paks", list(r.archive_with_multiple_paks_mods));
    put("non_asset_files", sets(r.non_asset_file_mods));
    put(
        "split_asset_pairs",
        r.split_asset_pairs_mods.map(|m| {
            Value::Object(
                m.into_iter()
                    .map(|(k, v)| {
                        (
                            k.url,
                            Value::Object(
                                v.into_iter().map(|(p, s)| (p, json!(format!("{s:?}")))).collect(),
                            ),
                        )
                    })
                    .collect(),
            )
        }),
    );
    put("unmodified_game_assets", sets(r.unmodified_game_assets_mods));
    Ok(Value::Object(out))
}
