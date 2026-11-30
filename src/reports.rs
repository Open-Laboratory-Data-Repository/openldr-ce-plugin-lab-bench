use crate::laboratory::{ce, event, hash, insert, row, update, write, Answer};
use chrono::Utc;
use openldr_plugin_sdk::host::fhir_emit;
use serde_json::{json, Value};

fn id_for(r: &Value, n: i64, kind: &str, index: usize) -> String {
    hash(json!(["lab-bench", r["id"], n, kind, index]))
}
fn reference(kind: &str, id: &str) -> Value {
    json!({"reference":format!("{kind}/{id}")})
}

fn resources(r: &Value, test: &Value, n: i64) -> Result<(String, Vec<Value>), String> {
    let patient = r["patient_ref"]
        .as_str()
        .ok_or("Link a patient before issuing a report.")?;
    let subject = reference("Patient", patient);
    let sample_id = id_for(r, 1, "sample", 0);
    let order_id = id_for(r, 1, "order", 0);
    let report_id = id_for(r, 1, "report", 0);
    let sample = reference("Specimen", &sample_id);
    let request = reference("ServiceRequest", &order_id);
    let status = if n == 1 { "final" } else { "amended" };
    let mut codings = vec![
        json!({"system":"urn:openldr:codesystem:test-catalog","code":r["test"],"display":r["assay"]}),
    ];
    if let Some(loinc) = test["loinc"].as_str() {
        codings.push(json!({"system":"http://loinc.org","code":loinc}));
    }
    let code = json!({"coding":codings,"text":r["assay"]});
    let mut records = vec![
        json!({"resourceType":"Specimen","id":sample_id,"subject":subject,"accessionIdentifier":{"value":r["accession"]},"identifier":[{"value":r["sample_label"].as_str().or(r["accession"].as_str())}]}),
        json!({"resourceType":"ServiceRequest","id":order_id,"status":"completed","intent":"order","authoredOn":r["created_at"],"code":code,"subject":subject,"specimen":[sample],"requisition":{"value":r["accession"]}}),
    ];
    if r["sample_type"].is_object() {
        records[0]["type"] = json!({"coding":[r["sample_type"]]});
    }
    if r["received_at"].is_string() {
        records[0]["receivedTime"] = r["received_at"].clone();
    }
    if r["collected_at"].is_string() {
        records[0]["collection"] = json!({"collectedDateTime":r["collected_at"]});
    }
    if let Some(condition) = r["sample_condition"].as_str() {
        records[0]["condition"] = json!([{"text":condition}]);
    }
    if let Some(site) = r["facility"].as_str() {
        records[1]["requester"] =
            json!({"reference":format!("Organization/{site}"),"display":r["site"]});
    }
    let mut refs = vec![];
    for v in r["result_values"].as_array().into_iter().flatten() {
        let coded =
            json!({"coding":[{"system":v["system"],"code":v["code"],"display":v["label"]}]});
        let values = match v["type"].as_str() {
            Some("coded" | "multicoded") => v["value"]
                .as_array()
                .ok_or("Invalid coded result.")?
                .iter()
                .map(|c| ("valueCodeableConcept", json!({"coding":[c]})))
                .collect(),
            Some("numeric") => {
                let num = v["value"]
                    .as_str()
                    .and_then(|s| s.parse::<f64>().ok())
                    .filter(|n| n.is_finite())
                    .ok_or("Invalid numeric result.")?;
                let mut q = json!({"value":num});
                if let Some(unit) = v["unit"].as_str() {
                    q["unit"] = json!(unit);
                }
                vec![("valueQuantity", q)]
            }
            Some("boolean") => vec![("valueBoolean", json!(v["value"] == "true"))],
            Some("date") => vec![("valueDateTime", v["value"].clone())],
            Some("text") => vec![("valueString", v["value"].clone())],
            _ => return Err("Unknown result type.".into()),
        };
        for (k, val) in values {
            let id = hash(json!([
                "lab-bench",
                r["id"],
                "observation",
                v["system"],
                v["code"],
                val.get("coding")
                    .and_then(|c| c.get(0))
                    .map(|c| json!([c["system"], c["code"]]))
            ]));
            let mut obs = json!({"resourceType":"Observation","id":id,"status":status,"subject":subject,"code":coded,"specimen":sample,"basedOn":[request],"issued":r["release_stamp"]});
            obs[k] = val;
            if let Some(flag) = v["interpretation"].as_str() {
                obs["interpretation"] = json!([{"text":flag}]);
            }
            if let Some(band) = v["band"].as_object() {
                let mut range = json!({});
                for edge in ["low", "high"] {
                    if let Some(number) = band.get(edge).filter(|v| v.is_number()) {
                        range[edge] = json!({"value":number});
                        if let Some(unit) = band
                            .get("unit")
                            .and_then(Value::as_str)
                            .or(v["unit"].as_str())
                        {
                            range[edge]["unit"] = json!(unit);
                        }
                    }
                }
                if let Some(name) = band.get("name").and_then(Value::as_str) {
                    range["text"] = json!(name);
                }
                if range != json!({}) {
                    obs["referenceRange"] = json!([range]);
                }
            }
            refs.push(reference("Observation", &id));
            records.push(obs);
        }
    }
    let mut report = json!({"resourceType":"DiagnosticReport","id":report_id,"identifier":[{"system":"urn:openldr:lab-bench:report","value":r["id"]}],"status":status,"subject":subject,"basedOn":[request],"specimen":[sample],"code":code,"issued":r["release_stamp"],"resultsInterpreter":[{"display":r["reviewer"].as_str().or(r["owner_name"].as_str())}],"result":refs,"conclusion":r["result_text"]});
    report["identifier"].as_array_mut().unwrap().push(json!({
        "system":"urn:openldr:issued-edition","value":id_for(r,n,"report",0)
    }));
    report["extension"] = json!([{"url":"urn:openldr:edition-number","valuePositiveInt":n}]);
    if let Some(site) = crate::setup::get()?["performer"]["id"].as_str() {
        let current = ce("facilities.get", json!({"id":site}))?;
        if let Some(code) = current["facilityCode"].as_str() {
            report["performer"] = json!([{"reference":format!("Organization/{site}"),"identifier":{"system":"urn:openldr:default_fac","value":code},"display":current["name"]}]);
        }
    }
    records.push(report);
    if r["referral"]["external_report"].is_string() {
        if let Some(report) = records
            .iter_mut()
            .find(|resource| resource["resourceType"] == "DiagnosticReport")
        {
            report["performer"] = json!([{"reference":format!("Organization/{}",r["referral"]["destination"].as_str().unwrap()),"display":r["referral"]["site"]}]);
            report["identifier"].as_array_mut().unwrap().push(json!({"system":"urn:openldr:lab-bench:referral-report","value":r["referral"]["external_report"]}));
        }
    }
    let mut provenance = json!({"resourceType":"Provenance","id":id_for(r,n,"provenance",0),"target":[reference("DiagnosticReport",&report_id)],"recorded":r["release_stamp"],"agent":[{"who":{"display":r["reviewer"].as_str().or(r["owner_name"].as_str())}}]});
    if n > 1 {
        provenance["entity"] = json!([{"role":"revision","what":json!({"identifier":{"system":"urn:openldr:lab-bench:edition","value":id_for(r,n-1,"report",0)}})}]);
        let mut reason = json!({"text":r["amend_reason"]});
        if let Some(code) = r["amend_choice"]["code"].as_str() {
            reason["coding"] = json!([{"system":"urn:openldr:lab-bench:exception-reason","code":code,"display":r["amend_choice"]["display"]}]);
        }
        provenance["reason"] = json!([reason]);
    }
    records.push(provenance);
    Ok((report_id, records))
}

