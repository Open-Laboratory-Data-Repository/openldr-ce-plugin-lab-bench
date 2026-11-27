use url::Url;

/// A configured hub is a single HTTPS origin. Request paths come from the plugin.
pub fn origin(raw: &str) -> Result<String, &'static str> {
    let fail = "Enter the hub HTTPS origin without a path, query or credentials.";
    let authority = raw
        .strip_prefix("https://")
        .ok_or(fail)?
        .trim_end_matches('/');
    if authority.is_empty()
        || authority.contains(['/', '@', '?', '#', '\\'])
        || raw.chars().any(char::is_whitespace)
    {
        return Err(fail);
    }
    let url = Url::parse(raw).map_err(|_| fail)?;
    if !matches!(url.path(), "/" | "") || url.host().is_none() {
        return Err(fail);
    }
    Ok(url.origin().ascii_serialization())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn accepts_only_https_origins() {
        assert_eq!(
            origin("https://HUB.example:443/"),
            Ok("https://hub.example".into())
        );
        assert_eq!(
            origin("https://[::1]:3447"),
            Ok("https://[::1]:3447".into())
        );
        for invalid in [
            "http://localhost:3447",
            "https://hub/api",
            "https://a:b@hub",
            "https://hub?a",
            "https://hub/#",
            "https://hub/a/..",
            "https://hub\\other",
            "https://",
        ] {
            assert!(origin(invalid).is_err(), "{invalid}");
        }
    }
}
