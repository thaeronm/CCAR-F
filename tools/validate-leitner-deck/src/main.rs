use std::collections::{BTreeMap, HashSet};
use std::env;
use std::fmt;
use std::fs;
use std::process;

#[derive(Debug, Clone, PartialEq)]
enum JsonValue {
    Null,
    Bool(bool),
    Number(f64),
    String(String),
    Array(Vec<JsonValue>),
    Object(BTreeMap<String, JsonValue>),
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct ParseError {
    message: String,
    line: usize,
    col: usize,
}

impl fmt::Display for ParseError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(
            f,
            "JSON parse error at line {}, col {}: {}",
            self.line, self.col, self.message
        )
    }
}

struct JsonParser<'a> {
    bytes: &'a [u8],
    pos: usize,
    line: usize,
    col: usize,
}

impl<'a> JsonParser<'a> {
    fn new(input: &'a str) -> Self {
        let mut parser = Self {
            bytes: input.as_bytes(),
            pos: 0,
            line: 1,
            col: 1,
        };
        // Strip optional UTF-8 BOM
        if parser.bytes.starts_with(&[0xEF, 0xBB, 0xBF]) {
            parser.pos = 3;
        }
        parser
    }

    fn err<T>(&self, message: impl Into<String>) -> Result<T, ParseError> {
        Err(ParseError {
            message: message.into(),
            line: self.line,
            col: self.col,
        })
    }

    fn peek(&self) -> Option<u8> {
        self.bytes.get(self.pos).copied()
    }

    fn bump(&mut self) -> Option<u8> {
        let b = self.peek()?;
        self.pos += 1;
        if b == b'\n' {
            self.line += 1;
            self.col = 1;
        } else {
            self.col += 1;
        }
        Some(b)
    }

    fn skip_ws(&mut self) {
        while let Some(b) = self.peek() {
            if matches!(b, b' ' | b'\t' | b'\r' | b'\n') {
                self.bump();
            } else {
                break;
            }
        }
    }

    fn parse_root(&mut self) -> Result<JsonValue, ParseError> {
        self.skip_ws();
        let val = self.parse_value()?;
        self.skip_ws();
        if self.pos < self.bytes.len() {
            return self.err("unexpected trailing characters after JSON root value");
        }
        Ok(val)
    }

    fn parse_value(&mut self) -> Result<JsonValue, ParseError> {
        self.skip_ws();
        match self.peek() {
            Some(b'{') => self.parse_object(),
            Some(b'[') => self.parse_array(),
            Some(b'"') => self.parse_string().map(JsonValue::String),
            Some(b't') => self.parse_literal(b"true", JsonValue::Bool(true)),
            Some(b'f') => self.parse_literal(b"false", JsonValue::Bool(false)),
            Some(b'n') => self.parse_literal(b"null", JsonValue::Null),
            Some(b'-' | b'0'..=b'9') => self.parse_number().map(JsonValue::Number),
            Some(other) => self.err(format!("unexpected byte '{}'", other as char)),
            None => self.err("unexpected end of input while expecting a JSON value"),
        }
    }

    fn parse_literal(&mut self, expected: &[u8], value: JsonValue) -> Result<JsonValue, ParseError> {
        for &eb in expected {
            match self.bump() {
                Some(b) if b == eb => {}
                _ => {
                    return self.err(format!(
                        "expected literal '{}'",
                        std::str::from_utf8(expected).unwrap_or("?")
                    ));
                }
            }
        }
        Ok(value)
    }

    fn parse_object(&mut self) -> Result<JsonValue, ParseError> {
        self.bump(); // '{'
        self.skip_ws();
        let mut map = BTreeMap::new();
        if self.peek() == Some(b'}') {
            self.bump();
            return Ok(JsonValue::Object(map));
        }

        loop {
            self.skip_ws();
            if self.peek() != Some(b'"') {
                return self.err("expected string key in JSON object");
            }
            let key = self.parse_string()?;
            self.skip_ws();
            if self.bump() != Some(b':') {
                return self.err("expected ':' after object key");
            }
            let val = self.parse_value()?;
            map.insert(key, val);
            self.skip_ws();
            match self.bump() {
                Some(b',') => continue,
                Some(b'}') => break,
                _ => return self.err("expected ',' or '}' in JSON object"),
            }
        }

        Ok(JsonValue::Object(map))
    }

