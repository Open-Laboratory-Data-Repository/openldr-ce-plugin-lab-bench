use crate::laboratory::*;
use chrono::{NaiveDate, Utc};
use serde_json::{json, Value};

fn date(v: &Value, key: &str) -> Result<String, String> {
    let s = text(v, key, 10)?;
    let d = NaiveDate::parse_from_str(s, "%Y-%m-%d").map_err(|_| "Enter a calendar date.")?;
    Ok(d.to_string())
}
pub fn run(op: &str, v: &Value, who: &Value) -> Answer {
    if op == "eqa_schemes" {
        return register_page("schemes", v);
    }
    if op == "eqa_enrol" {
        let site = ce("facilities.get", json!({"id":text(v,"facility",200)?}))?;
        let name = text(v, "name", 140)?;
        let id = hash(json!(["scheme", site["id"], name]));
        write(vec![insert(
            "schemes",
            json!({"id":id,"facility":site["id"],"site":site["name"],"accession":name,"provider":text(v,"provider",140)?,"contact":text(v,"contact",180)?}),
        )])?;
        return Ok(json!({"id":id}));
    }
    if op == "eqa_scheme" || op == "eqa_new" {
        let s = row("schemes", &v["id"])?;
        if op == "eqa_scheme" {
            let cycles = read(
                json!({"table":"cycles","where":[eq("scheme",&s["id"])],"orderBy":[{"column":"created_at","direction":"desc"},{"column":"id"}],"limit":v["limit"].as_u64().unwrap_or(10).clamp(1,100),"offset":v["offset"].as_u64().unwrap_or(0),"count":true}),
            )?;
            return Ok(json!({"scheme":s,"cycles":cycles}));
        }
        let code = text(v, "code", 140)?;
        let id = hash(json!(["cycle", s["id"], code]));
        let stamp = Utc::now().to_rfc3339();
        write(vec![insert(
            "cycles",
            json!({"id":id,"facility":s["facility"],"scheme":s["id"],"accession":code,"received":date(v,"received")?,"phase":"testing","revision":1,"analytes":[],"history":[{"phase":"testing","by":who["displayName"],"at":stamp}]}),
        )])?;
        return Ok(json!({"id":id}));
    }
    let c = row("cycles", &v["id"])?;
    if op == "eqa_cycle" {
        return Ok(c);
    }
    if v["revision"] != c["revision"] {
        return Err("Cycle changed. Reopen it.".into());
    }
    let p = c["phase"].as_str().unwrap_or("");
    let action = text(v, "action", 20)?;
    let mut results = c["analytes"].as_array().cloned().unwrap_or_default();
    let mut resolution = Value::Null;
    let next = match (p, action) {
        ("testing", "add") => {
            let test = ce("testCatalog.get", json!({"code":text(v,"test",200)?}))?;
            if results.len() >= 64 || results.iter().any(|r| r["test"] == test["code"]) {
                return Err("Test already entered or cycle is full.".into());
            }
            let value = v["value"]
                .as_f64()
                .filter(|n| n.is_finite())
                .ok_or("Enter a numeric result.")?;
            results.push(json!({"test":test["code"],"name":test["display"],"unit":text(v,"unit",50)?,"value":value}));
            "testing"
        }
        ("testing", "remove") => {
            let previous = results.len();
            results.retain(|r| r["test"] != v["test"]);
            if results.len() == previous {
                return Err("Select an entered analyte.".into());
            }
            "testing"
        }
        ("testing", "review") if !results.is_empty() => "reviewed",
        ("reviewed", "reopen") => "testing",
        ("reviewed", "submit") => {
            text(v, "receipt", 180)?;
            "submitted"
        }
        ("submitted", "feedback") => {
            let feedback = v["feedback"]
                .as_array()
                .filter(|f| f.len() == results.len())
                .ok_or("Enter the provider feedback for every analyte.")?;
            for r in &mut results {
                let f = feedback
                    .iter()
                    .find(|f| f["test"] == r["test"])
                    .ok_or("Missing analyte feedback.")?;
                let target = f["target"].as_f64().ok_or("Enter the assigned value.")?;
                let sd = f["sd"]
                    .as_f64()
                    .filter(|s| *s > 0.)
                    .ok_or("Enter the provider's positive standard deviation.")?;
                let grade = crate::setup::choice("grades", &f["gradeChoice"])?;
                let delta = r["value"].as_f64().unwrap() - target;
                r["feedback"] = json!({"target":target,"sd":sd,"z":delta/sd,"bias":if target==0.{None}else{Some(100.*delta/target.abs())},"grade":grade["label"],"gradeChoice":grade,"corrective":f["corrective"]==true});
            }
            "feedback"
        }
        ("feedback", "close") => {
            if !v["reasonChoice"].is_null()
                || results.iter().any(|r| r["feedback"]["corrective"] == true)
            {
                resolution = crate::setup::choice("corrective", &v["reasonChoice"])?;
            }
            "closed"
        }
        _ => return Err("This action is unavailable at this stage.".into()),
    };
    let mut history = c["history"].as_array().cloned().unwrap_or_default();
    history.push(json!({"phase":next,"action":action,"by":who["displayName"],"at":Utc::now().to_rfc3339(),"receipt":v["receipt"].as_str(),"resolution":resolution["label"],"reasonChoice":resolution}));
    write(vec![
        json!({"op":"update","table":"cycles","key":{"id":c["id"]},"where":[eq("revision",&c["revision"])],"expect":1,"set":{"phase":next,"analytes":results,"history":history,"revision":c["revision"].as_i64().unwrap()+1}}),
    ])?;
    Ok(json!({"phase":next}))
}
