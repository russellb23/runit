//! Relay intelligence engine: text similarity, duplicate detection, grouping, group-rule matching,
//! and anomaly statistics. Pure functions only (no database, no I/O) so they can be tested in isolation.
//!
//! Similarity here is *lexical*: it compares the words of two relays, not their meaning. "HTTP 5xx rate"
//! and "API returning 500 errors" share almost no words and will not be matched. That is why grouping
//! rules exist alongside the text-based grouping.
//!
//! Two token styles are used:
//! - pattern tokens drop numbers, so `CPU 91% on web-1` and `CPU 94% on web-2` look alike (grouping,
//!   novelty detection);
//! - exact tokens keep numbers, so a different host or value is a visible difference (duplicates).
//!
//! The expected values in the tests were produced by a Python reference implementation of the same
//! algorithm.

use serde_json::Value;
use std::collections::{ HashMap, HashSet };

const STOP: [&str; 27] = [
    "the",
    "a",
    "an",
    "is",
    "are",
    "was",
    "were",
    "on",
    "in",
    "at",
    "of",
    "for",
    "to",
    "and",
    "or",
    "with",
    "from",
    "by",
    "has",
    "have",
    "been",
    "be",
    "this",
    "that",
    "it",
    "as",
    "than",
];

fn is_hex_id(token: &str) -> bool {
    token.len() >= 8 &&
        token.chars().all(|c| c.is_ascii_hexdigit()) &&
        token.chars().any(|c| c.is_ascii_digit())
}

fn raw_tokens(text: &str) -> Vec<String> {
    text.to_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .filter(|t| !t.is_empty())
        .map(str::to_string)
        .collect()
}

/// Light suffix stripping so `expires`, `expiring`, and `expire` share one stem.
fn stem(token: &str) -> String {
    let mut t = token.to_string();
    for (suffix, min_len) in [
        ("ing", 6usize),
        ("ed", 5),
        ("es", 5),
        ("s", 4),
    ] {
        if t.chars().count() >= min_len && t.ends_with(suffix) && !t.ends_with("ss") {
            t.truncate(t.len() - suffix.len());
            break;
        }
    }
    if t.chars().count() > 4 && t.ends_with('e') {
        t.pop();
    }
    t
}

/// Words only: numbers are removed (`web-1` becomes `web`), hex ids and stop words are dropped.
pub fn pattern_tokens(text: &str) -> Vec<String> {
    let mut out = Vec::new();
    for token in raw_tokens(text) {
        if is_hex_id(&token) {
            continue;
        }
        let letters: String = token
            .chars()
            .filter(|c| !c.is_ascii_digit())
            .collect();
        if letters.chars().count() < 2 || STOP.contains(&letters.as_str()) {
            continue;
        }
        out.push(stem(&letters));
    }
    out
}

/// Words and numbers: `web-1` stays `web`, `1`. Single letters are kept (`web-a` differs from `web-b`).
pub fn exact_tokens(text: &str) -> Vec<String> {
    let mut out = Vec::new();
    for token in raw_tokens(text) {
        let is_stop = token != "a" && STOP.contains(&token.as_str());
        if is_hex_id(&token) || is_stop {
            continue;
        }
        if token.chars().any(|c| c.is_ascii_digit()) {
            out.push(token);
        } else {
            out.push(stem(&token));
        }
    }
    out
}

/// A relay's text for similarity: the title counts twice, the description once.
pub fn document_tokens(title: &str, description: &str) -> Vec<String> {
    let mut tokens = pattern_tokens(title);
    tokens.extend(pattern_tokens(title));
    tokens.extend(pattern_tokens(description));
    tokens
}

pub type Vector = HashMap<String, f64>;