    fn parse_array(&mut self) -> Result<JsonValue, ParseError> {
        self.bump(); // '['
        self.skip_ws();
        let mut items = Vec::new();
        if self.peek() == Some(b']') {
            self.bump();
            return Ok(JsonValue::Array(items));
        }

        loop {
            let val = self.parse_value()?;
            items.push(val);
            self.skip_ws();
            match self.bump() {
                Some(b',') => continue,
                Some(b']') => break,
                _ => return self.err("expected ',' or ']' in JSON array"),
            }
        }

        Ok(JsonValue::Array(items))
    }

    fn parse_hex4(&mut self) -> Result<u16, ParseError> {
        let mut val: u16 = 0;
        for _ in 0..4 {
            let b = match self.bump() {
                Some(b) => b,
                None => return self.err("unexpected end of input in \\uXXXX escape"),
            };
            let digit = match b {
                b'0'..=b'9' => (b - b'0') as u16,
                b'a'..=b'f' => (b - b'a' + 10) as u16,
                b'A'..=b'F' => (b - b'A' + 10) as u16,
                _ => return self.err(format!("invalid hex digit '{}' in \\uXXXX escape", b as char)),
            };
            val = (val << 4) | digit;
        }
        Ok(val)
    }

    fn parse_string(&mut self) -> Result<String, ParseError> {
        if self.bump() != Some(b'"') {
            return self.err("expected '\"' to start JSON string");
        }
        let mut out = String::new();

        while let Some(b) = self.peek() {
            match b {
                b'"' => {
                    self.bump();
                    return Ok(out);
                }
                b'\\' => {
                    self.bump(); // '\'
                    match self.bump() {
                        Some(b'"') => out.push('"'),
                        Some(b'\\') => out.push('\\'),
                        Some(b'/') => out.push('/'),
                        Some(b'b') => out.push('\u{0008}'),
                        Some(b'f') => out.push('\u{000C}'),
                        Some(b'n') => out.push('\n'),
                        Some(b'r') => out.push('\r'),
                        Some(b't') => out.push('\t'),
                        Some(b'u') => {
                            let code1 = self.parse_hex4()?;
                            if (0xD800..=0xDBFF).contains(&code1) {
                                // High surrogate: must be followed by \uXXXX low surrogate
                                if self.bump() != Some(b'\\') || self.bump() != Some(b'u') {
                                    return self.err("unpaired high UTF-16 surrogate in string");
                                }
                                let code2 = self.parse_hex4()?;
                                if !(0xDC00..=0xDFFF).contains(&code2) {
                                    return self.err("invalid low UTF-16 surrogate in string");
                                }
                                let scalar = 0x10000
                                    + (((code1 as u32 - 0xD800) << 10)
                                        | (code2 as u32 - 0xDC00));
                                match char::from_u32(scalar) {
                                    Some(ch) => out.push(ch),
                                    None => return self.err("invalid Unicode scalar from surrogate pair"),
                                }
                            } else if (0xDC00..=0xDFFF).contains(&code1) {
                                return self.err("unexpected unpaired low UTF-16 surrogate in string");
                            } else {
                                match char::from_u32(code1 as u32) {
                                    Some(ch) => out.push(ch),
                                    None => return self.err("invalid Unicode scalar in \\uXXXX escape"),
                                }
                            }
                        }
                        Some(other) => {
                            return self.err(format!("invalid escape sequence '\\{}'", other as char));
                        }
                        None => return self.err("unexpected end of input after '\\' in string"),
                    }
                }
                0x00..=0x1F => {
                    return self.err(format!("unescaped control character 0x{:02X} in string", b));
                }
                _ => {
                    // Decode UTF-8 char directly from input slice
                    let rest = &self.bytes[self.pos..];
                    let s = match std::str::from_utf8(rest) {
                        Ok(s) => s,
                        Err(e) => {
                            let valid_up_to = e.valid_up_to();
                            if valid_up_to == 0 {
                                return self.err("invalid UTF-8 sequence in string");
                            }
                            std::str::from_utf8(&rest[..valid_up_to]).unwrap()
                        }
                    };
                    let ch = s.chars().next().unwrap();
                    let len = ch.len_utf8();
                    self.pos += len;
                    self.col += 1;
                    out.push(ch);
                }
            }
        }

        self.err("unterminated JSON string")
    }

