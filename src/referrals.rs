use crate::laboratory::*;
use serde_json::{json, Value};

pub fn run(v: &Value, who: &Value) -> Answer {
    let r = row("specimens", &v["id"])?;
    let revision = r["revision"].as_i64().ok_or("Missing revision.")?;
    if v["revision"] != revision {
        return Err("Record changed. Reopen the referral.".into());
    }
    let action = text(v, "action", 32)?;
    let mut referral = r["referral"].clone();
    let choice = if matches!(action, "dispatch" | "recall") {
        crate::setup::choice("referrals", &v["reasonChoice"])?
    } else {
        Value::Null
    };
    let (next, note) = match (r["stage"].as_str(), action) {
        (Some("received"), "dispatch") => {
            let dest = ce("facilities.get", json!({"id":text(v,"destination",200)?}))?;
            if dest["id"] == r["facility"] {
                return Err("Choose another facility.".into());
            }
            let reason = choice["label"].as_str().unwrap();
            referral = json!({"id":hash(json!(["referral",r["id"],revision])),"destination":dest["id"],"site":dest["name"],"facility_code":dest["facilityCode"],"source":r["site"],"tracking":text(v,"tracking",160)?,"reason":reason,"reasonChoice":choice});
            let route = crate::setup::referral_route(
                &json!({"facility":r["facility"],"destination":dest["facilityCode"]}),
                who,
                false,
            )?;
            if !route.is_null() {
                let packet = match dispatch_packet(&r, &referral) {
                    Ok(packet) => packet,
                    Err(_) => {
                        referral["poll_problem"] =
                            json!({"state":"attention","at":chrono::Utc::now().to_rfc3339()});
                        Value::Null
                    }
                };
                referral["exchange"] = json!({"origin":route["origin"],"connector":route["connector"],"packet":packet,"submitted":false});
            }
            (
                "referred",
                format!("{} · {}", dest["name"].as_str().unwrap_or(""), reason),
            )
        }
        (Some("referred"), "acknowledge") => {
            ("referral_testing", text(v, "reference", 180)?.to_owned())
        }
        (Some("referral_testing"), "record_return") => {
            let summary = text(v, "summary", 4000)?;
            referral["summary"] = json!(summary);
            referral["external_report"] = json!(text(v, "reference", 180)?);
            (
                "referral_returned",
                v["reference"].as_str().unwrap().to_owned(),
            )
        }
        (Some("referral_returned"), "transcribe") => (
            "running",
            "Reference report received for local verification".into(),
        ),
        (Some("referred"), "recall") => ("received", choice["label"].as_str().unwrap().to_owned()),
        _ => return Err("This referral cannot take that action at its current stage.".into()),
    };
    referral["updated_at"] = json!(chrono::Utc::now().to_rfc3339());
    if action == "acknowledge" {
        referral["external_accession"] = v["reference"].clone();
    }
    let mut audit = event(&r, revision + 1, who, action, &note);
    audit["values"]["reason_choice"] = choice;
    write(vec![
        update(
            &r,
            json!({"stage":next,"referral":referral,"revision":revision+1,"owner":who["userId"],"owner_name":who["displayName"]}),
        ),
        audit,
    ])?;
    Ok(json!({"stage":next,"referral":referral}))
}

const DISPATCH: &str = "openldr.laboratory.referral.v1";
const RETURN: &str = "openldr.laboratory.return.v1";
fn dispatch_packet(r: &Value, referral: &Value) -> Answer {
    let dest = text(referral, "facility_code", 120)?;
    let p = ce("patients.get", json!({"pluginRef":r["patient_ref"]}))?;
    let test = ce("testCatalog.get", json!({"code":r["test"]}))?;
    Ok(
        json!({"kind":DISPATCH,"referral":referral["id"],"source_specimen":r["id"],"accession":r["accession"],"source":r["site"],"destination":dest,"patient":p["name"],"birthDate":p["birthDate"],"assay":r["assay"],"testCode":test["testCode"],"loinc":test["loinc"],"label":r["sample_label"],"tracking":referral["tracking"]}),
    )
}

