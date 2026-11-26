#[cfg(target_arch = "wasm32")]
mod laboratory;
#[cfg(target_arch = "wasm32")]
mod quality;
#[cfg(target_arch = "wasm32")]
mod reports;
#[cfg(target_arch = "wasm32")]
mod result_form;
#[cfg(any(test, target_arch = "wasm32"))]
mod results;
#[cfg(target_arch = "wasm32")]
mod setup;
#[cfg(any(test, target_arch = "wasm32"))]
fn transition(
    state: &str,
    action: &str,
    owner: &str,
    actor: &str,
) -> Result<&'static str, &'static str> {
    match (state, action) {
        ("ordered", "return_order") => Ok("returned"),
        ("returned", "correct") => Ok("ordered"),
        ("ordered" | "received", "reject") => Ok("rejected"),
        ("rejected", "redraw") => Ok("received"),
        ("ordered" | "returned", "cancel") => Ok("cancelled"),
        ("released", "amend") => Ok("running"),
        ("ordered", "arrive") => Ok("received"),
        ("received" | "held", "claim") => Ok("running"),
        ("running", "save_draft") if owner == actor => Ok("running"),
        ("running", "hold") if owner == actor => Ok("held"),
        ("running", "handoff") if owner == actor => Ok("handoff"),
        ("handoff", "accept") if owner != actor => Ok("completed"),
        ("handoff", "return") if owner != actor => Ok("held"),
        _ => Err("This action needs a different operator or a different work state."),
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn custody() {
        assert!(transition("running", "handoff", "one", "two").is_err());
        assert!(transition("handoff", "accept", "one", "one").is_err());
        assert_eq!(transition("handoff", "return", "one", "two"), Ok("held"));
        assert_eq!(transition("held", "claim", "", "two"), Ok("running"));
        assert!(transition("completed", "claim", "", "two").is_err());
    }
}
#[cfg(target_arch = "wasm32")]
mod plugin {
    use super::transition;
    use extism_pdk::*;
    use openldr_plugin_sdk::host::{caller, ce_read, db_select, db_write};
    use serde_json::{json, Value};

    type Answer = Result<Value, String>;
    fn field<'a>(v: &'a Value, k: &str, max: usize) -> Result<&'a str, String> {
        v[k].as_str()
            .map(str::trim)
            .filter(|s| !s.is_empty() && s.len() <= max)
            .ok_or_else(|| format!("Invalid {k}."))
    }
    fn eq(k: &str, v: &Value) -> Value {
        json!({"column":k,"op":"eq","value":v})
    }
    fn run(op: &str, v: Value) -> Answer {
        let who = caller().map_err(|e| e.to_string())?;
        let actor = field(&who, "userId", 256)?;
        // CE applies the manifest facilityColumn to each read, count and write.
        let mut filters = vec![];
        let read = |q: Value| db_select(&q).map_err(|e| e.to_string());
        let ce = |op: &str, q: Value| ce_read(op, q).map_err(|e| e.to_string());
        let limit = v["limit"].as_u64().unwrap_or(25).clamp(1, 100);
        let offset = v["offset"].as_u64().unwrap_or(0);
        if op == "overview" {
            let mut counts = json!({});
            for stage in [
                "ordered",
                "received",
                "running",
                "held",
                "handoff",
                "completed",
                "rejected",
                "returned",
                "released",
                "publishing",
            ] {
                let mut f = filters.clone();
                f.push(eq("stage", &json!(stage)));
                let data = read(
                    json!({"table":"specimens","columns":["id"],"where":f,"limit":1,"count":true}),
                )?;
                counts[stage] = data["count"].clone();
            }
            return Ok(counts);
        }
        if op == "patients" {
            let q = v["q"].as_str().unwrap_or("").trim();
            let input = if v["exact"] == true {
                if q.is_empty() {
                    return Ok(json!({"rows":[],"total":0}));
                }
                json!({"identifier":{"value":q},"status":"active","limit":limit,"offset":offset})
            } else {
                json!({"search":q,"status":"active","limit":limit,"offset":offset})
            };
            return ce("patients.search", input);
        }
        if op == "patient_find" {
            let identifier = field(&v, "identifier", 200)?;
            let found = ce(
                "patients.search",
                json!({"identifier":{"value":identifier},"status":"active","limit":20}),
            )?;
            let rows: Vec<_> = found["rows"]
                .as_array()
                .into_iter()
                .flatten()
                .map(|r| json!({"ref":r["pluginRef"],"name":r["name"],"birthDate":r["birthDate"]}))
                .collect();
            return Ok(json!({"rows":rows}));
        }
        if op == "directory" {
            let q = v["q"].as_str().unwrap_or("").trim();
            return match v["kind"].as_str() {
                Some("facility") => ce(
                    "facilities.search",
                    json!({"q":q,"limit":limit,"offset":offset}),
                ),
                Some("test") => ce(
                    "testCatalog.list",
                    json!({"q":q,"enabled":"on","status":"active","limit":limit.to_string(),"offset":offset.to_string()}),
                ),
                _ => Err("Unknown directory.".into()),
            };
        }
        if matches!(op, "queue" | "desk_queue") {
            if let Some(stages) = v["stages"].as_array().filter(|s| !s.is_empty()) {
                filters.push(json!({"column":"stage","op":"in","values":stages}));
            }
            if let Some(section) = v["section"].as_str().filter(|s| !s.is_empty()) {
                filters.push(eq("section", &json!(section)));
            }
            if let Some(stage) = v["stage"].as_str() {
                filters.push(eq("stage", &json!(stage)))
            }
            if let Some(q) = v["q"].as_str().map(str::trim).filter(|s| !s.is_empty()) {
                filters.push(json!({"column":"accession","op":"prefix","value":q}))
            }
            let mut request = json!({"table":"specimens","where":filters,"orderBy":[{"column":"created_at"},{"column":"id"}],"limit":limit,"offset":offset,"count":true});
            if op == "desk_queue" {
                request["columns"] = json!([
                    "id",
                    "accession",
                    "assay",
                    "section",
                    "stage",
                    "site",
                    "case_id",
                    "urgent"
                ]);
            }
            let mut page = read(request)?;
            page["callerId"] = json!(actor);
            return Ok(page);
        }
        if op == "setup_get" {
            return crate::setup::get();
        }
        if op == "setup_save" {
            return crate::setup::save(&v, &who);
        }
        if op.starts_with("quality_") {
            return crate::quality::run(op, &v, &who);
        }
        if op == "edition_latest" {
            return read(json!({"table":"editions","where":[eq("specimen",&v["id"])],"orderBy":[{"column":"edition","direction":"desc"}],"limit":1}))?["rows"].get(0).cloned().ok_or("No issued report.".into());
        }
        match op {
            "receive" | "order" => {
                return crate::laboratory::create_order(&v, &who, op == "receive")
            }
            "registration" => return crate::laboratory::register(&v),
            "requisitions" => return crate::laboratory::register_page("requisitions", &v),
            "case_detail" => return crate::laboratory::case_detail(&v),
            "editions" => return crate::laboratory::register_page("editions", &v),
            "report_detail" => return crate::laboratory::row("editions", &v["id"]),
            "patient_profile" => return ce("patients.get", json!({"pluginRef":v["patientRef"]})),
            "release" => return crate::reports::issue(&v, &who),
            _ => {}
        }
        let id = field(&v, "id", 128)?;
        filters.push(eq(
            if matches!(op, "history" | "desk_history") {
                "specimen"
            } else {
                "id"
            },
            &json!(id),
        ));
        if matches!(op, "history" | "desk_history") {
            let mut request = json!({"table":"events","where":filters,"orderBy":[{"column":"revision","direction":"desc"}],"limit":limit,"offset":offset,"count":true});
            if op == "desk_history" {
                request["columns"] = json!(["id", "revision", "actor", "action", "created_at"]);
            }
            return read(request);
        }
        let found = read(json!({"table":"specimens","where":filters,"limit":1}))?;
        let row = found["rows"].get(0).ok_or("Specimen unavailable.")?;
        if op == "sample_types" {
            let test = ce("testCatalog.get", json!({"code":row["test"]}))?;
            return Ok(json!({"options":crate::laboratory::sample_options(&test)}));
        }
        if op == "desk_specimen" {
            let mut desk = json!({});
            for field in [
                "id",
                "case_id",
                "accession",
                "assay",
                "site",
                "stage",
                "owner_name",
                "section",
                "revision",
                "sample_label",
                "sample_type",
                "received_at",
                "collected_at",
                "patient_ref",
            ] {
                desk[field] = row[field].clone();
            }
            return Ok(json!({"row":desk,"callerId":actor}));
        }
        if op == "specimen" {
            return Ok(json!({"row":row,"callerId":actor}));
        }
        if op == "patient_name" {
            let who = ce("patients.get", json!({"pluginRef":row["patient_ref"]}))?;
            return Ok(json!({"name":who["name"]}));
        }
        if op == "result_form" {
            return crate::result_form::form(row);
        }
        if op == "result_options" {
            return crate::result_form::options(row, &v);
        }
        let revision = row["revision"].as_i64().ok_or("Invalid revision.")?;
        if v["revision"] != revision {
            return Err("Record changed. Reopen it before continuing.".into());
        }
        let action = field(&v, "action", 20)?;
        if op == "desk_action"
            && !matches!(
                action,
                "arrive" | "return_order" | "correct" | "reject" | "cancel" | "redraw"
            )
        {
            return Err("This action requires bench access.".into());
        }
        if matches!(action, "accept" | "return" | "amend") != (op == "review") {
            return Err("Use the authorized review action.".into());
        }
        let next = transition(
            field(row, "stage", 20)?,
            action,
            row["owner"].as_str().unwrap_or(""),
            actor,
        )?;
        let (result, values) = if action == "handoff" {
            crate::result_form::submission(row, &v)?
        } else {
            (
                row["result_text"].as_str().unwrap_or("").to_owned(),
                row["result_values"].clone(),
            )
        };
        let draft = if matches!(action, "save_draft" | "hold") && !v["signature"].is_null() {
            let schema = crate::result_form::form(row)?;
            let fields = schema["fields"].as_array().ok_or("No result definition.")?;
            if schema["signature"] != v["signature"]
                || v["answers"].as_array().map(|x| x.len()) != Some(fields.len())
            {
                return Err("The test definition changed. Reopen the record.".into());
            }
            let draft = json!({"signature":v["signature"],"answers":v["answers"],"result":v["result"].as_str().unwrap_or("")});
            if draft.to_string().len() > 64_000 {
                return Err("Draft is too large.".into());
            }
            for (field, answer) in fields.iter().zip(v["answers"].as_array().unwrap()) {
                if answer.is_null() {
                    continue;
                }
                let valid = if matches!(field["resultType"].as_str(), Some("coded" | "multicoded"))
                {
                    answer.as_array().is_some_and(|items| {
                        items.len() <= 50
                            && items.iter().all(|item| {
                                item["code"].is_string()
                                    && item["system"].is_string()
                                    && (item["display"].is_null() || item["display"].is_string())
                            })
                    })
                } else {
                    answer.is_string()
                };
                if !valid {
                    return Err("Invalid draft answer.".into());
                }
            }
            draft
        } else if action == "save_draft" {
            return Err("Wait for the result form.".into());
        } else if action == "handoff" {
            Value::Null
        } else {
            row["draft"].clone()
        };
        let note = if matches!(
            action,
            "hold" | "return" | "return_order" | "correct" | "reject" | "cancel" | "amend"
        ) {
            field(&v, "note", 500)?
        } else {
            ""
        };
        let author = who["displayName"].as_str().unwrap_or(actor);
        let mut event = json!({
            "id": format!("{id}:{}",revision + 1), "specimen": id, "facility": row["facility"],
            "revision": revision + 1, "actor": author, "actor_id": actor, "action": action, "note": note,
            "result_values": if action=="handoff" {&values} else {&Value::Null},
            "result_text": if action=="handoff" {result.as_str()} else {""}
        });
        let mut changes = json!({
            "draft":draft, "result_values":values, "result_text":result, "stage":next,
            "revision":revision+1, "owner":actor, "owner_name":author
        });
        if matches!(action, "arrive" | "redraw") {
            let test = ce("testCatalog.get", json!({"code":row["test"]}))?;
            changes["sample_type"] = crate::laboratory::sample_type(&test, &v["sampleType"])?;
            if let Some(condition) = v["sampleCondition"].as_str().filter(|s| !s.is_empty()) {
                if !crate::setup::get()?["conditions"]
                    .as_array()
                    .is_some_and(|a| a.contains(&json!(condition)))
                {
                    return Err("Select a configured sample condition.".into());
                }
                changes["sample_condition"] = json!(condition);
            } else {
                changes["sample_condition"] = Value::Null;
            }
            changes["received_at"] = json!(chrono::Utc::now().to_rfc3339());
            changes["sample_label"] = json!(v["sampleLabel"]
                .as_str()
                .filter(|s| !s.trim().is_empty() && s.len() <= 120)
                .or(row["accession"].as_str()));
            if let Some(stamp) = v["collectedAt"].as_str() {
                let dt = chrono::DateTime::parse_from_rfc3339(stamp)
                    .map_err(|_| "Invalid collection time.")?;
                if dt > chrono::Utc::now() {
                    return Err("Collection time is in the future.".into());
                }
                changes["collected_at"] = json!(stamp);
            } else {
                changes["collected_at"] = Value::Null;
            }
        }
        if action == "redraw" {
            let label = field(&v, "sampleLabel", 120)?;
            if row["sample_label"] == label || row["accession"] == label {
                return Err("Scan a new replacement label.".into());
            }
            changes["sample_label"] = json!(label);
            event["note"] = json!(format!(
                "{} → {label}",
                row["sample_label"]
                    .as_str()
                    .or(row["accession"].as_str())
                    .unwrap_or("")
            ));
        }
        if action == "accept" {
            changes["reviewer"] = who["displayName"].clone();
        }
        if action == "amend" {
            changes["amend_reason"] = json!(note);
        }
        db_write(&json!({"steps":[
            {"op":"update","table":"specimens","key":{"id":id},
             "where":[eq("revision",&json!(revision))],"expect":1,"set":changes},
            {"op":"insert","table":"events","values":event}
        ]}))
        .map_err(|e| e.to_string())?;
        Ok(json!({"stage":next}))
    }
    macro_rules! endpoint {
        ($name:ident) => {
            #[plugin_fn]
            pub fn $name(input: Vec<u8>) -> FnResult<String> {
                let answer = serde_json::from_slice(&input)
                    .map_err(|_| "Invalid request".to_string())
                    .and_then(|value| run(stringify!($name), value))
                    .unwrap_or_else(|error| json!({"error": error}));
                Ok(answer.to_string())
            }
        };
    }
    endpoint!(quality_list);
    endpoint!(quality_get);
    endpoint!(quality_record);
    endpoint!(quality_close);
    endpoint!(quality_create);
    endpoint!(edition_latest);
    endpoint!(patients);
    endpoint!(setup_get);
    endpoint!(setup_save);
    endpoint!(desk_queue);
    endpoint!(desk_specimen);
    endpoint!(desk_history);
    endpoint!(desk_action);
    endpoint!(sample_types);
    endpoint!(registration);
    endpoint!(requisitions);
    endpoint!(case_detail);
    endpoint!(editions);
    endpoint!(report_detail);
    endpoint!(release);
    endpoint!(patient_profile);
    endpoint!(specimen);
    endpoint!(queue);
    endpoint!(directory);
    endpoint!(receive);
    endpoint!(history);
    endpoint!(advance);
    endpoint!(order);
    endpoint!(overview);
    endpoint!(review);
    endpoint!(patient_find);
    endpoint!(patient_name);
    endpoint!(result_form);
    endpoint!(result_options);
    #[plugin_fn]
    pub fn health_check(_: Vec<u8>) -> FnResult<String> {
        Ok(json!({"ok":true}).to_string())
    }
}