    fn parse_number(&mut self) -> Result<f64, ParseError> {
        let start = self.pos;
        if self.peek() == Some(b'-') {
            self.bump();
        }
        match self.peek() {
            Some(b'0') => {
                self.bump();
            }
            Some(b'1'..=b'9') => {
                self.bump();
                while matches!(self.peek(), Some(b'0'..=b'9')) {
                    self.bump();
                }
            }
            _ => return self.err("invalid number: expected digit"),
        }

        if self.peek() == Some(b'.') {
            self.bump();
            if !matches!(self.peek(), Some(b'0'..=b'9')) {
                return self.err("invalid number: expected digit after decimal point");
            }
            while matches!(self.peek(), Some(b'0'..=b'9')) {
                self.bump();
            }
        }

        if matches!(self.peek(), Some(b'e' | b'E')) {
            self.bump();
            if matches!(self.peek(), Some(b'+' | b'-')) {
                self.bump();
            }
            if !matches!(self.peek(), Some(b'0'..=b'9')) {
                return self.err("invalid number: expected digit in exponent");
            }
            while matches!(self.peek(), Some(b'0'..=b'9')) {
                self.bump();
            }
        }

        let slice = std::str::from_utf8(&self.bytes[start..self.pos])
            .map_err(|_| ParseError {
                message: "invalid UTF-8 in number".to_string(),
                line: self.line,
                col: self.col,
            })?;
        let n: f64 = slice.parse().map_err(|_| ParseError {
            message: format!("failed to parse number '{}'", slice),
            line: self.line,
            col: self.col,
        })?;
        if !n.is_finite() {
            return self.err(format!("number '{}' is out of finite f64 range", slice));
        }
        Ok(n)
    }
}

fn parse_json(input: &str) -> Result<JsonValue, ParseError> {
    let mut parser = JsonParser::new(input);
    parser.parse_root()
}

#[derive(Debug, Clone, PartialEq, Eq)]
enum DeckFormat {
    Canonical,
    LegacyArray,
}

