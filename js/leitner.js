/**
 * CCAR-F Studio · Entrenador Leitner + Ancla de Regla en 1 Línea
 * - Cajas: Caja 1 (hoy), Caja 2 (+2 días), Caja 3 (+7 días)
 * - Micro-lote estricto: 1 tarjeta por turno
 * - Compuerta obligatoria de evocación activa antes de revelar/calificar
 * - Persistencia unificada a través de adapter (ccarf_progress_v1)
 * - Importación/Exportación JSON compatible con formato canónico y ejemplo.html
 */
(function (global) {
  "use strict";

  var DAY_MS = 86400000;
  var INTERVALS = {
    1: 0,
    2: 2 * DAY_MS,
    3: 7 * DAY_MS
  };
  var VALID_DOMAINS = ["D1", "D2", "D3", "D4", "D5", "custom"];
  var VALID_FILTERS = ["all", "due", "D1", "D2", "D3", "D4", "D5", "custom"];
  var EXPORT_FILENAME = "ccarf-leitner-deck.json";
  // Versión del mazo oficial embebido (data/leitner-deck.js). Subir al cambiar el temario.
  var SEED_VERSION = 2;
  // createdAt fijo para las tarjetas oficiales: conserva el orden del temario de forma determinista.
  var SEED_CREATED_AT = 1700000000000;
  var OFICIAL_HOSTS = {
    "platform.claude.com": true,
    "code.claude.com": true,
    "www.anthropic.com": true,
    "anthropic.com": true,
    "modelcontextprotocol.io": true
  };

  var adapter = null;

  var state = {
    activeCardId: null,
    forcedCardId: null,
    filter: "all",
    revealed: false,
    recallDraft: "",
    hideAnchorDuringRecall: false,
    showAddForm: false,
    practiceAhead: false,
    feedback: null,
    syllabusOpen: false,
    focusTarget: null
  };

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatMultilineHtml(text) {
    return escapeHtml(text).replace(/\r?\n/g, "<br>");
  }

  /**
   * Render seguro de texto enriquecido del mazo: escapa HTML y luego convierte
   * code spans (`...`) y negritas (**...**) en elementos reales. El contenido
   * sigue siendo texto no confiable: nunca se inserta HTML sin escapar.
   */
  function formatInlineRichHtml(text) {
    return escapeHtml(text)
      .replace(/`([^`\n]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
  }

  function formatRichHtml(text) {
    return formatInlineRichHtml(text).replace(/\r?\n/g, "<br>");
  }

  function isOfficialSourceUrl(url) {
    if (typeof url !== "string") return false;
    var match = /^https:\/\/([^\/?#:]+)/i.exec(url);
    if (!match) return false;
    return Boolean(OFICIAL_HOSTS[match[1].toLowerCase()]);
  }

  function generateId(prefix) {
    var rand = Math.random().toString(36).slice(2, 8);
    return (prefix || "card") + "-" + Date.now().toString(36) + "-" + rand;
  }

  function normalizeDomain(domain, topic) {
    if (typeof domain === "string") {
      var trimmed = domain.trim();
      var upper = trimmed.toUpperCase();
      if (upper === "D1" || upper === "D2" || upper === "D3" || upper === "D4" || upper === "D5") {
        return upper;
      }
      if (trimmed.toLowerCase() === "custom") {
        return "custom";
      }
    }
    if (typeof topic === "string") {
      var match = topic.match(/\b(D[1-5])\b/i);
      if (match) {
        return match[1].toUpperCase();
      }
    }
    return "custom";
  }

  function clampBox(value) {
    var n = parseInt(value, 10);
    if (!isFinite(n) || n < 1) return 1;
    if (n > 3) return 3;
    return n;
  }

  function normalizeDue(value) {
    var n = Number(value);
    if (!isFinite(n) || n < 0) return 0;
    return Math.floor(n);
  }

  function normalizeNonNegInt(value) {
    var n = parseInt(value, 10);
    if (!isFinite(n) || n < 0) return 0;
    return n;
  }

  function normalizeTimestamp(value, fallback) {
    var n = Number(value);
    if (!isFinite(n) || n <= 0) return fallback;
    return Math.floor(n);
  }

  function normalizeSource(source) {
    if (source === "seed" || source === "notebook" || source === "missed" ||
        source === "custom" || source === "import" || source === "focus") {
      // "focus" era el origen de las tarjetas creadas al enfocar una pregunta del banco.
      return source === "focus" ? "seed" : source;
    }
    return "custom";
  }

  function normalizeSources(raw) {
    var out = [];
    if (!Array.isArray(raw)) return out;
    for (var i = 0; i < raw.length && out.length < 4; i++) {
      var item = raw[i];
      if (!item) continue;
      var url = typeof item === "string" ? item : item.url;
      var title = typeof item === "object" ? item.title : "";
      if (typeof url !== "string") continue;
      url = url.trim();
      if (!/^https:\/\//i.test(url)) continue;
      if (url.length > 500) url = url.slice(0, 500);
      title = typeof title === "string" && title.trim()
        ? title.trim().slice(0, 120)
        : url.replace(/^https:\/\//i, "").replace(/\/$/, "").slice(0, 80);
      out.push({ title: title, url: url });
    }
    return out;
  }

  function normalizeTags(raw) {
    var out = [];
    if (!Array.isArray(raw)) return out;
    for (var i = 0; i < raw.length && out.length < 8; i++) {
      var tag = raw[i];
      if (typeof tag !== "string") continue;
      tag = tag.trim().toLowerCase();
      if (tag && out.indexOf(tag) === -1) out.push(tag.slice(0, 40));
    }
    return out;
  }

  function normalizeCard(raw, fallbackSource) {
    if (!raw || typeof raw !== "object") return null;
    var qText = typeof raw.q === "string" ? raw.q.trim() : "";
    var aText = typeof raw.a === "string" ? raw.a.trim() : "";
    if (!qText || !aText) return null;

    var now = Date.now();
    var topic = typeof raw.topic === "string" && raw.topic.trim()
      ? raw.topic.trim()
      : "Tarjeta CCAR-F";
    var domain = normalizeDomain(raw.domain, topic);
    var anchor = typeof raw.anchorRule === "string" ? raw.anchorRule.trim().slice(0, 160) : "";
    var qid = typeof raw.qid === "string" && raw.qid.trim() ? raw.qid.trim() : null;
    var source = normalizeSource(
      typeof raw.source === "string" && raw.source.trim()
        ? raw.source.trim()
        : (fallbackSource || "custom")
    );
    var explicitId = null;
    if (typeof raw.id === "string" && raw.id.trim()) {
      explicitId = raw.id.trim();
    } else if (typeof raw.id === "number" && isFinite(raw.id)) {
      // ejemplo.html usa ids numéricos: mapearlos de forma estable permite reimportar sin duplicar.
      explicitId = "legacy-" + raw.id;
    }
    var id = explicitId || (qid ? "q-" + qid.toLowerCase() : generateId(source));
    var topicKey = typeof raw.topicKey === "string" ? raw.topicKey.trim().slice(0, 80) : "";

    return {
      id: id,
      topic: topic,
      q: qText,
      a: aText,
      box: clampBox(raw.box),
      due: normalizeDue(raw.due),
      qid: qid,
      domain: domain,
      topicKey: topicKey,
      anchorRule: anchor,
      sources: normalizeSources(raw.sources),
      tags: normalizeTags(raw.tags),
      source: source,
      reviews: normalizeNonNegInt(raw.reviews),
      lapses: normalizeNonNegInt(raw.lapses),
      createdAt: normalizeTimestamp(raw.createdAt, now),
      updatedAt: normalizeTimestamp(raw.updatedAt, now)
    };
  }

  function getProgressSafe() {
    var p = adapter && typeof adapter.getProgress === "function" ? adapter.getProgress() : null;
    if (!p || typeof p !== "object") {
      p = {};
    }
    if (!Array.isArray(p.leitnerCards)) {
      p.leitnerCards = [];
    }
    if (!Array.isArray(p.notebook)) {
      p.notebook = [];
    }
    if (typeof p.leitnerInitialized !== "boolean") {
      p.leitnerInitialized = false;
    }
    return p;
  }

  function saveProgressSafe() {
    if (adapter && typeof adapter.saveProgress === "function") {
      adapter.saveProgress();
    }
  }

  function getAllQuestionsSafe() {
    if (adapter && typeof adapter.getAllQuestions === "function") {
      var list = adapter.getAllQuestions();
      return Array.isArray(list) ? list : [];
    }
    return Array.isArray(global.CCARF_QUESTIONS) ? global.CCARF_QUESTIONS : [];
  }

  function findQuestionById(qid) {
    if (!qid) return null;
    var all = getAllQuestionsSafe();
    for (var i = 0; i < all.length; i++) {
      if (all[i] && all[i].id === qid) return all[i];
    }
    return null;
  }

  function findCardByQid(cards, qid) {
    if (!qid) return null;
    for (var i = 0; i < cards.length; i++) {
      if (cards[i] && cards[i].qid === qid) return cards[i];
    }
    return null;
  }

  function findCardById(cards, id) {
    if (!id) return null;
    for (var i = 0; i < cards.length; i++) {
      if (cards[i] && cards[i].id === id) return cards[i];
    }
    return null;
  }

  function buildCardFromQuestion(q, source) {
    var now = Date.now();
    var normalizedSource = normalizeSource(source || "notebook");
    var deckCard = findDeckCardByQid(q && q.id);
    if (deckCard) {
      deckCard.id = (normalizedSource === "notebook" ? "nb-" : "q-") + String(q.id).toLowerCase();
      deckCard.source = normalizedSource;
      deckCard.box = 1;
      deckCard.due = 0;
      deckCard.createdAt = now;
      deckCard.updatedAt = now;
      return deckCard;
    }
    var correctOption = Array.isArray(q.options) && typeof q.correctIndex === "number" && q.options[q.correctIndex]
      ? q.options[q.correctIndex]
      : "";
    var answerParts = [];
    if (correctOption) {
      answerParts.push("Respuesta correcta: " + correctOption);
    }
    if (q.explanation) {
      answerParts.push(q.explanation);
    } else if (q.oneLineRule) {
      answerParts.push(q.oneLineRule);
    }
    var answerText = answerParts.join("\n\n").trim() || "Revisar explicación oficial.";
    var domain = normalizeDomain(q.domain);
    var topic = domain + " · " + (q.scenario || q.id || "Escenario CCAR-F");
    var anchorRule = String(q.oneLineRule || "").trim().slice(0, 160);

    return {
      id: (source === "notebook" ? "nb-" : "q-") + String(q.id || generateId("q")).toLowerCase(),
      topic: topic,
      q: String(q.stem || ("Pregunta " + q.id)).trim(),
      a: answerText,
      box: 1,
      due: 0,
      qid: q.id || null,
      domain: domain,
      topicKey: "",
      anchorRule: anchorRule,
      sources: [],
      tags: [],
      source: normalizedSource,
      reviews: 0,
      lapses: 0,
      createdAt: now,
      updatedAt: now
    };
  }

  function getDeckCards() {
    var deck = global.CCARF_LEITNER_DECK;
    var list = deck && Array.isArray(deck.cards) ? deck.cards : [];
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var card = normalizeCard(list[i], "seed");
      if (!card) continue;
      card.source = "seed";
      card.domain = normalizeDomain(card.domain, card.topic);
      card.createdAt = SEED_CREATED_AT;
      card.updatedAt = SEED_CREATED_AT;
      out.push(card);
    }
    return out;
  }

  function getDeckMeta() {
    var deck = global.CCARF_LEITNER_DECK;
    return {
      available: Boolean(deck && Array.isArray(deck.cards) && deck.cards.length > 0),
      version: deck && deck.deckVersion ? String(deck.deckVersion) : "",
      total: deck && Array.isArray(deck.cards) ? deck.cards.length : 0,
      title: deck && deck.title ? String(deck.title) : ""
    };
  }

  function findDeckCardByQid(qid) {
    if (!qid) return null;
    var deckCards = getDeckCards();
    for (var i = 0; i < deckCards.length; i++) {
      if (deckCards[i].qid === qid) return deckCards[i];
    }
    return null;
  }

  function buildSeedCards() {
    var now = Date.now();
    var q01 = findQuestionById("Q01");
    var q02 = findQuestionById("Q02");
    var q18 = findQuestionById("Q18");

    return [
      {
        id: "seed-d1-parallel",
        topic: "D1 · Contratos tool_use / tool_result",
        q: "Claude emite 3 bloques `tool_use` en un mismo turno `assistant`. ¿Cómo debes estructurar los `tool_result` para cumplir la API y conservar el paralelismo?",
        a: "Devuelve TODOS los bloques `tool_result` correspondientes dentro de un único mensaje `user` inmediato, con sus `tool_use_id` exactos y colocados antes de cualquier bloque de texto.",
        box: 1,
        due: 0,
        qid: q01 ? q01.id : "Q01",
        domain: "D1",
        anchorRule: "1 turno assistant con N tool_use -> 1 mensaje user con N tool_result primero.",
        source: "seed",
        reviews: 0,
        lapses: 0,
        createdAt: now,
        updatedAt: now
      },
      {
        id: "seed-d1-pause-turn",
        topic: "D1 · stop_reason: pause_turn",
        q: "Tras varias llamadas `server_tool_use` (p. ej. `web_search`), la API responde con `stop_reason: \"pause_turn\"`. ¿Cómo debe continuar el bucle agéntico?",
        a: "Añade la respuesta `assistant` completa tal cual al historial `messages` y reenvía la solicitud sin inyectar un `tool_result` manual ni un mensaje `user` con \"continue\".",
        box: 1,
        due: 0,
        qid: q02 ? q02.id : "Q02",
        domain: "D1",
        anchorRule: "Con pause_turn, reenvía el historial con el turno assistant tal cual, sin tool_result manual.",
        source: "seed",
        reviews: 0,
        lapses: 0,
        createdAt: now,
        updatedAt: now
      },
      {
        id: "seed-d3-pretooluse-exit2",
        topic: "D3 · Hooks PreToolUse y exit 2",
        q: "Un hook `PreToolUse` en `Bash` genera falsos positivos al bloquear subcadenas como `rm`. ¿Cómo corriges la seguridad sin abrir brechas?",
        a: "Mantén el hook en `PreToolUse`, afina el patrón sobre invocaciones peligrosas reales (p. ej. límite de palabra o filtro `if: \"Bash(rm *)\"`) y devuelve `exit 2` con explicación clara en `stderr`.",
        box: 1,
        due: 0,
        qid: q18 ? q18.id : null,
        domain: "D3",
        anchorRule: "PreToolUse con falsos positivos: afina el patrón y devuelve exit 2 + stderr, nunca PostToolUse.",
        source: "seed",
        reviews: 0,
        lapses: 0,
        createdAt: now,
        updatedAt: now
      }
    ];
  }

  function ensureUniqueCardId(cards, desiredId) {
    if (!findCardById(cards, desiredId)) return desiredId;
    var suffix = 2;
    while (findCardById(cards, desiredId + "-" + suffix)) {
      suffix++;
    }
    return desiredId + "-" + suffix;
  }

  /**
   * Inserta/actualiza el mazo oficial en el mazo del usuario sin tocar el progreso
   * (box, due, reviews, lapses) de las tarjetas existentes. Es idempotente.
   */
  function mergeDeckCards() {
    var progress = getProgressSafe();
    var cards = progress.leitnerCards;
    var deckCards = getDeckCards();
    var now = Date.now();
    var result = {
      available: deckCards.length > 0,
      added: 0,
      updated: 0,
      preserved: 0,
      total: cards.length,
      deckTotal: deckCards.length
    };
    if (deckCards.length === 0) return result;

    function contentSignature(card) {
      return JSON.stringify([
        card.topic,
        card.q,
        card.a,
        card.anchorRule,
        card.domain,
        card.topicKey || "",
        card.sources || [],
        card.tags || [],
        card.qid || null,
        card.source || ""
      ]);
    }

    for (var i = 0; i < deckCards.length; i++) {
      var seed = deckCards[i];
      var match = findCardById(cards, seed.id);
      if (!match && seed.qid) match = findCardByQid(cards, seed.qid);

      if (match) {
        var before = contentSignature(match);
        match.topic = seed.topic;
        match.q = seed.q;
        match.a = seed.a;
        match.anchorRule = seed.anchorRule;
        match.domain = seed.domain;
        match.topicKey = seed.topicKey;
        match.sources = seed.sources;
        match.tags = seed.tags;
        match.qid = seed.qid;
        // Una tarjeta que representa un tópico oficial pasa a ser del temario (seed),
        // aunque antes fuera la representación de una regla del Cuaderno o un fallo.
        // Solo las tarjetas propias/importadas siguen siendo propiedad del usuario.
        if (match.source !== "custom" && match.source !== "import") {
          match.source = "seed";
        }
        if (contentSignature(match) !== before) {
          match.updatedAt = now;
          result.updated++;
        } else {
          result.preserved++;
        }
      } else {
        cards.push({
          id: seed.id,
          topic: seed.topic,
          q: seed.q,
          a: seed.a,
          box: 1,
          due: 0,
          qid: seed.qid,
          domain: seed.domain,
          topicKey: seed.topicKey,
          anchorRule: seed.anchorRule,
          sources: seed.sources,
          tags: seed.tags,
          source: "seed",
          reviews: 0,
          lapses: 0,
          createdAt: SEED_CREATED_AT,
          updatedAt: now
        });
        result.added++;
      }
    }

    result.total = cards.length;
    progress.leitnerSeedVersion = SEED_VERSION;
    progress.leitnerInitialized = true;
    if (result.added > 0 || result.updated > 0) saveProgressSafe();
    return result;
  }

  function syncFromDeck() {
    var result = mergeDeckCards();
    if (!result.available) {
      state.feedback = {
        type: "error",
        text: "El mazo oficial no está cargado (falta data/leitner-deck.js)."
      };
    } else if (result.added > 0) {
      state.feedback = {
        type: "success",
        text: "Temario oficial completado: +" + result.added +
          (result.added === 1 ? " tópico añadido" : " tópicos añadidos") +
          "; tu progreso se conservó."
      };
    } else if (result.updated > 0) {
      state.feedback = {
        type: "success",
        text: "Temario oficial actualizado: " + result.updated + " tarjeta(s) sincronizada(s); tu progreso se conservó."
      };
    } else {
      state.feedback = {
        type: "info",
        text: "El temario oficial ya está completo (" + result.total + " tarjetas en el mazo)."
      };
    }
    return result;
  }

  function init(customAdapter) {
    adapter = customAdapter || {};
    var progress = getProgressSafe();
    var deckCards = getDeckCards();

    if (deckCards.length > 0) {
      // Primera carga o actualización del temario: upsert idempotente sin perder cajas/repasos.
      if (!progress.leitnerInitialized || progress.leitnerSeedVersion !== SEED_VERSION) {
        mergeDeckCards();
      }
    } else if (!progress.leitnerInitialized && progress.leitnerCards.length === 0) {
      // Fallback si el mazo embebido no está disponible.
      progress.leitnerCards = buildSeedCards();
      progress.leitnerInitialized = true;
      saveProgressSafe();
    }

    syncFromNotebook();
    return getStats();
  }

  function syncFromNotebook() {
    var progress = getProgressSafe();
    var cards = progress.leitnerCards;
    var notebook = progress.notebook;
    var added = 0;

    for (var i = 0; i < notebook.length; i++) {
      var qid = notebook[i];
      if (!qid || typeof qid !== "string") continue;
      if (findCardByQid(cards, qid)) continue;

      var q = findQuestionById(qid);
      if (!q) continue;

      var card = buildCardFromQuestion(q, "notebook");
      card.id = ensureUniqueCardId(cards, card.id);
      cards.push(card);
      added++;
    }

    if (added > 0) {
      saveProgressSafe();
    }

    return { added: added, total: cards.length };
  }

  function syncFromMissed() {
    var progress = getProgressSafe();
    var cards = progress.leitnerCards;
    var missed = [];

    if (adapter && typeof adapter.getMissedQuestions === "function") {
      var res = adapter.getMissedQuestions();
      if (Array.isArray(res)) {
        missed = res;
      }
    }

    var added = 0;
    var firstAddedId = null;

    for (var i = 0; i < missed.length; i++) {
      var item = missed[i];
      var q = typeof item === "string" ? findQuestionById(item) : item;
      if (!q || !q.id) continue;
      if (findCardByQid(cards, q.id)) continue;

      var card = buildCardFromQuestion(q, "missed");
      card.id = ensureUniqueCardId(cards, card.id);
      cards.push(card);
      if (!firstAddedId) firstAddedId = card.id;
      added++;
    }

    if (added > 0) {
      saveProgressSafe();
      if (!state.activeCardId && firstAddedId) {
        state.activeCardId = firstAddedId;
      }
      state.feedback = {
        type: "success",
        text: "Sincronizados " + added + " fallo(s) del simulador en Caja 1 (hoy)."
      };
    } else if (missed.length === 0) {
      state.feedback = {
        type: "info",
        text: "No hay fallos pendientes en el simulador para sincronizar."
      };
    } else {
      state.feedback = {
        type: "info",
        text: "Todos los fallos del simulador (" + missed.length + ") ya están en tu mazo."
      };
    }

    return { added: added, total: cards.length };
  }

  function getStats() {
    var progress = getProgressSafe();
    var cards = progress.leitnerCards;
    var now = Date.now();
    var deckMeta = getDeckMeta();
    var stats = {
      total: cards.length,
      due: 0,
      box1: 0,
      box2: 0,
      box3: 0,
      byDomain: { D1: 0, D2: 0, D3: 0, D4: 0, D5: 0, custom: 0 },
      dueByDomain: { D1: 0, D2: 0, D3: 0, D4: 0, D5: 0, custom: 0 },
      deckTotal: deckMeta.total,
      deckVersion: deckMeta.version,
      deckAvailable: deckMeta.available
    };

    for (var i = 0; i < cards.length; i++) {
      var c = cards[i];
      if (!c) continue;
      var box = clampBox(c.box);
      if (box === 1) stats.box1++;
      else if (box === 2) stats.box2++;
      else stats.box3++;

      var isDue = normalizeDue(c.due) <= now;
      if (isDue) {
        stats.due++;
      }

      var dom = normalizeDomain(c.domain, c.topic);
      if (stats.byDomain[dom] != null) {
        stats.byDomain[dom]++;
        if (isDue) stats.dueByDomain[dom]++;
      } else {
        stats.byDomain.custom++;
        if (isDue) stats.dueByDomain.custom++;
      }
    }

    return stats;
  }

  function filterCards(cards, filter, now) {
    var list = [];
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i];
      if (!c) continue;
      if (filter === "all") {
        list.push(c);
      } else if (filter === "due") {
        if (normalizeDue(c.due) <= now) list.push(c);
      } else if (filter === "custom") {
        // "Propias" = tarjetas sin dominio oficial. Así el chip, el filtro y la suma de chips coinciden.
        if (normalizeDomain(c.domain, c.topic) === "custom") list.push(c);
      } else if (VALID_DOMAINS.indexOf(filter) !== -1) {
        if (normalizeDomain(c.domain, c.topic) === filter) list.push(c);
      } else {
        list.push(c);
      }
    }
    return list;
  }

  function sortCardsForQueue(cards) {
    return cards.slice().sort(function (a, b) {
      var boxDiff = clampBox(a.box) - clampBox(b.box);
      if (boxDiff !== 0) return boxDiff;
      var dueDiff = normalizeDue(a.due) - normalizeDue(b.due);
      if (dueDiff !== 0) return dueDiff;
      return (a.createdAt || 0) - (b.createdAt || 0);
    });
  }

  function resolveActiveCard(cards, now) {
    var filtered = filterCards(cards, state.filter, now);
    var sorted = sortCardsForQueue(filtered);
    var effectiveCount = filtered.length;
    // En "Pendientes" sin vencidas, permitir "Repasar igualmente" con el mazo existente.
    if (state.filter === "due" && filtered.length === 0 && cards.length > 0) {
      sorted = sortCardsForQueue(cards);
      effectiveCount = cards.length;
    }
    var dueInFilter = [];
    for (var i = 0; i < sorted.length; i++) {
      if (normalizeDue(sorted[i].due) <= now) {
        dueInFilter.push(sorted[i]);
      }
    }

    var current = state.activeCardId ? findCardById(filtered, state.activeCardId) : null;
    if (current) {
      var isDue = normalizeDue(current.due) <= now;
      var isForced = state.forcedCardId && state.forcedCardId === current.id;
      if (isDue || isForced || state.practiceAhead) {
        return {
          card: current,
          filteredCount: effectiveCount,
          dueInFilterCount: dueInFilter.length,
          sortedFiltered: sorted
        };
      }
    }

    if (dueInFilter.length > 0) {
      state.activeCardId = dueInFilter[0].id;
      return {
        card: dueInFilter[0],
        filteredCount: effectiveCount,
        dueInFilterCount: dueInFilter.length,
        sortedFiltered: sorted
      };
    }

    if (state.practiceAhead && sorted.length > 0) {
      state.activeCardId = sorted[0].id;
      return {
        card: sorted[0],
        filteredCount: effectiveCount,
        dueInFilterCount: 0,
        sortedFiltered: sorted
      };
    }

    state.activeCardId = null;
    return {
      card: null,
      filteredCount: effectiveCount,
      dueInFilterCount: 0,
      sortedFiltered: sorted
    };
  }

  function formatNextDueLabel(sortedCards, now) {
    var earliest = null;
    for (var i = 0; i < sortedCards.length; i++) {
      var d = normalizeDue(sortedCards[i].due);
      if (d > now && (earliest === null || d < earliest)) {
        earliest = d;
      }
    }
    if (earliest === null) return "";
    var diffMs = earliest - now;
    var hours = Math.ceil(diffMs / 3600000);
    if (hours < 24) {
      return "Próximo repaso en ~" + hours + " h.";
    }
    var days = Math.ceil(diffMs / DAY_MS);
    return "Próximo repaso en " + days + (days === 1 ? " día." : " días.");
  }

  function getBoxLabel(box) {
    var b = clampBox(box);
    if (b === 1) return "Caja 1 · hoy";
    if (b === 2) return "Caja 2 · +2d";
    return "Caja 3 · +7d";
  }

  function getSourceLabel(source) {
    if (source === "seed" || source === "focus") return "Temario oficial";
    if (source === "notebook") return "Cuaderno";
    if (source === "missed") return "Fallo simulador";
    if (source === "import") return "Importada";
    return "Propia";
  }

  function addCustomCard(data) {
    var normalized = normalizeCard(data, "custom");
    if (!normalized) return null;

    var progress = getProgressSafe();
    normalized.box = 1;
    normalized.due = 0;
    normalized.id = ensureUniqueCardId(progress.leitnerCards, normalized.id);
    progress.leitnerCards.push(normalized);
    saveProgressSafe();

    state.activeCardId = normalized.id;
    state.forcedCardId = normalized.id;
    state.practiceAhead = true;
    state.revealed = false;
    state.recallDraft = "";
    state.showAddForm = false;
    state.focusTarget = "recall";
    // Si el filtro activo no incluye la tarjeta nueva, volver a "Todas" para mostrarla.
    if (filterCards([normalized], state.filter, Date.now()).length === 0) {
      state.filter = "all";
    }
    state.feedback = {
      type: "success",
      text: "Tarjeta añadida a Caja 1 (hoy)."
    };

    return normalized;
  }

  function removeCard(id) {
    if (!id) return false;
    var progress = getProgressSafe();
    var cards = progress.leitnerCards;
    var idx = -1;
    for (var i = 0; i < cards.length; i++) {
      if (cards[i] && cards[i].id === id) {
        idx = i;
        break;
      }
    }
    if (idx === -1) return false;

    var removed = cards.splice(idx, 1)[0];
    // Solo la tarjeta que ES la regla del Cuaderno (source "notebook") justifica quitarla del Cuaderno.
    // Borrar una tarjeta oficial o propia del mazo no debe tocar las reglas guardadas.
    if (removed && removed.source === "notebook" && removed.qid && Array.isArray(progress.notebook)) {
      var nbIdx = progress.notebook.indexOf(removed.qid);
      if (nbIdx !== -1) {
        progress.notebook.splice(nbIdx, 1);
      }
    }

    saveProgressSafe();

    if (state.activeCardId === id) {
      state.activeCardId = null;
      state.forcedCardId = null;
      state.revealed = false;
      state.recallDraft = "";
      state.focusTarget = "recall";
    }

    return true;
  }

  function focusQuestion(qid) {
    if (!qid || typeof qid !== "string") return null;
    var progress = getProgressSafe();
    var cards = progress.leitnerCards;
    var card = findCardByQid(cards, qid);

    if (!card) {
      var q = findQuestionById(qid);
      if (!q) return null;
      var inNotebook = progress.notebook.indexOf(qid) !== -1;
      card = buildCardFromQuestion(q, inNotebook ? "notebook" : "seed");
      card.id = ensureUniqueCardId(cards, card.id);
      cards.push(card);
      saveProgressSafe();
    }

    state.filter = "all";
    state.activeCardId = card.id;
    state.forcedCardId = card.id;
    state.revealed = false;
    state.recallDraft = "";
    state.showAddForm = false;
    state.feedback = {
      type: "info",
      text: "Tarjeta enfocada desde " + card.qid + ". Evoca la regla antes de revelar."
    };
    state.focusTarget = "recall";
    scheduleFocusRestore();

    return card;
  }

  function focusCardById(id) {
    if (!id) return null;
    var progress = getProgressSafe();
    var card = findCardById(progress.leitnerCards, id);
    if (!card) return null;

    state.filter = "all";
    state.activeCardId = card.id;
    state.forcedCardId = card.id;
    state.practiceAhead = true;
    state.revealed = false;
    state.recallDraft = "";
    state.showAddForm = false;
    state.feedback = null;
    state.focusTarget = "recall";
    return card;
  }

  function gradeActiveCard(ok) {
    if (!state.revealed) return false;
    var progress = getProgressSafe();
    var cards = progress.leitnerCards;
    var card = findCardById(cards, state.activeCardId);
    if (!card) return false;

    var now = Date.now();
    var nextBox = ok ? Math.min(3, clampBox(card.box) + 1) : 1;
    card.box = nextBox;
    card.due = now + INTERVALS[nextBox];
    card.reviews = normalizeNonNegInt(card.reviews) + 1;
    if (!ok) {
      card.lapses = normalizeNonNegInt(card.lapses) + 1;
    }
    card.updatedAt = now;
    saveProgressSafe();

    state.revealed = false;
    state.recallDraft = "";
    state.focusTarget = "recall";
    state.forcedCardId = null;
    state.feedback = ok
      ? {
          type: "success",
          text: "Recordada · Pasó a Caja " + nextBox + (nextBox === 2 ? " (+2 días)" : nextBox === 3 ? " (+7 días)" : " (hoy)") + "."
        }
      : {
          type: "warning",
          text: "Fallada · Vuelve a Caja 1 (hoy) para repetir en el mismo ciclo."
        };

    // Seleccionar siguiente tarjeta vencida (box ASC, due ASC)
    var filtered = filterCards(cards, state.filter, now);
    var dueQueue = sortCardsForQueue(filtered).filter(function (c) {
      return normalizeDue(c.due) <= now;
    });

    var nextCard = null;
    for (var i = 0; i < dueQueue.length; i++) {
      if (dueQueue[i].id !== card.id) {
        nextCard = dueQueue[i];
        break;
      }
    }
    if (!nextCard && dueQueue.length > 0) {
      nextCard = dueQueue[0];
    }

    if (nextCard) {
      state.activeCardId = nextCard.id;
    } else if (state.practiceAhead) {
      var sortedAll = sortCardsForQueue(filtered);
      var alt = null;
      for (var j = 0; j < sortedAll.length; j++) {
        if (sortedAll[j].id !== card.id) {
          alt = sortedAll[j];
          break;
        }
      }
      state.activeCardId = alt ? alt.id : (sortedAll[0] ? sortedAll[0].id : null);
    } else {
      state.activeCardId = null;
    }

    return true;
  }

  function buildDeckPayload() {
    var progress = getProgressSafe();
    var deckMeta = getDeckMeta();
    var cards = progress.leitnerCards.map(function (c) {
      var dom = normalizeDomain(c.domain, c.topic);
      return {
        id: c.id,
        topic: c.topic,
        q: c.q,
        a: c.a,
        box: clampBox(c.box),
        due: normalizeDue(c.due),
        qid: c.qid || null,
        domain: dom === "custom" ? "CUSTOM" : dom,
        topicKey: typeof c.topicKey === "string" ? c.topicKey : "",
        anchorRule: typeof c.anchorRule === "string" ? c.anchorRule.slice(0, 160) : "",
        sources: normalizeSources(c.sources),
        tags: normalizeTags(c.tags),
        source: normalizeSource(c.source || "custom"),
        reviews: normalizeNonNegInt(c.reviews),
        lapses: normalizeNonNegInt(c.lapses),
        createdAt: normalizeTimestamp(c.createdAt, Date.now()),
        updatedAt: normalizeTimestamp(c.updatedAt, Date.now())
      };
    });

    return {
      schemaVersion: 1,
      app: "CCAR-F Studio",
      deckVersion: deckMeta.version || "",
      seedVersion: SEED_VERSION,
      exportedAt: new Date().toISOString(),
      notebookIds: progress.notebook.slice(),
      cards: cards
    };
  }

  function exportJson() {
    return JSON.stringify(buildDeckPayload(), null, 2);
  }

  function downloadExport() {
    if (typeof document === "undefined" || typeof Blob === "undefined" || typeof URL === "undefined") {
      return false;
    }
    var json = exportJson();
    var blob = new Blob([json], { type: "application/json;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = EXPORT_FILENAME;
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
    return true;
  }

  function importJson(rawText) {
    var progress = getProgressSafe();
    var existing = progress.leitnerCards;
    var parsed;

    try {
      parsed = typeof rawText === "string" ? JSON.parse(rawText) : rawText;
    } catch (err) {
      return {
        ok: false,
        added: 0,
        updated: 0,
        total: existing.length,
        error: "JSON inválido: " + (err && err.message ? err.message : "error de sintaxis")
      };
    }

    var incomingList = null;
    var incomingNotebookIds = null;

    if (Array.isArray(parsed)) {
      incomingList = parsed;
    } else if (parsed && typeof parsed === "object" && Array.isArray(parsed.cards)) {
      if (parsed.schemaVersion !== undefined && parsed.schemaVersion !== null) {
        var schemaVersion = Number(parsed.schemaVersion);
        if (!isFinite(schemaVersion) || schemaVersion !== 1) {
          return {
            ok: false,
            added: 0,
            updated: 0,
            total: existing.length,
            error: "schemaVersion no soportada (" + parsed.schemaVersion + "). Este cliente solo importa schemaVersion 1."
          };
        }
      }
      incomingList = parsed.cards;
      if (Array.isArray(parsed.notebookIds)) {
        incomingNotebookIds = parsed.notebookIds;
      }
    } else {
      return {
        ok: false,
        added: 0,
        updated: 0,
        total: existing.length,
        error: "Formato no reconocido. Se esperaba { schemaVersion, cards } o un array de tarjetas."
      };
    }

    if (incomingList.length === 0) {
      return {
        ok: false,
        added: 0,
        updated: 0,
        total: existing.length,
        error: "El archivo JSON no contiene tarjetas."
      };
    }

    var normalizedList = [];
    for (var i = 0; i < incomingList.length; i++) {
      var norm = normalizeCard(incomingList[i], "import");
      if (!norm) {
        return {
          ok: false,
          added: 0,
          updated: 0,
          total: existing.length,
          error: "Tarjeta inválida en posición " + (i + 1) + " (se requieren campos 'q' y 'a' no vacíos)."
        };
      }
      normalizedList.push(norm);
    }

    var added = 0;
    var updated = 0;

    for (var j = 0; j < normalizedList.length; j++) {
      var inc = normalizedList[j];
      var match = findCardById(existing, inc.id) || (inc.qid ? findCardByQid(existing, inc.qid) : null);
      if (match) {
        match.topic = inc.topic;
        match.q = inc.q;
        match.a = inc.a;
        match.box = inc.box;
        match.due = inc.due;
        match.qid = inc.qid || match.qid || null;
        match.domain = inc.domain;
        match.topicKey = inc.topicKey || match.topicKey || "";
        match.anchorRule = inc.anchorRule || match.anchorRule || "";
        if (inc.sources && inc.sources.length) match.sources = inc.sources;
        if (inc.tags && inc.tags.length) match.tags = inc.tags;
        match.source = inc.source || match.source;
        match.reviews = Math.max(normalizeNonNegInt(match.reviews), inc.reviews);
        match.lapses = Math.max(normalizeNonNegInt(match.lapses), inc.lapses);
        match.updatedAt = Date.now();
        updated++;
      } else {
        existing.push(inc);
        added++;
      }
    }

    if (incomingNotebookIds) {
      for (var k = 0; k < incomingNotebookIds.length; k++) {
        var nbId = incomingNotebookIds[k];
        if (typeof nbId === "string" && nbId.trim() && progress.notebook.indexOf(nbId.trim()) === -1) {
          progress.notebook.push(nbId.trim());
        }
      }
    }

    progress.leitnerInitialized = true;
    // No se sella leitnerSeedVersion aquí: si el import ocurre antes de init(),
    // init() debe poder completar el mazo oficial. En el flujo normal ya está sellado.
    saveProgressSafe();

    return {
      ok: true,
      added: added,
      updated: updated,
      total: existing.length
    };
  }

  function renderAnchorBannerHtml(card) {
    if (!card) return "";
    var domain = normalizeDomain(card.domain, card.topic);
    var ruleText = card.anchorRule || card.topic || "Regla activa";
    var hidden = state.hideAnchorDuringRecall && !state.revealed;
    var toggleLabel = state.hideAnchorDuringRecall ? "Mostrar ancla" : "Ocultar ancla";

    return (
      '<div class="lt-anchor-banner' + (hidden ? " is-masked" : "") + '" role="region" aria-label="Ancla de regla en una línea">' +
        '<div class="lt-anchor-text">' +
          '<span class="lt-anchor-badge">Ancla activa (' + escapeHtml(domain) + ')</span>' +
          '<span class="lt-anchor-sep" aria-hidden="true">·</span>' +
          '<span class="lt-anchor-rule">' +
            (hidden
              ? "Ancla oculta durante la evocación activa (se mostrará al revelar)."
              : formatInlineRichHtml(ruleText)) +
          "</span>" +
        "</div>" +
        (state.revealed
          ? ""
          : '<button type="button" class="lt-btn lt-btn--ghost lt-btn--xs" data-lt-action="toggle-anchor">' +
              escapeHtml(toggleLabel) +
            "</button>") +
      "</div>"
    );
  }

  function renderAddFormHtml() {
    if (!state.showAddForm) return "";
    return (
      '<form class="lt-add-form" data-lt-add-form="1">' +
        '<div class="lt-add-form-head">' +
          "<strong>Nueva tarjeta / fallo manual</strong>" +
          '<button type="button" class="lt-btn lt-btn--ghost lt-btn--xs" data-lt-action="toggle-add-form">Cerrar</button>' +
        "</div>" +
        '<div class="lt-form-grid">' +
          '<label class="lt-field">' +
            "<span>Dominio</span>" +
            '<select name="domain" class="lt-input">' +
              '<option value="D1">D1 · Arquitectura Agéntica</option>' +
              '<option value="D2">D2 · Herramientas y MCP</option>' +
              '<option value="D3">D3 · Claude Code y Hooks</option>' +
              '<option value="D4">D4 · Prompts y Estructurado</option>' +
              '<option value="D5">D5 · Contexto y Fiabilidad</option>' +
              '<option value="custom">Propia (custom)</option>' +
            "</select>" +
          "</label>" +
          '<label class="lt-field">' +
            "<span>Tema corto</span>" +
            '<input type="text" name="topic" class="lt-input" required placeholder="Ej. D1 · tool_result paralelo">' +
          "</label>" +
        "</div>" +
        '<label class="lt-field">' +
          "<span>Ancla en 1 línea (máx. 160 caracteres)</span>" +
          '<input type="text" name="anchorRule" class="lt-input" maxlength="160" placeholder="Regla memorizable en una sola línea...">' +
        "</label>" +
        '<label class="lt-field">' +
          "<span>Pregunta de evocación</span>" +
          '<textarea name="q" class="lt-textarea" rows="2" required placeholder="¿Qué ocurre si...?"></textarea>' +
        "</label>" +
        '<label class="lt-field">' +
          "<span>Respuesta verificada</span>" +
          '<textarea name="a" class="lt-textarea" rows="3" required placeholder="Regla técnica o arquitectura correcta..."></textarea>' +
        "</label>" +
        '<div class="lt-form-actions">' +
          '<button type="submit" class="lt-btn lt-btn--primary">Guardar en Caja 1</button>' +
          '<button type="button" class="lt-btn lt-btn--ghost" data-lt-action="toggle-add-form">Cancelar</button>' +
        "</div>" +
      "</form>"
    );
  }

  function renderSourcesHtml(card) {
    if (!card || !Array.isArray(card.sources) || card.sources.length === 0) return "";
    var allOfficial = card.sources.every(function (source) {
      return isOfficialSourceUrl(source.url);
    });
    var links = card.sources.map(function (source) {
      return (
        '<a class="lt-source-link" href="' + escapeHtml(source.url) + '" target="_blank" rel="noopener noreferrer">' +
          escapeHtml(source.title || source.url) +
          ' <span aria-hidden="true">↗</span>' +
        "</a>"
      );
    }).join("");
    return (
      '<div class="lt-sources">' +
        '<span class="lt-sources-label">' + (allOfficial ? "Fuente oficial" : "Fuente enlazada") + "</span>" +
        '<div class="lt-sources-links">' + links + "</div>" +
      "</div>"
    );
  }

  function renderActiveCardHtml(card) {
    var box = clampBox(card.box);
    var nextBox = Math.min(3, box + 1);
    var domain = normalizeDomain(card.domain, card.topic);
    var disabledAttr = state.revealed ? "" : " disabled";

    return (
      '<article class="lt-card" data-card-id="' + escapeHtml(card.id) + '">' +
        '<header class="lt-card-head">' +
          '<div class="lt-card-meta">' +
            '<span class="lt-pill lt-pill--domain">' + escapeHtml(domain) + "</span>" +
            '<span class="lt-pill lt-pill--box lt-box-' + box + '">' + escapeHtml(getBoxLabel(box)) + "</span>" +
            '<span class="lt-pill lt-pill--source">' + escapeHtml(getSourceLabel(card.source)) + "</span>" +
            (card.qid ? '<span class="lt-pill lt-pill--qid">' + escapeHtml(card.qid) + "</span>" : "") +
          "</div>" +
          '<div class="lt-card-head-right">' +
            '<span class="lt-card-stats" title="Repasos / Fallos">Repasos: ' +
              normalizeNonNegInt(card.reviews) + " · Fallos: " + normalizeNonNegInt(card.lapses) +
            "</span>" +
            '<button type="button" class="lt-btn lt-btn--danger-ghost lt-btn--xs" data-lt-action="remove-card" data-card-id="' + escapeHtml(card.id) + '">Eliminar</button>' +
          "</div>" +
        "</header>" +
        '<div class="lt-card-topic">' + formatInlineRichHtml(card.topic) + "</div>" +
        '<div class="lt-card-question">' + formatRichHtml(card.q) + "</div>" +
        '<div class="lt-recall-gate">' +
          '<label class="lt-recall-label" for="lt-recall-input">Paso 1 · Evocación activa (escribe tu respuesta antes de revelar)</label>' +
          '<textarea id="lt-recall-input" class="lt-recall-input" data-lt-recall="1" rows="3" placeholder="Intenta recordar la regla clave, el stop_reason o la corrección arquitectónica...">' +
            escapeHtml(state.recallDraft) +
          "</textarea>" +
          '<div class="lt-recall-actions">' +
            '<button type="button" class="lt-btn lt-btn--primary" data-lt-action="reveal"' + (state.revealed ? " disabled" : "") + ">" +
              (state.revealed ? "Respuesta revelada" : "He intentado recordar → Revelar respuesta") +
            "</button>" +
          "</div>" +
        "</div>" +
        (state.revealed
          ? '<div class="lt-answer-panel" role="region" aria-label="Respuesta verificada" aria-live="polite" tabindex="-1">' +
              '<div class="lt-answer-label">Respuesta verificada</div>' +
              '<div class="lt-answer-body">' + formatRichHtml(card.a) + "</div>" +
              (card.anchorRule
                ? '<div class="lt-answer-anchor"><strong>Ancla:</strong> ' + formatInlineRichHtml(card.anchorRule) + "</div>"
                : "") +
              renderSourcesHtml(card) +
            "</div>"
          : '<div class="lt-answer-locked">Calificación bloqueada hasta intentar recordar y revelar la respuesta.</div>') +
        '<div class="lt-grade-bar">' +
          '<button type="button" class="lt-btn lt-btn--fail" data-lt-grade="fail"' + disabledAttr + ">" +
            "Fallé → Caja 1 (hoy)" +
          "</button>" +
          '<button type="button" class="lt-btn lt-btn--pass" data-lt-grade="pass"' + disabledAttr + ">" +
            "Recordé → Caja " + nextBox +
          "</button>" +
        "</div>" +
      "</article>"
    );
  }

  function renderEmptyStateHtml(resolved, now) {
    var hasCardsInFilter = resolved.filteredCount > 0;
    var nextDueText = hasCardsInFilter ? formatNextDueLabel(resolved.sortedFiltered, now) : "";

    return (
      '<div class="lt-empty-card">' +
        '<div class="lt-empty-title">' + (hasCardsInFilter ? "¡Al día en este filtro!" : "Sin tarjetas en este filtro") + "</div>" +
        '<p class="lt-empty-desc">' +
          (hasCardsInFilter
            ? "No tienes tarjetas vencidas ahora mismo. " + escapeHtml(nextDueText)
            : "No hay tarjetas que coincidan con el filtro seleccionado.") +
        "</p>" +
        '<div class="lt-empty-actions">' +
          (hasCardsInFilter
            ? '<button type="button" class="lt-btn lt-btn--primary" data-lt-action="practice-ahead">Repasar igualmente</button>'
            : "") +
          (state.filter !== "all"
            ? '<button type="button" class="lt-btn lt-btn--ghost" data-lt-filter="all">Ver todas</button>'
            : "") +
          '<button type="button" class="lt-btn lt-btn--ghost" data-lt-action="toggle-add-form">+ Nueva tarjeta / fallo</button>' +
        "</div>" +
      "</div>"
    );
  }

  function getDomainMeta(domain) {
    var data = global.CCARF_DATA;
    var list = data && Array.isArray(data.domains) ? data.domains : [];
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].code === domain) {
        return {
          title: list[i].title || list[i].officialTitle || domain,
          officialTitle: list[i].officialTitle || list[i].title || domain,
          weight: list[i].weight
        };
      }
    }
    return { title: domain === "custom" ? "Tarjetas propias" : domain, officialTitle: domain, weight: null };
  }

  function renderSyllabusHtml(cards, stats, now) {
    var deck = global.CCARF_LEITNER_DECK;
    if (!deck || !Array.isArray(deck.cards) || deck.cards.length === 0) return "";

    var order = ["D1", "D2", "D3", "D4", "D5"];
    var groups = { D1: [], D2: [], D3: [], D4: [], D5: [] };
    var byId = {};
    var byQid = {};
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      if (!card) continue;
      if (card.id) byId[card.id] = card;
      if (card.qid && !byQid[card.qid]) byQid[card.qid] = card;
    }

    // El mapa refleja SIEMPRE los 70 tópicos oficiales (aunque falten en el mazo del usuario)
    // y separa las tarjetas propias/importadas en su propia sección.
    var deckIds = {};
    var deckQids = {};
    var covered = 0;
    var matched = {};
    for (var d = 0; d < deck.cards.length; d++) {
      var seed = deck.cards[d];
      if (!seed) continue;
      deckIds[seed.id] = true;
      if (seed.qid) deckQids[seed.qid] = true;
      var userCard = byId[seed.id] || (seed.qid ? byQid[seed.qid] : null) || null;
      if (userCard) {
        matched[userCard.id] = true;
        covered++;
      }
      var dom = normalizeDomain(seed.domain, seed.topic);
      if (!groups[dom]) groups[dom] = [];
      groups[dom].push({ seed: seed, card: userCard });
    }

    var extras = [];
    for (var e = 0; e < cards.length; e++) {
      var extra = cards[e];
      if (!extra) continue;
      if (matched[extra.id] || deckIds[extra.id]) continue;
      if (extra.qid && deckQids[extra.qid]) continue;
      extras.push(extra);
    }

    function topicRowHtml(topic, qid, card) {
      var qidHtml = qid ? '<span class="lt-topic-qid">' + escapeHtml(qid) + "</span>" : "";
      if (!card) {
        return (
          '<div class="lt-topic-row is-missing" aria-disabled="true" title="Falta en tu mazo; usa «Completar temario oficial»">' +
            '<span class="lt-topic-dot lt-topic-dot--missing" aria-hidden="true"></span>' +
            '<span class="lt-topic-name">' + formatInlineRichHtml(topic) + "</span>" + qidHtml +
            '<span class="lt-topic-state">Falta</span>' +
          "</div>"
        );
      }
      var box = clampBox(card.box);
      var dueNow = normalizeDue(card.due) <= now;
      return (
        '<button type="button" class="lt-topic-row" data-lt-topic-id="' + escapeHtml(card.id) + '" title="Repasar este tópico">' +
          '<span class="lt-topic-dot lt-topic-dot--b' + box + (dueNow ? " is-due" : "") + '" aria-hidden="true"></span>' +
          '<span class="lt-topic-name">' + formatInlineRichHtml(topic) + "</span>" + qidHtml +
          '<span class="lt-topic-state">' + (dueNow ? "Hoy" : "Caja " + box) + "</span>" +
        "</button>"
      );
    }

    var groupsHtml = order.map(function (dom) {
      var list = groups[dom];
      if (!list.length) return "";
      list.sort(function (a, b) {
        return String(a.seed.qid || "zzz").localeCompare(String(b.seed.qid || "zzz"));
      });
      var meta = getDomainMeta(dom);
      var dueCount = 0;
      var missingCount = 0;
      for (var j = 0; j < list.length; j++) {
        if (!list[j].card) missingCount++;
        else if (normalizeDue(list[j].card.due) <= now) dueCount++;
      }
      var rows = list.map(function (entry) {
        return topicRowHtml(entry.seed.topic, entry.seed.qid, entry.card);
      }).join("");

      return (
        '<section class="lt-syllabus-domain">' +
          '<header class="lt-syllabus-domain-head">' +
            '<span class="lt-syllabus-code">' + escapeHtml(dom) + "</span>" +
            '<span class="lt-syllabus-domain-title">' + escapeHtml(meta.title) + "</span>" +
            '<span class="lt-syllabus-count">' + list.length + " tópicos" +
              (dueCount ? " · " + dueCount + " hoy" : "") +
              (missingCount ? " · " + missingCount + " faltan" : "") +
            "</span>" +
          "</header>" +
          '<div class="lt-topic-list">' + rows + "</div>" +
        "</section>"
      );
    }).join("");

    var extrasHtml = "";
    if (extras.length > 0) {
      extras.sort(function (a, b) {
        return String(a.topic || "").localeCompare(String(b.topic || ""));
      });
      extrasHtml =
        '<section class="lt-syllabus-domain lt-syllabus-domain--extras">' +
          '<header class="lt-syllabus-domain-head">' +
            '<span class="lt-syllabus-code">PROPIAS</span>' +
            '<span class="lt-syllabus-domain-title">Tus tarjetas propias o importadas</span>' +
            '<span class="lt-syllabus-count">' + extras.length + (extras.length === 1 ? " tarjeta" : " tarjetas") + "</span>" +
          "</header>" +
          '<div class="lt-topic-list">' +
            extras.map(function (c) {
              return topicRowHtml(c.topic || "Tarjeta propia", c.qid || "", c);
            }).join("") +
          "</div>" +
        "</section>";
    }

    var missing = Math.max(0, (deck.cards.length || 0) - covered);
    var missingNote = missing > 0
      ? '<p class="lt-syllabus-missing">Tu mazo tiene ' + stats.total + " tarjetas; " +
        (missing === 1 ? "falta 1" : "faltan " + missing) +
        " del temario oficial. Pulsa «Completar temario oficial» para recuperar el temario completo sin perder tu progreso.</p>"
      : "";
    var metaText = escapeHtml(deck.deckVersion || "") + " · " + covered + "/" + (deck.cards.length || 0) + " oficiales" +
      (extras.length > 0 ? " + " + extras.length + " propias" : "") + " · consulta externa";

    return (
      '<details class="lt-syllabus" data-lt-syllabus="1"' + (state.syllabusOpen ? " open" : "") + ">" +
        '<summary class="lt-syllabus-summary">' +
          '<span class="lt-syllabus-summary-title">Mapa de tópicos del temario (' + (deck.cards.length || 0) + ")</span>" +
          '<span class="lt-syllabus-summary-meta">' + metaText + "</span>" +
        "</summary>" +
        '<p class="lt-syllabus-note">Elige un tópico para evocarlo antes de revelar. El punto indica tu caja actual: rojo = Caja 1 (hoy), ámbar = Caja 2 (+2d), verde = Caja 3 (+7d). Los tópicos oficiales que falten en tu mazo aparecen como «Falta».</p>' +
        missingNote +
        '<div class="lt-syllabus-groups">' + groupsHtml + extrasHtml + "</div>" +
      "</details>"
    );
  }

  function renderHtml() {
    var progress = getProgressSafe();
    var cards = progress.leitnerCards;
    var now = Date.now();
    var stats = getStats();
    var resolved = resolveActiveCard(cards, now);

    var filterDefs = [
      { key: "all", label: "Todas (" + stats.total + ")" },
      { key: "due", label: "Pendientes (" + stats.due + ")" },
      { key: "D1", label: "D1 (" + stats.byDomain.D1 + ")" },
      { key: "D2", label: "D2 (" + stats.byDomain.D2 + ")" },
      { key: "D3", label: "D3 (" + stats.byDomain.D3 + ")" },
      { key: "D4", label: "D4 (" + stats.byDomain.D4 + ")" },
      { key: "D5", label: "D5 (" + stats.byDomain.D5 + ")" },
      { key: "custom", label: "Propias (" + stats.byDomain.custom + ")" }
    ];

    var filtersHtml = filterDefs.map(function (f) {
      var active = state.filter === f.key;
      return (
        '<button type="button" class="lt-chip' + (active ? " is-active" : "") + '" data-lt-filter="' +
        f.key + '" aria-pressed="' + (active ? "true" : "false") + '">' +
        escapeHtml(f.label) +
        "</button>"
      );
    }).join("");

    var feedbackHtml = state.feedback
      ? '<div class="lt-feedback lt-feedback--' + escapeHtml(state.feedback.type || "info") + '" role="status">' +
          "<span>" + escapeHtml(state.feedback.text) + "</span>" +
          '<button type="button" class="lt-feedback-close" data-lt-action="dismiss-feedback" aria-label="Cerrar aviso">×</button>' +
        "</div>"
      : "";
    var subtitle = stats.deckAvailable
      ? "Micro-lote estricto: 1 tarjeta por turno · " + stats.deckTotal + " tópicos con fuente oficial verificada"
      : "Micro-lote estricto: 1 tarjeta por turno · Evoca antes de revelar";

    return (
      '<section class="lt-root" data-lt-root="1">' +
        '<div class="lt-toolbar">' +
          '<div class="lt-toolbar-title">' +
            "<h3>Entrenador Leitner · Retención Espaciada</h3>" +
            '<p class="lt-subtitle">' + escapeHtml(subtitle) + "</p>" +
          "</div>" +
          '<div class="lt-toolbar-actions">' +
            (stats.deckAvailable
              ? '<button type="button" class="lt-btn lt-btn--ghost" data-lt-action="sync-deck">Completar temario oficial</button>'
              : "") +
            '<button type="button" class="lt-btn lt-btn--ghost" data-lt-action="sync-missed">Sincronizar fallos del simulador</button>' +
            '<button type="button" class="lt-btn lt-btn--ghost" data-lt-action="toggle-add-form">+ Nueva tarjeta / fallo</button>' +
            '<button type="button" class="lt-btn lt-btn--ghost" data-lt-action="export">Exportar JSON</button>' +
            '<button type="button" class="lt-btn lt-btn--ghost" data-lt-action="import">Importar JSON</button>' +
            '<input type="file" accept=".json,application/json" data-lt-import="1" hidden>' +
          "</div>" +
        "</div>" +
        feedbackHtml +
        '<div class="lt-metrics" role="region" aria-label="Métricas Leitner">' +
          '<div class="lt-metric lt-metric--b1"><span class="lt-metric-label">Caja 1 (hoy)</span><strong class="lt-metric-val">' + stats.box1 + "</strong></div>" +
          '<div class="lt-metric lt-metric--b2"><span class="lt-metric-label">Caja 2 (+2d)</span><strong class="lt-metric-val">' + stats.box2 + "</strong></div>" +
          '<div class="lt-metric lt-metric--b3"><span class="lt-metric-label">Caja 3 (+7d)</span><strong class="lt-metric-val">' + stats.box3 + "</strong></div>" +
          '<div class="lt-metric lt-metric--due"><span class="lt-metric-label">Pendientes hoy</span><strong class="lt-metric-val">' + stats.due + "</strong></div>" +
        "</div>" +
        '<div class="lt-filters" role="group" aria-label="Filtros de tarjetas">' + filtersHtml + "</div>" +
        renderAddFormHtml() +
        renderAnchorBannerHtml(resolved.card) +
        (resolved.card ? renderActiveCardHtml(resolved.card) : renderEmptyStateHtml(resolved, now)) +
        renderSyllabusHtml(cards, stats, now) +
      "</section>"
    );
  }

  function applyPendingFocus() {
    var target = state.focusTarget;
    if (!target || typeof document === "undefined") return;
    state.focusTarget = null;
    var el = null;
    if (target === "answer") el = document.querySelector(".lt-answer-panel");
    else if (target === "recall") el = document.querySelector("#lt-recall-input");
    if (el && typeof el.focus === "function") {
      try {
        el.focus({ preventScroll: true });
      } catch (_) {
        try { el.focus(); } catch (_) {}
      }
    }
  }

  function scheduleFocusRestore() {
    if (!state.focusTarget || typeof global.setTimeout !== "function") return;
    global.setTimeout(applyPendingFocus, 0);
  }

  function triggerRerender(rootEl, ltRoot) {
    if (adapter && typeof adapter.onMutate === "function") {
      adapter.onMutate();
    } else if (ltRoot && ltRoot.parentNode) {
      var parent = ltRoot.parentNode;
      ltRoot.outerHTML = renderHtml();
      bind(parent);
    } else if (rootEl) {
      rootEl.innerHTML = renderHtml();
      bind(rootEl);
    }
    scheduleFocusRestore();
  }

  function bind(rootEl) {
    if (!rootEl || typeof rootEl.querySelector !== "function") return;
    var ltRoot = rootEl.matches && rootEl.matches("[data-lt-root]")
      ? rootEl
      : rootEl.querySelector("[data-lt-root]");
    if (!ltRoot || ltRoot.__ltBound) return;
    ltRoot.__ltBound = true;

    ltRoot.addEventListener("input", function (e) {
      var target = e.target;
      if (target && target.matches && target.matches("[data-lt-recall]")) {
        state.recallDraft = target.value;
      }
    });

    ltRoot.addEventListener("toggle", function (e) {
      var target = e.target;
      if (target && target.matches && target.matches("[data-lt-syllabus]")) {
        state.syllabusOpen = Boolean(target.open);
      }
    }, true);

    ltRoot.addEventListener("click", function (e) {
      var topicBtn = e.target && e.target.closest ? e.target.closest("[data-lt-topic-id]") : null;
      if (topicBtn && ltRoot.contains(topicBtn)) {
        var focused = focusCardById(topicBtn.getAttribute("data-lt-topic-id"));
        if (focused) {
          triggerRerender(rootEl, ltRoot);
          if (typeof global.setTimeout === "function") {
            global.setTimeout(function () {
              var cardEl = typeof document !== "undefined" ? document.querySelector(".lt-card") : null;
              if (cardEl && typeof cardEl.scrollIntoView === "function") {
                cardEl.scrollIntoView({ block: "center", behavior: "smooth" });
              }
            }, 60);
          }
        }
        return;
      }

      var btn = e.target && e.target.closest ? e.target.closest("[data-lt-action], [data-lt-grade], [data-lt-filter]") : null;
      if (!btn || !ltRoot.contains(btn)) return;

      var filterVal = btn.getAttribute("data-lt-filter");
      if (filterVal && VALID_FILTERS.indexOf(filterVal) !== -1) {
        state.filter = filterVal;
        state.revealed = false;
        state.recallDraft = "";
        state.forcedCardId = null;
        state.practiceAhead = false;
        triggerRerender(rootEl, ltRoot);
        return;
      }

      var gradeVal = btn.getAttribute("data-lt-grade");
      if (gradeVal === "pass" || gradeVal === "fail") {
        if (gradeActiveCard(gradeVal === "pass")) {
          triggerRerender(rootEl, ltRoot);
        }
        return;
      }

      var action = btn.getAttribute("data-lt-action");
      if (action === "toggle-anchor") {
        state.hideAnchorDuringRecall = !state.hideAnchorDuringRecall;
        triggerRerender(rootEl, ltRoot);
      } else if (action === "reveal") {
        state.revealed = true;
        state.focusTarget = "answer";
        triggerRerender(rootEl, ltRoot);
      } else if (action === "import") {
        var fileInput = ltRoot.querySelector("[data-lt-import]");
        if (fileInput && typeof fileInput.click === "function") fileInput.click();
      } else if (action === "practice-ahead") {
        state.practiceAhead = true;
        state.revealed = false;
        state.recallDraft = "";
        triggerRerender(rootEl, ltRoot);
      } else if (action === "sync-missed") {
        syncFromMissed();
        triggerRerender(rootEl, ltRoot);
      } else if (action === "sync-deck") {
        syncFromDeck();
        triggerRerender(rootEl, ltRoot);
      } else if (action === "toggle-add-form") {
        state.showAddForm = !state.showAddForm;
        triggerRerender(rootEl, ltRoot);
      } else if (action === "remove-card") {
        var cid = btn.getAttribute("data-card-id");
        var confirmed = true;
        if (typeof global.confirm === "function") {
          confirmed = global.confirm("¿Eliminar esta tarjeta del mazo? Su progreso (caja, repasos y fallos) se perderá. Las reglas del Cuaderno no se borran.");
        }
        if (confirmed && removeCard(cid)) {
          state.feedback = { type: "info", text: "Tarjeta eliminada del mazo." };
          triggerRerender(rootEl, ltRoot);
        }
      } else if (action === "export") {
        downloadExport();
        state.feedback = { type: "success", text: "Mazo exportado como " + EXPORT_FILENAME + "." };
        triggerRerender(rootEl, ltRoot);
      } else if (action === "dismiss-feedback") {
        state.feedback = null;
        triggerRerender(rootEl, ltRoot);
      }
    });

    ltRoot.addEventListener("submit", function (e) {
      var form = e.target;
      if (!form || !form.matches || !form.matches("[data-lt-add-form]")) return;
      e.preventDefault();
      var fd = new FormData(form);
      var created = addCustomCard({
        domain: String(fd.get("domain") || "custom"),
        topic: String(fd.get("topic") || "").trim(),
        anchorRule: String(fd.get("anchorRule") || "").trim(),
        q: String(fd.get("q") || "").trim(),
        a: String(fd.get("a") || "").trim(),
        source: "custom"
      });
      if (!created) {
        state.feedback = { type: "error", text: "Completa al menos pregunta y respuesta." };
      }
      triggerRerender(rootEl, ltRoot);
    });

    ltRoot.addEventListener("change", function (e) {
      var input = e.target;
      if (!input || !input.matches || !input.matches("[data-lt-import]")) return;
      var file = input.files && input.files[0];
      input.value = "";
      if (!file) return;

      var reader = new FileReader();
      reader.onload = function () {
        var result = importJson(String(reader.result || ""));
        if (result.ok) {
          state.feedback = {
            type: "success",
            text: "Importación completada: +" + result.added + " nuevas, " + result.updated + " actualizadas (" + result.total + " en total)."
          };
        } else {
          state.feedback = {
            type: "error",
            text: result.error || "No se pudo importar el archivo JSON."
          };
        }
        triggerRerender(rootEl, ltRoot);
      };
      reader.onerror = function () {
        state.feedback = { type: "error", text: "Error al leer el archivo seleccionado." };
        triggerRerender(rootEl, ltRoot);
      };
      reader.readAsText(file, "utf-8");
    });
  }

  global.CCARFLeitner = {
    init: init,
    syncFromNotebook: syncFromNotebook,
    syncFromDeck: syncFromDeck,
    mergeDeckCards: mergeDeckCards,
    getDeckMeta: getDeckMeta,
    renderHtml: renderHtml,
    renderSourcesHtml: renderSourcesHtml,
    formatRichHtml: formatRichHtml,
    formatInlineRichHtml: formatInlineRichHtml,
    bind: bind,
    exportJson: exportJson,
    importJson: importJson,
    addCustomCard: addCustomCard,
    removeCard: removeCard,
    focusQuestion: focusQuestion,
    focusCardById: focusCardById,
    getStats: getStats,
    buildDeckPayload: buildDeckPayload,
    downloadExport: downloadExport,
    SEED_VERSION: SEED_VERSION
  };
})(window);
