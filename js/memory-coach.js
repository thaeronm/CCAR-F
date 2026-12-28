/* ============================================================================
 * CCAR-F Study Studio — Entrenador de Memoria Activa (Cognitive Retention Coach)
 * Global expuesto: window.CCARFMemory = { init(), render(), openForDomain(domainCode) }
 * Depende (solo lectura) de:
 *   - window.CCARF_QUESTIONS (60 reglas y escenarios CCAR-F)
 *   - window.CCARF_DATA      (dominios y pesos oficiales)
 *   - localStorage["ccarf_progress_v1"] (fallos reales y cuaderno del Simulador)
 * Persistencia propia:
 *   - localStorage["ccarf_memory_v1"]
 * 100% offline-first, sin dependencias externas, compatible con file:// y localhost.
 * ============================================================================ */

(function () {
  "use strict";

  var MEMORY_STORAGE_KEY = "ccarf_memory_v1";
  var PROGRESS_STORAGE_KEY = "ccarf_progress_v1";
  var STYLE_ID = "memory-scoped-styles";
  var STAGE_ID = "memory-stage";
  var SPRINT_SIZE = 7;
  var MAX_RESCUES_PER_CARD = 2;

  var MINUTE_MS = 60 * 1000;
  var DAY_MS = 24 * 60 * 60 * 1000;

  var LEITNER_INTERVALS = {
    1: 10 * MINUTE_MS,
    2: 1 * DAY_MS,
    3: 3 * DAY_MS,
    4: 7 * DAY_MS,
    5: 14 * DAY_MS
  };

  var LEITNER_LABELS = {
    1: "10 min",
    2: "1 día",
    3: "3 días",
    4: "7 días",
    5: "14 días"
  };

  var DEFAULT_DOMAINS = [
    { code: "D1", title: "Arquitectura Agéntica y Orquestación", weight: 27, colorVar: "--d1-color" },
    { code: "D2", title: "Diseño de Tools e Integración MCP", weight: 18, colorVar: "--d2-color" },
    { code: "D3", title: "Configuración y Flujos de Claude Code", weight: 20, colorVar: "--d3-color" },
    { code: "D4", title: "Prompt Engineering y Salidas Estructuradas", weight: 20, colorVar: "--d4-color" },
    { code: "D5", title: "Gestión de Contexto y Fiabilidad", weight: 15, colorVar: "--d5-color" }
  ];

  var DOMAIN_WEIGHT_FALLBACK = { D1: 27, D3: 20, D4: 20, D2: 18, D5: 15 };

  var VALID_MODES = { flash: true, cloze: true, duel: true };
  var VALID_FILTERS = { ALL: true, MISSED: true, D1: true, D2: true, D3: true, D4: true, D5: true };

  var STOPWORDS_ES = {
    cuando: true, dentro: true, donde: true, desde: true, sobre: true, entre: true,
    contra: true, hacia: true, hasta: true, segun: true, porque: true, aunque: true,
    mientras: true, siempre: true, nunca: true, todos: true, todas: true, tanto: true,
    como: true, para: true, pero: true, sino: true, solo: true, tambien: true,
    puede: true, pueden: true, debes: true, deben: true, tiene: true, tienen: true,
    hacer: true, antes: true, despues: true, mediante: true, traves: true, mismo: true,
    misma: true, otros: true, otras: true, mejor: true, mayor: true, menor: true,
    primero: true, primera: true, segundo: true, forma: true, parte: true, veces: true
  };

  /* --------------------------------------------------------------------------
   * 1. Doble Codificación (Paivio) — 13 Iconos SVG Mnemotécnicos + Metáforas
   * -------------------------------------------------------------------------- */
  var MNEMONIC_ICONS = {
    tool_result: {
      key: "tool_result",
      label: "Paquete Único",
      metaphor: "1 caja, todos los resultados",
      svg: '<svg viewBox="0 0 36 36" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 4 5 10.5 18 17l13-6.5L18 4Z"/><path d="M5 10.5V25.5L18 32l13-6.5V10.5"/><path d="M18 17v15"/><path d="M11.5 7.25 24.5 13.75"/></svg>'
    },
    pause_turn: {
      key: "pause_turn",
      label: "Pausa Intacta",
      metaphor: "Congela turno, reenvía igual",
      svg: '<svg viewBox="0 0 36 36" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="18" r="13"/><rect x="13" y="12" width="3.5" height="12" rx="1"/><rect x="19.5" y="12" width="3.5" height="12" rx="1"/></svg>'
    },
    max_tokens: {
      key: "max_tokens",
      label: "Corte Limpio",
      metaphor: "Tijera: descarta y reintenta",
      svg: '<svg viewBox="0 0 36 36" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="11" r="4"/><circle cx="10" cy="25" r="4"/><path d="M13.5 13.5 29 26"/><path d="M13.5 22.5 29 10"/></svg>'
    },
    pretooluse: {
      key: "pretooluse",
      label: "Escudo Previo",
      metaphor: "Escudo determinista antes de actuar",
      svg: '<svg viewBox="0 0 36 36" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 4 7 8.5V17c0 7.2 4.7 12.6 11 15 6.3-2.4 11-7.8 11-15V8.5L18 4Z"/><path d="m13.5 18 3 3 6.5-6.5"/></svg>'
    },
    claudemd: {
      key: "claudemd",
      label: "Capas en Cascada",
      metaphor: "Capas apiladas, gana lo específico",
      svg: '<svg viewBox="0 0 36 36" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 5 5 11.5 18 18l13-6.5L18 5Z"/><path d="M5 18.5 18 25l13-6.5"/><path d="M5 25 18 31.5 31 25"/></svg>'
    },
    compact: {
      key: "compact",
      label: "Compresor",
      metaphor: "Reemplaza historial, no apiles",
      svg: '<svg viewBox="0 0 36 36" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 18h22"/><path d="M18 5v9"/><path d="m13.5 10.5 4.5 4.5 4.5-4.5"/><path d="M18 31v-9"/><path d="m13.5 25.5 4.5-4.5 4.5 4.5"/></svg>'
    },
    mcp: {
      key: "mcp",
      label: "Enchufe MCP",
      metaphor: "Conector limpio y sin colisiones",
      svg: '<svg viewBox="0 0 36 36" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 5v7"/><path d="M23 5v7"/><path d="M9 12h18v5a9 9 0 0 1-18 0v-5Z"/><path d="M18 26v6"/></svg>'
    },
    batches: {
      key: "batches",
      label: "Reloj Asíncrono",
      metaphor: "Lote sin bloqueo por ID",
      svg: '<svg viewBox="0 0 36 36" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="19" r="12"/><path d="M18 12v7l5 3"/><path d="M14 4h8"/><path d="M18 4v3"/></svg>'
    },
    citations: {
      key: "citations",
      label: "Lupa Verificable",
      metaphor: "Evidencia auditable con fuente",
      svg: '<svg viewBox="0 0 36 36" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="16" cy="16" r="10"/><path d="m23.5 23.5 7 7"/><path d="M12.5 16h7"/><path d="M16 12.5v7"/></svg>'
    },
    subagents: {
      key: "subagents",
      label: "Red de Nodos",
      metaphor: "Aísla roles, pasa contexto",
      svg: '<svg viewBox="0 0 36 36" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="8" r="4"/><circle cx="8" cy="27" r="4"/><circle cx="28" cy="27" r="4"/><path d="M15.8 11.4 10.2 23.6"/><path d="M20.2 11.4 25.8 23.6"/><path d="M12 27h12"/></svg>'
    },
    hitl: {
      key: "hitl",
      label: "Llave de Control",
      metaphor: "Gate externo en el harness",
      svg: '<svg viewBox="0 0 36 36" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="18" r="6"/><path d="M18 18h13"/><path d="M25 18v5"/><path d="M29 18v4"/></svg>'
    },
    schema: {
      key: "schema",
      label: "Molde Estricto",
      metaphor: "Contrato firme, cero ambigüedad",
      svg: '<svg viewBox="0 0 36 36" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="6" width="24" height="24" rx="4"/><path d="M14 13 10 18l4 5"/><path d="M22 13 26 18l-4 5"/><path d="M19.5 12 16.5 24"/></svg>'
    },
    compass: {
      key: "compass",
      label: "Brújula Raíz",
      metaphor: "Ataca la causa, no el síntoma",
      svg: '<svg viewBox="0 0 36 36" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="18" r="13"/><polygon points="23,13 19.8,19.8 13,23 16.2,16.2"/></svg>'
    }
  };

  var MNEMONIC_RULES = [
    { key: "pause_turn", re: /pause_turn/i },
    { key: "max_tokens", re: /max_tokens|json parcial/i },
    { key: "tool_result", re: /tool_result|server_tool_use/i },
    { key: "pretooluse", re: /PreToolUse|PostToolUse|exit 2|Edit\|Write|\bdeny\b|127\.0\.0\.1|indirect prompt injection|dangerously-skip-permissions|allowedTools|\bhook/i },
    { key: "claudemd", re: /CLAUDE\.md|\bcwd\b|@path|rules\/\*\.md|Skill|Prompt Caching|cache_control|settings\.json/i },
    { key: "compact", re: /\/compact|NOTES\.md|CONTEXT\.md|scratchpad|lost-in-the-middle|jerárquica|agotamiento de contexto|salidas verbosas|resumen/i },
    { key: "batches", re: /Batches|custom_id|checkpointing|backoff|timeouts?\b/i },
    { key: "citations", re: /citations|search_result|<document>|HTTP 200|estratifica|contradictorias|citas/i },
    { key: "hitl", re: /aprobación humana|irreversibles|idempotency_key|bucles? infinitos|gates? programáticos|externamente|harness/i },
    { key: "subagents", re: /subagent|DAG|Orchestrator|orquestador|Parallelization|Evaluator-Optimizer|agents\/\*\.md|mínimo privilegio|propiedad de escritura/i },
    { key: "mcp", re: /\bMCP\b|stdio|stdout|annotations|defer_loading|namespacing|resources|isError|is_error|enum|\.mcp\.json|REST|efectos secundarios/i },
    { key: "schema", re: /strict:\s*true|tool_choice|output_config|few-shot|zero-shot|system prompts|Extended Thinking|signature|nullable/i }
  ];

  /* --------------------------------------------------------------------------
   * 2. Términos Bisagra Prioritarios para Cloze + Bancos de Distractores
   * -------------------------------------------------------------------------- */
  var PRIORITY_CLOZE_TERMS = [
    "Message Batches API",
    "Orchestrator-Workers",
    "Evaluator-Optimizer",
    "progressive disclosure",
    "output_config.format",
    "lost-in-the-middle",
    "Extended Thinking",
    "idempotency_key",
    "server_tool_use",
    "defer_loading: true",
    "defer_loading",
    "cache_control",
    "isError: true",
    "is_error: true",
    "strict: true",
    "search_result",
    "PreToolUse",
    "PostToolUse",
    "tool_result",
    "tool_choice",
    "pause_turn",
    "max_tokens",
    "Edit|Write",
    "annotations",
    "checkpointing",
    "Parallelization",
    "namespacing",
    "127.0.0.1",
    "custom_id",
    "CLAUDE.md",
    "NOTES.md",
    "CONTEXT.md",
    ".mcp.json",
    "settings.json",
    "/compact",
    "HTTP 200",
    "exit 2",
    "zero-shot",
    "few-shot",
    "nullable",
    "resources",
    "signature",
    "estratifica",
    "jerárquica",
    "allowedTools",
    "citations",
    "subagentes",
    "orquestador",
    "backoff",
    "harness",
    "stdout",
    "stderr",
    "stdin",
    "@path",
    "paths:",
    "tools:",
    "Skill",
    "enum",
    "deny",
    "cwd",
    "DAG"
  ];

  var DOMAIN_DISTRACTOR_BANK = {
    D1: [
      "tool_result", "pause_turn", "max_tokens", "DAG", "checkpointing",
      "harness", "Orchestrator-Workers", "Evaluator-Optimizer", "Parallelization",
      "idempotency_key", "server_tool_use", "subagentes", "tools:"
    ],
    D2: [
      "annotations", "namespacing", "resources", "isError: true", "127.0.0.1",
      "enum", "stdout", "defer_loading", "stdio", "inputSchema", "readOnlyHint"
    ],
    D3: [
      "CLAUDE.md", "cwd", "PreToolUse", "PostToolUse", "exit 2", "Edit|Write",
      "@path", "paths:", "Skill", "deny", "settings.json", ".mcp.json", "allowedTools"
    ],
    D4: [
      "zero-shot", "few-shot", "tool_choice", "strict: true", "nullable",
      "Message Batches API", "search_result", "citations", "cache_control",
      "Extended Thinking", "signature", "custom_id"
    ],
    D5: [
      "/compact", "lost-in-the-middle", "jerárquica", "estratifica", "HTTP 200",
      "backoff", "NOTES.md", "CONTEXT.md", "tool_result", "<document>"
    ]
  };

  /* --------------------------------------------------------------------------
   * 3. Fundamentos Científicos (Guía Colapsable)
   * -------------------------------------------------------------------------- */
  var SCIENCE_PRINCIPLES = [
    {
      num: "01",
      title: "Práctica de Recuperación (Testing Effect)",
      ref: "Roediger & Karpicke, 2006",
      desc: "Evocar una regla oculta consolida la huella mucho más que releerla. Aquí la respuesta siempre nace oculta con feedback inmediato."
    },
    {
      num: "02",
      title: "Repetición Espaciada Leitner (5 Cajas)",
      ref: "Cepeda et al., 2006 · Bjork",
      desc: "Intervalos crecientes (10m → 1d → 3d → 7d → 14d) reactivan el recuerdo justo antes del olvido sin desperdiciar sesiones."
    },
    {
      num: "03",
      title: "Carga Cognitiva + Límite ~4 Chunks",
      ref: "Sweller · Cowan, 2001",
      desc: "Cada micro-tarjeta se fragmenta estrictamente en 4 bloques cortos para no saturar la memoria de trabajo."
    },
    {
      num: "04",
      title: "Doble Codificación y Contigüidad",
      ref: "Paivio · Mayer",
      desc: "Un icono SVG mnemotécnico + metáfora visual breve + color fijo por dominio anclan el concepto verbal en dos rutas de memoria."
    },
    {
      num: "05",
      title: "Efecto de Generación (Cloze Activo)",
      ref: "Slamecka & Graf, 1978",
      desc: "Completar el término técnico bisagra en la regla produce mayor retención que reconocer texto completo."
    },
    {
      num: "06",
      title: "Contraste Causal + Intercalado Forzado",
      ref: "Dunlosky et al., 2013 · Rohrer",
      desc: "Duelo 1 vs 1 contra la trampa real y máximo 2 tarjetas seguidas del mismo dominio para entrenar discriminación."
    },
    {
      num: "07",
      title: "Híbrido Errorless + Rescate +2 Turnos",
      ref: "Gathercole & Alloway",
      desc: "Pista graduada antes de fallar y re-inyección automática +2 turnos con ayuda visual si marcas Olvidé."
    }
  ];

  var ANTI_PATTERNS = [
    { label: "Relectura pasiva", fix: "Sustituida por recuperación activa oculta" },
    { label: "Cramming infinito", fix: "Cortado en micro-sprints cerrados de 7 tarjetas" },
    { label: "Muros de texto", fix: "Fragmentado en 4 chunks cortos y escaneables" },
    { label: "Feedback tardío", fix: "Corrección instantánea + rescate a +2 turnos" }
  ];

  /* --------------------------------------------------------------------------
   * 4. Estado en Memoria del Módulo
   * -------------------------------------------------------------------------- */
  var state = {
    initialized: false,
    memory: null,
    progress: { answered: {}, notebook: [] },
    sprint: null,
    // Estado UI efímero de la tarjeta actual
    cardUi: {
      revealed: false,
      hintUsed: false,
      eliminatedIndex: -1,
      answered: false,
      chosenIndex: -1,
      wasCorrect: false,
      stemExpanded: false,
      clozeSpec: null,
      duelPair: null,
      lastRating: null,
      rescueScheduled: false
    },
    // Estado UI de secciones auxiliares
    scienceOpen: false,
    anchorOpen: false,
    anchorQuery: "",
    anchorDomain: "ALL"
  };

  /* --------------------------------------------------------------------------
   * 5. Utilidades Puras y Seguras
   * -------------------------------------------------------------------------- */
  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function escapeRegExp(str) {
    return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function getTodayKey(nowMs) {
    var d = new Date(typeof nowMs === "number" ? nowMs : Date.now());
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1);
    var day = String(d.getDate());
    if (m.length < 2) m = "0" + m;
    if (day.length < 2) day = "0" + day;
    return y + "-" + m + "-" + day;
  }

  function getQuestions() {
    if (typeof window !== "undefined" && Array.isArray(window.CCARF_QUESTIONS)) {
      return window.CCARF_QUESTIONS;
    }
    return [];
  }

  function getQuestionById(qId, questions) {
    var list = questions || getQuestions();
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].id === qId) return list[i];
    }
    return null;
  }

  function getDomainsMeta() {
    var out = [];
    var source = (typeof window !== "undefined" && window.CCARF_DATA && Array.isArray(window.CCARF_DATA.domains))
      ? window.CCARF_DATA.domains
      : DEFAULT_DOMAINS;
    for (var i = 0; i < source.length; i++) {
      var d = source[i];
      var code = d.code || ("D" + (i + 1));
      var num = code.replace(/[^0-9]/g, "") || String(i + 1);
      out.push({
        code: code,
        title: d.title || code,
        weight: typeof d.weight === "number" ? d.weight : (DOMAIN_WEIGHT_FALLBACK[code] || 15),
        colorVar: "--d" + num + "-color"
      });
    }
    return out;
  }

  function getDomainMeta(code) {
    var list = getDomainsMeta();
    for (var i = 0; i < list.length; i++) {
      if (list[i].code === code) return list[i];
    }
    return { code: code || "D1", title: code || "Dominio", weight: 15, colorVar: "--accent" };
  }

  function truncateWords(text, maxWords) {
    var clean = String(text || "").replace(/\s+/g, " ").trim();
    if (!clean) return "";
    var words = clean.split(" ");
    if (words.length <= maxWords) return clean;
    return words.slice(0, maxWords).join(" ").replace(/[,:;]+$/, "") + "…";
  }

  function truncateChars(text, maxChars) {
    var clean = String(text || "").replace(/\s+/g, " ").trim();
    if (clean.length <= maxChars) return clean;
    var cut = clean.slice(0, maxChars);
    var lastSpace = cut.lastIndexOf(" ");
    if (lastSpace > Math.floor(maxChars * 0.6)) {
      cut = cut.slice(0, lastSpace);
    }
    return cut.replace(/[,:;]+$/, "") + "…";
  }

  function formatInlineCodeHtml(text) {
    var raw = String(text || "");
    var parts = raw.split(/(`[^`]+`)/g);
    var html = "";
    for (var i = 0; i < parts.length; i++) {
      var seg = parts[i];
      if (seg.length >= 2 && seg.charAt(0) === "`" && seg.charAt(seg.length - 1) === "`") {
        html += '<code class="mem-inline-code">' + escapeHtml(seg.slice(1, -1)) + "</code>";
      } else {
        html += escapeHtml(seg);
      }
    }
    return html;
  }

  function getMnemonicVisual(q) {
    var haystack = String((q && q.oneLineRule) || "") + " " + String((q && q.scenario) || "") + " " + String((q && q.stem) || "");
    for (var i = 0; i < MNEMONIC_RULES.length; i++) {
      if (MNEMONIC_RULES[i].re.test(haystack)) {
        return MNEMONIC_ICONS[MNEMONIC_RULES[i].key] || MNEMONIC_ICONS.compass;
      }
    }
    return MNEMONIC_ICONS.compass;
  }

  function getShortTrigger(q) {
    var scenario = String((q && q.scenario) || "").trim();
    var stem = String((q && q.stem) || "").replace(/\s+/g, " ").trim();
    var firstClause = stem.split(/(?<=[.?!])\s+/)[0] || stem;
    var combined = truncateWords(firstClause, 14);
    return {
      scenario: scenario || "Escenario CCAR-F",
      trigger: combined || "Identifica la regla arquitectónica aplicable."
    };
  }

  function getPrimaryTrapBreakdown(q) {
    if (!q || !Array.isArray(q.optionBreakdown) || !q.optionBreakdown.length) {
      return { index: -1, tag: "Anti-patrón", reason: "Evita parches superficiales o absolutos en el prompt." };
    }
    var correctIdx = typeof q.correctIndex === "number" ? q.correctIndex : 0;
    var trapIdx = -1;
    var i;
    for (i = 0; i < q.optionBreakdown.length; i++) {
      if (i === correctIdx) continue;
      if (q.optionBreakdown[i] && /trampa/i.test(String(q.optionBreakdown[i].tag || ""))) {
        trapIdx = i;
        break;
      }
    }
    if (trapIdx === -1) {
      for (i = 0; i < q.optionBreakdown.length; i++) {
        if (i !== correctIdx && q.optionBreakdown[i]) {
          trapIdx = i;
          break;
        }
      }
    }
    if (trapIdx === -1) {
      return { index: -1, tag: "Anti-patrón", reason: "Descarta soluciones que atacan el síntoma." };
    }
    var b = q.optionBreakdown[trapIdx] || {};
    return {
      index: trapIdx,
      tag: String(b.tag || "Trampa"),
      reason: truncateChars(String(b.reason || ""), 135)
    };
  }

  /* --------------------------------------------------------------------------
   * 6. Persistencia localStorage (ccarf_memory_v1 + lectura ccarf_progress_v1)
   * -------------------------------------------------------------------------- */
  function createDefaultMemoryState(nowMs) {
    return {
      cards: {},
      stats: {
        sprintsDone: 0,
        sprintsToday: 0,
        reviewedToday: 0,
        todayKey: getTodayKey(nowMs)
      },
      prefs: {
        mode: "flash",
        filter: "ALL"
      }
    };
  }

  function safeStorageGet(key) {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        return window.localStorage.getItem(key);
      }
    } catch (_) {
      return null;
    }
    return null;
  }

  function safeStorageSet(key, value) {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem(key, value);
        return true;
      }
    } catch (_) {
      return false;
    }
    return false;
  }

  function normalizeMemoryState(raw, nowMs) {
    var base = createDefaultMemoryState(nowMs);
    if (!raw || typeof raw !== "object") return base;

    if (raw.cards && typeof raw.cards === "object") {
      var ids = Object.keys(raw.cards);
      for (var i = 0; i < ids.length; i++) {
        var id = ids[i];
        var c = raw.cards[id];
        if (!c || typeof c !== "object") continue;
        var box = parseInt(c.box, 10);
        if (isNaN(box) || box < 1) box = 1;
        if (box > 5) box = 5;
        base.cards[id] = {
          box: box,
          nextDue: typeof c.nextDue === "number" && isFinite(c.nextDue) ? c.nextDue : 0,
          lapses: typeof c.lapses === "number" && c.lapses >= 0 ? c.lapses : 0,
          streak: typeof c.streak === "number" && c.streak >= 0 ? c.streak : 0,
          lastSeen: typeof c.lastSeen === "number" && isFinite(c.lastSeen) ? c.lastSeen : 0
        };
      }
    }

    var today = getTodayKey(nowMs);
    if (raw.stats && typeof raw.stats === "object") {
      base.stats.sprintsDone = typeof raw.stats.sprintsDone === "number" && raw.stats.sprintsDone >= 0
        ? raw.stats.sprintsDone : 0;
      if (raw.stats.todayKey === today) {
        base.stats.reviewedToday = typeof raw.stats.reviewedToday === "number" && raw.stats.reviewedToday >= 0
          ? raw.stats.reviewedToday : 0;
        base.stats.sprintsToday = typeof raw.stats.sprintsToday === "number" && raw.stats.sprintsToday >= 0
          ? raw.stats.sprintsToday : 0;
      } else {
        base.stats.reviewedToday = 0;
        base.stats.sprintsToday = 0;
      }
      base.stats.todayKey = today;
    }

    if (raw.prefs && typeof raw.prefs === "object") {
      if (VALID_MODES[raw.prefs.mode]) base.prefs.mode = raw.prefs.mode;
      if (VALID_FILTERS[raw.prefs.filter]) base.prefs.filter = raw.prefs.filter;
    }

    return base;
  }

  function loadMemoryState(nowMs) {
    var rawStr = safeStorageGet(MEMORY_STORAGE_KEY);
    if (!rawStr) return createDefaultMemoryState(nowMs);
    try {
      return normalizeMemoryState(JSON.parse(rawStr), nowMs);
    } catch (_) {
      return createDefaultMemoryState(nowMs);
    }
  }

  function saveMemoryState(mem) {
    if (!mem) return false;
    try {
      return safeStorageSet(MEMORY_STORAGE_KEY, JSON.stringify(mem));
    } catch (_) {
      return false;
    }
  }

  function loadProgressOverlay() {
    var fallback = { answered: {}, notebook: [] };
    var rawStr = safeStorageGet(PROGRESS_STORAGE_KEY);
    if (!rawStr) return fallback;
    try {
      var parsed = JSON.parse(rawStr);
      if (!parsed || typeof parsed !== "object") return fallback;
      return {
        answered: parsed.answered && typeof parsed.answered === "object" ? parsed.answered : {},
        notebook: Array.isArray(parsed.notebook) ? parsed.notebook : []
      };
    } catch (_) {
      return fallback;
    }
  }

  function getExamSignal(qId, progress) {
    var prog = progress || state.progress || { answered: {}, notebook: [] };
    var ans = prog.answered && prog.answered[qId] ? prog.answered[qId] : null;
    var inNotebook = Array.isArray(prog.notebook) && prog.notebook.indexOf(qId) !== -1;
    var wrongCount = ans && typeof ans.wrongCount === "number" ? ans.wrongCount : 0;
    var lastWrong = Boolean(ans && ans.correct === false);
    var isPriorityMiss = lastWrong || wrongCount > 0 || inNotebook;
    return {
      isPriorityMiss: isPriorityMiss,
      lastWrong: lastWrong,
      wrongCount: wrongCount,
      inNotebook: inNotebook
    };
  }

  /* --------------------------------------------------------------------------
   * 7. Motor Leitner 5 Cajas + Intercalado Rohrer + Rescate de Lapso (+2)
   * -------------------------------------------------------------------------- */
  function applyLeitnerReview(existingCard, rating, nowMs) {
    var now = typeof nowMs === "number" ? nowMs : Date.now();
    var prev = existingCard || { box: 1, nextDue: 0, lapses: 0, streak: 0, lastSeen: 0 };
    var next = {
      box: prev.box || 1,
      nextDue: prev.nextDue || 0,
      lapses: prev.lapses || 0,
      streak: prev.streak || 0,
      lastSeen: now
    };

    if (rating === "forgot") {
      next.box = 1;
      next.nextDue = now + LEITNER_INTERVALS[1];
      next.lapses = next.lapses + 1;
      next.streak = 0;
    } else if (rating === "hard") {
      // Mantiene caja (sin promocionar), vuelve en 10 min
      next.box = Math.max(1, Math.min(5, next.box));
      next.nextDue = now + LEITNER_INTERVALS[1];
      next.streak = 0;
    } else {
      // "good": sube una caja hasta Caja 5
      next.box = Math.min(5, (prev.box || 1) + 1);
      next.nextDue = now + (LEITNER_INTERVALS[next.box] || LEITNER_INTERVALS[5]);
      next.streak = next.streak + 1;
    }
    return next;
  }

  function isInterleavedFilter(filter) {
    return filter === "ALL" || filter === "MISSED";
  }

  function getFilteredPool(questions, filter, memory, progress) {
    var list = Array.isArray(questions) ? questions : [];
    if (filter === "ALL") return list.slice();
    if (filter === "MISSED") {
      var out = [];
      for (var i = 0; i < list.length; i++) {
        var q = list[i];
        var sig = getExamSignal(q.id, progress);
        var card = memory && memory.cards ? memory.cards[q.id] : null;
        var hasMemoryLapse = Boolean(card && (card.lapses > 0 || card.box === 1));
        if (sig.isPriorityMiss || hasMemoryLapse) {
          out.push(q);
        }
      }
      return out;
    }
    return list.filter(function (q) { return q && q.domain === filter; });
  }

  function buildSprintQueue(options) {
    var opts = options || {};
    var questions = Array.isArray(opts.questions) ? opts.questions : getQuestions();
    var filter = VALID_FILTERS[opts.filter] ? opts.filter : "ALL";
    var memory = opts.memory || state.memory || createDefaultMemoryState();
    var progress = opts.progress || state.progress || { answered: {}, notebook: [] };
    var now = typeof opts.now === "number" ? opts.now : Date.now();
    var limit = typeof opts.size === "number" && opts.size > 0 ? opts.size : SPRINT_SIZE;

    var pool = getFilteredPool(questions, filter, memory, progress);
    if (!pool.length) return [];

    // Anotamos prioridad de cada candidato
    var scored = pool.map(function (q, idx) {
      var card = memory.cards && memory.cards[q.id] ? memory.cards[q.id] : null;
      var sig = getExamSignal(q.id, progress);
      var isDue = Boolean(card && card.nextDue <= now);
      var isNew = !card;
      var box = card ? card.box : 1;
      var domainWeight = getDomainMeta(q.domain).weight || 15;

      // Tier 1: Fallos/cuaderno del simulador no dominados (box < 4 o vencidos)
      // Tier 2: Tarjetas Leitner vencidas (nextDue <= now)
      // Tier 3: Tarjetas nuevas ordenadas por peso oficial de dominio
      // Tier 4: Próximas tarjetas para completar el micro-sprint de 7
      var tier = 4;
      if (sig.isPriorityMiss && (!card || box < 4 || isDue)) {
        tier = 1;
      } else if (isDue) {
        tier = 2;
      } else if (isNew) {
        tier = 3;
      } else {
        tier = 4;
      }

      return {
        q: q,
        tier: tier,
        sig: sig,
        card: card,
        box: box,
        lapses: card ? card.lapses : 0,
        nextDue: card ? card.nextDue : 0,
        domainWeight: domainWeight,
        origIdx: idx
      };
    });

    scored.sort(function (a, b) {
      if (a.tier !== b.tier) return a.tier - b.tier;
      if (a.tier === 1) {
        if (a.sig.lastWrong !== b.sig.lastWrong) return a.sig.lastWrong ? -1 : 1;
        if (a.sig.wrongCount !== b.sig.wrongCount) return b.sig.wrongCount - a.sig.wrongCount;
        if (a.box !== b.box) return a.box - b.box;
        return a.nextDue - b.nextDue;
      }
      if (a.tier === 2) {
        if (a.box !== b.box) return a.box - b.box;
        if (a.lapses !== b.lapses) return b.lapses - a.lapses;
        return a.nextDue - b.nextDue;
      }
      if (a.tier === 3) {
        if (a.domainWeight !== b.domainWeight) return b.domainWeight - a.domainWeight;
        return a.origIdx - b.origIdx;
      }
      if (a.box !== b.box) return a.box - b.box;
      return a.nextDue - b.nextDue;
    });

    var targetCount = Math.min(limit, scored.length);
    var enforceInterleave = isInterleavedFilter(filter);
    var remaining = scored.slice();
    var chosen = [];

    while (chosen.length < targetCount && remaining.length > 0) {
      var pickIdx = 0;

      if (enforceInterleave && chosen.length >= 2) {
        var d1 = chosen[chosen.length - 1].q.domain;
        var d2 = chosen[chosen.length - 2].q.domain;
        if (d1 === d2) {
          // Prohibido una 3.ª tarjeta consecutiva del mismo dominio si existe otro dominio en remaining
          var altIdx = -1;
          for (var i = 0; i < remaining.length; i++) {
            if (remaining[i].q.domain !== d1) {
              altIdx = i;
              break;
            }
          }
          if (altIdx !== -1) {
            pickIdx = altIdx;
          }
        }
      } else if (enforceInterleave && chosen.length >= 1) {
        // Preferencia suave de intercalado dentro del mismo tier (si el siguiente tiene el mismo tier pero distinto dominio)
        var lastDomain = chosen[chosen.length - 1].q.domain;
        if (remaining[0].q.domain === lastDomain) {
          var firstTier = remaining[0].tier;
          for (var j = 1; j < remaining.length; j++) {
            if (remaining[j].tier === firstTier && remaining[j].q.domain !== lastDomain) {
              // Solo alternamos suavemente en Tier 3 (tarjetas nuevas) o cuando no rompe urgencia de Tier 1/2
              if (firstTier >= 3) {
                pickIdx = j;
              }
              break;
            }
          }
        }
      }

      chosen.push(remaining.splice(pickIdx, 1)[0]);
    }

    return chosen.map(function (item) {
      return {
        qId: item.q.id,
        domain: item.q.domain,
        isRescue: false,
        hintMode: false
      };
    });
  }

  function reinsertLapse(queue, currentIndex, qId, rescueCounts) {
    if (!Array.isArray(queue) || !qId) return { inserted: false, insertIndex: -1 };
    var counts = rescueCounts || {};
    var prevCount = counts[qId] || 0;
    if (prevCount >= MAX_RESCUES_PER_CARD) {
      return { inserted: false, insertIndex: -1 };
    }

    // Evita duplicar si ya está programada por delante en el sprint actual
    for (var i = currentIndex + 1; i < queue.length; i++) {
      if (queue[i] && queue[i].qId === qId && queue[i].isRescue) {
        return { inserted: false, insertIndex: i };
      }
    }

    var baseItem = queue[currentIndex] || { qId: qId, domain: "" };
    var insertIndex = Math.min(queue.length, currentIndex + 2);
    var rescueEntry = {
      qId: qId,
      domain: baseItem.domain || "",
      isRescue: true,
      hintMode: true
    };
    queue.splice(insertIndex, 0, rescueEntry);
    counts[qId] = prevCount + 1;
    return { inserted: true, insertIndex: insertIndex };
  }

  /* --------------------------------------------------------------------------
   * 8. Generadores Puros para Modo Cloze y Modo Duelo 1 vs 1
   * -------------------------------------------------------------------------- */
  function extractClozeTerm(oneLineRule) {
    var rule = String(oneLineRule || "").trim();
    if (!rule) return "regla";

    // 1. Buscar tokens prioritarios CCAR-F
    for (var i = 0; i < PRIORITY_CLOZE_TERMS.length; i++) {
      var term = PRIORITY_CLOZE_TERMS[i];
      var re;
      if (/^[a-zA-Z0-9_]+$/.test(term)) {
        re = new RegExp("(?<![a-zA-Z0-9_])" + escapeRegExp(term) + "(?![a-zA-Z0-9_])", "i");
      } else {
        re = new RegExp(escapeRegExp(term), "i");
      }
      var match = rule.match(re);
      if (match && match[0]) {
        return match[0];
      }
    }

    // 2. Buscar términos entre backticks
    var btMatches = rule.match(/`([^`]{2,32})`/g);
    if (btMatches && btMatches.length) {
      var bestBt = "";
      for (var b = 0; b < btMatches.length; b++) {
        var inner = btMatches[b].slice(1, -1).trim();
        if (inner.length > bestBt.length) bestBt = inner;
      }
      if (bestBt) return bestBt;
    }

    // 3. Buscar tokens técnicos (snake_case, camelCase, flags, XML tags, rutas)
    var techMatches = rule.match(/(?:<[a-z_]+>|--[a-z-]+|[a-z]+_[a-z_]+|[A-Z][a-z]+[A-Z][a-zA-Z]+|[A-Za-z0-9_.-]+\.[a-z]{2,4})/g);
    if (techMatches && techMatches.length) {
      techMatches.sort(function (a, b) { return b.length - a.length; });
      return techMatches[0];
    }

    // 4. Fallback: sustantivo/palabra más larga >= 6 chars que no sea stopword
    var words = rule.match(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9_-]{6,}/g) || [];
    var filtered = words.filter(function (w) {
      var low = w.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      return !STOPWORDS_ES[low];
    });
    if (filtered.length) {
      filtered.sort(function (a, b) { return b.length - a.length; });
      return filtered[0];
    }

    // 5. Último fallback garantizado
    var anyWords = rule.split(/\s+/).filter(Boolean);
    anyWords.sort(function (a, b) { return b.length - a.length; });
    return (anyWords[0] || "principio").replace(/^[^\w]+|[^\w]+$/g, "") || "principio";
  }

  function collectClozeTermPool(allQuestions) {
    var list = Array.isArray(allQuestions) ? allQuestions : getQuestions();
    var byDomain = { D1: [], D2: [], D3: [], D4: [], D5: [] };
    var globalList = [];
    var seenGlobal = {};

    for (var i = 0; i < list.length; i++) {
      var q = list[i];
      if (!q || !q.oneLineRule) continue;
      var term = extractClozeTerm(q.oneLineRule);
      var key = term.toLowerCase();
      if (!seenGlobal[key]) {
        seenGlobal[key] = true;
        globalList.push(term);
      }
      if (byDomain[q.domain]) {
        var domHas = byDomain[q.domain].some(function (t) { return t.toLowerCase() === key; });
        if (!domHas) byDomain[q.domain].push(term);
      }
    }

    return { byDomain: byDomain, globalList: globalList };
  }

  function hashString(str) {
    var h = 2166136261;
    var s = String(str || "");
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function shuffleWithSeed(arr, seed) {
    var copy = arr.slice();
    var s = (typeof seed === "number" ? seed : Math.floor(Math.random() * 1e9)) >>> 0;
    for (var i = copy.length - 1; i > 0; i--) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      var j = s % (i + 1);
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function getClozeSpec(q, allQuestions, seed) {
    var rule = String((q && q.oneLineRule) || "").trim();
    var domain = (q && q.domain) || "D1";
    var answer = extractClozeTerm(rule);

    // Enmascarar primera ocurrencia (incluyendo backticks opcionales alrededor)
    var maskedText = rule;
    var btRe = new RegExp("`" + escapeRegExp(answer) + "`", "i");
    var plainRe = new RegExp(escapeRegExp(answer), "i");
    if (btRe.test(maskedText)) {
      maskedText = maskedText.replace(btRe, "______");
    } else if (plainRe.test(maskedText)) {
      maskedText = maskedText.replace(plainRe, "______");
    } else {
      maskedText = maskedText + " (______)";
    }

    var pool = collectClozeTermPool(allQuestions);
    var answerLow = answer.toLowerCase().trim();
    var ruleLow = rule.toLowerCase();

    var candidates = [];
    if (pool.byDomain[domain]) candidates = candidates.concat(pool.byDomain[domain]);
    if (DOMAIN_DISTRACTOR_BANK[domain]) candidates = candidates.concat(DOMAIN_DISTRACTOR_BANK[domain]);
    candidates = candidates.concat(pool.globalList);
    Object.keys(DOMAIN_DISTRACTOR_BANK).forEach(function (dk) {
      candidates = candidates.concat(DOMAIN_DISTRACTOR_BANK[dk]);
    });

    var distractors = [];
    var used = {};
    used[answerLow] = true;

    // Primera pasada: preferir términos que NO aparezcan ya en la misma frase
    var pass, c, cTrim, cLow;
    for (pass = 0; pass < 2 && distractors.length < 2; pass++) {
      for (var k = 0; k < candidates.length && distractors.length < 2; k++) {
        c = candidates[k];
        cTrim = String(c || "").trim();
        cLow = cTrim.toLowerCase();
        if (!cTrim || used[cLow]) continue;
        if (cLow.indexOf(answerLow) !== -1 || answerLow.indexOf(cLow) !== -1) continue;
        if (pass === 0 && ruleLow.indexOf(cLow) !== -1) continue;
        used[cLow] = true;
        distractors.push(cTrim);
      }
    }

    // Garantía absoluta de 2 distractores distintos
    var emergency = ["temperature: 0", "PostToolUse", "prompt global", "reintento ciego"];
    for (var e = 0; e < emergency.length && distractors.length < 2; e++) {
      var emLow = emergency[e].toLowerCase();
      if (!used[emLow]) {
        used[emLow] = true;
        distractors.push(emergency[e]);
      }
    }

    var baseSeed = (typeof seed === "number"
      ? seed
      : (hashString((q && q.id) || rule) ^ (Date.now() & 0xffff))) >>> 0;

    var choices = shuffleWithSeed([answer, distractors[0], distractors[1]], baseSeed);
    var correctChoiceIndex = choices.indexOf(answer);

    // Construir HTML seguro con el hueco resaltado
    var blankToken = "__MEM_BLANK_SLOT__";
    var maskedForHtml = maskedText.replace("______", blankToken);
    var formatted = formatInlineCodeHtml(maskedForHtml).replace(
      blankToken,
      '<span class="mem-cloze-blank" aria-label="espacio en blanco">______</span>'
    );

    return {
      domain: domain,
      answer: answer,
      maskedText: maskedText,
      maskedHtml: formatted,
      choices: choices,
      correctChoiceIndex: correctChoiceIndex
    };
  }

  function getDuelPair(q, seed) {
    var options = (q && Array.isArray(q.options)) ? q.options : [];
    var breakdown = (q && Array.isArray(q.optionBreakdown)) ? q.optionBreakdown : [];
    var correctIndex = (q && typeof q.correctIndex === "number" && q.correctIndex >= 0 && q.correctIndex < options.length)
      ? q.correctIndex
      : 0;

    // Seleccionar 1 distractor priorizando tag "Trampa"
    var trapCandidates = [];
    var fallbackCandidates = [];
    for (var i = 0; i < options.length; i++) {
      if (i === correctIndex) continue;
      var tag = breakdown[i] && breakdown[i].tag ? String(breakdown[i].tag) : "";
      if (/trampa/i.test(tag)) {
        trapCandidates.push(i);
      } else {
        fallbackCandidates.push(i);
      }
    }

    var baseSeed = (typeof seed === "number"
      ? seed
      : (hashString((q && q.id) || "duel") ^ (Date.now() & 0xffff))) >>> 0;

    var trapIndex = -1;
    if (trapCandidates.length > 0) {
      trapIndex = trapCandidates[baseSeed % trapCandidates.length];
    } else if (fallbackCandidates.length > 0) {
      trapIndex = fallbackCandidates[baseSeed % fallbackCandidates.length];
    } else {
      trapIndex = options.length > 1 ? ((correctIndex + 1) % options.length) : 0;
    }

    var correctItem = {
      optionIndex: correctIndex,
      text: String(options[correctIndex] || ""),
      isCorrect: true,
      tag: (breakdown[correctIndex] && breakdown[correctIndex].tag) || "Arquitectura correcta",
      reason: (breakdown[correctIndex] && breakdown[correctIndex].reason) || String((q && q.oneLineRule) || "")
    };

    var trapItem = {
      optionIndex: trapIndex,
      text: String(options[trapIndex] || ""),
      isCorrect: false,
      tag: (breakdown[trapIndex] && breakdown[trapIndex].tag) || "Distractor / Trampa",
      reason: (breakdown[trapIndex] && breakdown[trapIndex].reason) || "No resuelve la causa raíz del escenario."
    };

    var swap = (baseSeed & 1) === 1;
    var pair = swap ? [trapItem, correctItem] : [correctItem, trapItem];
    pair[0].label = "A";
    pair[1].label = "B";

    return {
      correctIndex: correctIndex,
      trapIndex: trapIndex,
      pair: pair
    };
  }

  /* --------------------------------------------------------------------------
   * 9. Helpers de Pista Graduada (Errorless Prompt Fading)
   * -------------------------------------------------------------------------- */
  function maskTokenHint(token) {
    var clean = String(token || "").trim();
    if (clean.length <= 2) return clean.charAt(0) + "·";
    var first = clean.charAt(0);
    var restLen = Math.min(8, clean.length - 1);
    var dots = "";
    for (var i = 0; i < restLen; i++) dots += "·";
    return first + dots + " (" + clean.length + " car.)";
  }

  function buildFlashHintHtml(q) {
    var rule = String((q && q.oneLineRule) || "").trim();
    var term = extractClozeTerm(rule);
    var words = rule.split(/\s+/).filter(Boolean);
    var lead = words.slice(0, Math.min(3, words.length)).join(" ");
    var maskedTerm = maskTokenHint(term);
    return (
      '<div class="mem-hint-box">' +
        '<div class="mem-hint-title">Pista graduada (sin penalización de lapso)</div>' +
        '<p class="mem-hint-line"><strong>Inicio:</strong> "' + escapeHtml(lead) + '…"</p>' +
        '<p class="mem-hint-line"><strong>Término clave:</strong> <code class="mem-inline-code">' + escapeHtml(maskedTerm) + "</code></p>" +
      "</div>"
    );
  }

  /* --------------------------------------------------------------------------
   * 10. Control del Sprint y Transiciones de Tarjeta
   * -------------------------------------------------------------------------- */
  function resetCardUi(entry, q) {
    var mode = (state.memory && state.memory.prefs && state.memory.prefs.mode) || "flash";
    var isRescueHint = Boolean(entry && entry.hintMode);
    var clozeSpec = (mode === "cloze" && q) ? getClozeSpec(q, getQuestions()) : null;
    var duelPair = (mode === "duel" && q) ? getDuelPair(q) : null;

    var eliminatedIndex = -1;
    if (isRescueHint && mode === "cloze" && clozeSpec) {
      eliminatedIndex = pickWrongChoiceIndex(clozeSpec);
    }

    state.cardUi = {
      revealed: false,
      hintUsed: isRescueHint,
      eliminatedIndex: eliminatedIndex,
      answered: false,
      chosenIndex: -1,
      wasCorrect: false,
      stemExpanded: false,
      clozeSpec: clozeSpec,
      duelPair: duelPair,
      lastRating: null,
      rescueScheduled: false
    };
  }

  function pickWrongChoiceIndex(clozeSpec) {
    if (!clozeSpec || !Array.isArray(clozeSpec.choices)) return -1;
    for (var i = 0; i < clozeSpec.choices.length; i++) {
      if (i !== clozeSpec.correctChoiceIndex) return i;
    }
    return -1;
  }

  function startNewSprint(customFilter) {
    refreshFromStorage();
    if (customFilter && VALID_FILTERS[customFilter]) {
      state.memory.prefs.filter = customFilter;
      saveMemoryState(state.memory);
    }

    var filter = state.memory.prefs.filter;
    var queue = buildSprintQueue({
      questions: getQuestions(),
      filter: filter,
      memory: state.memory,
      progress: state.progress,
      now: Date.now(),
      size: SPRINT_SIZE
    });

    state.sprint = {
      filter: filter,
      mode: state.memory.prefs.mode,
      queue: queue,
      index: 0,
      completed: false,
      initialSize: queue.length,
      hits: 0,
      hards: 0,
      lapses: 0,
      rescuesCleared: 0,
      rescueCounts: {}
    };

    if (queue.length > 0) {
      var firstQ = getQuestionById(queue[0].qId);
      resetCardUi(queue[0], firstQ);
    }
  }

  function ensureActiveSprint() {
    var questions = getQuestions();
    if (!questions.length) {
      state.sprint = null;
      return;
    }
    if (!state.sprint) {
      startNewSprint();
      return;
    }
    // Si la cola actual corresponde a una pregunta que existe y el modo cambió antes de responder, regenerar spec
    if (!state.sprint.completed && state.sprint.queue.length > 0 && state.sprint.index < state.sprint.queue.length) {
      var currentMode = state.memory.prefs.mode;
      if (state.sprint.mode !== currentMode) {
        state.sprint.mode = currentMode;
        var entry = state.sprint.queue[state.sprint.index];
        var q = getQuestionById(entry.qId);
        resetCardUi(entry, q);
      }
    }
  }

  function recordCardOutcome(rating) {
    if (!state.sprint || state.sprint.completed) return;
    var entry = state.sprint.queue[state.sprint.index];
    if (!entry) return;

    var now = Date.now();
    var prevCard = state.memory.cards[entry.qId] || null;
    var updated = applyLeitnerReview(prevCard, rating, now);
    state.memory.cards[entry.qId] = updated;

    var today = getTodayKey(now);
    if (state.memory.stats.todayKey !== today) {
      state.memory.stats.todayKey = today;
      state.memory.stats.reviewedToday = 0;
      state.memory.stats.sprintsToday = 0;
    }
    state.memory.stats.reviewedToday += 1;

    var rescueScheduled = false;
    if (rating === "forgot") {
      state.sprint.lapses += 1;
      var res = reinsertLapse(state.sprint.queue, state.sprint.index, entry.qId, state.sprint.rescueCounts);
      rescueScheduled = Boolean(res.inserted);
    } else if (rating === "hard") {
      state.sprint.hards += 1;
      if (entry.isRescue) state.sprint.rescuesCleared += 1;
    } else {
      state.sprint.hits += 1;
      if (entry.isRescue) state.sprint.rescuesCleared += 1;
    }

    state.cardUi.lastRating = rating;
    state.cardUi.rescueScheduled = rescueScheduled;
    saveMemoryState(state.memory);
  }

  function advanceSprintCard() {
    if (!state.sprint || state.sprint.completed) return;
    state.sprint.index += 1;
    if (state.sprint.index >= state.sprint.queue.length) {
      state.sprint.completed = true;
      var today = getTodayKey();
      if (state.memory.stats.todayKey !== today) {
        state.memory.stats.todayKey = today;
        state.memory.stats.reviewedToday = 0;
        state.memory.stats.sprintsToday = 0;
      }
      state.memory.stats.sprintsDone += 1;
      state.memory.stats.sprintsToday += 1;
      saveMemoryState(state.memory);
    } else {
      var nextEntry = state.sprint.queue[state.sprint.index];
      var nextQ = getQuestionById(nextEntry.qId);
      resetCardUi(nextEntry, nextQ);
    }
  }

  function computeLeitnerSummary(questions, memory, progress, nowMs) {
    var list = Array.isArray(questions) ? questions : getQuestions();
    var now = typeof nowMs === "number" ? nowMs : Date.now();
    var boxes = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    var unseen = 0;
    var dueNow = 0;
    var examMisses = 0;
    var mastered = 0;

    for (var i = 0; i < list.length; i++) {
      var q = list[i];
      if (!q) continue;
      var card = memory && memory.cards ? memory.cards[q.id] : null;
      var sig = getExamSignal(q.id, progress);
      if (sig.isPriorityMiss) examMisses += 1;

      if (!card) {
        unseen += 1;
        boxes[1] += 1;
        dueNow += 1;
      } else {
        var b = Math.max(1, Math.min(5, card.box || 1));
        boxes[b] += 1;
        if (card.nextDue <= now) dueNow += 1;
        if (b >= 4) mastered += 1;
      }
    }

    return {
      total: list.length,
      boxes: boxes,
      unseen: unseen,
      dueNow: dueNow,
      examMisses: examMisses,
      mastered: mastered
    };
  }

  /* --------------------------------------------------------------------------
   * 11. Inyección de Estilos Scoped (#memory-scoped-styles)
   *     Exclusivamente con tokens CSS de styles.css (dark & light themes)
   * -------------------------------------------------------------------------- */
  function injectStyles() {
    if (typeof document === "undefined") return;
    if (document.getElementById(STYLE_ID)) return;

    var css = [
      ".mem-root { display: flex; flex-direction: column; gap: 1.25rem; color: var(--text-primary); font-family: var(--font-sans); }",
      ".mem-card, .mem-panel { background: var(--bg-secondary); border: 1px solid var(--border); border-radius: var(--radius-lg); box-shadow: var(--shadow-card); }",
      ".mem-header { padding: 1.25rem 1.4rem; display: flex; flex-direction: column; gap: 1rem; }",
      ".mem-header-top { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: 1rem; }",
      ".mem-eyebrow { font-size: 0.72rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--accent); margin-bottom: 0.25rem; }",
      ".mem-title { font-family: var(--font-display); font-size: clamp(1.35rem, 2.5vw, 1.85rem); line-height: 1.2; margin: 0; color: var(--text-primary); }",
      ".mem-subtitle { font-size: 0.9rem; color: var(--text-secondary); margin: 0.35rem 0 0; max-width: 68ch; line-height: 1.45; }",
      ".mem-kpis { display: flex; flex-wrap: wrap; gap: 0.6rem; }",
      ".mem-kpi { background: var(--bg-elevated); border: 1px solid var(--border); border-radius: var(--radius-md); padding: 0.5rem 0.8rem; min-width: 108px; }",
      ".mem-kpi-val { font-size: 1.15rem; font-weight: 700; color: var(--text-primary); line-height: 1.2; font-family: var(--font-mono); }",
      ".mem-kpi-lbl { font-size: 0.72rem; color: var(--text-muted); margin-top: 0.12rem; }",
      ".mem-kpi--warn .mem-kpi-val { color: var(--warning); }",
      ".mem-kpi--danger .mem-kpi-val { color: var(--danger); }",
      ".mem-kpi--success .mem-kpi-val { color: var(--success); }",

      /* Leitner 5 Boxes Bar */
      ".mem-boxes { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 0.55rem; }",
      ".mem-box-pill { background: var(--bg-elevated); border: 1px solid var(--border); border-radius: var(--radius-md); padding: 0.6rem 0.7rem; display: flex; flex-direction: column; gap: 0.25rem; }",
      ".mem-box-head { display: flex; justify-content: space-between; align-items: baseline; gap: 0.3rem; }",
      ".mem-box-name { font-size: 0.76rem; font-weight: 700; color: var(--text-primary); }",
      ".mem-box-int { font-size: 0.68rem; color: var(--text-muted); font-family: var(--font-mono); }",
      ".mem-box-count { font-size: 1.15rem; font-weight: 700; font-family: var(--font-mono); color: var(--text-primary); }",
      ".mem-box-bar { height: 4px; border-radius: 999px; background: var(--border); overflow: hidden; }",
      ".mem-box-fill { height: 100%; border-radius: 999px; background: var(--accent); transition: width 0.25s ease; }",
      ".mem-box-pill[data-box='1'] .mem-box-fill { background: var(--danger); }",
      ".mem-box-pill[data-box='2'] .mem-box-fill { background: var(--warning); }",
      ".mem-box-pill[data-box='3'] .mem-box-fill { background: var(--info); }",
      ".mem-box-pill[data-box='4'] .mem-box-fill { background: var(--accent); }",
      ".mem-box-pill[data-box='5'] .mem-box-fill { background: var(--success); }",

      /* Controls Bar */
      ".mem-controls { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.85rem; padding-top: 0.9rem; border-top: 1px solid var(--border); }",
      ".mem-control-group { display: flex; flex-wrap: wrap; align-items: center; gap: 0.45rem; }",
      ".mem-group-label { font-size: 0.74rem; font-weight: 600; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.05em; margin-right: 0.2rem; }",
      ".mem-select { background: var(--bg-elevated); color: var(--text-primary); border: 1px solid var(--border-strong); border-radius: var(--radius-sm); padding: 0.48rem 0.75rem; font-size: 0.85rem; font-family: var(--font-sans); cursor: pointer; }",
      ".mem-select:focus-visible { outline: none; box-shadow: var(--focus-ring); }",
      ".mem-mode-tabs { display: inline-flex; flex-wrap: wrap; gap: 0.35rem; background: var(--bg-elevated); padding: 0.25rem; border-radius: var(--radius-md); border: 1px solid var(--border); }",
      ".mem-mode-btn { background: transparent; border: 1px solid transparent; color: var(--text-secondary); padding: 0.42rem 0.75rem; border-radius: var(--radius-sm); font-size: 0.82rem; font-weight: 600; cursor: pointer; font-family: var(--font-sans); transition: background 0.15s ease, color 0.15s ease; }",
      ".mem-mode-btn:hover { color: var(--text-primary); background: var(--bg-secondary); }",
      ".mem-mode-btn.is-active { background: var(--accent-soft); color: var(--accent); border-color: var(--accent); }",
      ".mem-mode-btn:focus-visible { outline: none; box-shadow: var(--focus-ring); }",

      /* Buttons */
      ".mem-btn { display: inline-flex; align-items: center; justify-content: center; gap: 0.4rem; padding: 0.58rem 1rem; border-radius: var(--radius-sm); font-size: 0.86rem; font-weight: 600; font-family: var(--font-sans); cursor: pointer; border: 1px solid var(--border-strong); background: var(--bg-elevated); color: var(--text-primary); transition: transform 0.1s ease, background 0.15s ease, border-color 0.15s ease; }",
      ".mem-btn:hover:not(:disabled) { border-color: var(--accent); background: var(--accent-soft); }",
      ".mem-btn:active:not(:disabled) { transform: translateY(1px); }",
      ".mem-btn:disabled { opacity: 0.45; cursor: not-allowed; }",
      ".mem-btn:focus-visible { outline: none; box-shadow: var(--focus-ring); }",
      ".mem-btn--primary { background: var(--accent); color: var(--bg-primary); border-color: var(--accent); }",
      ".mem-btn--primary:hover:not(:disabled) { background: var(--accent-hover); border-color: var(--accent-hover); color: var(--bg-primary); }",
      ".mem-btn--danger { background: var(--danger-soft); color: var(--danger); border-color: var(--danger); }",
      ".mem-btn--danger:hover:not(:disabled) { background: var(--danger); color: var(--bg-primary); }",
      ".mem-btn--warning { background: var(--warning-soft); color: var(--warning); border-color: var(--warning); }",
      ".mem-btn--warning:hover:not(:disabled) { background: var(--warning); color: var(--bg-primary); }",
      ".mem-btn--success { background: var(--success-soft); color: var(--success); border-color: var(--success); }",
      ".mem-btn--success:hover:not(:disabled) { background: var(--success); color: var(--bg-primary); }",
      ".mem-btn--ghost { background: transparent; border-color: var(--border); color: var(--text-secondary); padding: 0.4rem 0.72rem; font-size: 0.8rem; }",

      /* Sprint Stage */
      ".mem-sprint-shell { padding: 1.35rem 1.4rem; position: relative; overflow: hidden; border-top: 3px solid var(--mem-domain-color, var(--accent)); }",
      ".mem-sprint-progress { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.6rem; margin-bottom: 1rem; }",
      ".mem-progress-track { display: flex; align-items: center; gap: 0.3rem; flex: 1; min-width: 160px; max-width: 340px; }",
      ".mem-dot { height: 7px; flex: 1; border-radius: 999px; background: var(--border-strong); transition: background 0.2s ease; }",
      ".mem-dot.is-done { background: var(--success); }",
      ".mem-dot.is-current { background: var(--mem-domain-color, var(--accent)); }",
      ".mem-dot.is-rescue { background: var(--warning); }",
      ".mem-step-text { font-size: 0.8rem; font-family: var(--font-mono); color: var(--text-secondary); }",

      /* Badges */
      ".mem-badges { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; }",
      ".mem-badge { display: inline-flex; align-items: center; gap: 0.3rem; padding: 0.22rem 0.58rem; border-radius: 999px; font-size: 0.74rem; font-weight: 700; font-family: var(--font-mono); border: 1px solid var(--border-strong); background: var(--bg-elevated); color: var(--text-secondary); }",
      ".mem-badge--domain { border-color: var(--mem-domain-color, var(--accent)); color: var(--mem-domain-color, var(--accent)); }",
      ".mem-badge--rescue { background: var(--warning-soft); border-color: var(--warning); color: var(--warning); }",
      ".mem-badge--miss { background: var(--danger-soft); border-color: var(--danger); color: var(--danger); }",
      ".mem-badge--notebook { background: var(--info-soft); border-color: var(--info); color: var(--info); }",

      /* 4-Chunk Grid */
      ".mem-chunks { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.9rem; }",
      ".mem-chunk { background: var(--bg-elevated); border: 1px solid var(--border); border-radius: var(--radius-md); padding: 1rem 1.05rem; display: flex; flex-direction: column; gap: 0.55rem; }",
      ".mem-chunk--wide { grid-column: 1 / -1; }",
      ".mem-chunk-tag { font-size: 0.7rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.07em; color: var(--text-muted); }",
      ".mem-visual-anchor { display: flex; align-items: center; gap: 0.85rem; }",
      ".mem-svg-wrap { width: 52px; height: 52px; flex-shrink: 0; border-radius: var(--radius-md); display: flex; align-items: center; justify-content: center; background: var(--bg-secondary); border: 1px solid var(--mem-domain-color, var(--accent)); color: var(--mem-domain-color, var(--accent)); }",
      ".mem-metaphor { font-size: 1rem; font-weight: 700; color: var(--text-primary); margin: 0; line-height: 1.25; }",
      ".mem-visual-sub { font-size: 0.78rem; color: var(--text-muted); margin: 0.18rem 0 0; }",
      ".mem-scenario-name { font-size: 0.82rem; font-weight: 700; color: var(--mem-domain-color, var(--accent)); margin: 0; }",
      ".mem-trigger-text { font-size: 0.95rem; color: var(--text-primary); margin: 0; line-height: 1.45; }",

      /* Hidden / Revealed Rule */
      ".mem-rule-veil { border: 1px dashed var(--border-strong); border-radius: var(--radius-sm); padding: 1rem; text-align: center; background: var(--bg-secondary); display: flex; flex-direction: column; align-items: center; gap: 0.65rem; }",
      ".mem-veil-prompt { font-size: 0.9rem; color: var(--text-secondary); margin: 0; }",
      ".mem-rule-text { font-size: 1.04rem; line-height: 1.55; color: var(--text-primary); margin: 0; font-weight: 500; }",
      ".mem-inline-code { font-family: var(--font-mono); font-size: 0.88em; background: var(--bg-code); color: var(--code-text); border: 1px solid var(--code-border); padding: 0.08rem 0.36rem; border-radius: 5px; }",
      ".mem-hint-box { width: 100%; text-align: left; background: var(--warning-soft); border: 1px solid var(--warning); border-radius: var(--radius-sm); padding: 0.65rem 0.85rem; }",
      ".mem-hint-title { font-size: 0.72rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: var(--warning); margin-bottom: 0.28rem; }",
      ".mem-hint-line { font-size: 0.85rem; color: var(--text-primary); margin: 0.18rem 0; }",
      ".mem-trap-box { background: var(--danger-soft); border: 1px solid var(--danger); border-radius: var(--radius-sm); padding: 0.7rem 0.85rem; }",
      ".mem-trap-tag { font-size: 0.76rem; font-weight: 700; color: var(--danger); margin-bottom: 0.2rem; }",
      ".mem-trap-reason { font-size: 0.85rem; color: var(--text-primary); margin: 0; line-height: 1.42; }",
      ".mem-trap-muted { font-size: 0.84rem; color: var(--text-muted); margin: 0; font-style: italic; }",

      /* Action Row */
      ".mem-actions { display: flex; flex-wrap: wrap; gap: 0.6rem; margin-top: 1.05rem; align-items: center; justify-content: space-between; }",
      ".mem-rating-row { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.6rem; width: 100%; }",

      /* Cloze Mode */
      ".mem-cloze-sentence { font-size: 1.08rem; line-height: 1.65; color: var(--text-primary); margin: 0; background: var(--bg-secondary); border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 1rem 1.1rem; }",
      ".mem-cloze-blank { display: inline-block; min-width: 84px; text-align: center; font-family: var(--font-mono); font-weight: 700; color: var(--accent); background: var(--accent-soft); border-bottom: 2px solid var(--accent); border-radius: 4px; padding: 0 0.45rem; }",
      ".mem-chips { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.65rem; margin-top: 0.75rem; }",
      ".mem-chip { padding: 0.8rem 0.9rem; border-radius: var(--radius-md); border: 1px solid var(--border-strong); background: var(--bg-secondary); color: var(--text-primary); font-family: var(--font-mono); font-size: 0.88rem; font-weight: 600; cursor: pointer; text-align: center; transition: border-color 0.15s ease, background 0.15s ease, transform 0.1s ease; word-break: break-word; }",
      ".mem-chip:hover:not(:disabled) { border-color: var(--accent); background: var(--accent-soft); }",
      ".mem-chip:focus-visible { outline: none; box-shadow: var(--focus-ring); }",
      ".mem-chip.is-eliminated { opacity: 0.3; text-decoration: line-through; cursor: not-allowed; }",
      ".mem-chip.is-correct { background: var(--success-soft); border-color: var(--success); color: var(--success); }",
      ".mem-chip.is-wrong { background: var(--danger-soft); border-color: var(--danger); color: var(--danger); }",

      /* Duel 1 vs 1 Mode */
      ".mem-duel-stem { font-size: 0.94rem; line-height: 1.52; color: var(--text-primary); margin: 0; }",
      ".mem-duel-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.8rem; margin-top: 0.75rem; }",
      ".mem-duel-opt { text-align: left; display: flex; flex-direction: column; gap: 0.45rem; padding: 1rem; border-radius: var(--radius-md); border: 1px solid var(--border-strong); background: var(--bg-secondary); color: var(--text-primary); cursor: pointer; font-family: var(--font-sans); transition: border-color 0.15s ease, background 0.15s ease; }",
      ".mem-duel-opt:hover:not(:disabled) { border-color: var(--accent); background: var(--accent-soft); }",
      ".mem-duel-opt:focus-visible { outline: none; box-shadow: var(--focus-ring); }",
      ".mem-duel-opt.is-correct { background: var(--success-soft); border-color: var(--success); }",
      ".mem-duel-opt.is-wrong { background: var(--danger-soft); border-color: var(--danger); }",
      ".mem-duel-letter { display: inline-flex; width: 26px; height: 26px; align-items: center; justify-content: center; border-radius: 999px; font-family: var(--font-mono); font-size: 0.8rem; font-weight: 700; background: var(--bg-elevated); border: 1px solid var(--border-strong); color: var(--text-primary); }",
      ".mem-duel-text { font-size: 0.9rem; line-height: 1.46; color: var(--text-primary); }",

      /* Feedback Banner */
      ".mem-feedback { margin-top: 0.95rem; border-radius: var(--radius-md); padding: 0.9rem 1rem; border: 1px solid var(--border-strong); display: flex; flex-direction: column; gap: 0.45rem; }",
      ".mem-feedback--ok { background: var(--success-soft); border-color: var(--success); }",
      ".mem-feedback--warn { background: var(--warning-soft); border-color: var(--warning); }",
      ".mem-feedback--err { background: var(--danger-soft); border-color: var(--danger); }",
      ".mem-feedback-head { font-size: 0.88rem; font-weight: 700; color: var(--text-primary); }",
      ".mem-feedback-body { font-size: 0.86rem; line-height: 1.48; color: var(--text-primary); margin: 0; }",
      ".mem-contrast-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.65rem; margin-top: 0.35rem; }",
      ".mem-contrast-item { background: var(--bg-secondary); border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 0.65rem 0.75rem; }",
      ".mem-contrast-item--ok { border-color: var(--success); }",
      ".mem-contrast-item--err { border-color: var(--danger); }",
      ".mem-contrast-tag { font-size: 0.74rem; font-weight: 700; margin-bottom: 0.2rem; }",
      ".mem-contrast-item--ok .mem-contrast-tag { color: var(--success); }",
      ".mem-contrast-item--err .mem-contrast-tag { color: var(--danger); }",
      ".mem-contrast-text { font-size: 0.82rem; color: var(--text-secondary); margin: 0; line-height: 1.4; }",

      /* Sprint Completed / Empty */
      ".mem-summary { padding: 1.8rem 1.4rem; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 0.9rem; }",
      ".mem-summary-title { font-family: var(--font-display); font-size: 1.5rem; margin: 0; color: var(--text-primary); }",
      ".mem-summary-sub { font-size: 0.92rem; color: var(--text-secondary); margin: 0; max-width: 56ch; }",
      ".mem-summary-stats { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.75rem; margin: 0.35rem 0; }",

      /* Details (Science Guide & External Anchor Map) */
      ".mem-details { background: var(--bg-secondary); border: 1px solid var(--border); border-radius: var(--radius-lg); overflow: hidden; }",
      ".mem-details > summary { list-style: none; cursor: pointer; padding: 1rem 1.3rem; font-weight: 700; font-size: 0.95rem; color: var(--text-primary); display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; }",
      ".mem-details > summary::-webkit-details-marker { display: none; }",
      ".mem-details > summary:hover { background: var(--bg-elevated); }",
      ".mem-details-body { padding: 0 1.3rem 1.25rem; border-top: 1px solid var(--border); }",
      ".mem-science-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 0.75rem; margin-top: 1rem; }",
      ".mem-science-item { background: var(--bg-elevated); border: 1px solid var(--border); border-radius: var(--radius-md); padding: 0.85rem 0.95rem; }",
      ".mem-science-head { display: flex; align-items: baseline; gap: 0.45rem; margin-bottom: 0.25rem; }",
      ".mem-science-num { font-family: var(--font-mono); font-size: 0.76rem; font-weight: 700; color: var(--accent); }",
      ".mem-science-title { font-size: 0.88rem; font-weight: 700; color: var(--text-primary); }",
      ".mem-science-ref { font-size: 0.72rem; color: var(--text-muted); margin-bottom: 0.35rem; font-family: var(--font-mono); }",
      ".mem-science-desc { font-size: 0.83rem; color: var(--text-secondary); margin: 0; line-height: 1.42; }",
      ".mem-antipatterns { margin-top: 0.95rem; display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 0.6rem; }",
      ".mem-ap-pill { background: var(--danger-soft); border: 1px solid var(--danger); border-radius: var(--radius-sm); padding: 0.6rem 0.75rem; font-size: 0.8rem; color: var(--text-primary); }",
      ".mem-ap-pill strong { color: var(--danger); display: block; margin-bottom: 0.12rem; }",

      /* External Anchor Map (60 Rules) */
      ".mem-anchor-toolbar { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; justify-content: space-between; margin: 1rem 0 0.8rem; }",
      ".mem-search { flex: 1; min-width: 210px; background: var(--bg-elevated); color: var(--text-primary); border: 1px solid var(--border-strong); border-radius: var(--radius-sm); padding: 0.5rem 0.8rem; font-size: 0.86rem; font-family: var(--font-sans); }",
      ".mem-search:focus-visible { outline: none; box-shadow: var(--focus-ring); }",
      ".mem-domain-pills { display: flex; flex-wrap: wrap; gap: 0.35rem; }",
      ".mem-pill-btn { background: var(--bg-elevated); border: 1px solid var(--border); color: var(--text-secondary); padding: 0.34rem 0.62rem; border-radius: 999px; font-size: 0.75rem; font-weight: 700; font-family: var(--font-mono); cursor: pointer; }",
      ".mem-pill-btn.is-active { background: var(--accent-soft); border-color: var(--accent); color: var(--accent); }",
      ".mem-anchor-count { font-size: 0.76rem; color: var(--text-muted); font-family: var(--font-mono); margin-bottom: 0.5rem; }",
      ".mem-anchor-table-wrap { overflow-x: auto; border: 1px solid var(--border); border-radius: var(--radius-md); }",
      ".mem-anchor-table { width: 100%; border-collapse: collapse; font-size: 0.84rem; }",
      ".mem-anchor-table th { text-align: left; padding: 0.58rem 0.75rem; background: var(--bg-elevated); color: var(--text-muted); font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.05em; border-bottom: 1px solid var(--border); }",
      ".mem-anchor-table td { padding: 0.58rem 0.75rem; border-bottom: 1px solid var(--border); vertical-align: top; color: var(--text-primary); line-height: 1.42; }",
      ".mem-anchor-table tr:last-child td { border-bottom: none; }",
      ".mem-anchor-id { font-family: var(--font-mono); font-weight: 700; white-space: nowrap; color: var(--text-secondary); }",
      ".mem-anchor-dom { font-family: var(--font-mono); font-weight: 700; white-space: nowrap; }",
      ".mem-anchor-box { font-family: var(--font-mono); white-space: nowrap; font-size: 0.76rem; }",

      "@media (max-width: 780px) {",
      "  .mem-boxes { grid-template-columns: repeat(2, minmax(0, 1fr)); }",
      "  .mem-chunks, .mem-chips, .mem-duel-grid, .mem-contrast-grid, .mem-rating-row { grid-template-columns: 1fr; }",
      "  .mem-header, .mem-sprint-shell { padding: 1rem; }",
      "}"
    ].join("\n");

    var styleEl = document.createElement("style");
    styleEl.id = STYLE_ID;
    styleEl.textContent = css;
    (document.head || document.documentElement).appendChild(styleEl);
  }

  /* --------------------------------------------------------------------------
   * 12. Renderers HTML (Cabeza, Modos 1/2/3, Cierre, Ciencia, Mapa 60 Reglas)
   * -------------------------------------------------------------------------- */
  function renderHeaderHtml(summary) {
    var prefs = state.memory.prefs;
    var stats = state.memory.stats;
    var domains = getDomainsMeta();

    var boxHtml = "";
    for (var b = 1; b <= 5; b++) {
      var cnt = summary.boxes[b] || 0;
      var pct = summary.total > 0 ? Math.round((cnt / summary.total) * 100) : 0;
      boxHtml += (
        '<div class="mem-box-pill" data-box="' + b + '">' +
          '<div class="mem-box-head">' +
            '<span class="mem-box-name">Caja ' + b + "</span>" +
            '<span class="mem-box-int">' + escapeHtml(LEITNER_LABELS[b]) + "</span>" +
          "</div>" +
          '<div class="mem-box-count">' + cnt + "</div>" +
          '<div class="mem-box-bar"><div class="mem-box-fill" style="width:' + pct + '%"></div></div>' +
        "</div>"
      );
    }

    var filterOptions = [
      { value: "ALL", label: "Intercalado Global (60 reglas · Rohrer)" },
      { value: "MISSED", label: "Solo Mis Fallos y Lapsos (" + summary.examMisses + " del simulador)" }
    ];
    for (var d = 0; d < domains.length; d++) {
      filterOptions.push({
        value: domains[d].code,
        label: domains[d].code + " · " + domains[d].title + " (" + domains[d].weight + "%)"
      });
    }

    var selectHtml = '<select class="mem-select" data-mem-action="change-filter" aria-label="Filtro de dominio">';
    for (var f = 0; f < filterOptions.length; f++) {
      var opt = filterOptions[f];
      selectHtml += '<option value="' + escapeHtml(opt.value) + '"' + (prefs.filter === opt.value ? " selected" : "") + ">" + escapeHtml(opt.label) + "</option>";
    }
    selectHtml += "</select>";

    var modes = [
      { id: "flash", label: "4 Chunks Visual" },
      { id: "cloze", label: "Cloze Activo" },
      { id: "duel", label: "Duelo 1 vs 1" }
    ];
    var modeBtns = "";
    for (var m = 0; m < modes.length; m++) {
      var isAct = prefs.mode === modes[m].id;
      modeBtns += '<button type="button" class="mem-mode-btn' + (isAct ? " is-active" : "") + '" data-mem-action="set-mode" data-mode="' + modes[m].id + '" aria-pressed="' + (isAct ? "true" : "false") + '">' + escapeHtml(modes[m].label) + "</button>";
    }

    return (
      '<section class="mem-card mem-header" aria-label="Resumen de Memoria Activa">' +
        '<div class="mem-header-top">' +
          "<div>" +
            '<div class="mem-eyebrow">Sistema Cognitivo Leitner · Memoria de Trabajo Protegida</div>' +
            '<h2 class="mem-title">Entrenador de Memoria Activa CCAR-F</h2>' +
            '<p class="mem-subtitle">Micro-sprints de 7 tarjetas con recuperación activa, doble codificación visual, intercalado forzado y rescate automático a +2 turnos ante cualquier olvido.</p>' +
          "</div>" +
          '<div class="mem-kpis">' +
            '<div class="mem-kpi mem-kpi--warn"><div class="mem-kpi-val">' + summary.dueNow + '</div><div class="mem-kpi-lbl">Pendientes hoy</div></div>' +
            '<div class="mem-kpi mem-kpi--danger"><div class="mem-kpi-val">' + summary.examMisses + '</div><div class="mem-kpi-lbl">Fallos simulador</div></div>' +
            '<div class="mem-kpi mem-kpi--success"><div class="mem-kpi-val">' + summary.mastered + "/" + summary.total + '</div><div class="mem-kpi-lbl">Dominadas (C4-5)</div></div>' +
            '<div class="mem-kpi"><div class="mem-kpi-val">' + (stats.sprintsToday || 0) + '</div><div class="mem-kpi-lbl">Sprints hoy (' + (stats.reviewedToday || 0) + ' rep.)</div></div>' +
          "</div>" +
        "</div>" +
        '<div class="mem-boxes" aria-label="Distribución en 5 Cajas Leitner">' + boxHtml + "</div>" +
        '<div class="mem-controls">' +
          '<div class="mem-control-group">' +
            '<span class="mem-group-label">Pool</span>' +
            selectHtml +
          "</div>" +
          '<div class="mem-control-group">' +
            '<span class="mem-group-label">Modo</span>' +
            '<div class="mem-mode-tabs" role="group" aria-label="Modo cognitivo">' + modeBtns + "</div>" +
          "</div>" +
          '<button type="button" class="mem-btn mem-btn--primary" data-mem-action="start-sprint">Iniciar Micro-Sprint (7)</button>' +
        "</div>" +
      "</section>"
    );
  }

  function renderSprintProgressHtml(sprint, q, entry) {
    var dom = getDomainMeta(q.domain);
    var card = state.memory.cards[q.id];
    var boxNum = card ? card.box : 1;
    var sig = getExamSignal(q.id, state.progress);

    var dots = "";
    for (var i = 0; i < sprint.queue.length; i++) {
      var cls = "mem-dot";
      if (i < sprint.index) cls += " is-done";
      else if (i === sprint.index) cls += sprint.queue[i].isRescue ? " is-rescue" : " is-current";
      else if (sprint.queue[i].isRescue) cls += " is-rescue";
      dots += '<span class="' + cls + '" aria-hidden="true"></span>';
    }

    var badges =
      '<span class="mem-badge mem-badge--domain">' + escapeHtml(dom.code) + " · " + dom.weight + "%</span>" +
      '<span class="mem-badge">' + escapeHtml(q.id) + "</span>" +
      '<span class="mem-badge">Caja ' + boxNum + " (" + escapeHtml(LEITNER_LABELS[boxNum]) + ")</span>";

    if (entry.isRescue) {
      badges += '<span class="mem-badge mem-badge--rescue">Rescate +2 · Pista activa</span>';
    }
    if (sig.lastWrong || sig.wrongCount > 0) {
      badges += '<span class="mem-badge mem-badge--miss">Fallo Simulador</span>';
    } else if (sig.inNotebook) {
      badges += '<span class="mem-badge mem-badge--notebook">Cuaderno</span>';
    }

    return (
      '<div class="mem-sprint-progress">' +
        '<div class="mem-badges">' + badges + "</div>" +
        '<div class="mem-progress-track" aria-label="Progreso del micro-sprint">' + dots + "</div>" +
        '<span class="mem-step-text">Tarjeta ' + (sprint.index + 1) + " / " + sprint.queue.length + "</span>" +
      "</div>"
    );
  }

  function renderFlashModeHtml(q, entry) {
    var ui = state.cardUi;
    var visual = getMnemonicVisual(q);
    var trig = getShortTrigger(q);
    var trap = getPrimaryTrapBreakdown(q);
    var showTrap = ui.revealed || ui.hintUsed;

    var chunk3Inner = "";
    if (!ui.revealed) {
      chunk3Inner =
        '<div class="mem-rule-veil">' +
          '<p class="mem-veil-prompt">Recupera mentalmente la regla antes de revelarla (Testing Effect).</p>' +
          (ui.hintUsed ? buildFlashHintHtml(q) : "") +
          '<div style="display:flex;flex-wrap:wrap;gap:0.55rem;justify-content:center;">' +
            (!ui.hintUsed
              ? '<button type="button" class="mem-btn" data-mem-action="flash-hint">Dar Pista (sin error)</button>'
              : "") +
            '<button type="button" class="mem-btn mem-btn--primary" data-mem-action="flash-reveal">Revelar regla</button>' +
          "</div>" +
        "</div>";
    } else {
      chunk3Inner = '<p class="mem-rule-text">' + formatInlineCodeHtml(q.oneLineRule) + "</p>";
    }

    var chunk4Inner = showTrap
      ? '<div class="mem-trap-box"><div class="mem-trap-tag">' + escapeHtml(trap.tag) + '</div><p class="mem-trap-reason">' + escapeHtml(trap.reason) + "</p></div>"
      : '<p class="mem-trap-muted">Se desbloquea al pedir pista o revelar la regla para no sesgar tu evocación.</p>';

    var bottomActions = "";
    if (ui.revealed) {
      bottomActions =
        '<div class="mem-actions">' +
          '<div class="mem-rating-row">' +
            '<button type="button" class="mem-btn mem-btn--danger" data-mem-action="rate-flash" data-rating="forgot">Olvidé · +2 turnos</button>' +
            '<button type="button" class="mem-btn mem-btn--warning" data-mem-action="rate-flash" data-rating="hard">Dudé / Con pista · 10 min</button>' +
            '<button type="button" class="mem-btn mem-btn--success" data-mem-action="rate-flash" data-rating="good">Lo recordé · Subir Caja</button>' +
          "</div>" +
        "</div>";
    }

    return (
      '<div class="mem-chunks">' +
        '<div class="mem-chunk">' +
          '<div class="mem-chunk-tag">Chunk 1 · Ancla Visual (Doble Codificación)</div>' +
          '<div class="mem-visual-anchor">' +
            '<div class="mem-svg-wrap">' + visual.svg + "</div>" +
            "<div>" +
              '<p class="mem-metaphor">' + escapeHtml(visual.metaphor) + "</p>" +
              '<p class="mem-visual-sub">' + escapeHtml(visual.label) + (entry.isRescue ? " · Refuerzo activo" : "") + "</p>" +
            "</div>" +
          "</div>" +
        "</div>" +
        '<div class="mem-chunk">' +
          '<div class="mem-chunk-tag">Chunk 2 · Disparador Corto</div>' +
          '<p class="mem-scenario-name">' + escapeHtml(trig.scenario) + "</p>" +
          '<p class="mem-trigger-text">' + escapeHtml(trig.trigger) + "</p>" +
        "</div>" +
        '<div class="mem-chunk mem-chunk--wide">' +
          '<div class="mem-chunk-tag">Chunk 3 · Regla Clave (Recuperación Activa)</div>' +
          chunk3Inner +
        "</div>" +
        '<div class="mem-chunk mem-chunk--wide">' +
          '<div class="mem-chunk-tag">Chunk 4 · Anti-Patrón a Descartar</div>' +
          chunk4Inner +
        "</div>" +
      "</div>" +
      bottomActions
    );
  }

  function renderClozeModeHtml(q, entry) {
    var ui = state.cardUi;
    var visual = getMnemonicVisual(q);
    var spec = ui.clozeSpec || getClozeSpec(q, getQuestions());
    ui.clozeSpec = spec;

    var chipsHtml = "";
    for (var i = 0; i < spec.choices.length; i++) {
      var cls = "mem-chip";
      var disabled = ui.answered;
      if (!ui.answered && ui.eliminatedIndex === i) {
        cls += " is-eliminated";
        disabled = true;
      }
      if (ui.answered) {
        if (i === spec.correctChoiceIndex) cls += " is-correct";
        else if (i === ui.chosenIndex) cls += " is-wrong";
      }
      chipsHtml +=
        '<button type="button" class="' + cls + '" data-mem-action="choose-cloze" data-choice="' + i + '"' + (disabled ? " disabled" : "") + ">" +
          escapeHtml(spec.choices[i]) +
        "</button>";
    }

    var hintPanel = "";
    if (ui.hintUsed && !ui.answered) {
      hintPanel =
        '<div class="mem-hint-box" style="margin-top:0.65rem;">' +
          '<div class="mem-hint-title">Pista sin error activada</div>' +
          '<p class="mem-hint-line">Se descartó 1 distractor. El término bisagra empieza por <code class="mem-inline-code">' + escapeHtml(maskTokenHint(spec.answer)) + "</code>.</p>" +
        "</div>";
    }

    var feedbackHtml = "";
    if (ui.answered) {
      var fbClass = ui.wasCorrect
        ? (ui.hintUsed ? "mem-feedback--warn" : "mem-feedback--ok")
        : "mem-feedback--err";
      var fbTitle = ui.wasCorrect
        ? (ui.hintUsed ? "Correcto con pista · Repaso en 10 min" : "Correcto · Sube de Caja Leitner")
        : (ui.rescueScheduled
            ? "Lapso registrado · Caja 1 y re-inyección a +2 turnos con pista"
            : "Lapso registrado · Regresa a Caja 1 (10 min)");

      feedbackHtml =
        '<div class="mem-feedback ' + fbClass + '" role="status">' +
          '<div class="mem-feedback-head">' + escapeHtml(fbTitle) + "</div>" +
          '<p class="mem-feedback-body">' + formatInlineCodeHtml(q.oneLineRule) + "</p>" +
        "</div>" +
        '<div class="mem-actions">' +
          "<span></span>" +
          '<button type="button" class="mem-btn mem-btn--primary" data-mem-action="next-card">' +
            (state.sprint.index + 1 >= state.sprint.queue.length ? "Ver resumen del sprint →" : "Siguiente tarjeta →") +
          "</button>" +
        "</div>";
    } else {
      feedbackHtml =
        '<div class="mem-actions">' +
          (!ui.hintUsed
            ? '<button type="button" class="mem-btn" data-mem-action="cloze-hint">Pista sin error (elimina 1 distractor)</button>'
            : '<span class="mem-step-text">Pista aplicada' + (entry.isRescue ? " (Rescate +2)" : "") + "</span>") +
        "</div>";
    }

    return (
      '<div class="mem-chunks">' +
        '<div class="mem-chunk mem-chunk--wide">' +
          '<div class="mem-visual-anchor">' +
            '<div class="mem-svg-wrap">' + visual.svg + "</div>" +
            "<div>" +
              '<div class="mem-chunk-tag">Modo Cloze Activo · Efecto de Generación</div>' +
              '<p class="mem-scenario-name">' + escapeHtml(q.scenario || "Regla CCAR-F") + " · " + escapeHtml(visual.metaphor) + "</p>" +
            "</div>" +
          "</div>" +
          '<p class="mem-cloze-sentence">' + spec.maskedHtml + "</p>" +
          hintPanel +
          '<div class="mem-chips" role="group" aria-label="Opciones Cloze">' + chipsHtml + "</div>" +
        "</div>" +
      "</div>" +
      feedbackHtml
    );
  }

  function renderDuelModeHtml(q, entry) {
    var ui = state.cardUi;
    var visual = getMnemonicVisual(q);
    var duel = ui.duelPair || getDuelPair(q);
    ui.duelPair = duel;

    var rawStem = String(q.stem || "").replace(/\s+/g, " ").trim();
    var needsExpand = rawStem.length > 220;
    var displayStem = (needsExpand && !ui.stemExpanded) ? truncateChars(rawStem, 220) : rawStem;

    var hintPanel = "";
    if (ui.hintUsed && !ui.answered) {
      var trapItem = duel.pair[0].isCorrect ? duel.pair[1] : duel.pair[0];
      hintPanel =
        '<div class="mem-hint-box" style="margin-top:0.55rem;">' +
          '<div class="mem-hint-title">Pista causal sin error</div>' +
          '<p class="mem-hint-line"><strong>Ancla:</strong> ' + escapeHtml(visual.metaphor) + '. <strong>Rechaza el patrón:</strong> ' + escapeHtml(trapItem.tag) + ".</p>" +
        "</div>";
    }

    var optsHtml = "";
    for (var i = 0; i < duel.pair.length; i++) {
      var item = duel.pair[i];
      var cls = "mem-duel-opt";
      if (ui.answered) {
        if (item.isCorrect) cls += " is-correct";
        else if (ui.chosenIndex === i) cls += " is-wrong";
      }
      optsHtml +=
        '<button type="button" class="' + cls + '" data-mem-action="choose-duel" data-choice="' + i + '"' + (ui.answered ? " disabled" : "") + ">" +
          '<span class="mem-duel-letter">' + escapeHtml(item.label) + "</span>" +
          '<span class="mem-duel-text">' + formatInlineCodeHtml(item.text) + "</span>" +
        "</button>";
    }

    var footerHtml = "";
    if (ui.answered) {
      var okItem = duel.pair[0].isCorrect ? duel.pair[0] : duel.pair[1];
      var badItem = duel.pair[0].isCorrect ? duel.pair[1] : duel.pair[0];
      var fbClass = ui.wasCorrect
        ? (ui.hintUsed ? "mem-feedback--warn" : "mem-feedback--ok")
        : "mem-feedback--err";
      var fbTitle = ui.wasCorrect
        ? (ui.hintUsed ? "Acertaste con pista · Repaso en 10 min" : "Contraste superado · Sube de Caja Leitner")
        : (ui.rescueScheduled
            ? "Trampa detectada tarde · Caja 1 y rescate en +2 turnos"
            : "Trampa detectada tarde · Regresa a Caja 1");

      footerHtml =
        '<div class="mem-feedback ' + fbClass + '" role="status">' +
          '<div class="mem-feedback-head">' + escapeHtml(fbTitle) + "</div>" +
          '<p class="mem-feedback-body"><strong>Regla:</strong> ' + formatInlineCodeHtml(q.oneLineRule) + "</p>" +
          '<div class="mem-contrast-grid">' +
            '<div class="mem-contrast-item mem-contrast-item--ok">' +
              '<div class="mem-contrast-tag">' + escapeHtml(okItem.label + " · " + okItem.tag) + "</div>" +
              '<p class="mem-contrast-text">' + escapeHtml(okItem.reason) + "</p>" +
            "</div>" +
            '<div class="mem-contrast-item mem-contrast-item--err">' +
              '<div class="mem-contrast-tag">' + escapeHtml(badItem.label + " · " + badItem.tag) + "</div>" +
              '<p class="mem-contrast-text">' + escapeHtml(badItem.reason) + "</p>" +
            "</div>" +
          "</div>" +
        "</div>" +
        '<div class="mem-actions">' +
          "<span></span>" +
          '<button type="button" class="mem-btn mem-btn--primary" data-mem-action="next-card">' +
            (state.sprint.index + 1 >= state.sprint.queue.length ? "Ver resumen del sprint →" : "Siguiente tarjeta →") +
          "</button>" +
        "</div>";
    } else {
      footerHtml =
        '<div class="mem-actions">' +
          (!ui.hintUsed
            ? '<button type="button" class="mem-btn" data-mem-action="duel-hint">Pista causal (sin error)</button>'
            : '<span class="mem-step-text">Pista activa' + (entry.isRescue ? " (Rescate +2)" : "") + "</span>") +
        "</div>";
    }

    return (
      '<div class="mem-chunks">' +
        '<div class="mem-chunk mem-chunk--wide">' +
          '<div class="mem-visual-anchor">' +
            '<div class="mem-svg-wrap">' + visual.svg + "</div>" +
            "<div>" +
              '<div class="mem-chunk-tag">Modo Duelo Causal 1 vs 1 · Arquitecto vs Trampa</div>' +
              '<p class="mem-scenario-name">' + escapeHtml(q.domain) + " · " + escapeHtml(q.scenario || "Escenario") + "</p>" +
            "</div>" +
          "</div>" +
          '<p class="mem-duel-stem">' + formatInlineCodeHtml(displayStem) + "</p>" +
          (needsExpand
            ? '<div><button type="button" class="mem-btn mem-btn--ghost" data-mem-action="toggle-stem">' + (ui.stemExpanded ? "Condensar enunciado" : "Ver enunciado completo") + "</button></div>"
            : "") +
          hintPanel +
          '<div class="mem-duel-grid" role="group" aria-label="Duelo 1 contra 1">' + optsHtml + "</div>" +
        "</div>" +
      "</div>" +
      footerHtml
    );
  }

  function renderSprintAreaHtml() {
    var sprint = state.sprint;
    if (!sprint || !sprint.queue.length) {
      var isMissed = state.memory && state.memory.prefs && state.memory.prefs.filter === "MISSED";
      return (
        '<section class="mem-card mem-summary">' +
          '<h3 class="mem-summary-title">' + (isMissed ? "Sin fallos pendientes registrados" : "Banco de preguntas no disponible") + "</h3>" +
          '<p class="mem-summary-sub">' +
            (isMissed
              ? "Todavía no tienes fallos en el Simulador ni lapsos en Caja 1. Lanza un micro-sprint de Intercalado Global para empezar a llenar tus Cajas Leitner."
              : "No se encontraron preguntas en window.CCARF_QUESTIONS.") +
          "</p>" +
          (isMissed
            ? '<button type="button" class="mem-btn mem-btn--primary" data-mem-action="switch-all-sprint">Iniciar Intercalado Global (7)</button>'
            : "") +
        "</section>"
      );
    }

    if (sprint.completed) {
      var totalActions = sprint.hits + sprint.hards + sprint.lapses;
      var accuracy = totalActions > 0 ? Math.round((sprint.hits / totalActions) * 100) : 100;
      return (
        '<section class="mem-card mem-summary" aria-label="Micro-sprint completado">' +
          '<div class="mem-eyebrow">Cierre Cognitivo · Consolidación Protegida</div>' +
          '<h3 class="mem-summary-title">Micro-sprint completado</h3>' +
          '<p class="mem-summary-sub">Terminaste una sesión corta de alta retención. Tomar una pausa breve de 2–5 minutos permite consolidar las trazas recién recuperadas.</p>' +
          '<div class="mem-summary-stats">' +
            '<div class="mem-kpi mem-kpi--success"><div class="mem-kpi-val">' + sprint.hits + '</div><div class="mem-kpi-lbl">Recordadas (↑ Caja)</div></div>' +
            '<div class="mem-kpi mem-kpi--warn"><div class="mem-kpi-val">' + sprint.hards + '</div><div class="mem-kpi-lbl">Con pista (10 min)</div></div>' +
            '<div class="mem-kpi mem-kpi--danger"><div class="mem-kpi-val">' + sprint.lapses + '</div><div class="mem-kpi-lbl">Lapsos (+2 rescatados: ' + sprint.rescuesCleared + ')</div></div>' +
            '<div class="mem-kpi"><div class="mem-kpi-val">' + accuracy + '%</div><div class="mem-kpi-lbl">Retención limpia</div></div>' +
          "</div>" +
          '<div style="display:flex;flex-wrap:wrap;gap:0.65rem;justify-content:center;margin-top:0.35rem;">' +
            '<button type="button" class="mem-btn mem-btn--primary" data-mem-action="start-sprint">Nuevo Sprint de 7</button>' +
            '<button type="button" class="mem-btn" data-mem-action="rest-pause">Descansar (ver mapa de anclas)</button>' +
          "</div>" +
        "</section>"
      );
    }

    var entry = sprint.queue[sprint.index];
    var q = getQuestionById(entry.qId);
    if (!q) {
      return '<section class="mem-card mem-summary"><p class="mem-summary-sub">Tarjeta no encontrada.</p></section>';
    }

    var dom = getDomainMeta(q.domain);
    var mode = state.memory.prefs.mode;
    var bodyHtml = "";
    if (mode === "cloze") {
      bodyHtml = renderClozeModeHtml(q, entry);
    } else if (mode === "duel") {
      bodyHtml = renderDuelModeHtml(q, entry);
    } else {
      bodyHtml = renderFlashModeHtml(q, entry);
    }

    return (
      '<section class="mem-card mem-sprint-shell" style="--mem-domain-color: var(' + dom.colorVar + ');" aria-label="Tarjeta activa del micro-sprint">' +
        renderSprintProgressHtml(sprint, q, entry) +
        bodyHtml +
      "</section>"
    );
  }

  function renderScienceDetailsHtml() {
    var cards = "";
    for (var i = 0; i < SCIENCE_PRINCIPLES.length; i++) {
      var p = SCIENCE_PRINCIPLES[i];
      cards +=
        '<article class="mem-science-item">' +
          '<div class="mem-science-head"><span class="mem-science-num">' + escapeHtml(p.num) + '</span><span class="mem-science-title">' + escapeHtml(p.title) + "</span></div>" +
          '<div class="mem-science-ref">' + escapeHtml(p.ref) + "</div>" +
          '<p class="mem-science-desc">' + escapeHtml(p.desc) + "</p>" +
        "</article>";
    }

    var aps = "";
    for (var j = 0; j < ANTI_PATTERNS.length; j++) {
      aps +=
        '<div class="mem-ap-pill">' +
          "<strong>Evita: " + escapeHtml(ANTI_PATTERNS[j].label) + "</strong>" +
          escapeHtml(ANTI_PATTERNS[j].fix) +
        "</div>";
    }

    return (
      '<details class="mem-details" data-mem-details="science"' + (state.scienceOpen ? " open" : "") + ">" +
        '<summary><span>Base Científica · 7 Principios Cognitivos y 4 Anti-Patrones</span><span class="mem-step-text">Desplegar / ocultar</span></summary>' +
        '<div class="mem-details-body">' +
          '<div class="mem-science-grid">' + cards + "</div>" +
          '<div class="mem-antipatterns">' + aps + "</div>" +
        "</div>" +
      "</details>"
    );
  }

  function renderAnchorRowsHtml() {
    var questions = getQuestions();
    var query = String(state.anchorQuery || "").trim().toLowerCase();
    var domFilter = state.anchorDomain || "ALL";
    var rows = [];

    for (var i = 0; i < questions.length; i++) {
      var q = questions[i];
      if (!q) continue;
      if (domFilter !== "ALL" && q.domain !== domFilter) continue;
      if (query) {
        var hay = (String(q.id) + " " + String(q.domain) + " " + String(q.scenario || "") + " " + String(q.oneLineRule || "")).toLowerCase();
        if (hay.indexOf(query) === -1) continue;
      }
      var card = state.memory && state.memory.cards ? state.memory.cards[q.id] : null;
      var boxNum = card ? card.box : 1;
      var dom = getDomainMeta(q.domain);
      var sig = getExamSignal(q.id, state.progress);
      var missTag = sig.isPriorityMiss ? ' <span class="mem-badge mem-badge--miss">Prioritario</span>' : "";
      rows.push(
        "<tr>" +
          '<td class="mem-anchor-id">' + escapeHtml(q.id) + "</td>" +
          '<td class="mem-anchor-dom" style="color:var(' + dom.colorVar + ');">' + escapeHtml(q.domain) + "</td>" +
          "<td>" + formatInlineCodeHtml(q.oneLineRule) + missTag + "</td>" +
          '<td class="mem-anchor-box"><span class="mem-badge">Caja ' + boxNum + "</span></td>" +
        "</tr>"
      );
    }

    var body = rows.length
      ? rows.join("")
      : '<tr><td colspan="4" style="color:var(--text-muted);text-align:center;padding:1rem;">Sin reglas que coincidan con el filtro actual.</td></tr>';

    return (
      '<div class="mem-anchor-count">Mostrando ' + rows.length + " de " + questions.length + " reglas ancla</div>" +
      '<div class="mem-anchor-table-wrap">' +
        '<table class="mem-anchor-table">' +
          "<thead><tr><th>ID</th><th>Dominio</th><th>Regla en 1 línea</th><th>Caja</th></tr></thead>" +
          "<tbody>" + body + "</tbody>" +
        "</table>" +
      "</div>"
    );
  }

  function renderAnchorMapDetailsHtml() {
    var domCodes = ["ALL", "D1", "D2", "D3", "D4", "D5"];
    var pills = "";
    for (var i = 0; i < domCodes.length; i++) {
      var code = domCodes[i];
      var active = state.anchorDomain === code;
      pills += '<button type="button" class="mem-pill-btn' + (active ? " is-active" : "") + '" data-mem-action="anchor-domain" data-domain="' + code + '">' + (code === "ALL" ? "Todos" : code) + "</button>";
    }

    return (
      '<details class="mem-details" id="memory-anchor-details" data-mem-details="anchor"' + (state.anchorOpen ? " open" : "") + ">" +
        '<summary><span>Mapa Externo de Anclas Rápidas (60 Reglas CCAR-F)</span><span class="mem-step-text">Memoria externa filtrable</span></summary>' +
        '<div class="mem-details-body">' +
          '<div class="mem-anchor-toolbar">' +
            '<input type="search" class="mem-search" data-mem-action="anchor-search" value="' + escapeHtml(state.anchorQuery) + '" placeholder="Filtrar por ID, término técnico (ej. pause_turn, PreToolUse, /compact)…" aria-label="Buscar en las 60 reglas" />' +
            '<div class="mem-domain-pills" role="group" aria-label="Filtrar mapa por dominio">' + pills + "</div>" +
          "</div>" +
          '<div id="memory-anchor-list">' + renderAnchorRowsHtml() + "</div>" +
        "</div>" +
      "</details>"
    );
  }

  /* --------------------------------------------------------------------------
   * 13. Enlace de Eventos Delegados (sin duplicados tras re-render)
   * -------------------------------------------------------------------------- */
  function bindStageEvents(stageEl) {
    if (!stageEl || stageEl.dataset.memoryBound === "1") return;
    stageEl.dataset.memoryBound = "1";

    stageEl.addEventListener("click", function (ev) {
      var target = ev.target && ev.target.closest ? ev.target.closest("[data-mem-action]") : null;
      if (!target) return;
      var action = target.getAttribute("data-mem-action");

      if (action === "start-sprint") {
        startNewSprint();
        renderCurrent();
        return;
      }

      if (action === "switch-all-sprint") {
        startNewSprint("ALL");
        renderCurrent();
        return;
      }

      if (action === "set-mode") {
        var mode = target.getAttribute("data-mode");
        if (VALID_MODES[mode] && state.memory.prefs.mode !== mode) {
          state.memory.prefs.mode = mode;
          saveMemoryState(state.memory);
          if (state.sprint && !state.sprint.completed && state.sprint.queue.length > 0 && state.sprint.index < state.sprint.queue.length) {
            state.sprint.mode = mode;
            var curEntry = state.sprint.queue[state.sprint.index];
            resetCardUi(curEntry, getQuestionById(curEntry.qId));
          }
          renderCurrent();
        }
        return;
      }

      if (action === "flash-hint") {
        state.cardUi.hintUsed = true;
        renderCurrent();
        return;
      }

      if (action === "flash-reveal") {
        state.cardUi.revealed = true;
        renderCurrent();
        return;
      }

      if (action === "rate-flash") {
        var rating = target.getAttribute("data-rating");
        if (rating === "forgot" || rating === "hard" || rating === "good") {
          recordCardOutcome(rating);
          advanceSprintCard();
          renderCurrent();
        }
        return;
      }

      if (action === "cloze-hint") {
        if (!state.cardUi.answered && state.cardUi.clozeSpec) {
          state.cardUi.hintUsed = true;
          if (state.cardUi.eliminatedIndex === -1) {
            state.cardUi.eliminatedIndex = pickWrongChoiceIndex(state.cardUi.clozeSpec);
          }
          renderCurrent();
        }
        return;
      }

      if (action === "choose-cloze") {
        if (state.cardUi.answered || !state.cardUi.clozeSpec) return;
        var idx = parseInt(target.getAttribute("data-choice"), 10);
        if (isNaN(idx)) return;
        var isRight = idx === state.cardUi.clozeSpec.correctChoiceIndex;
        state.cardUi.answered = true;
        state.cardUi.chosenIndex = idx;
        state.cardUi.wasCorrect = isRight;
        recordCardOutcome(isRight ? (state.cardUi.hintUsed ? "hard" : "good") : "forgot");
        renderCurrent();
        return;
      }

      if (action === "duel-hint") {
        if (!state.cardUi.answered) {
          state.cardUi.hintUsed = true;
          renderCurrent();
        }
        return;
      }

      if (action === "toggle-stem") {
        state.cardUi.stemExpanded = !state.cardUi.stemExpanded;
        renderCurrent();
        return;
      }

      if (action === "choose-duel") {
        if (state.cardUi.answered || !state.cardUi.duelPair) return;
        var dIdx = parseInt(target.getAttribute("data-choice"), 10);
        if (isNaN(dIdx) || !state.cardUi.duelPair.pair[dIdx]) return;
        var duelRight = Boolean(state.cardUi.duelPair.pair[dIdx].isCorrect);
        state.cardUi.answered = true;
        state.cardUi.chosenIndex = dIdx;
        state.cardUi.wasCorrect = duelRight;
        recordCardOutcome(duelRight ? (state.cardUi.hintUsed ? "hard" : "good") : "forgot");
        renderCurrent();
        return;
      }

      if (action === "next-card") {
        advanceSprintCard();
        renderCurrent();
        return;
      }

      if (action === "rest-pause") {
        state.anchorOpen = true;
        renderCurrent();
        var anchorDet = document.getElementById("memory-anchor-details");
        if (anchorDet && typeof anchorDet.scrollIntoView === "function") {
          anchorDet.scrollIntoView({ behavior: "smooth", block: "start" });
        }
        return;
      }

      if (action === "anchor-domain") {
        var domCode = target.getAttribute("data-domain") || "ALL";
        state.anchorDomain = domCode;
        updateAnchorListOnly(stageEl);
        return;
      }
    });

    stageEl.addEventListener("change", function (ev) {
      var target = ev.target;
      if (!target || !target.getAttribute) return;
      if (target.getAttribute("data-mem-action") === "change-filter") {
        var val = target.value;
        if (VALID_FILTERS[val]) {
          startNewSprint(val);
          renderCurrent();
        }
      }
    });

    stageEl.addEventListener("input", function (ev) {
      var target = ev.target;
      if (!target || !target.getAttribute) return;
      if (target.getAttribute("data-mem-action") === "anchor-search") {
        state.anchorQuery = target.value || "";
        updateAnchorListOnly(stageEl);
      }
    });

    stageEl.addEventListener("toggle", function (ev) {
      var target = ev.target;
      if (!target || !target.getAttribute) return;
      var kind = target.getAttribute("data-mem-details");
      if (kind === "science") state.scienceOpen = Boolean(target.open);
      else if (kind === "anchor") state.anchorOpen = Boolean(target.open);
    }, true);
  }

  function updateAnchorListOnly(stageEl) {
    if (!stageEl) return;
    var listEl = stageEl.querySelector("#memory-anchor-list");
    if (listEl) {
      listEl.innerHTML = renderAnchorRowsHtml();
    }
    var pills = stageEl.querySelectorAll('[data-mem-action="anchor-domain"]');
    for (var i = 0; i < pills.length; i++) {
      var code = pills[i].getAttribute("data-domain");
      pills[i].classList.toggle("is-active", code === state.anchorDomain);
    }
  }

  /* --------------------------------------------------------------------------
   * 14. Ciclo de Vida Público: init(), render(), openForDomain(domainCode)
   * -------------------------------------------------------------------------- */
  function refreshFromStorage() {
    state.memory = loadMemoryState(Date.now());
    state.progress = loadProgressOverlay();
  }

  function renderCurrent() {
    if (typeof document === "undefined") return;
    var stageEl = document.getElementById(STAGE_ID);
    if (!stageEl) return;

    injectStyles();
    bindStageEvents(stageEl);

    var summary = computeLeitnerSummary(getQuestions(), state.memory, state.progress, Date.now());
    stageEl.innerHTML =
      '<div class="mem-root">' +
        renderHeaderHtml(summary) +
        renderSprintAreaHtml() +
        renderScienceDetailsHtml() +
        renderAnchorMapDetailsHtml() +
      "</div>";
  }

  function init() {
    injectStyles();
    if (state.initialized) {
      render();
      return;
    }
    state.initialized = true;
    refreshFromStorage();
    ensureActiveSprint();
    renderCurrent();
  }

  function render() {
    injectStyles();
    refreshFromStorage();
    if (!state.initialized) {
      state.initialized = true;
    }
    ensureActiveSprint();
    renderCurrent();
  }

  function openForDomain(domainCode) {
    injectStyles();
    refreshFromStorage();
    if (!state.initialized) {
      state.initialized = true;
    }
    var normalized = String(domainCode || "ALL").toUpperCase();
    var filter = VALID_FILTERS[normalized] ? normalized : "ALL";
    startNewSprint(filter);
    renderCurrent();
  }

  if (typeof window !== "undefined") {
    window.CCARFMemory = {
      init: init,
      render: render,
      openForDomain: openForDomain,
      _internals: {
        MNEMONIC_ICONS: MNEMONIC_ICONS,
        LEITNER_INTERVALS: LEITNER_INTERVALS,
        getMnemonicVisual: getMnemonicVisual,
        getClozeSpec: getClozeSpec,
        getDuelPair: getDuelPair,
        buildSprintQueue: buildSprintQueue,
        applyLeitnerReview: applyLeitnerReview,
        reinsertLapse: reinsertLapse,
        computeLeitnerSummary: computeLeitnerSummary,
        loadMemoryState: loadMemoryState,
        loadProgressOverlay: loadProgressOverlay
      }
    };
  }
})();
