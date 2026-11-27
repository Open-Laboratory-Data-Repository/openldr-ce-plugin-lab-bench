use crate::laboratory::*;
use crate::{referral_route, referrals, setup};
use extism_pdk::{config, http, HttpRequest};
use serde_json::{json, Value};

fn config_value(name: &str) -> Result<String, String> {
    config::get(name)
        .ok()
        .flatten()
        .filter(|s| !s.is_empty())
        .ok_or_else(|| "An approved referral connector is required.".into())
}

pub fn connector_origin(connector: &str) -> Result<String, String> {
    let actual = referral_route::origin(&config_value("baseUrl")?)
        .map_err(|_| "Ask the connector administrator to set an HTTPS address without a path, query or credentials.")?;
    if config_value("openldr.connectorId")? != connector {
        return Err("The approved connector differs from the saved route.".into());
    }
    Ok(actual)
}

struct Hub {
    origin: String,
    key: String,
}
impl Hub {
    fn checked(route: &Value) -> Result<Self, String> {
        let origin = connector_origin(text(route, "connector", 256)?)?;
        if origin != text(route, "origin", 2048)? {
            return Err("The approved connector differs from the saved route.".into());
        }
        Ok(Self {
            origin,
            key: config_value("password")?,
        })
    }

    fn call(&self, entrypoint: &str, input: Value) -> Result<Value, Value> {
        let url = format!("{}/api/plugins/lab-bench/broker", self.origin);
        let request = HttpRequest::new(&url)
            .with_method("POST")
            .with_header("Authorization", format!("Bearer {}", self.key))
            .with_header("Content-Type", "application/json");
        let body =
            json!({"op":{"kind":"invoke","entrypoint":entrypoint,"input":input}}).to_string();
        let response = http::request(&request, Some(body.into_bytes())).map_err(
            |_| json!({"state":"offline","message":"The secure connection to the hub failed."}),
        )?;
        let status = response.status_code();
        if !(200..300).contains(&status) {
            return Err(
                json!({"state":"attention","message":format!("Hub returned HTTP {status}. Check the route and account.")}),
            );
        }
        let reply: Value = serde_json::from_slice(&response.body()).map_err(
            |_| json!({"state":"attention","message":"The hub response was unreadable."}),
        )?;
        if reply["ok"] != true || !reply["data"]["error"].is_null() {
            return Err(
                json!({"state":"attention","message":"The hub refused this referral. Check account permissions, the sending site binding and the original dispatch."}),
            );
        }
        Ok(reply["data"].clone())
    }
}

fn persist_link(specimen: &Value, link: &Value, who: &Value, action: &str) -> Answer {
    let revision = specimen["revision"]
        .as_i64()
        .ok_or("Missing specimen revision.")?
        + 1;
    let mut referral = specimen["referral"].clone();
    referral["exchange"] = link.clone();
    write(vec![
        update(specimen, json!({"revision":revision,"referral":referral})),
        event(specimen, revision, who, action, ""),
    ])?;
    let mut saved = specimen.clone();
    saved["revision"] = json!(revision);
    saved["referral"] = referral;
    Ok(saved)
}

