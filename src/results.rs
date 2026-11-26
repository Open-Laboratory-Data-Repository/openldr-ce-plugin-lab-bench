use chrono::NaiveDate;
use serde_json::Value;

pub fn check_scalar(param: &Value, text: &str, today: NaiveDate) -> Result<(), &'static str> {
    let n = text.chars().count();
    match param["resultType"].as_str() {
        Some("text")
            if n > 2000
                || n < param["minLength"].as_u64().unwrap_or(0) as usize
                || n > param["maxLength"].as_u64().unwrap_or(2000) as usize =>
        {
            Err("Text length is outside the configured limits.")
        }
        Some("numeric") => {
            let number: f64 = text.parse().map_err(|_| "Enter a decimal number.")?;
            if !number.is_finite()
                || text.contains(['e', 'E'])
                || number < param["min"].as_f64().unwrap_or(f64::NEG_INFINITY)
                || number > param["max"].as_f64().unwrap_or(f64::INFINITY)
            {
                return Err("Number is outside the configured limits.");
            }
            if let Some(places) = param["decimals"].as_u64() {
                if text
                    .split_once('.')
                    .is_some_and(|(_, v)| v.len() > places as usize)
                {
                    return Err("Too many decimal places.");
                }
            }
            Ok(())
        }
        Some("date") => {
            let day = NaiveDate::parse_from_str(text, "%Y-%m-%d")
                .map_err(|_| "Enter a calendar date.")?;
            if day.to_string() != text {
                return Err("Use YYYY-MM-DD.");
            }
            if (param["dateLimit"] == "past" && day > today)
                || (param["dateLimit"] == "future" && day < today)
            {
                return Err("Date is outside the configured limits.");
            }
            Ok(())
        }
        Some("boolean") if !matches!(text, "true" | "false") => Err("Select yes or no."),
        Some("boolean" | "text") => Ok(()),
        _ => Err("Unsupported result type."),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    #[test]
    fn numeric_limits_and_precision() {
        let p = json!({"resultType":"numeric","min":0,"max":10,"decimals":1});
        for input in ["nan", "NaN", "inf", "1e1", "10.1", "0.04", "-1"] {
            assert!(check_scalar(&p, input, NaiveDate::default()).is_err());
        }
        assert!(check_scalar(&p, "10.0", NaiveDate::default()).is_ok());
    }
    #[test]
    fn calendar_and_required_types() {
        let today = NaiveDate::from_ymd_opt(2026, 11, 26).unwrap();
        let p = json!({"resultType":"date","dateLimit":"past"});
        for input in ["2026-02-31", "2026-11-27"] {
            assert!(check_scalar(&p, input, today).is_err());
        }
        assert!(check_scalar(&p, "2026-11-26", today).is_ok());
        assert!(check_scalar(&json!({"resultType":"boolean"}), "no", today).is_err());
        assert!(check_scalar(&json!({"resultType":"text","minLength":2}), "x", today).is_err());
    }
}