pub fn packet(op: &str, v: &Value, who: &Value) -> Answer {
    if op == "referral_receive" {
        let p = &v["packet"];
        if p["kind"] != DISPATCH {
            return Err("Choose a Laboratory dispatch file.".into());
        }
        let key = text(p, "referral", 64)?;
        if key.len() != 64 || !key.bytes().all(|b| b.is_ascii_hexdigit()) {
            return Err("Invalid referral ID.".into());
        }
        let site = ce("facilities.get", json!({"id":text(v,"facility",200)?}))?;
        if !p["destination"].is_string() || site["facilityCode"] != p["destination"] {
            return Err("The receiving facility code must match the dispatch.".into());
        }
        let patient = ce(
            "patients.get",
            json!({"pluginRef":text(v,"patientRef",200)?}),
        )?;
        if p["birthDate"].is_string()
            && patient["birthDate"].is_string()
            && p["birthDate"] != patient["birthDate"]
        {
            return Err(
                "Patient birth dates differ. Resolve the identity before receiving.".into(),
            );
        }
        let test = ce("testCatalog.get", json!({"code":text(v,"test",200)?}))?;
        if !(p["testCode"].is_string() && p["testCode"] == test["testCode"]
            || p["loinc"].is_string() && p["loinc"] == test["loinc"])
        {
            return Err("Choose the matching catalog test or LOINC code.".into());
        }
        let accession = format!("REF-{key}");
        let found = read(
            json!({"table":"specimens","where":[eq("accession",&json!(accession)),eq("facility",&site["id"])],"limit":1}),
        )?;
        if let Some(r) = found["rows"].get(0) {
            if r["inbound"]["referral"] == key
                && r["patient_ref"] == v["patientRef"]
                && r["test"] == test["code"]
            {
                return Ok(json!({"id":r["id"],"accession":accession,"caseId":r["case_id"]}));
            }
            return Err("Referral already received with a different match.".into());
        }
        let request = json!({"accession":accession,"facility":site["id"],"patientRef":v["patientRef"],"test":test["code"],"requester":text(p,"source",160)?});
        let link = json!({"referral":key,"source_specimen":text(p,"source_specimen",128)?,"source":p["source"],"source_accession":text(p,"accession",120)?,"destination":p["destination"]});
        let mut saved = match make_order(&request, who, false, Some(&link)) {
            Ok(saved) => saved,
            Err(error) => {
                let concurrent = read(
                    json!({"table":"specimens","where":[eq("accession",&json!(accession)),eq("facility",&site["id"])],"limit":1}),
                )?;
                if let Some(r) = concurrent["rows"].get(0) {
                    if r["inbound"]["referral"] == key
                        && r["patient_ref"] == v["patientRef"]
                        && r["test"] == test["code"]
                    {
                        return Ok(
                            json!({"id":r["id"],"accession":accession,"caseId":r["case_id"]}),
                        );
                    }
                }
                return Err(error);
            }
        };
        saved["accession"] = json!(accession);
        return Ok(saved);
    }
    let r = row("specimens", &v["id"])?;
    if op == "referral_export" {
        if !matches!(r["stage"].as_str(), Some("referred" | "referral_testing")) {
            return Err("Dispatch this test first.".into());
        }
        let packet = &r["referral"]["exchange"]["packet"];
        if !packet.is_null() {
            ce("patients.get", json!({"pluginRef":r["patient_ref"]}))?;
            ce("testCatalog.get", json!({"code":r["test"]}))?;
            return Ok(packet.clone());
        }
        return dispatch_packet(&r, &r["referral"]);
    }
    if op == "referral_edition" {
        if r["stage"] != "released" || r["inbound"].is_null() {
            return Err("Issue an inbound referral report first.".into());
        }
        let e=read(json!({"table":"editions","where":[eq("specimen",&r["id"]),eq("edition",&r["edition"])],"limit":1}))?["rows"][0].clone();
        if e.is_null() {
            return Err("Issued edition unavailable.".into());
        }
        return Ok(
            json!({"kind":RETURN,"referral":r["inbound"]["referral"],"source_specimen":r["inbound"]["source_specimen"],"destination":r["inbound"]["destination"],"accession":r["accession"],"report":e["report_id"],"edition":e["edition"],"issued":e["issued"],"signed_by":e["signed_by"],"summary":e["result_text"]}),
        );
    }
    let p = &v["packet"];
    if p["kind"] != RETURN
        || r["id"] != p["source_specimen"]
        || !p["referral"].is_string()
        || r["referral"]["id"] != p["referral"]
        || r["referral"]["facility_code"] != p["destination"]
    {
        return Err("The return does not match this referral.".into());
    }
    if r["referral"]["returned_packet"] == *p {
        return Ok(json!({"stage":r["stage"]}));
    }
    if !matches!(r["stage"].as_str(), Some("referred" | "referral_testing"))
        || v["revision"] != r["revision"]
    {
        return Err("Reopen the referral before recording the return.".into());
    }
    let revision = r["revision"].as_i64().unwrap() + 1;
    let mut link = r["referral"].clone();
    link["external_report"] = json!(text(p, "report", 180)?);
    link["summary"] = json!(text(p, "summary", 64000)?);
    link["external_accession"] = json!(text(p, "accession", 120)?);
    if p.to_string().len() > 100_000 {
        return Err("Return file too large.".into());
    }
    link["returned_packet"] = p.clone();
    write(vec![
        update(
            &r,
            json!({"revision":revision,"stage":"referral_returned","referral":link}),
        ),
        event(
            &r,
            revision,
            who,
            "record_return",
            "Reference report imported for verification",
        ),
    ])?;
    Ok(json!({"stage":"referral_returned"}))
}