pub fn sync(input: &Value, who: &Value, expected_route: Option<&Value>) -> Answer {
    let mut specimen = row("specimens", &input["id"])?;
    if specimen["stage"] == "referral_returned" {
        return Ok(json!({"state":"returned"}));
    }
    if !matches!(
        specimen["stage"].as_str(),
        Some("referred" | "referral_testing")
    ) {
        return Err("Dispatch this specimen before sending it.".into());
    }
    let key = specimen["referral"]["id"].clone();
    let destination = specimen["referral"]["facility_code"].clone();
    let route = setup::referral_route(
        &json!({"facility":specimen["facility"],"destination":destination}),
        who,
        false,
    )?;
    if route.is_null() {
        return Err("Configure a referral route for this facility and destination.".into());
    }
    if expected_route.is_some_and(|expected| expected != &route) {
        return Err("The referral route changed. Retry the check.".into());
    }
    let hub = Hub::checked(&route)?;
    let mut link = specimen["referral"]["exchange"].clone();
    if link.is_null() {
        let packet = referrals::packet("referral_export", &json!({"id":specimen["id"]}), who)?;
        if packet["referral"] != key || packet["destination"] != destination {
            return Err("The dispatch changed. Reopen it.".into());
        }
        link = json!({"origin":route["origin"],"connector":route["connector"],"packet":packet,"submitted":false});
        specimen = persist_link(&specimen, &link, who, "referral_send_prepared")?;
    }
    if link["origin"] != route["origin"] || link["connector"] != route["connector"] {
        return Err(
            "This dispatch belongs to a different hub route. Ask an administrator to restore the original connector and hub address, or use the dispatch file with the original hub.".into(),
        );
    }
    if link["submitted"] != true {
        match hub.call("referral_link_submit", json!({"packet":link["packet"]})) {
            Err(problem) => return Ok(problem),
            Ok(data) if matches!(data["state"].as_str(), Some("received" | "pending")) => (),
            _ => return Err("The hub returned an unknown submission state.".into()),
        }
        link["submitted"] = json!(true);
        persist_link(&specimen, &link, who, "referral_submitted")?;
    }
    let status = match hub.call("referral_link_status", json!({"referral":key})) {
        Ok(s) => s,
        Err(problem) => return Ok(problem),
    };
    if status["referral"] != key {
        return Err(
            "The hub status did not name this referral. Check the hub plugin version and dispatch."
                .into(),
        );
    }
    specimen = row("specimens", &input["id"])?;
    if specimen["referral"]["id"] != key {
        return Err("The dispatch changed. Reopen it.".into());
    }
    if specimen["stage"] == "referral_returned" {
        return Ok(json!({"state":"returned"}));
    }
    match status["state"].as_str() {
        Some("pending") => Ok(json!({"state":"pending"})),
        Some("received" | "released") => {
            let accession = text(&status, "accession", 180)?;
            if specimen["stage"] == "referred" {
                referrals::run(
                    &json!({"id":specimen["id"],"revision":specimen["revision"],"action":"acknowledge","reference":accession}),
                    who,
                )?;
                specimen = row("specimens", &input["id"])?;
            }
            if specimen["referral"]["id"] != key
                || specimen["stage"] != "referral_testing"
                || specimen["referral"]["external_accession"] != accession
            {
                return Err("The receipt no longer matches the local dispatch.".into());
            }
            if status["state"] == "released" {
                if status["packet"]["accession"] != accession {
                    return Err("The report accession differs from the receipt.".into());
                }
                referrals::packet(
                    "referral_apply",
                    &json!({"id":specimen["id"],"revision":specimen["revision"],"packet":status["packet"]}),
                    who,
                )?;
                return Ok(json!({"state":"returned"}));
            }
            Ok(json!({"state":"received"}))
        }
        _ => Err("The hub returned an unknown referral state.".into()),
    }
}

/// Claim the next position before contacting the hub. A worker timeout then leaves
/// the next specimen eligible, and a wrapped scan retries the timed-out specimen.
pub fn poll(input: &Value, who: &Value) -> Answer {
    if input["limit"].as_u64() != Some(1) {
        return Err("Check one referral per poll.".into());
    }
    let id = text(input, "route", 64)?;
    let route = row("referral_routes", &json!(id))?;
    Hub::checked(&route)?;
    let cursor =
        read(json!({"table":"referral_poll_cursors","where":[eq("id",&route["id"])],"limit":1}))?
            ["rows"]
            .get(0)
            .cloned();
    let mut filters = vec![
        eq("facility", &route["facility"]),
        json!({"column":"stage","op":"in","values":["referred","referral_testing"]}),
    ];
    let page = |filters: &[Value]| {
        read(json!({
            "table":"specimens","columns":["id","referral"],"where":filters,
            "orderBy":[{"column":"id","direction":"asc"}],"limit":25
        }))
    };
    let after_id = cursor
        .as_ref()
        .and_then(|last| last["after_id"].as_str())
        .unwrap_or("");
    let batch = if after_id.is_empty() {
        page(&filters)?
    } else {
        filters.push(json!({"column":"id","op":"gt","value":after_id}));
        let batch = page(&filters)?;
        if batch["rows"].as_array().is_some_and(Vec::is_empty) {
            filters.pop();
            page(&filters)?
        } else {
            batch
        }
    };
    let rows = batch["rows"]
        .as_array()
        .ok_or("Could not read pending referrals.")?;
    let next = rows
        .iter()
        .find(|r| r["referral"]["facility_code"] == route["destination"]);
    let after = next
        .or(rows.last())
        .map(|r| r["id"].clone())
        .unwrap_or(json!(""));
    let mut counts = json!({"checked":0,"returned":0,"pending":0,"attention":0});
    if cursor.as_ref().map(|r| &r["after_id"]) == Some(&after) && next.is_none() {
        return Ok(counts);
    }
    let step = if let Some(last) = cursor {
        json!({"op":"update","table":"referral_poll_cursors","key":{"id":id},"where":[eq("revision",&last["revision"])],"expect":1,"set":{"after_id":after,"revision":last["revision"].as_i64().ok_or("Invalid poll revision.")?+1}})
    } else {
        insert(
            "referral_poll_cursors",
            json!({"id":id,"facility":route["facility"],"after_id":after,"revision":1}),
        )
    };
    write(vec![step])?;
    if let Some(specimen) = next {
        counts["checked"] = json!(1);
        let result = sync(&json!({"id":specimen["id"]}), who, Some(&route))?;
        let counter = match result["state"].as_str() {
            Some("returned") => "returned",
            Some("received" | "pending") => "pending",
            _ => "attention",
        };
        counts[counter] = json!(1);
    }
    Ok(counts)
}
