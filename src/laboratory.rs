use chrono::{NaiveDate, Utc};
use openldr_plugin_sdk::host::{ce_read, db_select, db_write};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
pub type Answer = Result<Value, String>;
pub fn text<'a>(v: &'a Value, k: &str, max: usize) -> Result<&'a str, String> {
    v[k].as_str()
        .map(str::trim)
        .filter(|s| !s.is_empty() && s.len() <= max)
        .ok_or_else(|| format!("Enter a valid {k}."))
}
pub fn hash(v: Value) -> String {
    format!("{:x}", Sha256::digest(v.to_string().as_bytes()))
}
pub fn ce(op: &str, v: Value) -> Answer {
    ce_read(op, v).map_err(|e| e.to_string())
}
pub fn read(v: Value) -> Answer {
    db_select(&v).map_err(|e| e.to_string())
}
pub fn write(steps: Vec<Value>) -> Answer {
    db_write(&json!({"steps":steps})).map_err(|e| e.to_string())
}
pub fn eq(k: &str, v: &Value) -> Value {
    json!({"column":k,"op":"eq","value":v})
}
pub fn insert(table: &str, values: Value) -> Value {
    json!({"op":"insert","table":table,"values":values})
}
pub fn row(table: &str, id: &Value) -> Answer {
    read(json!({"table":table,"where":[eq("id",id)],"limit":1}))?["rows"]
        .get(0)
        .cloned()
        .ok_or_else(|| "Record unavailable.".into())
}
pub fn update(r: &Value, changes: Value) -> Value {
    json!({"op":"update","table":"specimens","key":{"id":r["id"]},"expect":1,"where":[eq("revision",&r["revision"])],"set":changes})
}
pub fn event(r: &Value, revision: i64, who: &Value, action: &str, note: &str) -> Value {
    insert(
        "events",
        json!({"id":format!("{}:{revision}",r["id"].as_str().unwrap()),"specimen":r["id"],"facility":r["facility"],"revision":revision,"action":action,"note":note,"actor":who["displayName"],"actor_id":who["userId"]}),
    )
}
pub fn administrative_genders() -> Answer {
    let result = ce(
        "valueset.expand",
        json!({
            "url":"http://hl7.org/fhir/ValueSet/administrative-gender",
            "count":100
        }),
    )?;
    Ok(json!({"rows":result["expansion"]["contains"].as_array().cloned().unwrap_or_default()}))
}
pub fn register(v: &Value) -> Answer {
    let given = text(v, "given", 120)?;
    let family = text(v, "family", 120)?;
    let identifier = text(v, "identifier", 160)?;
    let dob = text(v, "birthDate", 10)?;
    let date =
        NaiveDate::parse_from_str(dob, "%Y-%m-%d").map_err(|_| "Enter a valid birth date.")?;
    if date > Utc::now().date_naive() {
        return Err("Birth date is in the future.".into());
    }
    let gender = match &v["gender"] {
        Value::Null => None,
        Value::String(code)
            if administrative_genders()?["rows"]
                .as_array()
                .is_some_and(|rows| {
                    rows.iter()
                        .any(|row| row["code"].as_str() == Some(code.as_str()))
                }) =>
        {
            Some(code)
        }
        _ => return Err("Choose a sex from the CE list.".into()),
    };
    let site = ce("facilities.get", json!({"id":text(v,"facility",200)?}))?;
    let system = format!(
        "urn:openldr:lab-bench:patient-id:{}",
        site["id"].as_str().unwrap()
    );
    let key = hash(json!([system, identifier]));
    let fingerprint = match gender {
        Some(code) => hash(json!([given, family, dob, code])),
        None => hash(json!([given, family, dob])),
    };
    let claim = read(json!({"table":"registrations","where":[eq("id",&json!(key))],"limit":1}))?;
    if let Some(existing) = claim["rows"].get(0) {
        if existing["fingerprint"] != fingerprint {
            return Err(
                "That identifier has a different registration. Find the patient before continuing."
                    .into(),
            );
        }
    } else {
        let matches = ce(
            "patients.search",
            json!({"identifier":{"value":identifier},"status":"active","limit":1}),
        )?;
        if matches["total"].as_i64().unwrap_or(0) > 0 {
            return Err("This identifier already exists. Find and select the patient.".into());
        }
        write(vec![insert(
            "registrations",
            json!({"id":key,"facility":site["id"],"fingerprint":fingerprint}),
        )])?;
    }
    let mut person = json!({"resourceType":"Patient","id":key,"active":true,"name":[{"family":family,"given":[given]}],"birthDate":dob,"identifier":[{"system":system,"value":identifier}],"managingOrganization":{"reference":format!("Organization/{}",site["id"].as_str().unwrap()),"display":site["name"]}});
    if let Some(code) = gender {
        person["gender"] = json!(code);
    }
    let answer = ce("patients.register", json!({"patient":person}))?;
    Ok(json!({"ref":answer["pluginRef"],"name":format!("{given} {family}"),"birthDate":dob}))
}
pub fn sample_options(test: &Value) -> Value {
    let local = &test["lab"]["specimenTypes"];
    if local.is_array() {
        local.clone()
    } else {
        test["specimenTypes"].clone()
    }
}
pub fn sample_type(test: &Value, picked: &Value) -> Answer {
    let options = sample_options(test);
    let data = options.as_array().cloned().unwrap_or_default();
    if picked.is_null() {
        return match data.len() {
            0 => Ok(Value::Null),
            1 => Ok(data[0].clone()),
            _ => Err("Select one of the configured specimen types.".into()),
        };
    }
    data.into_iter()
        .find(|x| x["code"] == picked["code"] && x["system"] == picked["system"])
        .ok_or("Specimen type is outside the test definition.".into())
}
pub fn create_order(v: &Value, who: &Value, received: bool) -> Answer {
    make_order(v, who, received, None)
}
pub fn make_order(v: &Value, who: &Value, received: bool, inbound: Option<&Value>) -> Answer {
    let accession = text(v, "accession", 120)?;
    let site = ce("facilities.get", json!({"id":text(v,"facility",200)?}))?;
    let facility = &site["id"];
    let codes = if let Some(t) = v["tests"].as_array() {
        t.clone()
    } else {
        vec![v["test"].clone()]
    };
    if codes.is_empty() || codes.len() > 24 {
        return Err("Choose between one and 24 tests.".into());
    }
    let patient = &v["patientRef"];
    if !patient.is_null() {
        let person = ce("patients.get", json!({"pluginRef":patient}))?;
        if person["active"] == false || person["replacedByPluginRef"].is_string() {
            return Err("Choose an active patient.".into());
        }
    }
    let order = hash(json!([facility, accession]));
    let existing = read(
        json!({"table":"specimens","where":[eq("facility",facility),eq("accession",&json!(accession))],"limit":1}),
    )?;
    if existing["rows"].get(0).is_some() {
        return Err(
            "This accession already exists at this facility. Open the existing order.".into(),
        );
    }
    let mut steps = vec![];
    let mut titles = vec![];
    let mut ids = vec![];
    let requester = v["requester"].as_str().unwrap_or("").trim();
    if requester.len() > 200 {
        return Err("Requester is too long.".into());
    }
    for code in codes {
        let test = ce("testCatalog.get", json!({"code":code}))?;
        if test["active"] != true || test["lab"]["enabled"] != true {
            return Err("A requested test is unavailable.".into());
        }
        let title = test["lab"]["localDisplay"]
            .as_str()
            .or(test["display"].as_str())
            .unwrap_or("Unnamed test");
        let id = hash(json!([facility, accession, code]));
        if ids.contains(&id) {
            return Err("A test was selected twice.".into());
        }
        let mut r = json!({"id":id,"accession":accession,"case_id":order,"facility":facility,"site":site["name"],"patient_ref":patient,"test":code,"assay":title,"section":test["category"],"expected_hours":test["expectedTatHours"],"urgent":v["urgent"]==true,"stage":if received{"received"}else{"ordered"},"owner":"","owner_name":"","revision":1});
        if let Some(packet) = inbound {
            r["inbound"] = packet.clone();
        }
        if received {
            r["sample_type"] = sample_type(&test, &v["sampleTypes"][code.as_str().unwrap_or("")])?;
            r["received_at"] = json!(Utc::now().to_rfc3339());
            r["sample_label"] = json!(v["sampleLabel"]
                .as_str()
                .filter(|s| !s.trim().is_empty() && s.len() <= 120)
                .unwrap_or(accession));
        }
        steps.push(insert("specimens", r.clone()));
        steps.push(event(
            &r,
            1,
            who,
            if received { "receive" } else { "order" },
            "",
        ));
        ids.push(id);
        titles.push(title.to_string());
    }
    steps.push(insert("requisitions",json!({"id":order,"facility":facility,"site":site["name"],"accession":accession,"patient_ref":patient,"requester":requester,"urgent":v["urgent"]==true,"tests":titles,"operator":who["displayName"]})));
    write(steps)?;
    Ok(json!({"id":ids[0],"caseId":order,"lines":ids}))
}
// Validate the public register fields before sending filters to CE. The host applies facility scope.
pub fn register_options(
    table: &str,
    v: &Value,
    filters: &mut Vec<Value>,
    default: Value,
) -> Answer {
    let fields: &[&str] = match table {
        "specimens" => &[
            "accession",
            "assay",
            "site",
            "section",
            "stage",
            "sample_label",
            "owner_name",
            "urgent",
        ],
        "requisitions" => &["accession", "site", "requester", "urgent"],
        "editions" => &["accession", "assay", "signed_by", "edition", "issued"],
        "rejections" => &["accession", "assay", "site"],
        "quality_programs" => &["accession", "assay", "site", "kind"],
        "schemes" => &["accession", "provider", "site"],
        _ => return Err("Unknown register.".into()),
    };
    if let Some(items) = v["filters"].as_object() {
        for (key, val) in items {
            let value = val
                .as_str()
                .filter(|s| s.len() <= 200)
                .ok_or("Invalid filter value.")?
                .trim();
            if value.is_empty() {
                continue;
            }
            let rule = match (table, key.as_str()) {
                ("editions", "editionState") => {
                    let current = match value {
                        "current" => true,
                        "superseded" => false,
                        _ => return Err("Unknown edition state.".into()),
                    };
                    json!({"column":"superseded_by","op":"is_null","value":current})
                }
                ("specimens" | "requisitions", "urgent") => {
                    let urgent = match value {
                        "urgent" => true,
                        "routine" => false,
                        _ => return Err("Unknown priority.".into()),
                    };
                    eq("urgent", &json!(urgent))
                }
                ("quality_programs", "kind") if matches!(value, "control" | "proficiency") => {
                    eq("kind", &json!(value))
                }
                (_, "kind" | "issued" | "edition") => {
                    return Err("Unsupported register filter.".into())
                }
                (_, column) if fields.contains(&column) => {
                    json!({"column":column,"op":"prefix","value":value})
                }
                _ => return Err("Unknown filter.".into()),
            };
            filters.push(rule);
        }
    }
    let Some(sorts) = v["sorts"].as_array().filter(|s| !s.is_empty()) else {
        return Ok(default);
    };
    if sorts.len() > fields.len() {
        return Err("Too many sort columns.".into());
    }
    let mut order = vec![];
    for s in sorts {
        let column = s["column"]
            .as_str()
            .filter(|c| fields.contains(c))
            .ok_or("Unknown sort column.")?;
        let asc = s["ascending"].as_bool().ok_or("Choose a sort direction.")?;
        order.push(json!({"column":column,"direction":if asc {"asc"} else {"desc"}}));
    }
    order.push(json!({"column":"id"}));
    Ok(json!(order))
}
pub fn register_page(table: &str, v: &Value) -> Answer {
    let mut filters = vec![];
    if let Some(q) = v["q"].as_str().map(str::trim).filter(|q| !q.is_empty()) {
        filters.push(json!({"column":"accession","op":"prefix","value":q}))
    }
    if let Some(patient) = v["patientRef"].as_str() {
        filters.push(eq("patient_ref", &json!(patient)))
    }
    let order = register_options(
        table,
        v,
        &mut filters,
        json!([{"column":"created_at","direction":"desc"},{"column":"id"}]),
    )?;
    read(
        json!({"table":table,"where":filters,"orderBy":order,"limit":v["limit"].as_u64().unwrap_or(10).clamp(1,100),"offset":v["offset"].as_u64().unwrap_or(0),"count":true}),
    )
}
pub fn link_patient(specimen: &Value, patient: &Value, who: &Value) -> Answer {
    let profile = ce("patients.get", json!({"pluginRef":patient}))?;
    if !profile["pluginRef"].is_string()
        || profile["active"] == false
        || profile["replacedByPluginRef"].is_string()
    {
        return Err("Select an active patient.".into());
    }
    let mut changes = vec![];
    let siblings = if specimen["case_id"].is_string() {
        let case = row("requisitions", &specimen["case_id"])?;
        if case["patient_ref"].is_string() && case["patient_ref"] != *patient {
            return Err("This order belongs to another patient.".into());
        }
        if case["patient_ref"].is_null() {
            changes.push(json!({"op":"update","table":"requisitions","key":{"id":case["id"]},"where":[{"column":"patient_ref","op":"is_null","value":true}],"expect":1,"set":{"patient_ref":patient}}));
        }
        read(json!({"table":"specimens","where":[eq("case_id",&case["id"])],"orderBy":[{"column":"id"}],"limit":24}))?["rows"].as_array().cloned().ok_or("Cannot read this order.")?
    } else {
        vec![specimen.clone()]
    };
    for r in siblings {
        if r["id"] == specimen["id"] && r["revision"] != specimen["revision"] {
            return Err("The test changed. Reopen the order.".into());
        }
        if r["patient_ref"] == *patient {
            continue;
        }
        if r["patient_ref"].is_string()
            || matches!(r["stage"].as_str(), Some("released" | "publishing"))
        {
            return Err("A test in this order already has a patient or an issued report.".into());
        }
        let revision = r["revision"].as_i64().ok_or("Invalid test revision.")? + 1;
        changes.push(update(
            &r,
            json!({"patient_ref":patient,"revision":revision}),
        ));
        changes.push(event(&r, revision, who, "link_patient", ""));
    }
    if !changes.is_empty() {
        write(changes)?;
    }
    Ok(json!({"stage":specimen["stage"]}))
}
pub fn case_detail(v: &Value) -> Answer {
    let head = row("requisitions", &v["id"])?;
    let lines = read(
        json!({"table":"specimens","where":[eq("case_id",&head["id"])],"columns":["id","assay","stage","sample_label","section","revision"],"orderBy":[{"column":"assay"},{"column":"id"}],"limit":24}),
    )?;
    Ok(json!({"order":head,"lines":lines["rows"]}))
}