/// Unit-length TF-IDF vectors (smoothed idf, sub-linear tf) for a set of documents.
pub fn tfidf(docs: &[Vec<String>]) -> Vec<Vector> {
    let n = docs.len() as f64;
    let mut doc_freq: HashMap<&str, usize> = HashMap::new();
    for doc in docs {
        let unique: HashSet<&str> = doc.iter().map(String::as_str).collect();
        for term in unique {
            *doc_freq.entry(term).or_insert(0) += 1;
        }
    }
    docs.iter()
        .map(|doc| {
            let mut counts: HashMap<&str, usize> = HashMap::new();
            for term in doc {
                *counts.entry(term.as_str()).or_insert(0) += 1;
            }
            let mut vector: Vector = counts
                .into_iter()
                .map(|(term, count)| {
                    let idf = ((n + 1.0) / ((doc_freq[term] as f64) + 1.0)).ln() + 1.0;
                    (term.to_string(), (1.0 + (count as f64).ln()) * idf)
                })
                .collect();
            let norm = vector
                .values()
                .map(|w| w * w)
                .sum::<f64>()
                .sqrt();
            if norm > 0.0 {
                for weight in vector.values_mut() {
                    *weight /= norm;
                }
            } else {
                vector.clear();
            }
            vector
        })
        .collect()
}

pub fn cosine(a: &Vector, b: &Vector) -> f64 {
    let (small, large) = if a.len() <= b.len() { (a, b) } else { (b, a) };
    small
        .iter()
        .map(|(term, weight)| weight * large.get(term).copied().unwrap_or(0.0))
        .sum()
}

/// Single-linkage clusters: relays are joined when their similarity reaches `threshold`.
/// Returns clusters of two or more members, largest first.
pub fn cluster(vectors: &[Vector], threshold: f64) -> Vec<Vec<usize>> {
    let n = vectors.len();
    let mut parent: Vec<usize> = (0..n).collect();
    fn find(parent: &mut Vec<usize>, mut x: usize) -> usize {
        while parent[x] != x {
            parent[x] = parent[parent[x]];
            x = parent[x];
        }
        x
    }
    for i in 0..n {
        for j in i + 1..n {
            if cosine(&vectors[i], &vectors[j]) >= threshold {
                let (ri, rj) = (find(&mut parent, i), find(&mut parent, j));
                if ri != rj {
                    parent[ri.max(rj)] = ri.min(rj);
                }
            }
        }
    }
    let mut groups: HashMap<usize, Vec<usize>> = HashMap::new();
    for i in 0..n {
        let root = find(&mut parent, i);
        groups.entry(root).or_default().push(i);
    }
    let mut out: Vec<Vec<usize>> = groups
        .into_values()
        .filter(|g| g.len() > 1)
        .collect();
    out.sort_by(|a, b| b.len().cmp(&a.len()).then(a[0].cmp(&b[0])));
    out
}

/// The most characteristic words of a cluster, strongest first (ties broken alphabetically).
pub fn top_terms(vectors: &[Vector], members: &[usize], count: usize) -> Vec<String> {
    let mut weights: HashMap<&str, f64> = HashMap::new();
    for &member in members {
        for (term, weight) in &vectors[member] {
            *weights.entry(term.as_str()).or_insert(0.0) += weight;
        }
    }
    let mut ranked: Vec<(i64, &str)> = weights
        .into_iter()
        .map(|(term, weight)| ((weight * 1e9).round() as i64, term))
        .collect();
    ranked.sort_by(|a, b| b.0.cmp(&a.0).then(a.1.cmp(b.1)));
    ranked
        .into_iter()
        .take(count)
        .map(|(_, term)| term.to_string())
        .collect()
}

// ------------------------------------------------------------------ duplicates

pub struct DuplicateItem {
    pub title: String,
    pub service: String,
    /// Creation time in minutes (any consistent origin).
    pub minute: i64,
}

fn numeric_signature(title: &str) -> Vec<String> {
    let mut numbers: Vec<String> = exact_tokens(title)
        .into_iter()
        .filter(|t| t.chars().any(|c| c.is_ascii_digit()))
        .collect();
    numbers.sort();
    numbers
}

