#!/usr/bin/env node
/**
 * CCAR-F Studio · Pruebas del mazo oficial del Entrenador Leitner.
 *
 * Uso:
 *   node tools/test-leitner-deck.mjs          # valida build + runtime + migración
 *   node tools/test-leitner-deck.mjs --rust   # además ejecuta el validador Rust sobre un export real
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

let passed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log("  OK  " + name);
  } catch (err) {
    failures.push({ name, err });
    console.error("  FAIL " + name);
    console.error("       " + (err && err.stack ? err.stack.split("\n").slice(0, 4).join("\n       ") : err));
  }
}

function loadDeck() {
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(read("data/leitner-deck.js"), sandbox, { filename: "data/leitner-deck.js" });
  return sandbox.window.CCARF_LEITNER_DECK;
}

function createRuntime(options = {}) {
  const withDeck = options.withDeck !== false;
  const sandbox = { window: {}, console };
  vm.createContext(sandbox);
  vm.runInContext(read("data/domains-and-labs.js"), sandbox, { filename: "data/domains-and-labs.js" });
  vm.runInContext(read("data/questions.js"), sandbox, { filename: "data/questions.js" });
  if (withDeck) {
    vm.runInContext(read("data/leitner-deck.js"), sandbox, { filename: "data/leitner-deck.js" });
  }
  vm.runInContext(read("js/leitner.js"), sandbox, { filename: "js/leitner.js" });

  const win = sandbox.window;
  const progress = options.progress || {
    notebook: [],
    leitnerCards: [],
    leitnerInitialized: false,
    leitnerSeedVersion: 0
  };
  let saveCount = 0;
  const adapter = {
    getProgress: () => progress,
    saveProgress: () => { saveCount++; },
    getAllQuestions: () => win.CCARF_QUESTIONS,
    getMissedQuestions: () => options.missed || []
  };
  return {
    win,
    state: progress,
    adapter,
    leitner: win.CCARFLeitner,
    deck: win.CCARF_LEITNER_DECK,
    saves: () => saveCount
  };
}

const OFFICIAL_HOSTS = new Set([
  "platform.claude.com",
  "code.claude.com",
  "www.anthropic.com",
  "anthropic.com",
  "modelcontextprotocol.io"
]);

// ---------------------------------------------------------------------------
// 1. Generado y sintaxis
// ---------------------------------------------------------------------------
console.log("\n[1] Build y sintaxis");

test("builder --check: data/leitner-deck.js está generado y al día", () => {
  const res = spawnSync(process.execPath, [path.join(ROOT, "tools", "build-leitner-deck.mjs"), "--check"], {
    encoding: "utf8"
  });
  assert.equal(res.status, 0, (res.stderr || "") + (res.stdout || ""));
});

test("node --check en JS de datos, runtime y app", () => {
  const files = [
    "data/domains-and-labs.js",
    "data/questions.js",
    "data/leitner-deck.js",
    "js/contract-viewer.js",
    "js/leitner.js",
    "js/labs.js",
    "js/memory-coach.js",
    "js/app.js"
  ];
  for (const rel of files) {
    const res = spawnSync(process.execPath, ["--check", path.join(ROOT, rel)], { encoding: "utf8" });
    assert.equal(res.status, 0, `${rel}: ${res.stderr || ""}`);
  }
});

test("index.html carga data/leitner-deck.js antes de js/leitner.js", () => {
  const html = read("index.html");
  const deckPos = html.indexOf('src="data/leitner-deck.js"');
  const leitnerPos = html.indexOf('src="js/leitner.js"');
  assert.ok(deckPos > -1, "falta script data/leitner-deck.js");
  assert.ok(leitnerPos > -1, "falta script js/leitner.js");
  assert.ok(deckPos < leitnerPos, "data/leitner-deck.js debe cargarse antes de js/leitner.js");
});

// ---------------------------------------------------------------------------
// 2. Estructura del mazo generado
// ---------------------------------------------------------------------------
console.log("\n[2] Estructura del mazo oficial");

const deck = loadDeck();
const questions = JSON.parse(JSON.stringify(loadQuestions()));

function loadQuestions() {
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(read("data/questions.js"), sandbox, { filename: "data/questions.js" });
  return sandbox.window.CCARF_QUESTIONS;
}

test("mazo: 76 tarjetas, conteos 21/13/14/16/12 y versión 2.1.0", () => {
  assert.equal(deck.total, 76);
  assert.equal(deck.cards.length, 76);
  assert.deepEqual({ ...deck.counts }, { D1: 21, D2: 13, D3: 14, D4: 16, D5: 12 });
  assert.equal(deck.deckVersion, "2.1.0");
  assert.equal(deck.title, "Temario oficial CCAR-F");
});

test("mazo: una tarjeta por Q01–Q66 y 10 huecos del blueprint", () => {
  const qids = deck.cards.map((c) => c.qid).filter(Boolean);
  assert.equal(qids.length, 66);
  assert.equal(new Set(qids).size, 66);
  for (let i = 1; i <= 66; i++) {
    const qid = "Q" + String(i).padStart(2, "0");
    assert.ok(qids.includes(qid), `falta ${qid}`);
    const card = deck.cards.find((c) => c.qid === qid);
    const question = questions.find((q) => q.id === qid);
    assert.equal(card.domain, question.domain, `${qid} domain`);
  }
  const gaps = deck.cards.filter((c) => c.qid === null);
  assert.equal(gaps.length, 10);
  assert.deepEqual(
    Array.from(gaps, (c) => c.topicKey).sort(),
    [
      "d1-contexto-subagentes", "d1-tipos-tools",
      "d2-anotaciones-mcp", "d2-primitivas-mcp",
      "d3-hook-lifecycle", "d3-settings-precedence",
      "d4-estructura-prompt", "d4-structured-outputs-schema",
      "d5-compaction-summary", "d5-context-editing"
    ]
  );
});

test("mazo: ids semilla históricos conservados y sin duplicados", () => {
  const byQid = new Map(deck.cards.filter((c) => c.qid).map((c) => [c.qid, c]));
  assert.equal(byQid.get("Q01").id, "seed-d1-parallel");
  assert.equal(byQid.get("Q02").id, "seed-d1-pause-turn");
  assert.equal(byQid.get("Q18").id, "seed-d3-pretooluse-exit2");
  assert.equal(new Set(deck.cards.map((c) => c.id)).size, 76);
  assert.equal(new Set(deck.cards.map((c) => c.topicKey)).size, 76);
  assert.equal(new Set(deck.cards.map((c) => c.topic)).size, 76);
  assert.equal(new Set(deck.cards.map((c) => c.anchorRule)).size, 76);
});

test("mazo: anchorRule ≤160, q/a dentro de límites y topicKey coherente", () => {
  for (const c of deck.cards) {
    assert.ok(c.anchorRule.length > 0 && c.anchorRule.length <= 160, `${c.id} anchorRule ${c.anchorRule.length}`);
    assert.ok(c.q.length >= 40 && c.q.length <= 320, `${c.id} q ${c.q.length}`);
    assert.ok(c.a.length >= 80 && c.a.length <= 700, `${c.id} a ${c.a.length}`);
    assert.ok(c.topic.startsWith(c.domain + " · "), `${c.id} topic`);
    assert.ok(c.topicKey.startsWith(c.domain.toLowerCase() + "-"), `${c.id} topicKey`);
    assert.ok(Array.isArray(c.tags) && c.tags.length >= 2 && c.tags.length <= 5, `${c.id} tags`);
  }
});

test("mazo: 1–2 fuentes oficiales https por tarjeta, sin hosts no oficiales", () => {
  for (const c of deck.cards) {
    assert.ok(Array.isArray(c.sources) && c.sources.length >= 1 && c.sources.length <= 2, `${c.id} sources`);
    for (const s of c.sources) {
      assert.ok(s.title && s.title.length <= 90, `${c.id} source title`);
      const url = new URL(s.url);
      assert.equal(url.protocol, "https:", `${c.id} https`);
      assert.ok(OFFICIAL_HOSTS.has(url.hostname), `${c.id} host ${url.hostname}`);
    }
  }
});

// ---------------------------------------------------------------------------
// 3. Runtime: siembra, migración, sync, export/import, foco y render
// ---------------------------------------------------------------------------
console.log("\n[3] Runtime Leitner");

test("carga inicial: siembra las 76 tarjetas, con fuentes y versión 2", () => {
  const rt = createRuntime();
  const stats = rt.leitner.init(rt.adapter);
  assert.equal(stats.total, 76);
  assert.equal(stats.due, 76);
  assert.equal(stats.box1, 76);
  assert.equal(stats.deckTotal, 76);
  assert.equal(stats.deckVersion, "2.1.0");
  assert.equal(stats.deckAvailable, true);
  assert.deepEqual({ ...stats.byDomain }, { D1: 21, D2: 13, D3: 14, D4: 16, D5: 12, custom: 0 });
  assert.equal(rt.state.leitnerSeedVersion, 2);
  assert.equal(rt.state.leitnerInitialized, true);
  assert.equal(rt.state.leitnerCards.length, 76);

  const q01 = rt.state.leitnerCards.find((c) => c.qid === "Q01");
  assert.equal(q01.id, "seed-d1-parallel");
  assert.equal(q01.source, "seed");
  assert.ok(q01.sources.length >= 1, "Q01 debe tener fuente");
  assert.ok(q01.topicKey, "Q01 debe tener topicKey");
  assert.ok(q01.tags.length >= 2, "Q01 debe tener tags");
  const covered = new Set(rt.state.leitnerCards.map((c) => c.qid).filter(Boolean));
  assert.equal(covered.size, 66);
  assert.equal(rt.state.leitnerCards.filter((c) => c.qid === null).length, 10);
});

function buildLegacyProgress() {
  const now = Date.now();
  const futureDue = now + 5 * 86400000;
  return {
    futureDue,
    progress: {
      notebook: ["Q05"],
      leitnerCards: [
        {
          id: "seed-d1-parallel", topic: "D1 · viejo", q: "old q", a: "old a", box: 3,
          due: futureDue, qid: "Q01", domain: "D1", anchorRule: "old anchor", source: "seed",
          reviews: 7, lapses: 2, createdAt: 1700000000000, updatedAt: 1700000000000
        },
        {
          id: "seed-d1-pause-turn", topic: "D1 · viejo 2", q: "old q2", a: "old a2", box: 2,
          due: futureDue, qid: "Q02", domain: "D1", anchorRule: "old anchor 2", source: "seed",
          reviews: 3, lapses: 0, createdAt: 1700000000000, updatedAt: 1700000000000
        },
        {
          id: "seed-d3-pretooluse-exit2", topic: "D3 · viejo", q: "old q3", a: "old a3", box: 1,
          due: 0, qid: "Q18", domain: "D3", anchorRule: "old anchor 3", source: "seed",
          reviews: 1, lapses: 0, createdAt: 1700000000000, updatedAt: 1700000000000
        },
        {
          id: "custom-1", topic: "Mi regla propia", q: "¿Pregunta propia?",
          a: "Respuesta propia sobre arquitectura.", box: 2, due: futureDue, qid: null,
          domain: "custom", anchorRule: "ancla propia", source: "custom", reviews: 2, lapses: 0,
          createdAt: 1700000000000, updatedAt: 1700000000000
        }
      ],
      leitnerInitialized: true
    }
  };
}

test("migración legacy: completa 73 tarjetas sin perder cajas, repasos, fallos ni propias", () => {
  const legacy = buildLegacyProgress();
  const rt = createRuntime({ progress: legacy.progress });
  const stats = rt.leitner.init(rt.adapter);

  assert.equal(stats.total, 77, "76 oficiales + 1 propia");
  assert.equal(stats.box1 + stats.box2 + stats.box3, 77);
  assert.equal(rt.state.leitnerCards.length, 77);
  assert.equal(rt.state.leitnerSeedVersion, 2);
  assert.equal(new Set(rt.state.leitnerCards.map((c) => c.id)).size, 77);

  const q01 = rt.state.leitnerCards.find((c) => c.qid === "Q01");
  assert.equal(q01.box, 3, "Q01 conserva Caja 3");
  assert.equal(q01.due, legacy.futureDue, "Q01 conserva due");
  assert.equal(q01.reviews, 7, "Q01 conserva repasos");
  assert.equal(q01.lapses, 2, "Q01 conserva fallos");
  assert.notEqual(q01.a, "old a", "Q01 actualiza contenido");
  assert.ok(q01.sources.length >= 1, "Q01 recibe fuentes");
  assert.ok(q01.topicKey, "Q01 recibe topicKey");

  const q02 = rt.state.leitnerCards.find((c) => c.qid === "Q02");
  assert.equal(q02.box, 2);
  assert.equal(q02.reviews, 3);
  const q18 = rt.state.leitnerCards.find((c) => c.qid === "Q18");
  assert.equal(q18.box, 1);
  assert.equal(q18.id, "seed-d3-pretooluse-exit2");

  const custom = rt.state.leitnerCards.find((c) => c.id === "custom-1");
  assert.ok(custom, "la tarjeta propia sobrevive");
  assert.equal(custom.box, 2);
  assert.equal(custom.source, "custom");
  assert.equal(custom.q, "¿Pregunta propia?");

  const q05 = rt.state.leitnerCards.find((c) => c.qid === "Q05");
  assert.ok(q05, "Q05 existe");
  assert.equal(rt.state.leitnerCards.filter((c) => c.qid === "Q05").length, 1, "sin duplicado por cuaderno");
  assert.equal(q05.source, "seed");
  assert.equal(rt.state.notebook.includes("Q05"), true, "el cuaderno no se altera");
  const qids = rt.state.leitnerCards.map((c) => c.qid).filter(Boolean);
  assert.equal(new Set(qids).size, 66, "66 qids únicos");
});

test("init es idempotente: una segunda carga no añade ni pisa tarjetas", () => {
  const legacy = buildLegacyProgress();
  const rt = createRuntime({ progress: legacy.progress });
  rt.leitner.init(rt.adapter);
  const savesAfterFirst = rt.saves();
  const snapshot = JSON.stringify(rt.state.leitnerCards);
  const stats2 = rt.leitner.init(rt.adapter);
  assert.equal(stats2.total, 77);
  assert.equal(rt.saves(), savesAfterFirst, "no debe guardar de nuevo");
  assert.equal(JSON.stringify(rt.state.leitnerCards), snapshot, "estado intacto");
});

test("syncFromDeck re-añade una tarjeta oficial eliminada sin tocar el resto", () => {
  const legacy = buildLegacyProgress();
  const rt = createRuntime({ progress: legacy.progress });
  rt.leitner.init(rt.adapter);
  const q05 = rt.state.leitnerCards.find((c) => c.qid === "Q05");
  assert.ok(q05);
  assert.equal(rt.leitner.removeCard(q05.id), true);
  assert.equal(rt.leitner.getStats().total, 76);
  const res = rt.leitner.syncFromDeck();
  assert.equal(res.available, true);
  assert.equal(res.added, 1);
  assert.equal(rt.leitner.getStats().total, 77);
  assert.equal(rt.state.leitnerCards.filter((c) => c.qid === "Q05").length, 1);
  // La tarjeta recién añadida nace en Caja 1; las demás conservan su progreso.
  const restored = rt.state.leitnerCards.find((c) => c.qid === "Q05");
  assert.equal(restored.box, 1);
  assert.ok(restored.sources.length >= 1);
  assert.equal(rt.state.leitnerCards.find((c) => c.qid === "Q01").box, 3);
  assert.equal(rt.state.leitnerCards.find((c) => c.id === "custom-1").box, 2);
});

test("export/import: round-trip de 76 tarjetas con fuentes, tags y topicKey", () => {
  const a = createRuntime();
  a.leitner.init(a.adapter);
  const exported = JSON.parse(a.leitner.exportJson());
  assert.equal(exported.schemaVersion, 1);
  assert.equal(exported.deckVersion, "2.1.0");
  assert.equal(exported.seedVersion, 2);
  assert.equal(exported.cards.length, 76);
  const q01 = exported.cards.find((c) => c.qid === "Q01");
  assert.ok(q01.sources.length >= 1);
  assert.ok(q01.topicKey);
  assert.ok(q01.tags.length >= 2);

  const b = createRuntime();
  b.leitner.init(b.adapter);
  const imported = b.leitner.importJson(JSON.stringify(exported));
  assert.equal(imported.ok, true);
  assert.equal(imported.added, 0);
  assert.equal(imported.total, 76);
  const exportedB = JSON.parse(b.leitner.exportJson());
  assert.deepEqual(
    exportedB.cards.map((c) => [c.id, c.qid, c.domain, c.topicKey, c.sources, c.tags]),
    exported.cards.map((c) => [c.id, c.qid, c.domain, c.topicKey, c.sources, c.tags])
  );
});

test("import legacy (array de ejemplo.html) y tarjeta propia siguen funcionando", () => {
  const rt = createRuntime();
  rt.leitner.init(rt.adapter);
  const legacy = [
    {
      id: "legacy-1",
      topic: "Regla legacy sin dominio",
      q: "¿Pregunta legacy con formato antiguo?",
      a: "Respuesta legacy suficientemente larga para el normalizador.",
      box: 2,
      due: 0
    },
    {
      id: "legacy-2",
      topic: "D4 · Regla legacy con dominio",
      q: "¿Otra pregunta legacy con dominio?",
      a: "Otra respuesta legacy con dominio D4.",
      box: 1,
      due: 0
    }
  ];
  const result = rt.leitner.importJson(JSON.stringify(legacy));
  assert.equal(result.ok, true);
  assert.equal(result.added, 2);
  assert.equal(result.total, 78);

  const custom = rt.leitner.addCustomCard({
    domain: "custom",
    topic: "Mi regla",
    q: "¿Pregunta propia?",
    a: "Respuesta propia.",
    anchorRule: "Ancla propia"
  });
  assert.ok(custom);
  assert.equal(rt.leitner.getStats().total, 79);

  const exp = JSON.parse(rt.leitner.exportJson());
  const legacyCard = exp.cards.find((c) => c.id === "legacy-1");
  assert.equal(legacyCard.domain, "CUSTOM");
  assert.equal(legacyCard.source, "import");
  const d4Card = exp.cards.find((c) => c.id === "legacy-2");
  assert.equal(d4Card.domain, "D4");
  const customCard = exp.cards.find((c) => c.id === custom.id);
  assert.equal(customCard.domain, "CUSTOM");
  assert.equal(customCard.source, "custom");
  assert.equal(customCard.box, 1);
});

test("import legacy con ids numéricos (ejemplo.html): reimportar actualiza, no duplica", () => {
  const rt = createRuntime();
  rt.leitner.init(rt.adapter);
  const legacy = [
    {
      id: 1,
      topic: "D1 · Regla legacy uno",
      q: "¿Pregunta legacy uno con id numérico?",
      a: "Respuesta legacy uno suficientemente larga para el normalizador.",
      box: 1,
      due: 0
    },
    {
      id: 2,
      topic: "D2 · Regla legacy dos",
      q: "¿Pregunta legacy dos con id numérico?",
      a: "Respuesta legacy dos suficientemente larga para el normalizador.",
      box: 1,
      due: 0
    }
  ];
  const first = rt.leitner.importJson(JSON.stringify(legacy));
  assert.equal(first.ok, true);
  assert.equal(first.added, 2);
  assert.equal(first.total, 78);
  assert.ok(rt.state.leitnerCards.some((c) => c.id === "legacy-1"));
  assert.ok(rt.state.leitnerCards.some((c) => c.id === "legacy-2"));

  const second = rt.leitner.importJson(JSON.stringify(legacy));
  assert.equal(second.ok, true);
  assert.equal(second.added, 0, "no debe duplicar");
  assert.equal(second.updated, 2, "debe actualizar las dos existentes");
  assert.equal(second.total, 78);
  assert.equal(rt.state.leitnerCards.filter((c) => c.id === "legacy-1").length, 1);

  const badSchema = rt.leitner.importJson(JSON.stringify({ schemaVersion: 2, cards: legacy }));
  assert.equal(badSchema.ok, false);
  assert.match(badSchema.error, /schemaVersion no soportada/);
  assert.equal(rt.state.leitnerCards.length, 78, "un import rechazado no modifica el mazo");
});

test("migración con tarjeta de Cuaderno (nb-qXX): conserva progreso y la convierte en oficial", () => {
  const future = Date.now() + 86400000;
  const progress = {
    notebook: ["Q05"],
    leitnerInitialized: true,
    leitnerCards: [
      {
        id: "nb-q05",
        topic: "D1 · separación de responsabilidades",
        q: "q antigua",
        a: "a antigua",
        box: 2,
        due: future,
        qid: "Q05",
        domain: "D1",
        anchorRule: "ancla antigua",
        source: "notebook",
        reviews: 4,
        lapses: 1,
        createdAt: 1,
        updatedAt: 1
      }
    ]
  };
  const rt = createRuntime({ progress });
  rt.leitner.init(rt.adapter);
  const q05 = rt.state.leitnerCards.filter((c) => c.qid === "Q05");
  assert.equal(q05.length, 1);
  assert.equal(q05[0].id, "nb-q05");
  assert.equal(q05[0].box, 2, "conserva la caja");
  assert.equal(q05[0].reviews, 4, "conserva los repasos");
  assert.equal(q05[0].lapses, 1, "conserva los fallos");
  assert.equal(q05[0].due, future, "conserva el vencimiento");
  assert.equal(q05[0].source, "seed", "pasa a ser tarjeta del temario oficial");
  assert.ok(q05[0].sources.length >= 1);
  assert.ok(q05[0].topicKey);
  assert.equal(rt.leitner.getStats().total, 76);
  assert.equal(
    rt.state.leitnerCards.filter((c) => c.qid === "Q05" && c.source === "notebook").length,
    0,
    "quitar la regla del Cuaderno ya no puede borrar la tarjeta oficial"
  );
  assert.ok(rt.state.notebook.includes("Q05"));
});

test("eliminar una tarjeta oficial no borra la regla del Cuaderno de Fallos", () => {
  const rt = createRuntime();
  rt.leitner.init(rt.adapter);
  rt.state.notebook.push("Q05");
  rt.leitner.syncFromNotebook();
  const q05 = rt.state.leitnerCards.find((c) => c.qid === "Q05");
  assert.ok(q05);
  assert.equal(q05.source, "seed");
  assert.equal(rt.leitner.removeCard(q05.id), true);
  assert.ok(rt.state.notebook.includes("Q05"), "la regla guardada permanece en el Cuaderno");
  assert.equal(rt.leitner.getStats().total, 75);
});

test("render seguro: code spans/negritas reales, sin HTML peligroso y fuente no oficial etiquetada", () => {
  const rt = createRuntime();
  rt.leitner.init(rt.adapter);

  const rich = rt.leitner.formatRichHtml("Usa `<script>alert(1)</script>` y **negrita** <img src=x onerror=alert(1)>");
  assert.ok(rich.includes("<code>&lt;script&gt;alert(1)&lt;/script&gt;</code>"));
  assert.ok(rich.includes("<strong>negrita</strong>"));
  assert.ok(!/<script>|<img/i.test(rich), "no debe emitir HTML peligroso");
  const inline = rt.leitner.formatInlineRichHtml("`tool_use` y **fuerte**");
  assert.ok(inline.includes("<code>tool_use</code>"));
  assert.ok(inline.includes("<strong>fuerte</strong>"));

  const custom = rt.leitner.addCustomCard({
    domain: "custom",
    topic: "Propia con fuente",
    q: "¿Pregunta con fuente externa?",
    a: "Respuesta con fuente externa.",
    anchorRule: "Ancla",
    sources: [{ title: "Externa", url: "https://example.com/fuente" }],
    tags: ["x", "y"]
  });
  assert.ok(custom);
  assert.equal(custom.sources.length, 1, "la fuente https importada se conserva");
  const srcHtml = rt.leitner.renderSourcesHtml(custom);
  assert.ok(srcHtml.includes("Fuente enlazada"));
  assert.ok(!srcHtml.includes("Fuente oficial"));
  assert.ok(srcHtml.includes("https://example.com/fuente"));

  const unsafe = rt.leitner.addCustomCard({
    domain: "custom",
    topic: "Propia insegura",
    q: "¿Pregunta con URLs peligrosas?",
    a: "Respuesta con URLs peligrosas.",
    sources: [
      { title: "X", url: "javascript:alert(1)" },
      { title: "Y", url: "data:text/html,x" }
    ]
  });
  assert.ok(unsafe);
  assert.equal(unsafe.sources.length, 0, "javascript: y data: se descartan");
});

test("tarjeta propia con dominio D1: cuenta en D1 (no en Propias) y se muestra al crearla", () => {
  const rt = createRuntime();
  rt.leitner.init(rt.adapter);
  const custom = rt.leitner.addCustomCard({
    domain: "D1",
    topic: "D1 · regla propia",
    q: "¿Pregunta propia de D1?",
    a: "Respuesta propia de D1.",
    anchorRule: "Ancla propia D1"
  });
  assert.ok(custom);
  const stats = rt.leitner.getStats();
  assert.equal(stats.byDomain.D1, 22);
  assert.equal(stats.byDomain.custom, 0);
  assert.equal(stats.total, 77);
  const html = rt.leitner.renderHtml();
  assert.ok(html.includes('data-card-id="' + custom.id + '"'), "la tarjeta recién creada debe ser la activa");
});

test("focusQuestion tras eliminar una tarjeta oficial: usa la tarjeta concisa del mazo con fuentes", () => {
  const rt = createRuntime();
  rt.leitner.init(rt.adapter);
  const q42 = rt.deck.cards.find((c) => c.qid === "Q42");
  assert.ok(q42);
  assert.equal(rt.leitner.removeCard(q42.id), true);
  assert.equal(rt.leitner.getStats().total, 75);

  const card = rt.leitner.focusQuestion("Q42");
  assert.ok(card, "focusQuestion devuelve tarjeta");
  assert.equal(card.qid, "Q42");
  assert.equal(card.id, "q-q42");
  assert.ok(card.sources.length >= 1, "conserva fuentes oficiales");
  assert.ok(card.topicKey, "conserva topicKey");
  assert.equal(card.source, "seed");
  const question = rt.win.CCARF_QUESTIONS.find((q) => q.id === "Q42");
  assert.notEqual(card.q, question.stem, "no debe usar el stem largo");
  assert.ok(card.q.length <= 340, "pregunta concisa");
  assert.equal(rt.leitner.getStats().total, 76);
});

test("renderHtml: muestra subtítulo del mazo, fuentes oficiales y mapa de tópicos", () => {
  const rt = createRuntime();
  rt.leitner.init(rt.adapter);
  const html = rt.leitner.renderHtml();
  assert.match(html, /Entrenador Leitner/);
  assert.match(html, /76 tópicos con fuente oficial verificada/);
  assert.match(html, /data-lt-action="sync-deck"/);
  assert.match(html, /data-lt-syllabus="1"/);
  assert.match(html, /Mapa de tópicos del temario \(76\)/);
  assert.match(html, /data-card-id="seed-d1-parallel"/);
  assert.match(html, /data-lt-topic-id="seed-d1-parallel"/);
  assert.ok(!html.includes("undefined"), "el HTML no debe contener 'undefined'");

  const q01 = rt.state.leitnerCards.find((c) => c.qid === "Q01");
  const sourceHtml = rt.leitner.renderSourcesHtml(q01);
  assert.match(sourceHtml, /Fuente oficial/);
  assert.match(sourceHtml, /target="_blank"/);
  assert.match(sourceHtml, /rel="noopener noreferrer"/);
  assert.match(sourceHtml, /https:\/\/(platform\.claude\.com|code\.claude\.com|www\.anthropic\.com|anthropic\.com|modelcontextprotocol\.io)\//);
});

test("sin mazo embebido: fallback a las 3 tarjetas semilla históricas", () => {
  const rt = createRuntime({ withDeck: false });
  const stats = rt.leitner.init(rt.adapter);
  assert.equal(stats.total, 3);
  assert.equal(stats.deckAvailable, false);
  assert.equal(rt.state.leitnerSeedVersion, 0);
  const html = rt.leitner.renderHtml();
  assert.match(html, /Evoca antes de revelar/);
  assert.ok(!html.includes("Mapa de tópicos"));
  assert.ok(!html.includes('data-lt-action="sync-deck"'));
});

// ---------------------------------------------------------------------------
// 4. Export real para el validador Rust
// ---------------------------------------------------------------------------
const rustExportPath = path.join(os.tmpdir(), "ccarf-leitner-export-test.json");
{
  const rt = createRuntime();
  rt.leitner.init(rt.adapter);
  rt.leitner.addCustomCard({
    domain: "custom",
    topic: "Regla propia de prueba",
    q: "¿Pregunta propia de prueba?",
    a: "Respuesta propia de prueba.",
    anchorRule: "Ancla de prueba"
  });
  fs.writeFileSync(rustExportPath, rt.leitner.exportJson(), "utf8");
}

if (process.argv.includes("--rust")) {
  console.log("\n[4] Validador Rust sobre export real");
  test("cargo run validate-leitner-deck con export de 77 tarjetas", () => {
    const res = spawnSync(
      "cargo",
      [
        "run", "--quiet",
        "--manifest-path", path.join(ROOT, "tools", "validate-leitner-deck", "Cargo.toml"),
        "--", rustExportPath
      ],
      { encoding: "utf8", cwd: ROOT }
    );
    assert.equal(res.status, 0, (res.stderr || "") + (res.stdout || ""));
    assert.match(res.stdout, /VALID Leitner deck/);
    assert.match(res.stdout, /Cards\s*:\s*77/);
    assert.match(res.stdout, /D1=21/);
  });

  test("cargo test validate-leitner-deck (tests unitarios Rust)", () => {
    const res = spawnSync(
      "cargo",
      ["test", "--quiet", "--manifest-path", path.join(ROOT, "tools", "validate-leitner-deck", "Cargo.toml")],
      { encoding: "utf8", cwd: ROOT }
    );
    assert.equal(res.status, 0, (res.stderr || "") + (res.stdout || ""));
    assert.match(res.stdout, /test result: ok/);
  });
}

console.log(`\nResultado: ${passed} pruebas OK, ${failures.length} fallidas.`);
console.log(`Export de prueba para Rust: ${rustExportPath}`);

if (failures.length > 0) {
  process.exit(1);
}
