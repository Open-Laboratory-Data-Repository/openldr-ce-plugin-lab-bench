use crate::laboratory::*;
use serde_json::{json, Value};
pub fn get() -> Answer {
    let found =
        read(json!({"table":"lab_setup","where":[eq("id",&json!("laboratory"))],"limit":1}))?;
    Ok(found["rows"].get(0).cloned().unwrap_or_else(
        || json!({"id":"laboratory","revision":0,"conditions":[],"reasons":[],"performer":null}),
    ))
}
fn list(v: &Value) -> Result<Vec<String>, String> {
    let raw = v
        .as_array()
        .filter(|a| a.len() <= 50)
        .ok_or("Use at most 50 entries per list.")?;
    let mut items = vec![];
    for item in raw {
        let s = item
            .as_str()
            .map(str::trim)
            .filter(|s| !s.is_empty() && s.len() <= 160)
            .ok_or("Enter one name per line.")?;
        if !items.iter().any(|v| v == s) {
            items.push(s.to_string());
        }
    }
    Ok(items)
}
pub fn save(v: &Value, who: &Value) -> Answer {
    if who["facilities"] != "*" {
        return Err("Lab-wide settings require an unrestricted administrator.".into());
    }
    let previous = get()?;
    if previous["revision"] != v["revision"] {
        return Err("Settings changed. Reopen lab setup.".into());
    }
    let performer = if let Some(id) = v["facility"].as_str() {
        let r = ce("facilities.get", json!({"id":id}))?;
        if !r["facilityCode"].is_string() {
            return Err("The performing lab needs a facility code.".into());
        }
        json!({"id":r["id"],"name":r["name"],"code":r["facilityCode"]})
    } else {
        Value::Null
    };
    let mut values = json!({"revision":previous["revision"].as_i64().unwrap_or(0)+1,"conditions":list(&v["conditions"])?,"reasons":list(&v["reasons"])?,"performer":performer,"author":who["displayName"]});
    let step = if previous["revision"] == 0 {
        values["id"] = json!("laboratory");
        insert("lab_setup", values)
    } else {
        json!({"op":"update","table":"lab_setup","key":{"id":"laboratory"},"where":[eq("revision",&v["revision"])],"expect":1,"set":values})
    };
    write(vec![step])?;
    get()
}
