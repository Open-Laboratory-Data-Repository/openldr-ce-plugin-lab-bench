use crate::results::check_scalar;
use openldr_plugin_sdk::host::ce_read;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

type Answer = Result<Value, String>;
fn ce(op: &str, input: Value) -> Answer {
    ce_read(op, input).map_err(|e| e.to_string())
}
pub fn form(row: &Value) -> Answer {
    let test = ce("testCatalog.get", json!({"code":row["test"]}))?;
    let mut fields = Vec::new();
    for mut p in test["resultParams"]
        .as_array()
        .into_iter()
        .flatten()
        .cloned()
    {
        let term = ce(
            "valueset.lookup",
            json!({"system":p["system"],"code":p["code"]}),
        )?;
        p["label"] = term["display"]
            .as_str()
            .map(|d| json!(d))
            .unwrap_or_else(|| p["code"].clone());
        p["unit"] = term["properties"]["parm_units"].clone();
        fields.push(p);
    }
    if row["patient_ref"].is_string() && !fields.is_empty() {
        let answer = ce(
            "testCatalog.resultParams",
            json!({"tests":[{"system":"urn:openldr:codesystem:test-catalog","code":row["test"]}],"patientRef":row["patient_ref"]}),
        )?;
        for field in &mut fields {
            if let Some(param) = answer["tests"][0]["params"].as_array().and_then(|p| {
                p.iter()
                    .find(|r| r["system"] == field["system"] && r["code"] == field["code"])
            }) {
                field["band"] = param["band"].clone();
            }
        }
    }
    let mut legacy_fields = fields.clone();
    for field in &mut legacy_fields {
        field.as_object_mut().unwrap().remove("bands");
    }
    let legacy = format!(
        "{:x}",
        Sha256::digest(json!(legacy_fields).to_string().as_bytes())
    );
    let signature = format!("{:x}", Sha256::digest(json!(fields).to_string().as_bytes()));
    Ok(
        json!({"fields":fields,"signature":signature,"legacySignature":legacy,"verification":test["requiresVerification"],"testCode":test["testCode"],"loinc":test["loinc"]}),
    )
}
pub fn options(row: &Value, input: &Value) -> Answer {
    let test = ce("testCatalog.get", json!({"code":row["test"]}))?;
    let idx = input["index"].as_u64().ok_or("Unknown result field.")? as usize;
    let url = test["resultParams"][idx]["valueSetUrl"]
        .as_str()
        .ok_or("No configured answer list.")?;
    let offset = input["offset"].as_u64().unwrap_or(0);
    let q = input["q"].as_str().unwrap_or("").trim();
    let vs = ce(
        "valueset.expand",
        json!({"url":url,"count":30,"filter":q,"offset":offset}),
    )?;
    Ok(vs["expansion"].clone())
}
pub fn submission(row: &Value, input: &Value) -> Result<(String, Value), String> {
    let schema = form(row)?;
    if schema["signature"] != input["signature"] {
        return Err("The test definition changed. Reopen this specimen.".into());
    }
    let fields = schema["fields"].as_array().ok_or("No test definition.")?;
    if fields.is_empty() {
        let text = input["result"].as_str().unwrap_or("").trim();
        if text.is_empty() || text.len() > 2000 {
            return Err("Enter a result of up to 2000 bytes.".into());
        }
        return Ok((text.to_owned(), json!([])));
    }
    let answers = input["answers"]
        .as_array()
        .filter(|v| v.len() == fields.len())
        .ok_or("Complete the result form.")?;
    let today = chrono::Utc::now().date_naive();
    let mut stored = vec![];
    let mut lines = vec![];
    for (i, (p, a)) in fields.iter().zip(answers).enumerate() {
        let label = p["label"].as_str().unwrap_or("Result");
        let missing = a.is_null()
            || a.as_str().is_some_and(|s| s.trim().is_empty())
            || a.as_array().is_some_and(Vec::is_empty);
        if missing {
            if p["required"] != false {
                return Err(format!("{label} is required."));
            }
            continue;
        }
        let (shown, value) = if matches!(p["resultType"].as_str(), Some("coded" | "multicoded")) {
            let choices = a
                .as_array()
                .filter(|a| !a.is_empty() && a.len() <= 50)
                .ok_or("Select an answer.")?;
            if p["resultType"] == "coded" && choices.len() != 1 {
                return Err(format!("{label} takes one answer."));
            }
            let mut checked = vec![];
            let mut displays = vec![];
            for choice in choices {
                let code = choice["code"]
                    .as_str()
                    .filter(|s| !s.is_empty() && s.len() <= 200)
                    .ok_or("Invalid answer code.")?;
                let vs = ce(
                    "valueset.expand",
                    json!({"url":p["valueSetUrl"],"count":10000,"filter":code}),
                )?;
                let item = vs["expansion"]["contains"]
                    .as_array()
                    .and_then(|rows| {
                        rows.iter()
                            .find(|r| r["system"] == choice["system"] && r["code"] == code)
                    })
                    .ok_or(format!("{label} contains an unavailable answer."))?;
                if checked.contains(item) {
                    return Err(format!("{label} contains a duplicate answer."));
                }
                displays.push(item["display"].as_str().unwrap_or(code).to_owned());
                checked.push(item.clone());
            }
            (displays.join(", "), json!(checked))
        } else {
            let text = a.as_str().ok_or(format!("Invalid {label}."))?.trim();
            check_scalar(p, text, today).map_err(|reason| format!("{label}: {reason}"))?;
            (text.to_owned(), json!(text))
        };
        let band = if input["ranges"][i].is_object() {
            p["bands"]
                .as_array()
                .and_then(|bands| bands.iter().find(|b| **b == input["ranges"][i]))
                .ok_or("The selected reference interval changed. Reopen the test.")?
        } else {
            &p["band"]
        };
        let unit = p["unit"]
            .as_str()
            .filter(|s| !s.is_empty())
            .map(|u| format!(" {u}"))
            .unwrap_or_default();
        lines.push(format!("{label}: {shown}{unit}"));
        let interpretation = if p["resultType"] == "numeric" {
            value
                .as_str()
                .and_then(|s| s.parse::<f64>().ok())
                .and_then(|n| crate::results::interval_status(n, band, p["unit"].as_str()))
        } else {
            None
        };
        let unassessed =
            p["resultType"] == "numeric"
                && interpretation.is_none()
                && p["bands"].as_array().into_iter().flatten().any(|band| {
                    band["criticalLow"].is_number() || band["criticalHigh"].is_number()
                });
        stored.push(json!({"unassessedCriticalLimits":unassessed,"system":p["system"],"code":p["code"],"label":label,"type":p["resultType"],"unit":p["unit"],"band":band,"interpretation":interpretation,"value":value}));
    }
    if stored.is_empty() {
        return Err("Enter at least one result.".into());
    }
    Ok((lines.join("\n"), json!(stored)))
}
