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
        let mut stats = json!({});
        if !v["target"].is_null() || !v["deviation"].is_null() {
            let target = number(v, "target")?;
            let sd = number(v, "deviation")?;
            if sd <= 0. {
                return Err("Standard deviation must be positive.".into());
            }
            stats = json!({"target":target,"deviation":sd});
        }
        write(vec![insert(
            "quality_programs",
            json!({"id":id,"facility":site["id"],"accession":name,"assay":test["display"],"test":test["code"],"site":site["name"],"kind":kind,"unit":unit,"low":low,"high":high,"target":stats["target"],"deviation":stats["deviation"],"sequence":0,"author":who["displayName"]}),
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
        let choice = crate::setup::choice("corrective", &v["reasonChoice"])?;
        write(vec![
            json!({"op":"update","table":"quality_readings","key":{"id":run["id"]},"where":[eq("resolution",&json!(""))],"expect":1,"set":{"resolution":choice["label"],"resolution_choice":choice,"closed_by":who["displayName"],"closed_at":chrono::Utc::now().to_rfc3339()}}),
        ])?;
        return Ok(json!({"saved":true}));
    }
    let value = number(v, "value")?;
    let id = hash(json!([v["id"], who["userId"], text(v, "ticket", 80)?]));
    let duplicate =
        read(json!({"table":"quality_readings","where":[eq("id",&json!(id))],"limit":1}))?;
    if let Some(prior) = duplicate["rows"].get(0) {
        return Ok(json!({"id":id,"outside":prior["outside"]}));
    }
    let mut outside = value < number(&program, "low")? || value > number(&program, "high")?;
    let mut stats = Value::Null;
    let mut steps = vec![];
    let seq = program["sequence"].as_i64().unwrap_or(0) + 1;
    if let (Ok(target), Ok(sd)) = (number(&program, "target"), number(&program, "deviation")) {
        let z = (value - target) / sd;
        let pair = if v["paired"].is_null() {
            None
        } else {
            Some(number(v, "paired")?)
        };
        let prev = read(
            json!({"table":"quality_readings","where":[eq("program",&program["id"])],"orderBy":[{"column":"sequence","direction":"desc"},{"column":"id"}],"limit":9}),
        )?;
        let mut values = vec![z];
        values.extend(
            prev["rows"]
                .as_array()
                .into_iter()
                .flatten()
                .filter_map(|r| r["statistics"]["z"].as_f64()),
        );
        let flags = crate::qc_rules::assess(&values, pair.map(|v| (v - target) / sd));
        outside |= flags.iter().any(|f| *f != "1:2s warning")
            || pair.is_some_and(|p| {
                p < number(&program, "low").unwrap() || p > number(&program, "high").unwrap()
            });
        stats = json!({"z":z,"flags":flags,"paired":pair,"bias":if target==0.{None}else{Some((value-target)*100./target.abs())}});
        steps.push(json!({"op":"update","table":"quality_programs","key":{"id":program["id"]},"where":[eq("sequence",&program["sequence"])],"expect":1,"set":{"sequence":seq}}));
    }
    steps.push(insert("quality_readings",json!({"id":id,"facility":program["facility"],"program":program["id"],"reading":value,"sequence":seq,"statistics":stats,"outside":outside,"author":who["displayName"],"resolution":""})));
    write(steps)?;
    Ok(json!({"id":id,"outside":outside,"statistics":stats}))
}
