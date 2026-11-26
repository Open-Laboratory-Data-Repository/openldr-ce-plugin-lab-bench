use crate::laboratory::*;
use chrono::NaiveDate;
use serde_json::{json, Value};
use std::collections::BTreeMap;
pub fn page(v: &Value) -> Answer {
    let start = NaiveDate::parse_from_str(text(v, "from", 10)?, "%Y-%m-%d")
        .map_err(|_| "Invalid start date.")?;
    let end = NaiveDate::parse_from_str(text(v, "to", 10)?, "%Y-%m-%d")
        .map_err(|_| "Invalid end date.")?;
    if start > end {
        return Err("End date must follow start date.".into());
    }
    let mut filters = vec![
        json!({"column":"created_at","op":"gte","value":format!("{start}T00:00:00Z")}),
        json!({"column":"created_at","op":"lt","value":format!("{}T00:00:00Z",end.succ_opt().ok_or("Invalid end date.")?)}),
    ];
    if let Some(k) = v["after"].as_str() {
        filters.push(json!({"column":"id","op":"gt","value":k}));
    }
    let page = read(
        json!({"table":"specimens","columns":["id","test","assay","stage","reject_revision","release_stamp","urgent","received_at"],"where":filters,"orderBy":[{"column":"id"}],"limit":500}),
    )?;
    let rows = page["rows"].as_array().ok_or("No statistics available.")?;
    let mut counts = BTreeMap::new();
    for r in rows {
        let a=counts.entry(r["test"].as_str().unwrap_or("")).or_insert_with(||json!({"test":r["assay"],"total":0,"urgent":0,"rejected":0,"released":0,"tat_count":0,"tat_minutes":0}));
        for (key, inc) in [
            ("total", true),
            ("urgent", r["urgent"] == true),
            (
                "rejected",
                r["reject_revision"].is_number()
                    || matches!(r["stage"].as_str(), Some("rejected" | "rejected_final")),
            ),
            (
                "released",
                r["release_stamp"].is_string() && r["stage"] == "released",
            ),
        ] {
            a[key] = json!(a[key].as_i64().unwrap() + i64::from(inc));
        }
        if r["stage"] == "released" {
            if let (Some(start), Some(end)) = (
                r["received_at"]
                    .as_str()
                    .and_then(|s| chrono::DateTime::parse_from_rfc3339(s).ok()),
                r["release_stamp"]
                    .as_str()
                    .and_then(|s| chrono::DateTime::parse_from_rfc3339(s).ok()),
            ) {
                a["tat_minutes"] =
                    json!(a["tat_minutes"].as_i64().unwrap() + (end - start).num_minutes());
                a["tat_count"] = json!(a["tat_count"].as_i64().unwrap() + 1);
            }
        }
    }
    Ok(
        json!({"groups":counts,"after":if rows.len()==500{rows.last().and_then(|r|r["id"].as_str())}else{None}}),
    )
}