pub fn issue(v: &Value, who: &Value) -> Answer {
    let mut r = row("specimens", &v["id"])?;
    if who["facilities"] != "*" {
        return Err("CE requires an unrestricted reviewer to send the report.".into());
    }
    if !r["patient_ref"].is_string() {
        return Err("Report delivery requires a linked patient.".into());
    }
    let revision = r["revision"].as_i64().ok_or("Missing revision.")?;
    if r["stage"] == "released" && r["revision"] == v["revision"] {
        return Ok(json!({"stage":"released"}));
    }
    if r["revision"] != v["revision"] {
        return Err("The record changed. Reopen it.".into());
    }
    let n = r["edition"].as_i64().unwrap_or(0) + 1;
    let now = Utc::now();
    let stamp = if r["stage"] == "completed" {
        now.to_rfc3339()
    } else {
        r["release_stamp"].as_str().unwrap_or("").to_string()
    };
    if !matches!(r["stage"].as_str(), Some("completed" | "publishing")) {
        return Err("Review this result before issuing it.".into());
    }
    if r["stage"] == "publishing"
        && r["delivery_lease"]
            .as_str()
            .and_then(|s| chrono::DateTime::parse_from_rfc3339(s).ok())
            .is_some_and(|start| now.signed_duration_since(start).num_seconds() < 120)
    {
        return Err("Delivery is already in progress.".into());
    }
    r["release_stamp"] = json!(stamp);
    let id = id_for(&r, 1, "report", 0);
    let records = if let Some(bundle) = r["delivery_bundle"].as_array() {
        bundle.clone()
    } else {
        let test = ce("testCatalog.get", json!({"code":r["test"]}))?;
        let (_, mut bundle) = resources(&r, &test, n)?;
        if n > 1 {
            let prev = row("editions", &json!(id_for(&r, n - 1, "report", 0)))?;
            let previous = prev["observation_ids"]
                .as_array()
                .cloned()
                .unwrap_or_else(|| {
                    // Before 0.3.2 observation ids used their position within an edition.
                    let len: usize = prev["snapshot"]
                        .as_array()
                        .into_iter()
                        .flatten()
                        .map(|v| v["value"].as_array().map_or(1, Vec::len))
                        .sum();
                    (0..len)
                        .map(|i| json!(id_for(&r, n - 1, "observation", i)))
                        .collect()
                });
            for old in previous {
                if !bundle
                    .iter()
                    .any(|item| item["resourceType"] == "Observation" && item["id"] == old)
                {
                    bundle.push(json!({"resourceType":"Observation","id":old,"status":"entered-in-error","code":{"text":r["assay"]},"subject":reference("Patient",r["patient_ref"].as_str().unwrap())}));
                }
            }
        }
        bundle
    };
    write(vec![
        update(
            &r,
            json!({"stage":"publishing","revision":revision+1,"release_stamp":stamp,"delivery_lease":now.to_rfc3339(),"delivery_bundle":records}),
        ),
        event(&r, revision + 1, who, "publishing", ""),
    ])?;
    r["revision"] = json!(revision + 1);
    if let Err(error) = fhir_emit(&records) {
        write(vec![
            update(
                &r,
                json!({"delivery_lease":Value::Null,"last_delivery_error":error.to_string(),"revision":revision+2}),
            ),
            event(&r, revision + 2, who, "delivery_failed", ""),
        ])?;
        return Err(format!(
            "CE delivery is pending. Reopen the record to retry. {error}"
        ));
    }
    let observation_ids: Vec<_> = records
        .iter()
        .filter(|r| r["resourceType"] == "Observation" && r["status"] != "entered-in-error")
        .map(|r| &r["id"])
        .collect();
    let revision = r["revision"].as_i64().unwrap() + 1;
    let edition = json!({"id":id_for(&r,n,"report",0),"observation_ids":observation_ids,"report_id":id,"specimen":r["id"],"facility":r["facility"],"patient_ref":r["patient_ref"],"accession":r["accession"],"site":r["site"],"assay":r["assay"],"result_text":r["result_text"],"edition":n,"signed_by":r["reviewer"].as_str().or(r["owner_name"].as_str()),"issued":r["release_stamp"],"amend_reason":r["amend_reason"].as_str().unwrap_or(""),"snapshot":r["result_values"]});
    let mut finish = vec![
        update(
            &r,
            json!({"stage":"released","last_delivery_error":Value::Null,"edition":n,"delivery_lease":Value::Null,"delivery_bundle":Value::Null,"revision":revision}),
        ),
        insert("editions", edition),
        event(&r, revision, who, "release", ""),
    ];
    if n > 1 {
        finish.push(json!({"op":"update","table":"editions","key":{"id":id_for(&r,n-1,"report",0)},"expect":1,"set":{"superseded_by":id_for(&r,n,"report",0)}}));
    }
    write(finish)?;
    Ok(json!({"stage":"released","reportId":id,"edition":n}))
}
