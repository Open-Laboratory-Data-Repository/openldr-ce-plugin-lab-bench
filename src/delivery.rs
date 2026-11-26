use crate::laboratory::{ce, eq, hash, insert, read, row, write, Answer};
use openldr_plugin_sdk::host::fhir_emit;
use serde_json::{json, Value};

pub fn reasons() -> Answer {
    let response = ce(
        "valueset.expand",
        json!({"url":"urn:openldr:valueset:order-reject-reason","count":1000}),
    )?;
    Ok(json!({"rows":response["expansion"]["contains"].as_array().cloned().unwrap_or_default()}))
}

pub fn chosen_reason(input: &Value) -> Answer {
    if input["code"].is_string() {
        return reasons()?["rows"]
            .as_array()
            .and_then(|a| {
                a.iter()
                    .find(|r| r["system"] == input["system"] && r["code"] == input["code"])
            })
            .cloned()
            .ok_or("Choose a current CE rejection reason.".into());
    }
    Err("Select a CE rejection code.".into())
}

// The rejected collection and any subsequent replacement must keep different CE request IDs.
pub fn enqueue(r: &Value, reason: &Value, revision: i64) -> (String, Value) {
    let id = hash(json!([
        "lab-bench",
        r["id"],
        "rejected-collection",
        revision
    ]));
    let mut parts = vec![
        json!({"url":"reason","valueString":reason["display"].as_str().or(reason["code"].as_str()).unwrap_or("Rejected")}),
    ];
    if let Some(code) = reason["code"].as_str() {
        parts.push(json!({"url":"code","valueCode":code}));
    }
    let mut resource = json!({"resourceType":"ServiceRequest","id":id,"status":"revoked","intent":"order","code":{"coding":[{"system":"urn:openldr:codesystem:test-catalog","code":r["test"],"display":r["assay"]}]},"requisition":{"value":r["accession"]},"requester":{"reference":format!("Organization/{}",r["facility"].as_str().unwrap()),"display":r["site"]},"authoredOn":r["created_at"],"extension":[{"url":"urn:openldr:ext:rejection","extension":parts}]});
    if let Some(label) = r["sample_label"].as_str().filter(|s| !s.is_empty()) {
        resource["specimen"] = json!([{"identifier":{"value":label}}]);
    }
    (
        id.clone(),
        insert(
            "rejections",
            json!({"id":id,"facility":r["facility"],"specimen":r["id"],"accession":r["accession"],"assay":r["assay"],"site":r["site"],"state":"pending","resource":resource}),
        ),
    )
}

pub fn send(id: &Value, who: &Value) -> Answer {
    let item = row("rejections", id)?;
    if item["state"] == "sent" {
        return Ok(json!({"state":"sent","id":id}));
    }
    if who["facilities"] != "*" {
        return Ok(
            json!({"state":"pending","message":"An unrestricted user can send this rejection."}),
        );
    }
    let r = row("specimens", &item["specimen"])?;
    let Some(patient) = r["patient_ref"].as_str() else {
        return Ok(
            json!({"state":"pending","message":"Link the patient to this test before retrying."}),
        );
    };
    let mut resource = item["resource"].clone();
    resource["subject"] = json!({"reference":format!("Patient/{patient}")});
    let (state, error) = match fhir_emit(&[resource]) {
        Ok(_) => ("sent", Value::Null),
        Err(e) => ("pending", json!(e.to_string())),
    };
    // Replays PUT the same immutable resource. A late failure cannot reopen a successful delivery.
    write(vec![
        json!({"op":"update","table":"rejections","key":{"id":id},"where":[eq("state",&json!("pending"))],"set":{"state":state,"last_error":error}}),
    ])?;
    Ok(json!({"state":state,"message":error,"id":id}))
}
pub fn pending(v: &Value) -> Answer {
    let mut filters = vec![eq("state", &json!("pending"))];
    if let Some(q) = v["q"].as_str().filter(|q| !q.is_empty()) {
        filters.push(json!({"column":"accession","op":"prefix","value":q}));
    }
    let order = crate::laboratory::register_options(
        "rejections",
        v,
        &mut filters,
        json!([{"column":"created_at"},{"column":"id"}]),
    )?;
    read(
        json!({"table":"rejections","where":filters,"orderBy":order,"count":true,"limit":v["limit"].as_u64().unwrap_or(10).clamp(1,100),"offset":v["offset"].as_u64().unwrap_or(0)}),
    )
}

// A bounded retry pass keeps ordinary reception responsive. Review also exposes every pending item.
pub fn retry_pending(who: &Value) {
    if who["facilities"] != "*" {
        return;
    }
    if let Ok(page) = pending(&json!({"limit":5})) {
        for r in page["rows"].as_array().into_iter().flatten() {
            let _ = send(&r["id"], who);
        }
    }
}
