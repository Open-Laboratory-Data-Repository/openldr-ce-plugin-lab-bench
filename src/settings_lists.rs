use serde_json::{json, Value};

pub fn entries(value: &Value, conditions: bool) -> Result<Vec<Value>, String> {
    let rows = value
        .as_array()
        .filter(|v| v.len() <= 50)
        .ok_or("Use at most 50 entries per list.")?;
    let mut items = Vec::new();
    for (index, raw) in rows.iter().enumerate() {
        // Older installs stored just the names, in display order.
        let mut item = if let Some(name) = raw.as_str() {
            json!({"code":name.trim(),"display":{"en":name.trim()},"active":true,"sort":index+1,"sampleTypes":[]})
        } else {
            raw.clone()
        };
        let code = item["code"]
            .as_str()
            .map(str::trim)
            .filter(|s| !s.is_empty() && s.len() <= 160)
            .ok_or("Enter a code of up to 160 bytes.")?
            .to_owned();
        let mut names = json!({});
        for lang in ["en", "fr", "pt"] {
            let name = item["display"][lang].as_str().unwrap_or("").trim();
            if name.len() > 160 || (lang == "en" && name.is_empty()) {
                return Err("Enter an English name and keep each name within 160 bytes.".into());
            }
            if !name.is_empty() {
                names[lang] = json!(name);
            }
        }
        if items.iter().any(|r: &Value| r["code"] == code) {
            return Err(format!("Duplicate code: {code}"));
        }
        let order = item["sort"]
            .as_u64()
            .filter(|n| *n <= 999999)
            .ok_or("Enter a whole-number order from 0 to 999999.")?;
        let active = item["active"].as_bool().ok_or("Choose On or Off.")?;
        let mut types = vec![];
        if conditions {
            for t in item["sampleTypes"]
                .as_array()
                .ok_or("Choose sample types.")?
            {
                if !["system", "code"].iter().all(|k| {
                    t[*k]
                        .as_str()
                        .is_some_and(|s| !s.trim().is_empty() && s.len() <= 500)
                }) {
                    return Err("Select a coded sample type.".into());
                }
                let typ = json!({"system":t["system"],"code":t["code"]});
                if !types.contains(&typ) {
                    types.push(typ);
                }
            }
        }
        item = json!({"code":code,"display":names,"sort":order,"active":active,"sampleTypes":types,"requiresDetail":!conditions && item["requiresDetail"]==true});
        items.push(item);
    }
    items.sort_by(|a, b| {
        a["sort"]
            .as_u64()
            .cmp(&b["sort"].as_u64())
            .then(a["code"].as_str().cmp(&b["code"].as_str()))
    });
    Ok(items)
}
pub fn allows(item: &Value, specimen: &Value) -> bool {
    item["active"] == true
        && item["sampleTypes"].as_array().is_some_and(|types| {
            types.is_empty()
                || types
                    .iter()
                    .any(|t| t["system"] == specimen["system"] && t["code"] == specimen["code"])
        })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn coded_reasons_preserve_the_selected_description_and_validate_detail() {
        let items = json!([
            {"code":"A","active":true,"display":{"en":"Known reason"}},
            {"code":"B","active":false,"display":{"en":"Retired reason"}},
            {"code":"OTHER","active":true,"display":{"en":"Other"},"requiresDetail":true}
        ]);
        assert_eq!(
            resolve(&items, &json!({"code":"A"})).unwrap()["display"],
            "Known reason"
        );
        for input in [
            json!({"code":"A","detail":"extra"}),
            json!({"code":"B"}),
            json!({"code":"unknown"}),
            json!({"code":"OTHER"}),
        ] {
            assert!(resolve(&items, &input).is_err());
        }
        assert_eq!(
            resolve(
                &items,
                &json!({"code":"OTHER","detail":" operator explanation "})
            )
            .unwrap()["detail"],
            "operator explanation"
        );
    }
    #[test]
    fn legacy_names_preserve_order_and_availability() {
        let rows = entries(&json!(["Earlier", "Later"]), true).unwrap();
        assert_eq!(rows[1]["sort"], 2);
        assert_eq!(rows[0]["display"]["en"], "Earlier");
        assert!(allows(&rows[0], &Value::Null));
    }
    #[test]
    fn scoped_condition_matches_both_parts_of_coding() {
        let mut item = json!({"active":true,"sampleTypes":[{"system":"a","code":"1"}]});
        assert!(allows(&item, &json!({"system":"a","code":"1"})));
        assert!(!allows(&item, &json!({"system":"b","code":"1"})));
        item["active"] = json!(false);
        assert!(!allows(&item, &json!({"system":"a","code":"1"})));
    }
}

pub fn defaults(key: &str) -> Value {
    let config: Value = serde_json::from_str(include_str!("../config/starter-lists.json"))
        .expect("valid starter config");
    let rows = config["lists"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|r| r["list"] == key)
        .map(|r| {
            let mut r = r.clone();
            r["active"] = json!(true);
            r["sampleTypes"] = json!([]);
            r
        })
        .collect::<Vec<_>>();
    json!(rows)
}
pub fn resolve(items: &Value, input: &Value) -> Result<Value, String> {
    let code = input["code"]
        .as_str()
        .filter(|c| !c.is_empty())
        .ok_or("Select a code.")?;
    let row = items
        .as_array()
        .and_then(|rows| {
            rows.iter()
                .find(|r| r["active"] == true && r["code"] == code)
        })
        .ok_or("Select an active code from the list.")?;
    let detail = input["detail"].as_str().unwrap_or("").trim();
    if row["requiresDetail"] == true && (detail.is_empty() || detail.len() > 500) {
        return Err("Enter an explanation of up to 500 bytes.".into());
    }
    if row["requiresDetail"] != true && !detail.is_empty() {
        return Err("This code does not accept free text.".into());
    }
    let display = row["display"]["en"]
        .as_str()
        .ok_or("Missing code description.")?;
    let label = if detail.is_empty() {
        format!("{code} · {display}")
    } else {
        format!("{code} · {display}: {detail}")
    };
    Ok(json!({"code":code,"display":display,"detail":detail,"label":label}))
}
