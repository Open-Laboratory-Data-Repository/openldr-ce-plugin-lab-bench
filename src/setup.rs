use crate::laboratory::*;
use serde_json::{json, Value};
pub fn get() -> Answer {
    let found =
        read(json!({"table":"lab_setup","where":[eq("id",&json!("laboratory"))],"limit":1}))?;
    let mut settings = found["rows"].get(0).cloned().unwrap_or_else(
        || json!({"id":"laboratory","revision":0,"conditions":[],"reasons":[],"performer":null}),
    );
    for key in ["conditions", "reasons", "referrals", "corrective", "grades"] {
        let mut raw = if matches!(key, "reasons" | "conditions") {
            settings[key].clone()
        } else {
            settings["reason_catalogs"][key].clone()
        };
        if raw.is_null() || (settings["reason_catalogs"].is_null() && raw == json!([])) {
            raw = crate::settings_lists::defaults(key);
        }
        let items = crate::settings_lists::entries(&raw, key == "conditions")?;
        settings[key] = json!(items
            .iter()
            .filter(|r| r["active"] == true)
            .map(|r| &r["display"]["en"])
            .collect::<Vec<_>>());
        settings["lists"][key] = json!(items);
    }
    Ok(settings)
}
fn updated_list(key: &str, input: &Value, previous: &Value) -> Answer {
    if input["lists"].is_object() {
        return Ok(json!(crate::settings_lists::entries(
            &input["lists"][key],
            key == "conditions"
        )?));
    }
    if input[key].is_null() || input[key] == previous[key] {
        return Ok(previous["lists"][key].clone());
    }
    if previous["lists"][key].as_array().is_some_and(|items| {
        items.iter().any(|r| {
            r["code"] != r["display"]["en"]
                || r["active"] != true
                || r["sampleTypes"].as_array().is_some_and(|t| !t.is_empty())
                || r["display"].as_object().is_some_and(|m| m.len() > 1)
        })
    }) {
        return Err("Edit this list in Settings to preserve the configured entries.".into());
    }
    Ok(json!(crate::settings_lists::entries(
        &input[key],
        key == "conditions"
    )?))
}
pub fn save(v: &Value, who: &Value) -> Answer {
    if who["facilities"] != "*" {
        return Err("Lab-wide settings require an unrestricted administrator.".into());
    }
    let previous = get()?;
    if previous["revision"] != v["revision"] {
        return Err("Settings changed. Reopen Settings.".into());
    }
    let performer = if let Some(id) = v["facility"].as_str() {
        let r = ce("facilities.get", json!({"id":id}))?;
        if !r["facilityCode"].is_string() {
            return Err("The performing lab needs a facility code.".into());
        }
        json!({"id":r["id"],"name":r["name"],"code":r["facilityCode"]})
    } else {
        Value::Null
    };
    let mut values = json!({"revision":previous["revision"].as_i64().unwrap_or(0)+1,"conditions":updated_list("conditions",v,&previous)?,"reasons":updated_list("reasons",v,&previous)?,"performer":performer,"author":who["displayName"],"auto_release":v["autoRelease"].as_bool().or(previous["auto_release"].as_bool()).unwrap_or(false),"self_review":v["selfReview"].as_bool().or(previous["self_review"].as_bool()).unwrap_or(false)});
    values["reason_catalogs"] = json!({"referrals":updated_list("referrals",v,&previous)?,"corrective":updated_list("corrective",v,&previous)?,"grades":updated_list("grades",v,&previous)?});
    let step = if previous["revision"] == 0 {
        values["id"] = json!("laboratory");
        insert("lab_setup", values)
    } else {
        json!({"op":"update","table":"lab_setup","key":{"id":"laboratory"},"where":[eq("revision",&v["revision"])],"expect":1,"set":values})
    };
    write(vec![step])?;
    get()
}

pub fn choice(key: &str, input: &Value) -> Answer {
    crate::settings_lists::resolve(&get()?["lists"][key], input)
}