/// An exchange account has one enabled sending-site and receiving-facility binding.
pub fn exchange(op: &str, input: &Value, owner: &str, owner_name: &Value) -> Answer {
    use crate::exchange_receipt::{owned, reply, submission_id, UNAVAILABLE};
    let binding = row("referral_accounts", &json!(owner)).map_err(|_| UNAVAILABLE)?;
    if binding["enabled"] != true {
        return Err(UNAVAILABLE.into());
    }
    let submitting = op == "referral_link_submit";
    let packet = &input["packet"];
    let key = text(if submitting { packet } else { input }, "referral", 64)?;
    if key.len() != 64 || !key.bytes().all(|c| c.is_ascii_hexdigit()) {
        return Err("Invalid referral ID.".into());
    }
    let id = json!(submission_id(text(&binding, "facility", 200)?, owner, key));
    let lookup = || -> Result<Option<Value>, String> {
        Ok(read(json!({"table":"referral_submissions","where":[eq("id",&id),eq("facility",&binding["facility"]),eq("owner",&json!(owner))],"limit":1}))?["rows"].get(0).cloned())
    };
    if submitting {
        if packet["kind"] != DISPATCH || packet.to_string().len() > 100_000 {
            return Err("Invalid dispatch packet.".into());
        }
        for (field, max) in [
            ("source_specimen", 128),
            ("accession", 120),
            ("source", 160),
            ("destination", 120),
            ("patient", 400),
            ("assay", 400),
        ] {
            text(packet, field, max)?;
        }
        let site = ce("facilities.get", json!({"id":binding["facility"]}))?;
        if packet["source"] != binding["source"] || packet["destination"] != site["facilityCode"] {
            return Err("Dispatch does not match the configured route.".into());
        }
    }
    let receipt = match lookup()? {
        Some(r) => Some(r),
        None if submitting => {
            let values = json!({"id":id,"facility":binding["facility"],"owner":owner,"owner_name":owner_name,"packet":packet,"revision":1});
            if write(vec![insert("referral_submissions", values)]).is_ok() {
                return Ok(reply(key, submitting, None, None));
            }
            Some(lookup()?.ok_or("Could not store the referral submission.")?)
        }
        None => None,
    };
    let receipt = owned(receipt.as_ref(), owner, submitting.then_some(packet))?;
    if receipt["specimen"].is_null() {
        return Ok(reply(key, submitting, None, None));
    }
    let specimen = row("specimens", &receipt["specimen"])?;
    if specimen["facility"] != binding["facility"]
        || specimen["inbound"]["referral"] != key
        || specimen["inbound"]["submission"] != id
    {
        return Err(UNAVAILABLE.into());
    }
    if !submitting && specimen["stage"] == "released" {
        let result = self::packet(
            "referral_edition",
            &json!({"id":specimen["id"]}),
            &Value::Null,
        )?;
        return Ok(reply(
            key,
            false,
            Some(&specimen["accession"]),
            Some(&result),
        ));
    }
    Ok(reply(key, submitting, Some(&specimen["accession"]), None))
}

