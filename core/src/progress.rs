//! Progress and log events, written as JSON lines to stderr.

use std::io::Write;

use serde_json::json;

fn emit(v: serde_json::Value) {
    let mut err = std::io::stderr().lock();
    let _ = writeln!(err, "{v}");
    let _ = err.flush();
}

pub fn step(stage: &str, current: usize, total: usize, mod_url: Option<&str>) {
    emit(json!({
        "type": "progress",
        "stage": stage,
        "current": current,
        "total": total,
        "modUrl": mod_url,
    }));
}

pub fn log(level: &str, msg: impl AsRef<str>) {
    emit(json!({ "type": "log", "level": level, "msg": msg.as_ref() }));
}
