use std::io::{Read, Seek};
use std::path::PathBuf;

use mint_lib::mod_info::ApprovalStatus;
use serde::Deserialize;

pub trait ReadSeek: Read + Seek + Send {}
impl<T: Seek + Read + Send> ReadSeek for T {}

/// One mod to integrate, already downloaded by the UI.
#[derive(Debug, Clone, Deserialize)]
pub struct ModInput {
    pub name: String,
    pub url: String,
    pub path: PathBuf,
    #[serde(default)]
    pub required: bool,
    #[serde(default = "default_approval", deserialize_with = "de_approval")]
    pub approval: ApprovalStatus,
    #[serde(default)]
    pub version: String,
    #[serde(default)]
    pub author: String,
}

fn default_approval() -> ApprovalStatus {
    ApprovalStatus::Sandbox
}

fn de_approval<'de, D: serde::Deserializer<'de>>(d: D) -> Result<ApprovalStatus, D::Error> {
    let s = String::deserialize(d)?;
    Ok(match s.to_ascii_lowercase().as_str() {
        "verified" => ApprovalStatus::Verified,
        "approved" => ApprovalStatus::Approved,
        _ => ApprovalStatus::Sandbox,
    })
}