impl fmt::Display for DeckFormat {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            DeckFormat::Canonical => write!(f, "canonical (CCAR-F schemaVersion=1)"),
            DeckFormat::LegacyArray => write!(f, "legacy (ejemplo.html array)"),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct ValidationSummary {
    format: DeckFormat,
    total_cards: usize,
    box_counts: [usize; 3], // index 0 -> box 1, 1 -> box 2, 2 -> box 3
    domain_counts: BTreeMap<String, usize>,
}

const VALID_SOURCES: &[&str] = &["notebook", "missed", "custom", "seed", "import"];
const MAX_ANCHOR_RULE_CHARS: usize = 160;

fn is_non_empty_string(val: &JsonValue) -> Option<&str> {
    match val {
        JsonValue::String(s) if !s.trim().is_empty() => Some(s.as_str()),
        _ => None,
    }
}

fn as_exact_integer(val: &JsonValue) -> Option<i64> {
    match val {
        JsonValue::Number(n)
            if n.is_finite()
                && n.fract() == 0.0
                && *n >= (i64::MIN as f64)
                && *n <= (i64::MAX as f64) =>
        {
            Some(*n as i64)
        }
        _ => None,
    }
}

fn as_non_negative_finite(val: &JsonValue) -> Option<f64> {
    match val {
        JsonValue::Number(n) if n.is_finite() && *n >= 0.0 => Some(*n),
        _ => None,
    }
}

fn validate_deck_json(input: &str) -> Result<ValidationSummary, Vec<String>> {
    let root = match parse_json(input) {
        Ok(v) => v,
        Err(e) => return Err(vec![e.to_string()]),
    };

    let mut errors = Vec::new();
    let (format, cards): (DeckFormat, &[JsonValue]) = match &root {
        JsonValue::Array(arr) => (DeckFormat::LegacyArray, arr.as_slice()),
        JsonValue::Object(obj) => {
            match obj.get("schemaVersion") {
                Some(v) if as_exact_integer(v) == Some(1) => {}
                Some(_) => errors.push("top-level 'schemaVersion' must be integer 1".to_string()),
                None => errors.push("canonical deck object missing required 'schemaVersion' (must be 1)".to_string()),
            }

            if let Some(app) = obj.get("app") {
                if !matches!(app, JsonValue::String(_)) {
                    errors.push("top-level optional 'app' must be a string".to_string());
                }
            }
            if let Some(exported_at) = obj.get("exportedAt") {
                if !matches!(exported_at, JsonValue::String(_)) {
                    errors.push("top-level optional 'exportedAt' must be a string".to_string());
                }
            }
            if let Some(deck_version) = obj.get("deckVersion") {
                if !matches!(deck_version, JsonValue::String(_)) {
                    errors.push("top-level optional 'deckVersion' must be a string".to_string());
                }
            }
            if let Some(seed_version) = obj.get("seedVersion") {
                match as_exact_integer(seed_version) {
                    Some(n) if n >= 0 => {}
                    _ => errors.push("top-level optional 'seedVersion' must be an integer >= 0".to_string()),
                }
            }
            if let Some(nb) = obj.get("notebookIds") {
                match nb {
                    JsonValue::Array(items) => {
                        for (i, item) in items.iter().enumerate() {
                            if is_non_empty_string(item).is_none() {
                                errors.push(format!(
                                    "top-level 'notebookIds[{}]' must be a non-empty string",
                                    i
                                ));
                            }
                        }
                    }
                    _ => errors.push("top-level optional 'notebookIds' must be an array of strings".to_string()),
                }
            }

            match obj.get("cards") {
                Some(JsonValue::Array(arr)) => (DeckFormat::Canonical, arr.as_slice()),
                Some(_) => {
                    errors.push("top-level 'cards' must be an array".to_string());
                    return Err(errors);
                }
                None => {
                    errors.push("canonical deck object missing required 'cards' array".to_string());
                    return Err(errors);
                }
            }
        }
        _ => {
            return Err(vec![
                "deck root must be either a canonical object { schemaVersion: 1, cards: [...] } or a legacy array [...]".to_string(),
            ]);
        }
    };

    let mut seen_ids = HashSet::new();
    let mut box_counts = [0usize; 3];
    let mut domain_counts: BTreeMap<String, usize> = BTreeMap::new();

    for (idx, card_val) in cards.iter().enumerate() {
        let prefix = format!("cards[{}]", idx);
        let obj = match card_val {
            JsonValue::Object(map) => map,
            _ => {
                errors.push(format!("{}: card must be a JSON object", prefix));
                continue;
            }
        };

        // Required: id (non-empty string or finite number)
        match obj.get("id") {
            Some(JsonValue::String(s)) if !s.trim().is_empty() => {
                if !seen_ids.insert(s.clone()) {
                    errors.push(format!("{}: duplicate card id '{}'", prefix, s));
                }
            }
            Some(JsonValue::Number(n)) if n.is_finite() => {
                let key = if n.fract() == 0.0 {
                    format!("{}", *n as i64)
                } else {
                    format!("{}", n)
                };
                if !seen_ids.insert(key.clone()) {
                    errors.push(format!("{}: duplicate card id '{}'", prefix, key));
                }
            }
            Some(_) => errors.push(format!(
                "{}: 'id' must be a non-empty string or finite number",
                prefix
            )),
            None => errors.push(format!("{}: missing required field 'id'", prefix)),
        }

        // Required: topic, q, a (non-empty strings)
        for field in ["topic", "q", "a"] {
            match obj.get(field) {
                Some(v) if is_non_empty_string(v).is_some() => {}
                Some(_) => errors.push(format!("{}: '{}' must be a non-empty string", prefix, field)),
                None => errors.push(format!("{}: missing required field '{}'", prefix, field)),
            }
        }

        // Required: box (integer 1..=3)
        match obj.get("box") {
            Some(v) => match as_exact_integer(v) {
                Some(b @ 1..=3) => box_counts[(b - 1) as usize] += 1,
                _ => errors.push(format!("{}: 'box' must be an integer in 1..=3", prefix)),
            },
            None => errors.push(format!("{}: missing required field 'box'", prefix)),
        }

        // Required: due (finite number >= 0)
        match obj.get("due") {
            Some(v) if as_non_negative_finite(v).is_some() => {}
            Some(_) => errors.push(format!("{}: 'due' must be a finite number >= 0", prefix)),
            None => errors.push(format!("{}: missing required field 'due'", prefix)),
        }

        // Optional: qid (null or non-empty string)
        if let Some(qid) = obj.get("qid") {
            match qid {
                JsonValue::Null => {}
                v if is_non_empty_string(v).is_some() => {}
                _ => errors.push(format!("{}: optional 'qid' must be null or a non-empty string", prefix)),
            }
        }

        // Optional: domain ("D1"|"D2"|"D3"|"D4"|"D5"|"CUSTOM"); acepta "custom" en minúsculas.
        if let Some(domain) = obj.get("domain") {
            match domain {
                JsonValue::String(s) if matches!(s.as_str(), "D1" | "D2" | "D3" | "D4" | "D5") => {
                    *domain_counts.entry(s.clone()).or_insert(0) += 1;
                }
                JsonValue::String(s) if s.eq_ignore_ascii_case("custom") => {
                    *domain_counts.entry("CUSTOM".to_string()).or_insert(0) += 1;
                }
                _ => errors.push(format!(
                    "{}: optional 'domain' must be one of D1, D2, D3, D4, D5, CUSTOM",
                    prefix
                )),
            }
        } else {
            *domain_counts.entry("(unspecified)".to_string()).or_insert(0) += 1;
        }

        // Optional: anchorRule (string <= 160 chars)
        if let Some(anchor) = obj.get("anchorRule") {
            match anchor {
                JsonValue::String(s) => {
                    let count = s.chars().count();
                    if count > MAX_ANCHOR_RULE_CHARS {
                        errors.push(format!(
                            "{}: optional 'anchorRule' exceeds {} chars (got {})",
                            prefix, MAX_ANCHOR_RULE_CHARS, count
                        ));
                    }
                }
                _ => errors.push(format!("{}: optional 'anchorRule' must be a string", prefix)),
            }
        }

        // Optional: topicKey (string)
        if let Some(topic_key) = obj.get("topicKey") {
            if !matches!(topic_key, JsonValue::String(_)) {
                errors.push(format!("{}: optional 'topicKey' must be a string", prefix));
            }
        }

        // Optional: sources (array of up to 4 objects with non-empty title and https url)
        if let Some(sources) = obj.get("sources") {
            match sources {
                JsonValue::Array(items) => {
                    if items.len() > 4 {
                        errors.push(format!(
                            "{}: optional 'sources' must contain at most 4 entries (got {})",
                            prefix,
                            items.len()
                        ));
                    }
                    for (i, item) in items.iter().enumerate() {
                        let source_prefix = format!("{}.sources[{}]", prefix, i);
                        match item {
                            JsonValue::Object(map) => {
                                if map
                                    .get("title")
                                    .and_then(is_non_empty_string)
                                    .is_none()
                                {
                                    errors.push(format!(
                                        "{}: 'title' must be a non-empty string",
                                        source_prefix
                                    ));
                                }
                                match map.get("url").and_then(is_non_empty_string) {
                                    Some(url) if url.starts_with("https://") => {}
                                    _ => errors.push(format!(
                                        "{}: 'url' must be an https URL string",
                                        source_prefix
                                    )),
                                }
                            }
                            _ => errors.push(format!(
                                "{}: source must be an object {{title, url}}",
                                source_prefix
                            )),
                        }
                    }
                }
                _ => errors.push(format!(
                    "{}: optional 'sources' must be an array of {{title, url}}",
                    prefix
                )),
            }
        }

        // Optional: tags (array of up to 8 non-empty strings)
        if let Some(tags) = obj.get("tags") {
            match tags {
                JsonValue::Array(items) => {
                    if items.len() > 8 {
                        errors.push(format!(
                            "{}: optional 'tags' must contain at most 8 entries (got {})",
                            prefix,
                            items.len()
                        ));
                    }
                    for (i, item) in items.iter().enumerate() {
                        if is_non_empty_string(item).is_none() {
                            errors.push(format!(
                                "{}.tags[{}]: must be a non-empty string",
                                prefix, i
                            ));
                        }
                    }
                }
                _ => errors.push(format!(
                    "{}: optional 'tags' must be an array of non-empty strings",
                    prefix
                )),
            }
        }

        // Optional: source ("notebook"|"missed"|"custom"|"seed"|"import")
        if let Some(source) = obj.get("source") {
            match source {
                JsonValue::String(s) if VALID_SOURCES.contains(&s.as_str()) => {}
                _ => errors.push(format!(
                    "{}: optional 'source' must be one of notebook, missed, custom, seed, import",
                    prefix
                )),
            }
        }

        // Optional: reviews, lapses (integer >= 0)
        for field in ["reviews", "lapses"] {
            if let Some(v) = obj.get(field) {
                match as_exact_integer(v) {
                    Some(n) if n >= 0 => {}
                    _ => errors.push(format!(
                        "{}: optional '{}' must be an integer >= 0",
                        prefix, field
                    )),
                }
            }
        }

        // Optional: createdAt, updatedAt (finite number >= 0)
        for field in ["createdAt", "updatedAt"] {
            if let Some(v) = obj.get(field) {
                if as_non_negative_finite(v).is_none() {
                    errors.push(format!(
                        "{}: optional '{}' must be a finite number >= 0",
                        prefix, field
                    ));
                }
            }
        }
    }

    if errors.is_empty() {
        Ok(ValidationSummary {
            format,
            total_cards: cards.len(),
            box_counts,
            domain_counts,
        })
    } else {
        Err(errors)
    }
}

fn main() {
    let args: Vec<String> = env::args().collect();
    if args.len() != 2 {
        eprintln!("Usage: validate-leitner-deck <path/to/deck.json>");
        process::exit(2);
    }

    let path = &args[1];
    let content = match fs::read_to_string(path) {
        Ok(c) => c,
        Err(e) => {
            eprintln!("ERROR: failed to read '{}': {}", path, e);
            process::exit(1);
        }
    };

    match validate_deck_json(&content) {
        Ok(summary) => {
            println!("VALID Leitner deck: {}", path);
            println!("  Format : {}", summary.format);
            println!("  Cards  : {}", summary.total_cards);
            println!(
                "  Boxes  : Box 1 = {}, Box 2 = {}, Box 3 = {}",
                summary.box_counts[0], summary.box_counts[1], summary.box_counts[2]
            );
            let domains: Vec<String> = summary
                .domain_counts
                .iter()
                .map(|(k, v)| format!("{}={}", k, v))
                .collect();
            println!(
                "  Domains: {}",
                if domains.is_empty() {
                    "none".to_string()
                } else {
                    domains.join(", ")
                }
            );
        }
        Err(errors) => {
            eprintln!("INVALID Leitner deck: {} ({} error(s))", path, errors.len());
            for err in errors {
                eprintln!("  - {}", err);
            }
            process::exit(1);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn valid_canonical_envelope() {
        let json = r#"{
            "schemaVersion": 1,
            "app": "CCAR-F Studio",
            "exportedAt": "2026-12-26T20:00:00.000Z",
            "notebookIds": ["Q01", "Q02"],
            "cards": [
                {
                    "id": "seed-d1-parallel",
                    "topic": "D1 · Contratos tool_use / tool_result",
                    "q": "¿Cómo se responden múltiples tool_use paralelos?",
                    "a": "En 1 solo mensaje user con N tool_result al inicio y matching tool_use_id.",
                    "box": 1,
                    "due": 0,
                    "qid": "Q01",
                    "domain": "D1",
                    "anchorRule": "1 turno assistant con N tool_use -> 1 mensaje user con N tool_result primero.",
                    "source": "seed",
                    "reviews": 0,
                    "lapses": 0,
                    "createdAt": 1700000000000,
                    "updatedAt": 1700000000000
                },
                {
                    "id": "custom-1",
                    "topic": "Regla personal",
                    "q": "Pregunta custom",
                    "a": "Respuesta custom",
                    "box": 2,
                    "due": 1700172800000,
                    "qid": null,
                    "domain": "CUSTOM",
                    "source": "custom"
                }
            ]
        }"#;

        let summary = validate_deck_json(json).expect("expected valid canonical deck");
        assert_eq!(summary.format, DeckFormat::Canonical);
        assert_eq!(summary.total_cards, 2);
        assert_eq!(summary.box_counts, [1, 1, 0]);
        assert_eq!(summary.domain_counts.get("D1"), Some(&1));
        assert_eq!(summary.domain_counts.get("CUSTOM"), Some(&1));
    }

    #[test]
    fn valid_legacy_ejemplo_array() {
        let json = r#"[
            {
                "id": 1,
                "topic": "D1 · Contratos",
                "q": "¿Qué exige stop_reason == tool_use?",
                "a": "Un turno user inmediato con tool_result emparejado por tool_use_id.",
                "box": 1,
                "due": 0
            },
            {
                "id": "legacy-2",
                "topic": "D3 · Hooks",
                "q": "¿Qué hace PreToolUse con exit code 2?",
                "a": "Bloquea la herramienta y envía stderr a Claude.",
                "box": 3,
                "due": 1700604800000
            }
        ]"#;

        let summary = validate_deck_json(json).expect("expected valid legacy array deck");
        assert_eq!(summary.format, DeckFormat::LegacyArray);
        assert_eq!(summary.total_cards, 2);
        assert_eq!(summary.box_counts, [1, 0, 1]);
        assert_eq!(summary.domain_counts.get("(unspecified)"), Some(&2));
    }

    #[test]
    fn rejects_invalid_box_4() {
        let json = r#"{
            "schemaVersion": 1,
            "cards": [
                {
                    "id": "c1",
                    "topic": "D1",
                    "q": "Pregunta",
                    "a": "Respuesta",
                    "box": 4,
                    "due": 0
                }
            ]
        }"#;

        let errs = validate_deck_json(json).expect_err("expected invalid box=4");
        assert!(errs.iter().any(|e| e.contains("'box' must be an integer in 1..=3")));
    }