/// Jaccard similarity of the two titles' word sets (exact tokens).
pub fn title_similarity(a: &str, b: &str) -> f64 {
    let (sa, sb): (HashSet<String>, HashSet<String>) = (
        exact_tokens(a).into_iter().collect(),
        exact_tokens(b).into_iter().collect(),
    );
    if sa.is_empty() && sb.is_empty() {
        return 1.0;
    }
    (sa.intersection(&sb).count() as f64) / (sa.union(&sb).count() as f64)
}

/// Duplicates are conservative on purpose: same service, close in time, identical numbers
/// (so `web-1` and `web-2` never match), and near-identical title words.
/// An unknown service only matches another unknown service.
pub fn is_duplicate(
    a: &DuplicateItem,
    b: &DuplicateItem,
    threshold: f64,
    window_minutes: i64
) -> bool {
    a.service == b.service &&
        (a.minute - b.minute).abs() <= window_minutes &&
        numeric_signature(&a.title) == numeric_signature(&b.title) &&
        title_similarity(&a.title, &b.title) >= threshold
}

/// Star clusters: every relay is compared only with the earliest relay of its cluster (the primary),
/// so matches can never chain. Returns index lists, primary first.
pub fn duplicate_clusters(
    items: &[DuplicateItem],
    threshold: f64,
    window_minutes: i64
) -> Vec<Vec<usize>> {
    let mut order: Vec<usize> = (0..items.len()).collect();
    order.sort_by_key(|&k| (items[k].minute, k));
    let mut used = vec![false; items.len()];
    let mut out = Vec::new();
    for (position, &primary) in order.iter().enumerate() {
        if used[primary] {
            continue;
        }
        let members: Vec<usize> = order[position + 1..]
            .iter()
            .copied()
            .filter(
                |&j| !used[j] && is_duplicate(&items[primary], &items[j], threshold, window_minutes)
            )
            .collect();
        if !members.is_empty() {
            used[primary] = true;
            for &m in &members {
                used[m] = true;
            }
            let mut cluster = vec![primary];
            cluster.extend(members);
            out.push(cluster);
        }
    }
    out
}

// ------------------------------------------------------------------ group rules

pub struct RuleCondition {
    pub field: String,
    pub op: String,
    pub value: String,
}

pub struct RelayView<'a> {
    pub source: &'a str,
    pub service: &'a str,
    pub severity: &'a str,
    pub title: &'a str,
    pub description: &'a str,
    pub status: &'a str,
    pub assignee: &'a str,
    pub labels: &'a Value,
}

pub const RULE_FIELDS: [&str; 7] = [
    "source",
    "service",
    "severity",
    "title",
    "description",
    "status",
    "assignee",
];
pub const RULE_OPS: [&str; 4] = ["equals", "not_equals", "contains", "starts_with"];

pub fn is_valid_rule_field(field: &str) -> bool {
    if RULE_FIELDS.contains(&field) {
        return true;
    }
    match field.strip_prefix("labels.") {
        Some(key) =>
            !key.is_empty() &&
                key.len() <= 64 &&
                key
                    .bytes()
                    .all(|b| (b.is_ascii_alphanumeric() || b == b'_' || b == b'-' || b == b'.')),
        None => false,
    }
}

fn field_value(relay: &RelayView, field: &str) -> String {
    match field {
        "source" => relay.source.to_string(),
        "service" => relay.service.to_string(),
        "severity" => relay.severity.to_string(),
        "title" => relay.title.to_string(),
        "description" => relay.description.to_string(),
        "status" => relay.status.to_string(),
        "assignee" => relay.assignee.to_string(),
        other =>
            match other.strip_prefix("labels.").and_then(|key| relay.labels.get(key)) {
                Some(Value::String(text)) => text.clone(),
                Some(Value::Number(number)) => number.to_string(),
                Some(Value::Bool(flag)) => flag.to_string(),
                _ => String::new(),
            }
    }
}