pub fn pending(v: &Value) -> Answer {
    let facility = text(v, "facility", 200)?;
    read(
        json!({"table":"referral_submissions","where":[eq("facility",&json!(facility)),eq("pending",&json!(true))],"orderBy":[{"column":"created_at"},{"column":"id"}],"count":true,"limit":v["limit"].as_u64().unwrap_or(10).clamp(1,100),"offset":v["offset"].as_u64().unwrap_or(0)}),
    )
}

pub fn match_submission(v: &Value, who: &Value) -> Answer {
    let id = text(v, "submission", 64)?;
    let submission = row("referral_submissions", &json!(id))?;
    let facility = text(v, "facility", 200)?;
    if submission["facility"] != facility || v["confirmSender"] != true {
        return Err("Confirm the sending account and receiving facility.".into());
    }
    let binding = row("referral_accounts", &submission["owner"])?;
    let dispatch = &submission["packet"];
    if binding["enabled"] != true
        || binding["facility"] != facility
        || binding["source"] != dispatch["source"]
    {
        return Err("The sending account binding has changed.".into());
    }
    let revision = submission["revision"]
        .as_i64()
        .ok_or("Missing submission revision.")?;
    if submission["pending"] == true && v["revision"] != revision {
        return Err("Reopen the pending submission.".into());
    }
    let mut request = v.clone();
    request["packet"] = dispatch.clone();
    let receipt = packet("referral_receive", &request, who)?;
    let specimen = row("specimens", &receipt["id"])?;
    let inbound = &specimen["inbound"];
    crate::exchange_receipt::verify_inbound(inbound, dispatch, id)?;
    if !inbound["submission"].is_null() {
        if inbound["submission"] == id && submission["specimen"] == specimen["id"] {
            return Ok(receipt);
        }
        return Err("Another submission owns this receipt.".into());
    }
    let mut tagged = inbound.clone();
    tagged["submission"] = json!(id);
    let next = specimen["revision"]
        .as_i64()
        .ok_or("Missing specimen revision.")?
        + 1;
    // Link both rows in one transaction. Concurrent matches cannot transfer an existing report.
    let changes = vec![
        update(&specimen, json!({"inbound":tagged,"revision":next})),
        event(
            &specimen,
            next,
            who,
            "referral_match",
            "Sending account confirmed",
        ),
        json!({"op":"update","table":"referral_submissions","key":{"id":id},"where":[eq("revision",&json!(revision))],"expect":1,"set":{"pending":false,"specimen":specimen["id"],"revision":revision+1}}),
    ];
    if write(changes).is_err() {
        let after = row("referral_submissions", &json!(id))?;
        if after["specimen"] != specimen["id"] {
            return Err("Receipt changed. Reopen the submission.".into());
        }
    }
    Ok(receipt)
}