    #[test]
    fn rejects_duplicate_id() {
        let json = r#"[
            { "id": "dup-1", "topic": "T1", "q": "Q1", "a": "A1", "box": 1, "due": 0 },
            { "id": "dup-1", "topic": "T2", "q": "Q2", "a": "A2", "box": 2, "due": 100 }
        ]"#;

        let errs = validate_deck_json(json).expect_err("expected duplicate id error");
        assert!(errs.iter().any(|e| e.contains("duplicate card id 'dup-1'")));
    }

    #[test]
    fn rejects_empty_q() {
        let json = r#"[
            { "id": "c1", "topic": "T1", "q": "   ", "a": "A1", "box": 1, "due": 0 }
        ]"#;

        let errs = validate_deck_json(json).expect_err("expected empty q error");
        assert!(errs.iter().any(|e| e.contains("'q' must be a non-empty string")));
    }

    #[test]
    fn rejects_anchor_rule_over_160_chars() {
        let long_rule = "a".repeat(161);
        let json = format!(
            r#"{{
                "schemaVersion": 1,
                "cards": [
                    {{
                        "id": "c1",
                        "topic": "D1",
                        "q": "Pregunta",
                        "a": "Respuesta",
                        "box": 1,
                        "due": 0,
                        "anchorRule": "{}"
                    }}
                ]
            }}"#,
            long_rule
        );

        let errs = validate_deck_json(&json).expect_err("expected anchorRule length error");
        assert!(errs.iter().any(|e| e.contains("'anchorRule' exceeds 160 chars")));
    }

    #[test]
    fn rejects_malformed_json() {
        let json = r#"{ "schemaVersion": 1, "cards": [ { "id": "c1", } ] }"#;
        let errs = validate_deck_json(json).expect_err("expected JSON parse error");
        assert!(errs[0].contains("JSON parse error"));
    }

    #[test]
    fn parses_utf16_surrogate_pairs_and_escapes() {
        let json = r#"[
            {
                "id": "emoji-1",
                "topic": "D1 \uD83D\uDE80",
                "q": "L\u00ednea 1\nL\u00ednea 2\t\"ok\" \/ \\",
                "a": "Respuesta v\u00e1lida",
                "box": 1,
                "due": 0
            }
        ]"#;

        let parsed = parse_json(json).expect("expected valid JSON with surrogate pair");
        if let JsonValue::Array(arr) = parsed {
            if let JsonValue::Object(obj) = &arr[0] {
                assert_eq!(obj.get("topic"), Some(&JsonValue::String("D1 🚀".to_string())));
                assert_eq!(
                    obj.get("q"),
                    Some(&JsonValue::String("Línea 1\nLínea 2\t\"ok\" / \\".to_string()))
                );
            } else {
                panic!("expected object");
            }
        } else {
            panic!("expected array");
        }
        assert!(validate_deck_json(json).is_ok());
    }

    #[test]
    fn accepts_exports_with_sources_import_and_lowercase_custom() {
        let json = r#"{
            "schemaVersion": 1,
            "app": "CCAR-F Studio",
            "deckVersion": "2.0.0",
            "seedVersion": 2,
            "cards": [
                {
                    "id": "seed-d1-parallel",
                    "topic": "D1 · tool_result en un solo mensaje user",
                    "q": "Pregunta",
                    "a": "Respuesta",
                    "box": 2,
                    "due": 1700172800000,
                    "qid": "Q01",
                    "domain": "D1",
                    "topicKey": "d1-tool-result-unico",
                    "anchorRule": "N tool_use -> 1 mensaje user con N tool_result.",
                    "sources": [
                        { "title": "Handle tool calls", "url": "https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls" }
                    ],
                    "tags": ["tool_use", "tool_result"],
                    "source": "seed",
                    "reviews": 3,
                    "lapses": 1
                },
                {
                    "id": "import-1",
                    "topic": "Propia importada",
                    "q": "Q custom",
                    "a": "A custom",
                    "box": 1,
                    "due": 0,
                    "domain": "custom",
                    "source": "import"
                }
            ]
        }"#;

        let summary = validate_deck_json(json).expect("expected valid export with new fields");
        assert_eq!(summary.total_cards, 2);
        assert_eq!(summary.domain_counts.get("CUSTOM"), Some(&1));
        assert_eq!(summary.domain_counts.get("D1"), Some(&1));
        assert_eq!(summary.box_counts, [1, 1, 0]);
    }

    #[test]
    fn rejects_malformed_new_fields() {
        let json = r#"{
            "schemaVersion": 1,
            "deckVersion": 99,
            "seedVersion": "dos",
            "cards": [
                {
                    "id": "c1",
                    "topic": "D1 · tema",
                    "q": "Pregunta",
                    "a": "Respuesta",
                    "box": 1,
                    "due": 0,
                    "topicKey": 123,
                    "sources": "no-es-array",
                    "tags": 42
                },
                {
                    "id": "c2",
                    "topic": "D1 · tema 2",
                    "q": "Pregunta 2",
                    "a": "Respuesta 2",
                    "box": 1,
                    "due": 0,
                    "sources": [{ "title": "", "url": "http://insecure.example" }],
                    "tags": [""]
                }
            ]
        }"#;

        let errs = validate_deck_json(json).expect_err("expected invalid new fields");
        let joined = errs.join("\n");
        assert!(joined.contains("'deckVersion' must be a string"), "{}", joined);
        assert!(joined.contains("'seedVersion' must be an integer >= 0"), "{}", joined);
        assert!(joined.contains("'topicKey' must be a string"), "{}", joined);
        assert!(joined.contains("'sources' must be an array"), "{}", joined);
        assert!(joined.contains("'tags' must be an array"), "{}", joined);
        assert!(joined.contains("'title' must be a non-empty string"), "{}", joined);
        assert!(joined.contains("'url' must be an https URL string"), "{}", joined);
        assert!(joined.contains("tags[0]: must be a non-empty string"), "{}", joined);
    }
}