pub fn get_referral_account(v: &Value, who: &Value) -> Answer {
    if who["facilities"] != "*" {
        return Err("Lab-wide settings require an unrestricted administrator.".into());
    }
    let account = text(v, "account", 256)?;
    let found =
        read(json!({"table":"referral_accounts","where":[eq("id",&json!(account))],"limit":1}))?;
    Ok(found["rows"].get(0).cloned().unwrap_or(Value::Null))
}

pub fn referral_account(v: &Value, who: &Value) -> Answer {
    let old = get_referral_account(v, who)?;
    let account = text(v, "account", 256)?;
    let source = text(v, "source", 160)?;
    let facility = text(v, "facility", 200)?;
    let enabled = v["enabled"]
        .as_bool()
        .ok_or("Choose whether the binding is enabled.")?;
    ce("facilities.get", json!({"id":facility}))?;
    let revision = old["revision"].as_i64().unwrap_or(0);
    if !old.is_null() && (old["facility"] != facility || old["source"] != source) {
        return Err("This account is bound to another site. Use a separate account.".into());
    }
    if (!old.is_null() || !v["revision"].is_null()) && v["revision"] != revision {
        return Err("Binding changed. Reopen the binding.".into());
    }
    if enabled {
        let active = read(
            json!({"table":"referral_accounts","where":[eq("facility",&json!(facility)),eq("source",&json!(source)),eq("enabled",&json!(true))],"columns":["id"],"limit":2}),
        )?;
        if active["rows"]
            .as_array()
            .is_some_and(|rs| rs.iter().any(|r| r["id"] != account))
        {
            return Err(
                "This source already has an enabled account at the receiving facility.".into(),
            );
        }
    }
    let mut changes = json!({"enabled":enabled,"active_source":enabled.then_some(source),"author":who["displayName"],"actor_id":who["userId"],"revision":revision+1});
    let step = if old.is_null() {
        changes["id"] = json!(account);
        changes["source"] = json!(source);
        changes["facility"] = json!(facility);
        insert("referral_accounts", changes)
    } else {
        let previous = if old["revision"].is_null() {
            json!({"column":"revision","op":"is_null","value":true})
        } else {
            eq("revision", &old["revision"])
        };
        json!({"op":"update","table":"referral_accounts","key":{"id":account},"where":[previous],"expect":1,"set":changes})
    };
    write(vec![step])?;
    Ok(json!({"enabled":enabled,"revision":revision+1}))
}

pub fn referral_route(v: &Value, who: &Value, save: bool) -> Answer {
    let facility = text(v, "facility", 200)?;
    let destination = text(v, "destination", 120)?;
    let id = hash(json!([facility, destination]));
    let old = read(json!({"table":"referral_routes","where":[eq("id",&json!(id))],"limit":1}))?
        ["rows"]
        .get(0)
        .cloned()
        .unwrap_or(Value::Null);
    if !save {
        return Ok(old);
    }
    if who["facilities"] != "*" {
        return Err("Lab-wide settings require an unrestricted administrator.".into());
    }
    ce("facilities.get", json!({"id":facility}))?;
    let origin = crate::referral_route::origin(text(v, "origin", 2048)?)?;
    let connector = text(v, "connector", 256)?;
    crate::referral_sync::checked_origin(&origin, connector)?;
    let revision = old["revision"].as_i64().unwrap_or(0);
    if v["revision"] != revision {
        return Err("Route changed. Reopen the route.".into());
    }
    let mut changes =
        json!({"connector":connector,"origin":origin,"revision":revision+1,"author":who["userId"]});
    let step = if old.is_null() {
        changes["id"] = json!(id);
        changes["facility"] = json!(facility);
        changes["destination"] = json!(destination);
        insert("referral_routes", changes)
    } else {
        json!({"op":"update","table":"referral_routes","key":{"id":id},"where":[eq("revision",&json!(revision))],"expect":1,"set":changes})
    };
    write(vec![step])?;
    Ok(json!({"revision":revision+1}))
}
