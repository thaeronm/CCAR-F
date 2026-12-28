#!/usr/bin/env node
/**
 * CCAR-F Studio · Build del mazo oficial del Entrenador Leitner.
 *
 * Uso:
 *   node tools/build-leitner-deck.mjs            # valida y regenera data/leitner-deck.js
 *   node tools/build-leitner-deck.mjs --check    # valida y comprueba que el generado está al día
 *
 * Fuentes: data/leitner/cards-d1.json … cards-d5.json
 * Salida : data/leitner-deck.js  (window.CCARF_LEITNER_DECK)
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONFIG_PATH = path.join(ROOT, "data", "leitner", "deck.config.json");
const OUTPUT_PATH = path.join(ROOT, "data", "leitner-deck.js");
const QUESTION_FILE = path.join(ROOT, "data", "questions.js");
const DOMAIN_ORDER = ["D1", "D2", "D3", "D4", "D5"];
const CHECK_ONLY = process.argv.includes("--check");
const MAX_ANCHOR = 160;
const MAX_TOPIC = 70;
const MAX_Q = 320;
const MAX_A = 700;

const errors = [];
const warnings = [];

function error(message) {
  errors.push(message);
}

function warn(message) {
  warnings.push(message);
}

function readJson(filePath, label) {
  if (!fs.existsSync(filePath)) {
    error(`${label}: no existe ${path.relative(ROOT, filePath)}`);
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (err) {
    error(`${label}: JSON inválido (${err.message})`);
    return null;
  }
}

function loadQuestions() {
  try {
    const code = fs.readFileSync(QUESTION_FILE, "utf8");
    const sandbox = { window: {} };
    vm.createContext(sandbox);
    vm.runInNewContext(code, sandbox, { filename: "data/questions.js" });
    const questions = sandbox.window.CCARF_QUESTIONS;
    if (!Array.isArray(questions)) {
      error("data/questions.js: window.CCARF_QUESTIONS no es un array");
      return [];
    }
    return questions;
  } catch (err) {
    error(`data/questions.js: no se pudo cargar (${err.message})`);
    return [];
  }
}

const config = readJson(CONFIG_PATH, "config");
if (!config) {
  printAndExit();
}

const questions = loadQuestions();
const questionById = new Map();
for (const q of questions) {
  if (q && typeof q.id === "string") questionById.set(q.id, q);
}

const allowedHosts = new Set(
  (Array.isArray(config.officialHosts) ? config.officialHosts : []).map((h) => String(h).toLowerCase())
);

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function validateUrl(raw, prefix) {
  if (!isNonEmptyString(raw)) {
    error(`${prefix}: URL vacía`);
    return false;
  }
  let url;
  try {
    url = new URL(raw);
  } catch (_) {
    error(`${prefix}: URL inválida '${raw}'`);
    return false;
  }
  if (url.protocol !== "https:") {
    error(`${prefix}: la URL debe ser https ('${raw}')`);
    return false;
  }
  const host = url.hostname.toLowerCase();
  if (!allowedHosts.has(host)) {
    error(`${prefix}: host no oficial '${host}' (permitidos: ${[...allowedHosts].join(", ")})`);
    return false;
  }
  if (host === "docs.anthropic.com" || host === "docs.claude.com") {
    error(`${prefix}: usa la URL canónica actual, no '${host}'`);
    return false;
  }
  return true;
}

function validateCard(raw, fileDomain, index, seen) {
  const prefix = `${fileDomain}[${index}]`;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    error(`${prefix}: la tarjeta debe ser un objeto`);
    return null;
  }
  const card = {
    id: typeof raw.id === "string" ? raw.id.trim() : "",
    domain: typeof raw.domain === "string" ? raw.domain.trim().toUpperCase() : "",
    topicKey: typeof raw.topicKey === "string" ? raw.topicKey.trim() : "",
    topic: typeof raw.topic === "string" ? raw.topic.trim() : "",
    q: typeof raw.q === "string" ? raw.q.trim() : "",
    a: typeof raw.a === "string" ? raw.a.trim() : "",
    anchorRule: typeof raw.anchorRule === "string" ? raw.anchorRule.trim() : "",
    qid: raw.qid === null || raw.qid === undefined ? null : String(raw.qid).trim(),
    sources: [],
    tags: []
  };

  if (!/^seed-d[1-5]-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(card.id)) {
    error(`${prefix}: id '${card.id}' no cumple ^seed-d[1-5]-[a-z0-9]+(-[a-z0-9]+)*$`);
  }
  if (!card.id.startsWith("seed-" + fileDomain.toLowerCase() + "-")) {
    error(`${prefix}: id '${card.id}' debe empezar por 'seed-${fileDomain.toLowerCase()}-'`);
  }
  if (seen.ids.has(card.id)) error(`${prefix}: id duplicado '${card.id}'`);
  seen.ids.add(card.id);

  if (!DOMAIN_ORDER.includes(card.domain)) {
    error(`${prefix}: domain inválido '${card.domain}'`);
  } else if (card.domain !== fileDomain) {
    error(`${prefix}: domain '${card.domain}' no coincide con el archivo ${fileDomain}`);
  }

  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(card.topicKey)) {
    error(`${prefix}: topicKey '${card.topicKey}' no es un slug válido`);
  } else if (!card.topicKey.startsWith(fileDomain.toLowerCase() + "-")) {
    error(`${prefix}: topicKey '${card.topicKey}' debe empezar por '${fileDomain.toLowerCase()}-'`);
  }
  if (config.topicKeys) {
    const configKey = card.qid ? config.topicKeys[card.qid] : config.topicKeys[card.topicKey];
    if (configKey && configKey !== card.topicKey) {
      error(`${prefix}: topicKey '${card.topicKey}' no coincide con deck.config.json ('${configKey}')`);
    }
  }
  if (seen.topicKeys.has(card.topicKey)) error(`${prefix}: topicKey duplicado '${card.topicKey}'`);
  seen.topicKeys.add(card.topicKey);

  if (!card.topic) error(`${prefix}: topic vacío`);
  if (card.topic.length > MAX_TOPIC) error(`${prefix}: topic excede ${MAX_TOPIC} chars (${card.topic.length})`);
  if (card.topic && !card.topic.startsWith(fileDomain + " · ")) {
    error(`${prefix}: topic debe empezar por '${fileDomain} · '`);
  }
  if (seen.topics.has(card.topic)) error(`${prefix}: topic duplicado '${card.topic}'`);
  seen.topics.add(card.topic);

  if (!card.q) error(`${prefix}: q vacío`);
  if (card.q.length > MAX_Q) error(`${prefix}: q excede ${MAX_Q} chars (${card.q.length})`);
  if (card.q && card.q.length < 40) warn(`${prefix}: q muy corta (${card.q.length} chars)`);
  if (seen.questions.has(card.q)) error(`${prefix}: q duplicada (${card.q.slice(0, 60)}…)`);
  seen.questions.add(card.q);

  if (!card.a) error(`${prefix}: a vacío`);
  if (card.a.length > MAX_A) error(`${prefix}: a excede ${MAX_A} chars (${card.a.length})`);
  if (card.a && card.a.length < 80) warn(`${prefix}: a muy corta (${card.a.length} chars)`);
  if (card.a && card.a.length > 600) warn(`${prefix}: a larga (${card.a.length} chars, ideal ≤520)`);

  if (!card.anchorRule) error(`${prefix}: anchorRule vacío`);
  if (card.anchorRule.length > MAX_ANCHOR) {
    error(`${prefix}: anchorRule excede ${MAX_ANCHOR} chars (${card.anchorRule.length})`);
  }
  if (seen.anchors.has(card.anchorRule)) error(`${prefix}: anchorRule duplicada '${card.anchorRule}'`);
  seen.anchors.add(card.anchorRule);

  if (card.qid !== null) {
    if (!questionById.has(card.qid)) {
      error(`${prefix}: qid '${card.qid}' no existe en data/questions.js`);
    } else if (questionById.get(card.qid).domain !== card.domain) {
      error(`${prefix}: qid '${card.qid}' pertenece a ${questionById.get(card.qid).domain}, no a ${card.domain}`);
    }
    if (seen.qids.has(card.qid)) error(`${prefix}: qid duplicado '${card.qid}'`);
    seen.qids.add(card.qid);
  }

  if (!Array.isArray(raw.sources) || raw.sources.length < 1 || raw.sources.length > 2) {
    error(`${prefix}: sources debe tener 1–2 fuentes oficiales`);
  } else {
    const urls = new Set();
    raw.sources.forEach((src, i) => {
      if (!src || typeof src !== "object") {
        error(`${prefix}: sources[${i}] debe ser un objeto {title,url}`);
        return;
      }
      const title = typeof src.title === "string" ? src.title.trim() : "";
      const url = typeof src.url === "string" ? src.url.trim() : "";
      if (!title) error(`${prefix}: sources[${i}].title vacío`);
      if (title.length > 90) error(`${prefix}: sources[${i}].title excede 90 chars`);
      if (validateUrl(url, `${prefix}.sources[${i}]`)) {
        if (urls.has(url)) error(`${prefix}: URL duplicada en sources '${url}'`);
        urls.add(url);
      }
      card.sources.push({ title, url });
    });
  }

  if (!Array.isArray(raw.tags) || raw.tags.length < 2 || raw.tags.length > 5) {
    error(`${prefix}: tags debe tener 2–5 etiquetas`);
  } else {
    const tagSet = new Set();
    raw.tags.forEach((tag, i) => {
      if (!isNonEmptyString(tag)) {
        error(`${prefix}: tags[${i}] vacío`);
        return;
      }
      const clean = tag.trim().toLowerCase();
      if (tagSet.has(clean)) error(`${prefix}: tag duplicado '${clean}'`);
      tagSet.add(clean);
      card.tags.push(clean);
    });
  }

  return card;
}

if (config) {
  const expectedCounts = config.expectedCounts || {};
  const expectedTotal = DOMAIN_ORDER.reduce((sum, d) => sum + (expectedCounts[d] || 0), 0);
  if (expectedTotal !== 70) {
    warn(`config: expectedCounts suma ${expectedTotal} (se esperaban 70)`);
  }
  if (!questions.length) error("No hay preguntas cargadas; no se puede verificar la cobertura Q01–Q60");

  const seen = {
    ids: new Set(),
    topicKeys: new Set(),
    topics: new Set(),
    questions: new Set(),
    anchors: new Set(),
    qids: new Set()
  };
  const cardsByDomain = new Map(DOMAIN_ORDER.map((d) => [d, []]));

  for (const domain of DOMAIN_ORDER) {
    const filePath = path.join(ROOT, "data", "leitner", `cards-${domain.toLowerCase()}.json`);
    const rawList = readJson(filePath, `cards-${domain.toLowerCase()}`);
    if (rawList === null) continue;
    if (!Array.isArray(rawList)) {
      error(`cards-${domain.toLowerCase()}: el archivo debe contener un array JSON`);
      continue;
    }
    rawList.forEach((raw, index) => {
      const card = validateCard(raw, domain, index, seen);
      if (card) cardsByDomain.get(domain).push(card);
    });
  }

  // Cobertura exacta: 1 tarjeta por pregunta + 1 tarjeta por hueco configurado.
  const expectedQidsByDomain = new Map(DOMAIN_ORDER.map((d) => [d, []]));
  for (const q of questions) {
    if (expectedQidsByDomain.has(q.domain)) expectedQidsByDomain.get(q.domain).push(q.id);
  }

  for (const domain of DOMAIN_ORDER) {
    const cards = cardsByDomain.get(domain) || [];
    const expectedCount = expectedCounts[domain];
    if (typeof expectedCount === "number" && cards.length !== expectedCount) {
      error(`${domain}: se esperaban ${expectedCount} tarjetas y hay ${cards.length}`);
    }

    const expectedQids = expectedQidsByDomain.get(domain) || [];
    for (const qid of expectedQids) {
      const matches = cards.filter((c) => c.qid === qid);
      if (matches.length !== 1) {
        error(`${domain}: ${qid} debe tener exactamente 1 tarjeta (tiene ${matches.length})`);
      }
    }
    const unexpectedQids = cards
      .filter((c) => c.qid && !expectedQids.includes(c.qid))
      .map((c) => c.qid);
    for (const qid of unexpectedQids) {
      error(`${domain}: qid inesperado '${qid}'`);
    }

    const expectedGaps = Array.isArray(config.gapTopics && config.gapTopics[domain])
      ? config.gapTopics[domain]
      : [];
    for (const gapKey of expectedGaps) {
      const matches = cards.filter((c) => c.qid === null && c.topicKey === gapKey);
      if (matches.length !== 1) {
        error(`${domain}: hueco '${gapKey}' debe tener exactamente 1 tarjeta con qid null (tiene ${matches.length})`);
      }
    }
    const nullQidCards = cards.filter((c) => c.qid === null);
    for (const card of nullQidCards) {
      if (!expectedGaps.includes(card.topicKey)) {
        error(`${domain}: tarjeta sin qid con topicKey no configurado '${card.topicKey}'`);
      }
    }
  }

  // IDs semilla históricos que deben conservarse para no romper el progreso.
  const allCards = DOMAIN_ORDER.flatMap((d) => cardsByDomain.get(d) || []);
  for (const [qid, expectedId] of Object.entries(config.seedIds || {})) {
    const card = allCards.find((c) => c.qid === qid);
    if (!card) {
      error(`${qid}: falta la tarjeta semilla '${expectedId}'`);
    } else if (card.id !== expectedId) {
      error(`${qid}: debe conservar el id semilla '${expectedId}' (encontrado '${card.id}')`);
    }
  }

  if (errors.length === 0) {
    // Orden canónico: D1..D5 → Q cards por número → huecos en el orden de config.
    const orderedCards = [];
    for (const domain of DOMAIN_ORDER) {
      const cards = (cardsByDomain.get(domain) || []).slice();
      const expectedGaps = (config.gapTopics && config.gapTopics[domain]) || [];
      cards.sort((a, b) => {
        if (a.qid && b.qid) return a.qid.localeCompare(b.qid);
        if (a.qid && !b.qid) return -1;
        if (!a.qid && b.qid) return 1;
        return expectedGaps.indexOf(a.topicKey) - expectedGaps.indexOf(b.topicKey);
      });
      orderedCards.push(...cards);
    }

    const counts = {};
    for (const domain of DOMAIN_ORDER) counts[domain] = orderedCards.filter((c) => c.domain === domain).length;

    const payload = {
      schemaVersion: 1,
      deckVersion: config.deckVersion,
      app: "CCAR-F Studio",
      title: "Temario oficial CCAR-F",
      subtitle: "Entrenador Leitner · 5 dominios · fuentes oficiales Anthropic",
      total: orderedCards.length,
      counts,
      cards: orderedCards
    };

    const banner =
      "/* ARCHIVO GENERADO — NO EDITAR A MANO.\n" +
      " * Fuente: data/leitner/cards-d1.json … cards-d5.json + deck.config.json\n" +
      " * Regenerar: node tools/build-leitner-deck.mjs\n" +
      " */\n";
    const output = banner + "window.CCARF_LEITNER_DECK = " + JSON.stringify(payload, null, 2) + ";\n";

    if (CHECK_ONLY) {
      const current = fs.existsSync(OUTPUT_PATH) ? fs.readFileSync(OUTPUT_PATH, "utf8") : "";
      if (current !== output) {
        error("data/leitner-deck.js está desactualizado: ejecuta `node tools/build-leitner-deck.mjs`");
      }
    } else {
      fs.writeFileSync(OUTPUT_PATH, output, "utf8");
    }

    printAndExit({
      counts,
      total: orderedCards.length,
      topics: orderedCards.map((c) => `${c.domain}:${c.topicKey}`)
    });
  }

  printAndExit();
}

function printAndExit(summary) {
  if (warnings.length) {
    console.warn(`\nAvisos (${warnings.length}):`);
    for (const w of warnings) console.warn("  ! " + w);
  }
  if (errors.length) {
    console.error(`\nINVÁLIDO: ${errors.length} error(es)`);
    for (const e of errors) console.error("  - " + e);
    process.exit(1);
  }
  if (summary) {
    console.log("OK · Mazo Leitner válido y generado");
    console.log(`  Versión : ${config.deckVersion}`);
    console.log(`  Tarjetas: ${summary.total} → ${DOMAIN_ORDER.map((d) => `${d}=${summary.counts[d]}`).join(", ")}`);
    console.log(`  Salida  : ${path.relative(ROOT, OUTPUT_PATH)}${CHECK_ONLY ? " (verificado sin cambios)" : ""}`);
  } else {
    console.log("Validación abortada: corrige los errores indicados.");
  }
  process.exit(0);
}
