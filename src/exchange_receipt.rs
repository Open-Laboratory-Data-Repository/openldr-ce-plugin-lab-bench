use serde_json::{json, Value};
use sha2::{Digest, Sha256};

pub const UNAVAILABLE: &str = "Referral unavailable.";

pub fn submission_id(facility: &str, owner: &str, referral: &str) -> String {
    format!(
        "{:x}",
        Sha256::digest(json!([facility, owner, referral]).to_string().as_bytes())
    )
}

pub fn owned<'a>(
    receipt: Option<&'a Value>,
    owner: &str,
    submitted: Option<&Value>,
) -> Result<&'a Value, &'static str> {
    let receipt = receipt.filter(|r| r["owner"] == owner).ok_or(UNAVAILABLE)?;
    if submitted.is_some_and(|packet| packet != &receipt["packet"]) {
        return Err("The original dispatch differs.");
    }
    Ok(receipt)
}

pub fn reply(submit: bool, accession: Option<&Value>, packet: Option<&Value>) -> Value {
    match (submit, accession, packet) {
        (_, None, _) => json!({"state":"pending"}),
        (true, Some(_), _) => json!({"state":"received"}),
        (false, Some(id), None) => json!({"state":"received","accession":id}),
        (false, Some(id), Some(p)) => json!({"state":"released","accession":id,"packet":p}),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn pending_submissions_belong_to_one_account_at_one_facility() {
        let a = submission_id("hub", "a", "key");
        assert_ne!(a, submission_id("hub", "b", "key"));
        assert_ne!(a, submission_id("other", "a", "key"));
        assert_eq!(a, submission_id("hub", "a", "key"));
    }

    #[test]
    fn missing_and_other_accounts_receive_the_same_error() {
        let receipt = json!({"owner":"a","packet":{"test":1}});
        assert_eq!(owned(Some(&receipt), "b", None), owned(None, "b", None));
        assert_eq!(
            owned(Some(&receipt), "a", Some(&json!({"test":2}))).unwrap_err(),
            "The original dispatch differs."
        );
        assert!(owned(Some(&receipt), "a", Some(&receipt["packet"])).is_ok());
    }

    #[test]
    fn releases_disclose_only_the_fields_for_the_request() {
        let id = json!("REF-test");
        let edition = json!({"edition":1});
        assert_eq!(reply(false, None, None), json!({"state":"pending"}));
        assert_eq!(
            reply(true, Some(&id), Some(&edition)),
            json!({"state":"received"})
        );
        assert_eq!(
            reply(false, Some(&id), None),
            json!({"state":"received","accession":id})
        );
        assert_eq!(
            reply(false, Some(&id), Some(&edition)),
            json!({"state":"released","accession":id,"packet":edition})
        );
    }
}
