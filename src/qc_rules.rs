/// One primary measurement per run, newest first. A second value is paired only within that run.
pub fn assess(z: &[f64], pair: Option<f64>) -> Vec<&'static str> {
    let mut flags = Vec::new();
    let Some(&latest) = z.first() else {
        return flags;
    };
    if latest.abs() > 3.0 || pair.is_some_and(|v| v.abs() > 3.0) {
        flags.push("1:3s");
    } else if latest.abs() > 2.0 || pair.is_some_and(|v| v.abs() > 2.0) {
        flags.push("1:2s warning");
    }
    if pair.is_some_and(|p| (latest > 2.0 && p < -2.0) || (latest < -2.0 && p > 2.0)) {
        flags.push("R:4s");
    }
    for (n, cutoff, rule) in [(2, 2.0, "2:2s"), (4, 1.0, "4:1s"), (10, 0.0, "10x")] {
        let across_runs = z.len() >= n
            && (z[..n].iter().all(|&v| v > cutoff) || z[..n].iter().all(|&v| v < -cutoff));
        let same_run = n == 2
            && pair.is_some_and(|p| {
                (latest > cutoff && p > cutoff) || (latest < -cutoff && p < -cutoff)
            });
        if across_runs || same_run {
            flags.push(rule);
        }
    }
    flags
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rules_respect_run_and_side() {
        assert_eq!(assess(&[2.1], None), vec!["1:2s warning"]);
        assert!(assess(&[2.2, -2.2], None).iter().all(|r| *r != "R:4s"));
        assert!(assess(&[2.2], Some(-2.2)).contains(&"R:4s"));
        assert!(assess(&[2.1], Some(2.3)).contains(&"2:2s"));
        assert!(assess(&[3.1, 2.1], None).contains(&"2:2s"));
        assert!(assess(&[-1.1; 4], None).contains(&"4:1s"));
        assert!(assess(&[0.1; 10], None).contains(&"10x"));
        assert!(assess(&[0.; 10], None).is_empty());
    }
}