/// All conditions must hold (AND). Matching is case-insensitive. A rule with no conditions matches nothing.
pub fn rule_matches(conditions: &[RuleCondition], relay: &RelayView) -> bool {
    if conditions.is_empty() {
        return false;
    }
    conditions.iter().all(|c| {
        let actual = field_value(relay, &c.field).to_lowercase();
        let wanted = c.value.to_lowercase();
        match c.op.as_str() {
            "equals" => actual == wanted,
            "not_equals" => actual != wanted,
            "contains" => actual.contains(&wanted),
            "starts_with" => actual.starts_with(&wanted),
            _ => false,
        }
    })
}

/// Fills `{service}`, `{source}`, and `{severity}` in a group label.
pub fn group_label(template: &str, relay: &RelayView) -> String {
    let or_unknown = |value: &str| (
        if value.is_empty() {
            "unknown".to_string()
        } else {
            value.to_string()
        }
    );
    template
        .replace("{service}", &or_unknown(relay.service))
        .replace("{source}", &or_unknown(relay.source))
        .replace("{severity}", &or_unknown(relay.severity))
}

// ------------------------------------------------------------------ anomaly statistics

/// z-score of `count` against a baseline series, and the baseline mean. The spread is floored at 1.0 so a
/// perfectly flat baseline does not turn every small blip into an infinite score.
pub fn zscore(count: f64, baseline: &[f64]) -> (f64, f64) {
    if baseline.is_empty() {
        return (0.0, 0.0);
    }
    let n = baseline.len() as f64;
    let mean = baseline.iter().sum::<f64>() / n;
    let variance =
        baseline
            .iter()
            .map(|x| (x - mean).powi(2))
            .sum::<f64>() / n;
    ((count - mean) / variance.sqrt().max(1.0), mean)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn approx(a: f64, b: f64) -> bool {
        (a - b).abs() < 1e-3
    }
    fn strings(words: &[&str]) -> Vec<String> {
        words
            .iter()
            .map(|w| w.to_string())
            .collect()
    }
    fn item(title: &str, service: &str, minute: i64) -> DuplicateItem {
        DuplicateItem { title: title.into(), service: service.into(), minute }
    }

    #[test]
    fn pattern_tokens_drop_numbers_ids_and_stop_words() {
        assert_eq!(
            pattern_tokens("High CPU usage on web-1: 91% for 10m"),
            strings(&["high", "cpu", "usag", "web"])
        );
        assert_eq!(
            pattern_tokens("Pods CrashLooping: payments-7c9f4b6d5-x2k8p restarting"),
            strings(&["pod", "crashloop", "payment", "xkp", "restart"])
        );
        assert_eq!(
            pattern_tokens("Certificate for api.example.com expires in 6 days"),
            strings(&["certificat", "api", "exampl", "com", "expir", "day"])
        );
        assert_eq!(pattern_tokens("the status of this process"), strings(&["statu", "process"]));
    }

    #[test]
    fn exact_tokens_keep_numbers_and_single_letters() {
        assert_eq!(
            exact_tokens("High CPU usage on web-1: 91% for 10m"),
            strings(&["high", "cpu", "usag", "web", "1", "91", "10m"])
        );
        assert_eq!(
            exact_tokens("Cache node web-a down"),
            strings(&["cach", "node", "web", "a", "down"])
        );
        assert_eq!(
            exact_tokens("Request id 0a1b2c3d4e5f6071 failed"),
            strings(&["request", "id", "fail"])
        );
    }

    #[test]
    fn stemming_unifies_word_forms() {
        assert_eq!(stem("expiring"), "expir");
        assert_eq!(stem("expires"), "expir");
        assert_eq!(stem("expire"), "expir");
        assert_eq!(stem("class"), "class");
        assert_eq!(stem("errors"), "error");
    }

    fn corpus() -> Vec<Vector> {
        let titles = [
            "High CPU usage on web-1: 91% for 10m",
            "High CPU usage on web-2: 94% for 10m",
            "CPU above 90% on web-3",
            "Disk 91% full on db-1 /var/lib/postgresql",
            "Disk usage 88% on db-2 /var/lib/postgresql",
            "Database replication lag 45s on replica-2",
            "Postgres replica lag above 30 seconds",
            "HTTP 5xx rate 7% on checkout api",
            "Checkout API returning 500 errors (7.2%)",
            "Nightly backup job failed",
            "Certificate for api.example.com expires in 6 days",
            "TLS certificate expiring soon for shop.example.com",
        ];
        tfidf(
            &titles
                .iter()
                .map(|t| document_tokens(t, ""))
                .collect::<Vec<_>>()
        )
    }

    #[test]
    fn cosine_matches_the_reference_implementation() {
        let v = corpus();
        assert!(approx(cosine(&v[0], &v[1]), 1.0));
        assert!(approx(cosine(&v[0], &v[2]), 0.5336));
        assert!(approx(cosine(&v[3], &v[4]), 0.8249));
        assert!(approx(cosine(&v[5], &v[6]), 0.3855));
        assert!(approx(cosine(&v[10], &v[11]), 0.5685));
        assert!(approx(cosine(&v[0], &v[3]), 0.0));
    }

    #[test]
    fn title_and_description_documents_match_the_reference() {
        let docs = vec![
            document_tokens("Queue depth high", "consumer lag on orders queue"),
            document_tokens("Queue depth critical", "consumer lag on payments queue"),
            document_tokens("Nightly backup failed", "job exit code 1")
        ];
        let v = tfidf(&docs);
        assert!(approx(cosine(&v[0], &v[1]), 0.581));
        assert!(approx(cosine(&v[0], &v[2]), 0.0));
    }

    #[test]
    fn clustering_respects_the_threshold() {
        let v = corpus();
        assert_eq!(cluster(&v, 0.55), vec![vec![0, 1], vec![3, 4], vec![10, 11]]);
        assert_eq!(cluster(&v, 0.4), vec![vec![0, 1, 2], vec![3, 4], vec![10, 11]]);
        let terms: HashSet<String> = top_terms(&v, &[0, 1], 3).into_iter().collect();
        assert_eq!(
            terms,
            ["high", "cpu", "usag"]
                .iter()
                .map(|s| s.to_string())
                .collect()
        );
        assert_eq!(top_terms(&v, &[10, 11], 1), vec!["certificat".to_string()]);
    }

    #[test]
    fn unrelated_or_empty_documents_form_no_cluster() {
        let v = tfidf(&[vec![], vec![], strings(&["alpha"])]);
        assert!(cluster(&v, 0.1).is_empty());
        assert!(v[0].is_empty());
    }

    #[test]
    fn duplicates_never_merge_different_hosts_or_values() {
        let items = vec![
            item("High CPU usage on web-1: 91% for 10m", "checkout", 0),
            item("High CPU usage on web-1: 91% for 10m", "checkout", 3),
            item("High CPU usage on web-2: 91% for 10m", "checkout", 4),
            item("High CPU usage on web-1: 92% for 10m", "checkout", 5),
            item("Disk 91% full on db-1 /var/lib/postgresql/data", "payments", 0),
            item("Disk 91% full on db-2 /var/lib/postgresql/data", "payments", 1),
            item("Disk 91% full on db-1 /var/lib/postgresql/data", "payments", 2),
            item("Nightly backup job failed", "ops", 0),
            item("Nightly backup job failed", "ops", 500),
            item("Nightly backup job failed", "ops", 1),
            item("Cache node web-a down", "edge", 0),
            item("Cache node web-b down", "edge", 1),
            item("Nightly backup job failed", "billing", 2),
            item("Nightly backup job failed", "", 2)
        ];
        assert_eq!(duplicate_clusters(&items, 0.85, 60), vec![vec![0, 1], vec![4, 6], vec![7, 9]]);
    }

    #[test]
    fn duplicate_matches_do_not_chain_through_time() {
        let items: Vec<DuplicateItem> = [0, 50, 100]
            .iter()
            .map(|&m| item("Queue depth high", "q", m))
            .collect();
        assert_eq!(duplicate_clusters(&items, 0.85, 60), vec![vec![0, 1]]);
    }

    #[test]
    fn title_similarity_and_signature() {
        let (a, b) = (
            "Disk 91% full on db-1 /var/lib/postgresql/data",
            "Disk 91% full on db-2 /var/lib/postgresql/data",
        );
        assert!(approx(title_similarity(a, b), 0.8));
        assert_ne!(numeric_signature(a), numeric_signature(b));
        assert_eq!(numeric_signature(a), strings(&["1", "91"]));
        assert!(approx(title_similarity("", ""), 1.0));
    }

    fn relay<'a>(labels: &'a Value) -> RelayView<'a> {
        RelayView {
            source: "Prometheus",
            service: "checkout",
            severity: "critical",
            title: "High CPU on web-1",
            description: "",
            status: "triggered",
            assignee: "",
            labels,
        }
    }

    #[test]
    fn rules_are_case_insensitive_and_all_conditions_must_hold() {
        let labels = json!({ "team": "Payments", "tier": 1 });
        let r = relay(&labels);
        let c = |field: &str, op: &str, value: &str| RuleCondition {
            field: field.into(),
            op: op.into(),
            value: value.into(),
        };
        assert!(rule_matches(&[c("source", "equals", "prometheus")], &r));
        assert!(
            rule_matches(&[c("title", "contains", "cpu"), c("severity", "equals", "CRITICAL")], &r)
        );
        assert!(
            !rule_matches(&[c("title", "contains", "cpu"), c("severity", "equals", "warning")], &r)
        );
        assert!(rule_matches(&[c("title", "starts_with", "high")], &r));
        assert!(rule_matches(&[c("service", "not_equals", "billing")], &r));
        assert!(rule_matches(&[c("labels.team", "equals", "payments")], &r));
        assert!(rule_matches(&[c("labels.tier", "equals", "1")], &r));
        assert!(!rule_matches(&[c("labels.missing", "equals", "x")], &r));
        assert!(!rule_matches(&[], &r));
        assert!(!rule_matches(&[c("title", "regex", ".*")], &r));
    }

    #[test]
    fn rule_fields_are_validated_and_labels_are_filled() {
        assert!(is_valid_rule_field("service"));
        assert!(is_valid_rule_field("labels.k8s.namespace"));
        assert!(!is_valid_rule_field("labels."));
        assert!(!is_valid_rule_field("password"));
        let labels = json!({});
        let r = relay(&labels);
        assert_eq!(
            group_label("{service} incidents ({severity})", &r),
            "checkout incidents (critical)"
        );
        let empty = RelayView { service: "", ..relay(&labels) };
        assert_eq!(group_label("{service}", &empty), "unknown");
    }

    #[test]
    fn zscore_matches_the_reference() {
        let baseline: Vec<f64> = [2.0, 3.0, 1.0, 2.0, 4.0, 2.0, 3.0, 2.0]
            .iter()
            .cycle()
            .take(168)
            .copied()
            .collect();
        let (z, mean) = zscore(20.0, &baseline);
        assert!(approx(z, 17.625) && approx(mean, 2.375));
        let (z, mean) = zscore(5.0, &[0.0; 168]);
        assert!(approx(z, 5.0) && approx(mean, 0.0));
        assert_eq!(zscore(3.0, &[]), (0.0, 0.0));
    }
}
