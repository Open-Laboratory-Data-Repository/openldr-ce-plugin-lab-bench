use crate::laboratory::*;
use serde_json::{json, Value};

fn number(v: &Value, key: &str) -> Result<f64, String> {
    v[key]
        .as_f64()
        .or_else(|| v[key].as_str()?.parse::<f64>().ok())
        .filter(|n| n.is_finite())
        .ok_or_else(|| format!("Enter a finite {key}."))
}
pub fn run(op: &str, v: &Value, who: &Value) -> Answer {
    if op == "quality_list" {
        return register_page("quality_programs", v);
    }
    if op == "quality_create" {
        let name = text(v, "name", 160)?;
        let unit = text(v, "unit", 60)?;
        let site = ce("facilities.get", json!({"id":text(v,"facility",200)?}))?;
        let test = ce("testCatalog.get", json!({"code":text(v,"test",200)?}))?;
        let kind = text(v, "kind", 20)?;
        if !matches!(kind, "control" | "proficiency") {
            return Err("Unknown program type.".into());
        }
        let low = number(v, "low")?;
        let high = number(v, "high")?;
        if low >= high {
            return Err("Upper limit must exceed the lower limit.".into());
        }
        let id = hash(json!([site["id"], test["code"], name, kind]));
        write(vec![insert(
            "quality_programs",
            json!({"id":id,"facility":site["id"],"accession":name,"assay":test["display"],"test":test["code"],"site":site["name"],"kind":kind,"unit":unit,"low":low,"high":high,"author":who["displayName"]}),
        )])?;
        return Ok(json!({"id":id}));
    }
    let program = row("quality_programs", &v["id"])?;
    if op == "quality_get" {
        let runs = read(
            json!({"table":"quality_readings","where":[eq("program",&v["id"])],"orderBy":[{"column":"created_at","direction":"desc"},{"column":"id"}],"limit":10,"offset":v["offset"].as_u64().unwrap_or(0),"count":true}),
        )?;
        return Ok(json!({"program":program,"runs":runs}));
    }
    if op == "quality_close" {
        let run = row("quality_readings", &v["reading"])?;
        if run["program"] != v["id"] || run["outside"] != true {
            return Err("Choose an open quality exception.".into());
        }
        let note = text(v, "note", 500)?;
        write(vec![
            json!({"op":"update","table":"quality_readings","key":{"id":run["id"]},"where":[eq("resolution",&json!(""))],"expect":1,"set":{"resolution":note,"closed_by":who["displayName"],"closed_at":chrono::Utc::now().to_rfc3339()}}),
        ])?;
        return Ok(json!({"saved":true}));
    }
    let value = number(v, "value")?;
    let outside = value < number(&program, "low")? || value > number(&program, "high")?;
    let id = hash(json!([v["id"], who["userId"], text(v, "ticket", 80)?]));
    write(vec![insert(
        "quality_readings",
        json!({"id":id,"facility":program["facility"],"program":program["id"],"reading":value,"outside":outside,"author":who["displayName"],"resolution":""}),
    )])?;
    Ok(json!({"id":id,"outside":outside}))
}
