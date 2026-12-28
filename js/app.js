/**
 * CCAR-F Architect Studio — Aplicación Principal (window.CCARFApp)
 * Responsabilidades:
 *  1. Navegación entre vistas + Tema claro/oscuro persistente + Integración con window.CCARFLabs
 *  2. Dashboard dinámico con maestría D1–D5, badge 100–1000, 6 escenarios y plan de 7 pasos
 *  3. Motor de Examen (Estudio Guiado con barajado de fallos + Cuaderno de Fallos + Simulacro Cronometrado sin pausa 100–1000 con Radar SVG)
 *  4. Analizador Anti-Trampas e Importador de Preguntas de Chrome (ccarf_custom_questions_v1)
 */
(function () {
  "use strict";

  const STORAGE_KEYS = {
    PROGRESS: "ccarf_progress_v1",
    CUSTOM_QUESTIONS: "ccarf_custom_questions_v1",
    THEME: "ccarf_theme"
  };

  const OFFICIAL_WEIGHTS = {
    D1: 0.27,
    D2: 0.18,
    D3: 0.20,
    D4: 0.20,
    D5: 0.15
  };

  const DOMAIN_META_FALLBACK = {
    D1: { code: "D1", title: "Arquitectura Agéntica y Orquestación", weight: 27, colorVar: "--d1-color" },
    D2: { code: "D2", title: "Diseño de Tools e Integración MCP", weight: 18, colorVar: "--d2-color" },
    D3: { code: "D3", title: "Configuración y Flujos de Claude Code", weight: 20, colorVar: "--d3-color" },
    D4: { code: "D4", title: "Prompt Engineering y Salida Estructurada", weight: 20, colorVar: "--d4-color" },
    D5: { code: "D5", title: "Gestión de Contexto y Fiabilidad", weight: 15, colorVar: "--d5-color" }
  };

  const OFFICIAL_SCENARIOS = [
    "Customer Support Resolution Agent",
    "Code Generation with Claude Code",
    "Multi-Agent Research System",
    "Developer Productivity & Agent Skills",
    "Claude Code in CI/CD",
    "Structured Data Extraction",
    "Long-Running Multi-Session Engineering Agent"
  ];

  const LETTERS = ["A", "B", "C", "D"];
  const CONTRACT_D1_IDS = new Set(["Q01", "Q02", "Q03", "Q46", "Q47"]);

  // =========================================================================
  // Estado interno de la aplicación
  // =========================================================================
  let initialized = false;
  let activeView = "dashboard";
  let progress = loadProgress();
  let customQuestions = loadCustomQuestions();

  // Estado del motor de examen
  const examState = {
    mode: "guided", // "guided" | "timed" | "leitner"
    // Modo 1: Estudio Guiado
    guidedDomain: "ALL",
    guidedScenario: "ALL",
    guidedMissedOnly: false,
    guidedQueue: [], // array de { question, perm: [0,1,2,3] }
    guidedIndex: 0,
    guidedSelected: null, // índice visual seleccionado en la pregunta actual (0..3)
    notebookOpen: false,
    notebookImportStatus: null, // { type: "success" | "error" | "info", text: string } | null

    // Modo 2: Simulacro Cronometrado (sin pausa)
    timedPhase: "lobby", // "lobby" | "running" | "results"
    timedVariant: "quick", // "quick" | "full" | "extended"
    timedQuestions: [], // array de { question, perm: [0,1,2,3] }
    timedIndex: 0,
    timedAnswers: {}, // { [questionId]: visualIndex }
    timedFlags: {}, // { [questionId]: true }
    timedSecondsLeft: 0,
    timedTotalSeconds: 0,
    timedTimerId: null,
    timedResult: null,
    timedReviewFilter: "all" // "all" | "missed" | "flagged"
  };

  // Estado del analizador Chrome
  const importerState = {
    rawText: "",
    lastAnalysis: null,
    toastMessage: ""
  };

  // =========================================================================
  // Utilidades de persistencia, formato y seguridad
  // =========================================================================
  function loadProgress() {
    const fallback = {
      answered: {},
      notebook: [],
      studyPlanDone: {},
      examHistory: [],
      leitnerCards: [],
      leitnerInitialized: false,
      leitnerSeedVersion: 0
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.PROGRESS);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return {
        answered: parsed && typeof parsed.answered === "object" && parsed.answered ? parsed.answered : {},
        notebook: Array.isArray(parsed && parsed.notebook) ? parsed.notebook : [],
        studyPlanDone: parsed && typeof parsed.studyPlanDone === "object" && parsed.studyPlanDone ? parsed.studyPlanDone : {},
        examHistory: Array.isArray(parsed && parsed.examHistory) ? parsed.examHistory : [],
        leitnerCards: Array.isArray(parsed && parsed.leitnerCards) ? parsed.leitnerCards : [],
        leitnerInitialized: Boolean(parsed && parsed.leitnerInitialized),
        leitnerSeedVersion: parsed && parsed.leitnerSeedVersion != null && Number.isFinite(Number(parsed.leitnerSeedVersion))
          ? Number(parsed.leitnerSeedVersion)
          : 0
      };
    } catch (_) {
      return fallback;
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEYS.PROGRESS, JSON.stringify(progress));
    } catch (_) {
      // Ignorar cuota llena en modo privado
    }
  }

  function loadCustomQuestions() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.CUSTOM_QUESTIONS);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveCustomQuestions() {
    try {
      localStorage.setItem(STORAGE_KEYS.CUSTOM_QUESTIONS, JSON.stringify(customQuestions));
    } catch (_) {
      // Ignorar cuota llena
    }
  }

  function getAllQuestions() {
    const base = Array.isArray(window.CCARF_QUESTIONS) ? window.CCARF_QUESTIONS : [];
    return base.concat(customQuestions);
  }

  function getDomainsData() {
    const data = window.CCARF_DATA && Array.isArray(window.CCARF_DATA.domains)
      ? window.CCARF_DATA.domains
      : Object.values(DOMAIN_META_FALLBACK);
    return data.map(function (d) {
      const code = d.code || d.id || "D1";
      const fb = DOMAIN_META_FALLBACK[code] || DOMAIN_META_FALLBACK.D1;
      return {
        code: code,
        labId: d.labId || ("lab-" + code.toLowerCase()),
        title: d.title || d.name || fb.title,
        officialTitle: d.officialTitle || d.title || fb.title,
        weight: typeof d.weight === "number" ? d.weight : parseInt(d.weight, 10) || fb.weight,
        colorVar: d.colorVar || fb.colorVar,
        summary: d.summary || d.description || "",
        goldenRules: Array.isArray(d.goldenRules) ? d.goldenRules : (Array.isArray(d.rules) ? d.rules : []),
        extraFocus: Array.isArray(d.extraFocus) ? d.extraFocus : []
      };
    });
  }

  function getScenariosData() {
    if (window.CCARF_DATA && Array.isArray(window.CCARF_DATA.scenarios)) {
      return window.CCARF_DATA.scenarios.map(function (s, idx) {
        if (typeof s === "string") {
          return { id: "sc-" + idx, title: s, badge: "Escenario", domains: [], architecture: "", examFocus: "", classicTrap: "" };
        }
        return {
          id: s.id || ("sc-" + idx),
          title: s.title || s.name || OFFICIAL_SCENARIOS[idx] || "Escenario",
          badge: s.badge || "Producción",
          domains: Array.isArray(s.domains) ? s.domains : [],
          architecture: s.architecture || s.description || "",
          examFocus: s.examFocus || "",
          classicTrap: s.classicTrap || ""
        };
      });
    }
    return OFFICIAL_SCENARIOS.map(function (title, idx) {
      return { id: "sc-" + idx, title: title, badge: "Escenario Oficial", domains: [], architecture: "", examFocus: "", classicTrap: "" };
    });
  }

  function getStudyPlanData() {
    if (window.CCARF_DATA && Array.isArray(window.CCARF_DATA.studyPlan)) {
      return window.CCARF_DATA.studyPlan.map(function (item, idx) {
        if (typeof item === "string") {
          return { step: idx + 1, title: item, detail: "", tag: "Paso " + (idx + 1) };
        }
        return {
          step: item.step || (idx + 1),
          title: item.title || item.label || "",
          detail: item.detail || item.description || "",
          tag: item.tag || ("Paso " + (idx + 1))
        };
      });
    }
    return [];
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatInlineCode(str) {
    return escapeHtml(str).replace(/`([^`]+)`/g, '<code class="ccarf-inline-code">$1</code>');
  }

  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function formatTimeMMSS(totalSec) {
    const sec = Math.max(0, Math.floor(totalSec));
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return String(mins).padStart(2, "0") + ":" + String(rem).padStart(2, "0");
  }

  function getDomainBadgeClass(code) {
    const c = String(code || "D1").toLowerCase();
    return "badge badge-" + (["d1", "d2", "d3", "d4", "d5"].indexOf(c) !== -1 ? c : "d1");
  }

  function getDomainColor(code) {
    const map = {
      D1: "var(--d1-color, #D97757)",
      D2: "var(--d2-color, #4B8BF4)",
      D3: "var(--d3-color, #9B72F2)",
      D4: "var(--d4-color, #2E9B68)",
      D5: "var(--d5-color, #E0A030)"
    };
    return map[code] || "var(--accent, #D97757)";
  }

  // =========================================================================
  // Cálculo de métricas globales y escala CCAR-F (100–1000, corte 720)
  // =========================================================================
  function computeDomainStats() {
    const allQ = getAllQuestions();
    const stats = {};
    ["D1", "D2", "D3", "D4", "D5"].forEach(function (d) {
      stats[d] = { code: d, total: 0, answered: 0, correct: 0, missed: 0, accuracy: 0, mastery: 0 };
    });

    allQ.forEach(function (q) {
      const d = stats[q.domain] ? q.domain : "D1";
      stats[d].total += 1;
      const rec = progress.answered[q.id];
      if (rec) {
        stats[d].answered += 1;
        if (rec.correct) {
          stats[d].correct += 1;
        } else {
          stats[d].missed += 1;
        }
      }
    });

    Object.keys(stats).forEach(function (d) {
      const s = stats[d];
      s.accuracy = s.answered > 0 ? Math.round((s.correct / s.answered) * 100) : 0;
      s.mastery = s.total > 0 ? Math.round((s.correct / s.total) * 100) : 0;
    });

    return stats;
  }

  function computeGlobalReadiness() {
    const stats = computeDomainStats();
    let totalAnswered = 0;
    let totalCorrect = 0;
    let weightedSum = 0;
    let coveredWeight = 0;

    Object.keys(OFFICIAL_WEIGHTS).forEach(function (d) {
      const s = stats[d];
      totalAnswered += s.answered;
      totalCorrect += s.correct;
      if (s.answered > 0) {
        weightedSum += (s.correct / s.answered) * OFFICIAL_WEIGHTS[d];
        coveredWeight += OFFICIAL_WEIGHTS[d];
      }
    });

    if (totalAnswered === 0) {
      return { hasData: false, score1000: null, totalAnswered: 0, totalCorrect: 0, passed: false };
    }

    // Puntaje estimado sobre dominios evaluados (escala oficial 100–1000)
    const ratio = coveredWeight > 0 ? (weightedSum / coveredWeight) : (totalCorrect / totalAnswered);
    const score1000 = Math.round(100 + ratio * 900);
    return {
      hasData: true,
      score1000: score1000,
      totalAnswered: totalAnswered,
      totalCorrect: totalCorrect,
      passed: score1000 >= 720
    };
  }

  function getMissedQuestions() {
    return getAllQuestions().filter(function (q) {
      const rec = progress.answered[q.id];
      return rec && rec.correct === false;
    });
  }

  function getBreakdownTagTone(tag) {
    const lower = String(tag || "").toLowerCase();
    if (lower.indexOf("correcta") !== -1 || lower.indexOf("arquitectura correcta") !== -1) return "success";
    if (lower.indexOf("trampa") !== -1 || lower.indexOf("peligroso") !== -1) return "danger";
    return "warning";
  }

  // =========================================================================
  // Inyección de estilos propios (<style id="app-scoped-styles">)
  // =========================================================================
  function injectScopedStyles() {
    if (document.getElementById("app-scoped-styles")) return;
    const style = document.createElement("style");
    style.id = "app-scoped-styles";
    style.textContent = `
      /* === Readiness Badge States === */
      #global-readiness-badge.ccarf-ready-pass {
        border-color: var(--success, #2E9B68);
        background: var(--success-soft, rgba(46, 155, 104, 0.16));
        color: var(--success, #2E9B68);
      }
      #global-readiness-badge.ccarf-ready-pass .readiness-dot {
        background: var(--success, #2E9B68);
        box-shadow: 0 0 8px var(--success, #2E9B68);
      }
      #global-readiness-badge.ccarf-ready-warn {
        border-color: var(--warning, #D99B26);
        background: var(--warning-soft, rgba(217, 155, 38, 0.16));
        color: var(--warning, #D99B26);
      }
      #global-readiness-badge.ccarf-ready-warn .readiness-dot {
        background: var(--warning, #D99B26);
      }

      /* === Inline code === */
      .ccarf-inline-code {
        font-family: var(--font-mono, monospace);
        font-size: 0.88em;
        padding: 0.12em 0.42em;
        border-radius: 5px;
        background: var(--bg-elevated, #24211e);
        border: 1px solid var(--border, rgba(255,255,255,0.1));
        color: var(--accent, #D97757);
      }

      /* === Dashboard Cards === */
      .ccarf-domain-card {
        display: flex;
        flex-direction: column;
        gap: 14px;
        background: var(--bg-secondary, #1b1917);
        border: 1px solid var(--border, rgba(255,255,255,0.1));
        border-top: 3px solid var(--dom-color, var(--accent));
        border-radius: var(--radius-lg, 18px);
        padding: 20px;
        box-shadow: var(--shadow-card);
        transition: transform 0.18s ease, border-color 0.18s ease;
      }
      .ccarf-domain-card:hover {
        transform: translateY(-2px);
        border-color: var(--border-strong, rgba(255,255,255,0.2));
      }
      .ccarf-domain-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .ccarf-weight-pill {
        font-family: var(--font-mono, monospace);
        font-size: 0.78rem;
        font-weight: 700;
        padding: 3px 9px;
        border-radius: 999px;
        background: var(--bg-elevated, #24211e);
        color: var(--text-primary, #f4f0ea);
        border: 1px solid var(--border-strong, rgba(255,255,255,0.18));
      }
      .ccarf-domain-title {
        margin: 0;
        font-size: 1.06rem;
        line-height: 1.3;
        color: var(--text-primary);
      }
      .ccarf-domain-sub {
        margin: -6px 0 0;
        font-size: 0.8rem;
        color: var(--text-muted);
        font-family: var(--font-mono, monospace);
      }
      .ccarf-mastery-row {
        display: flex;
        justify-content: space-between;
        font-size: 0.82rem;
        color: var(--text-secondary);
        margin-bottom: 6px;
      }
      .ccarf-bar-track {
        height: 8px;
        width: 100%;
        border-radius: 999px;
        background: var(--bg-elevated, #24211e);
        overflow: hidden;
        border: 1px solid var(--border);
      }
      .ccarf-bar-fill {
        height: 100%;
        border-radius: 999px;
        transition: width 0.35s ease;
      }
      .ccarf-rules-details {
        background: var(--bg-elevated, #24211e);
        border: 1px solid var(--border);
        border-radius: var(--radius-md, 12px);
        padding: 10px 12px;
        font-size: 0.84rem;
      }
      .ccarf-rules-details summary {
        cursor: pointer;
        font-weight: 600;
        color: var(--text-primary);
        list-style: none;
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .ccarf-rules-details summary::-webkit-details-marker { display: none; }
      .ccarf-rules-details summary::after {
        content: "+";
        font-family: var(--font-mono);
        color: var(--accent);
        font-weight: 700;
      }
      .ccarf-rules-details[open] summary::after { content: "−"; }
      .ccarf-rules-list {
        margin: 10px 0 0;
        padding-left: 18px;
        display: flex;
        flex-direction: column;
        gap: 7px;
        color: var(--text-secondary);
        line-height: 1.45;
      }
      .ccarf-card-actions {
        margin-top: auto;
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
        padding-top: 4px;
      }

      /* === Scenario Cards === */
      .ccarf-scenario-card {
        display: flex;
        flex-direction: column;
        gap: 12px;
        background: var(--bg-secondary);
        border: 1px solid var(--border);
        border-radius: var(--radius-lg, 18px);
        padding: 20px;
        box-shadow: var(--shadow-card);
      }
      .ccarf-scenario-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 10px;
      }
      .ccarf-scenario-title {
        margin: 0;
        font-size: 1rem;
        color: var(--text-primary);
        line-height: 1.3;
      }
      .ccarf-scenario-domains {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .ccarf-scenario-meta {
        font-size: 0.84rem;
        color: var(--text-secondary);
        line-height: 1.48;
        margin: 0;
      }
      .ccarf-scenario-trap {
        font-size: 0.8rem;
        padding: 8px 10px;
        border-radius: var(--radius-sm, 8px);
        background: var(--danger-soft, rgba(224,82,82,0.12));
        border-left: 3px solid var(--danger, #E05252);
        color: var(--text-secondary);
        line-height: 1.4;
      }
      .ccarf-scenario-foot {
        margin-top: auto;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding-top: 6px;
        border-top: 1px solid var(--border);
      }

      /* === Study Plan === */
      .ccarf-plan-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 14px;
        flex-wrap: wrap;
      }
      .ccarf-plan-list {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .ccarf-plan-item {
        display: flex;
        align-items: flex-start;
        gap: 14px;
        padding: 14px 16px;
        border-radius: var(--radius-md, 12px);
        background: var(--bg-secondary);
        border: 1px solid var(--border);
        cursor: pointer;
        transition: border-color 0.16s ease, background 0.16s ease;
      }
      .ccarf-plan-item:hover {
        border-color: var(--border-strong);
      }
      .ccarf-plan-item.is-done {
        border-color: rgba(46, 155, 104, 0.35);
        background: var(--success-soft);
      }
      .ccarf-plan-item input[type="checkbox"] {
        width: 19px;
        height: 19px;
        margin-top: 2px;
        accent-color: var(--success, #2E9B68);
        cursor: pointer;
        flex-shrink: 0;
      }
      .ccarf-plan-content { flex: 1; }
      .ccarf-plan-title-row {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        margin-bottom: 4px;
      }
      .ccarf-plan-title {
        font-weight: 600;
        color: var(--text-primary);
        font-size: 0.95rem;
      }
      .ccarf-plan-item.is-done .ccarf-plan-title {
        text-decoration: line-through;
        opacity: 0.8;
      }
      .ccarf-plan-detail {
        margin: 0;
        font-size: 0.84rem;
        color: var(--text-secondary);
        line-height: 1.45;
      }

      /* === Exam Stage Shell === */
      .ccarf-exam-topbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 14px;
        padding: 16px 20px;
        background: var(--bg-secondary);
        border: 1px solid var(--border);
        border-radius: var(--radius-lg, 18px);
        margin-bottom: 18px;
        box-shadow: var(--shadow-card);
      }
      .ccarf-mode-switch {
        display: inline-flex;
        flex-wrap: wrap;
        max-width: 100%;
        padding: 4px;
        border-radius: 12px;
        background: var(--bg-elevated);
        border: 1px solid var(--border);
        gap: 4px;
      }
      .ccarf-mode-btn {
        border: none;
        background: transparent;
        color: var(--text-secondary);
        padding: 9px 15px;
        border-radius: 9px;
        font-weight: 600;
        font-size: 0.88rem;
        cursor: pointer;
        transition: all 0.16s ease;
      }
      .ccarf-mode-btn.active {
        background: var(--accent, #D97757);
        color: #fff;
        box-shadow: 0 2px 10px rgba(217, 119, 87, 0.35);
      }
      @media (max-width: 480px) {
        .ccarf-mode-switch {
          width: 100%;
          flex-direction: column;
          align-items: stretch;
        }
        .ccarf-mode-btn {
          width: 100%;
          text-align: center;
        }
      }

      /* === Guided Filters === */
      .ccarf-filter-bar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 10px;
        padding: 14px 18px;
        background: var(--bg-secondary);
        border: 1px solid var(--border);
        border-radius: var(--radius-md, 12px);
        margin-bottom: 18px;
      }
      .ccarf-pill-group {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .ccarf-filter-pill {
        border: 1px solid var(--border-strong);
        background: var(--bg-elevated);
        color: var(--text-secondary);
        padding: 6px 12px;
        border-radius: 999px;
        font-size: 0.82rem;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .ccarf-filter-pill.active {
        background: var(--accent-soft);
        border-color: var(--accent);
        color: var(--accent);
      }
      .ccarf-select {
        background: var(--bg-elevated);
        color: var(--text-primary);
        border: 1px solid var(--border-strong);
        border-radius: var(--radius-sm, 8px);
        padding: 7px 12px;
        font-size: 0.84rem;
        font-family: inherit;
      }
      .ccarf-retry-btn {
        border: 1px solid var(--warning, #D99B26);
        background: var(--warning-soft);
        color: var(--warning, #D99B26);
        padding: 7px 13px;
        border-radius: 999px;
        font-size: 0.82rem;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .ccarf-retry-btn.active {
        background: var(--warning, #D99B26);
        color: #131211;
      }

      /* === Question Card === */
      .ccarf-q-card {
        background: var(--bg-secondary);
        border: 1px solid var(--border);
        border-radius: var(--radius-lg, 18px);
        padding: 24px;
        box-shadow: var(--shadow-card);
      }
      .ccarf-q-meta {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 10px;
        margin-bottom: 14px;
      }
      .ccarf-q-tags {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
      }
      .ccarf-q-stem {
        font-size: 1.04rem;
        line-height: 1.62;
        color: var(--text-primary);
        margin: 0 0 16px;
      }
      .ccarf-code-ctx {
        background: var(--bg-code, #0d0c0b);
        color: var(--code-text, #ebe5dc);
        border: 1px solid var(--code-border, rgba(255,255,255,0.12));
        border-radius: var(--radius-md, 12px);
        padding: 14px 16px;
        font-family: var(--font-mono, monospace);
        font-size: 0.82rem;
        line-height: 1.5;
        overflow-x: auto;
        margin: 0 0 18px;
        white-space: pre-wrap;
      }
      .ccarf-options-list {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .ccarf-opt-btn {
        display: flex;
        align-items: flex-start;
        gap: 12px;
        text-align: left;
        width: 100%;
        padding: 14px 16px;
        border-radius: var(--radius-md, 12px);
        border: 1px solid var(--border-strong);
        background: var(--bg-elevated);
        color: var(--text-primary);
        font-size: 0.94rem;
        line-height: 1.5;
        cursor: pointer;
        transition: border-color 0.15s ease, background 0.15s ease, transform 0.12s ease;
      }
      .ccarf-opt-btn:hover:not(:disabled) {
        border-color: var(--accent);
        background: var(--accent-soft);
      }
      .ccarf-opt-btn.is-selected {
        border-color: var(--accent);
        background: var(--accent-soft);
        box-shadow: 0 0 0 2px rgba(217, 119, 87, 0.25);
      }
      .ccarf-opt-btn.is-correct {
        border-color: var(--success, #2E9B68);
        background: var(--success-soft);
      }
      .ccarf-opt-btn.is-wrong {
        border-color: var(--danger, #E05252);
        background: var(--danger-soft);
      }
      .ccarf-opt-letter {
        width: 28px;
        height: 28px;
        border-radius: 8px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-family: var(--font-mono);
        font-weight: 700;
        font-size: 0.84rem;
        flex-shrink: 0;
        background: var(--bg-secondary);
        border: 1px solid var(--border-strong);
        color: var(--text-primary);
      }
      .ccarf-opt-btn.is-correct .ccarf-opt-letter {
        background: var(--success);
        border-color: var(--success);
        color: #fff;
      }
      .ccarf-opt-btn.is-wrong .ccarf-opt-letter {
        background: var(--danger);
        border-color: var(--danger);
        color: #fff;
      }
      .ccarf-opt-btn.is-selected .ccarf-opt-letter {
        background: var(--accent);
        border-color: var(--accent);
        color: #fff;
      }

      /* === Feedback & 1-Line Rule === */
      .ccarf-feedback-box {
        margin-top: 20px;
        display: flex;
        flex-direction: column;
        gap: 14px;
        animation: ccarfFadeIn 0.22s ease;
      }
      @keyframes ccarfFadeIn {
        from { opacity: 0; transform: translateY(6px); }
        to { opacity: 1; transform: translateY(0); }
      }
      .ccarf-oneline-card {
        padding: 16px 18px;
        border-radius: var(--radius-md, 12px);
        background: var(--accent-soft);
        border: 1px solid var(--accent);
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 14px;
        flex-wrap: wrap;
      }
      .ccarf-oneline-kicker {
        font-family: var(--font-mono);
        font-size: 0.74rem;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: var(--accent);
        font-weight: 700;
        margin-bottom: 4px;
      }
      .ccarf-oneline-text {
        font-size: 1rem;
        font-weight: 700;
        color: var(--text-primary);
        margin: 0;
        line-height: 1.45;
      }
      .ccarf-explanation-card {
        padding: 14px 16px;
        border-radius: var(--radius-md, 12px);
        background: var(--bg-elevated);
        border: 1px solid var(--border);
        color: var(--text-secondary);
        font-size: 0.91rem;
        line-height: 1.58;
      }
      .ccarf-breakdown-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
        gap: 10px;
      }
      .ccarf-bd-item {
        padding: 12px 14px;
        border-radius: var(--radius-sm, 8px);
        background: var(--bg-elevated);
        border: 1px solid var(--border);
        border-left: 3px solid var(--warning);
        font-size: 0.84rem;
        line-height: 1.45;
      }
      .ccarf-bd-item.tone-success { border-left-color: var(--success); }
      .ccarf-bd-item.tone-danger { border-left-color: var(--danger); }
      .ccarf-bd-head {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-bottom: 5px;
        font-weight: 700;
        color: var(--text-primary);
      }

      /* === Notebook Drawer === */
      .ccarf-notebook-drawer {
        background: var(--bg-secondary);
        border: 1px solid var(--accent);
        border-radius: var(--radius-md, 12px);
        padding: 18px;
        margin-bottom: 18px;
      }
      .ccarf-notebook-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
        margin-top: 12px;
      }
      .ccarf-notebook-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 10px 12px;
        border-radius: var(--radius-sm, 8px);
        background: var(--bg-elevated);
        border: 1px solid var(--border);
        font-size: 0.86rem;
      }

      /* === Timed Mock Exam (Pearson VUE / CertMasterClass) === */
      .ccarf-lobby-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(290px, 1fr));
        gap: 16px;
        margin-bottom: 20px;
      }
      .ccarf-lobby-card {
        background: var(--bg-secondary);
        border: 1px solid var(--border-strong);
        border-radius: var(--radius-lg, 18px);
        padding: 22px;
        display: flex;
        flex-direction: column;
        gap: 12px;
        box-shadow: var(--shadow-card);
      }
      .ccarf-timer-bar {
        position: sticky;
        top: 72px;
        z-index: 20;
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 12px;
        padding: 12px 18px;
        background: var(--bg-secondary);
        border: 1px solid var(--border-strong);
        border-radius: var(--radius-md, 12px);
        margin-bottom: 16px;
        box-shadow: var(--shadow-card);
      }
      .ccarf-clock {
        font-family: var(--font-mono);
        font-size: 1.35rem;
        font-weight: 800;
        letter-spacing: 0.04em;
        padding: 4px 12px;
        border-radius: 8px;
        background: var(--bg-elevated);
        border: 1px solid var(--border-strong);
        color: var(--text-primary);
      }
      .ccarf-clock.is-warn {
        color: var(--warning);
        border-color: var(--warning);
        background: var(--warning-soft);
      }
      .ccarf-clock.is-danger {
        color: var(--danger);
        border-color: var(--danger);
        background: var(--danger-soft);
      }
      .ccarf-timed-layout {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 260px;
        gap: 18px;
        align-items: start;
      }
      @media (max-width: 920px) {
        .ccarf-timed-layout { grid-template-columns: 1fr; }
      }
      .ccarf-palette-card {
        background: var(--bg-secondary);
        border: 1px solid var(--border);
        border-radius: var(--radius-lg, 18px);
        padding: 16px;
      }
      .ccarf-palette-grid {
        display: grid;
        grid-template-columns: repeat(5, 1fr);
        gap: 6px;
        margin: 12px 0;
      }
      .ccarf-pal-btn {
        height: 36px;
        border-radius: 8px;
        border: 1px solid var(--border-strong);
        background: var(--bg-elevated);
        color: var(--text-secondary);
        font-family: var(--font-mono);
        font-size: 0.8rem;
        font-weight: 700;
        cursor: pointer;
        position: relative;
      }
      .ccarf-pal-btn.is-answered {
        background: var(--accent-soft);
        border-color: var(--accent);
        color: var(--text-primary);
      }
      .ccarf-pal-btn.is-current {
        background: var(--accent);
        border-color: var(--accent);
        color: #fff;
      }
      .ccarf-pal-btn.is-flagged::after {
        content: "";
        position: absolute;
        top: 3px;
        right: 3px;
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: var(--warning, #D99B26);
      }

      /* === Results & SVG Radar === */
      .ccarf-results-hero {
        display: grid;
        grid-template-columns: minmax(260px, 1.15fr) minmax(260px, 1fr);
        gap: 20px;
        background: var(--bg-secondary);
        border: 1px solid var(--border-strong);
        border-radius: var(--radius-lg, 18px);
        padding: 24px;
        margin-bottom: 20px;
        box-shadow: var(--shadow-card);
      }
      @media (max-width: 860px) {
        .ccarf-results-hero { grid-template-columns: 1fr; }
      }
      .ccarf-score-big {
        font-family: var(--font-mono);
        font-size: 3rem;
        font-weight: 800;
        line-height: 1;
        margin: 8px 0;
      }
      .ccarf-scale-bar {
        position: relative;
        height: 16px;
        border-radius: 999px;
        background: var(--bg-elevated);
        border: 1px solid var(--border-strong);
        margin: 18px 0 26px;
      }
      .ccarf-scale-fill {
        height: 100%;
        border-radius: 999px;
      }
      .ccarf-cut-marker {
        position: absolute;
        top: -6px;
        bottom: -6px;
        left: 68.89%; /* (720-100)/900 = 68.89% */
        width: 2px;
        background: var(--text-primary);
      }
      .ccarf-cut-label {
        position: absolute;
        top: 20px;
        left: 68.89%;
        transform: translateX(-50%);
        font-family: var(--font-mono);
        font-size: 0.72rem;
        font-weight: 700;
        color: var(--text-secondary);
        white-space: nowrap;
      }
      .ccarf-radar-wrap {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
      }
      .ccarf-radar-svg {
        width: 100%;
        max-width: 300px;
        height: auto;
      }

      /* === Importer & Chrome Analyzer === */
      .ccarf-importer-grid {
        display: grid;
        grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
        gap: 20px;
        align-items: start;
      }
      @media (max-width: 960px) {
        .ccarf-importer-grid { grid-template-columns: 1fr; }
      }
      .ccarf-panel {
        background: var(--bg-secondary);
        border: 1px solid var(--border);
        border-radius: var(--radius-lg, 18px);
        padding: 22px;
        box-shadow: var(--shadow-card);
      }
      .ccarf-textarea {
        width: 100%;
        min-height: 190px;
        resize: vertical;
        background: var(--bg-code, #0d0c0b);
        color: var(--code-text, #f4f0ea);
        border: 1px solid var(--border-strong);
        border-radius: var(--radius-md, 12px);
        padding: 12px 14px;
        font-family: var(--font-mono);
        font-size: 0.84rem;
        line-height: 1.5;
        box-sizing: border-box;
      }
      .ccarf-input {
        width: 100%;
        background: var(--bg-elevated);
        color: var(--text-primary);
        border: 1px solid var(--border-strong);
        border-radius: var(--radius-sm, 8px);
        padding: 9px 12px;
        font-size: 0.88rem;
        font-family: inherit;
        box-sizing: border-box;
      }
      .ccarf-field {
        display: flex;
        flex-direction: column;
        gap: 5px;
        margin-bottom: 12px;
      }
      .ccarf-field label {
        font-size: 0.8rem;
        font-weight: 600;
        color: var(--text-secondary);
      }
      .ccarf-trap-alert {
        padding: 12px 14px;
        border-radius: var(--radius-sm, 8px);
        background: var(--danger-soft);
        border: 1px solid rgba(224, 82, 82, 0.35);
        border-left: 4px solid var(--danger);
        margin-bottom: 10px;
        font-size: 0.86rem;
        line-height: 1.45;
      }
      .ccarf-trap-alert.is-info {
        background: var(--info-soft);
        border-color: rgba(75, 139, 244, 0.35);
        border-left-color: var(--info);
      }
      .ccarf-trap-alert.is-ok {
        background: var(--success-soft);
        border-color: rgba(46, 155, 104, 0.35);
        border-left-color: var(--success);
      }
      .ccarf-custom-item {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
        padding: 12px 14px;
        border-radius: var(--radius-sm, 8px);
        background: var(--bg-elevated);
        border: 1px solid var(--border);
        margin-top: 8px;
      }
      .ccarf-q-nav-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 10px;
        margin-top: 18px;
        padding-top: 14px;
        border-top: 1px solid var(--border);
      }
    `;
    document.head.appendChild(style);
  }

  // =========================================================================
  // 1. Navegación y Tema
  // =========================================================================
  function applyTheme(theme) {
    const t = theme === "light" ? "light" : "dark";
    document.documentElement.dataset.theme = t;
    try {
      localStorage.setItem(STORAGE_KEYS.THEME, t);
    } catch (_) {}
    const btn = document.getElementById("theme-toggle");
    if (btn) {
      btn.setAttribute("aria-pressed", String(t === "light"));
      btn.title = t === "dark" ? "Cambiar a tema claro" : "Cambiar a tema oscuro";
    }
  }

  function initTheme() {
    let saved = "dark";
    try {
      const s = localStorage.getItem(STORAGE_KEYS.THEME);
      if (s === "light" || s === "dark") saved = s;
    } catch (_) {}
    applyTheme(saved);

    const toggle = document.getElementById("theme-toggle");
    if (toggle) {
      toggle.addEventListener("click", function () {
        const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
        applyTheme(next);
      });
    }
  }

  function switchView(viewName) {
    const validViews = ["dashboard", "labs", "traps", "architectures", "commands", "exam", "importer", "memory"];
    const target = validViews.indexOf(viewName) !== -1 ? viewName : "dashboard";
    activeView = target;

    document.querySelectorAll(".view-section").forEach(function (sec) {
      const isMatch = sec.id === "view-" + target;
      sec.classList.toggle("active", isMatch);
    });

    document.querySelectorAll(".nav-tab[data-view]").forEach(function (tab) {
      const isMatch = tab.dataset.view === target;
      tab.classList.toggle("active", isMatch);
      if (isMatch) {
        tab.setAttribute("aria-current", "page");
      } else {
        tab.removeAttribute("aria-current");
      }
    });

    if (target === "dashboard") {
      renderDashboard();
    } else if (target === "architectures" && window.CCARFArchitectures && typeof window.CCARFArchitectures.render === "function") {
      window.CCARFArchitectures.render();
    } else if (target === "commands" && window.CCARFCommands && typeof window.CCARFCommands.render === "function") {
      window.CCARFCommands.render();
    } else if (target === "exam") {
      renderExamStage();
    } else if (target === "importer") {
      renderImporterStage();
    } else if (target === "memory" && window.CCARFMemory && typeof window.CCARFMemory.render === "function") {
      window.CCARFMemory.render();
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openDomainLab(domainCode) {
    switchView("labs");
    if (window.CCARFLabs && typeof window.CCARFLabs.openLab === "function") {
      window.CCARFLabs.openLab(domainCode);
    }
  }

  function openDomainPractice(domainCode) {
    if (examState.timedPhase === "running") {
      stopTimedTimer();
      examState.timedPhase = "lobby";
    }
    examState.mode = "guided";
    examState.guidedDomain = domainCode || "ALL";
    examState.guidedScenario = "ALL";
    examState.guidedMissedOnly = false;
    rebuildGuidedQueue(false);
    switchView("exam");
  }

  function openScenarioPractice(scenarioTitle) {
    if (examState.timedPhase === "running") {
      stopTimedTimer();
      examState.timedPhase = "lobby";
    }
    examState.mode = "guided";
    examState.guidedDomain = "ALL";
    examState.guidedScenario = scenarioTitle || "ALL";
    examState.guidedMissedOnly = false;
    rebuildGuidedQueue(false);
    switchView("exam");
  }

  function openGuidedQuestion(qid) {
    if (!qid) return;
    if (examState.timedPhase === "running") {
      stopTimedTimer();
      examState.timedPhase = "lobby";
    }
    examState.mode = "guided";
    let idx = examState.guidedQueue.findIndex(function (item) {
      return item && item.question && item.question.id === qid;
    });
    if (idx === -1 || examState.guidedMissedOnly) {
      examState.guidedDomain = "ALL";
      examState.guidedScenario = "ALL";
      examState.guidedMissedOnly = false;
      rebuildGuidedQueue(false);
      idx = examState.guidedQueue.findIndex(function (item) {
        return item && item.question && item.question.id === qid;
      });
    }
    examState.guidedIndex = idx >= 0 ? idx : 0;
    examState.guidedSelected = null;
    switchView("exam");
  }

  function bindGlobalNavigation() {
    document.querySelectorAll(".nav-tab[data-view]").forEach(function (tab) {
      tab.addEventListener("click", function () {
        switchView(tab.dataset.view);
      });
    });

    document.addEventListener("click", function (ev) {
      const gotoEl = ev.target.closest("[data-goto-view]");
      if (gotoEl) {
        switchView(gotoEl.dataset.gotoView);
      }
    });

    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter" || ev.key === " ") {
        const brand = ev.target.closest(".brand[data-goto-view]");
        if (brand) {
          ev.preventDefault();
          switchView(brand.dataset.gotoView);
        }
      }
    });
  }

  // =========================================================================
  // 2. Dashboard Dinámico (#view-dashboard)
  // =========================================================================
  function updateReadinessBadge() {
    const badge = document.getElementById("global-readiness-badge");
    if (!badge) return;
    const r = computeGlobalReadiness();
    badge.classList.remove("ccarf-ready-pass", "ccarf-ready-warn");

    if (!r.hasData) {
      badge.innerHTML = '<span class="readiness-dot" aria-hidden="true"></span><span>Meta: 720 / 1000</span>';
      badge.title = "Responde preguntas del simulador para calcular tu estimación en escala 100–1000";
      return;
    }

    if (r.passed) {
      badge.classList.add("ccarf-ready-pass");
      badge.innerHTML = '<span class="readiness-dot" aria-hidden="true"></span><span>Est. ' + r.score1000 + ' / 1000 · APROBADO</span>';
    } else {
      badge.classList.add("ccarf-ready-warn");
      badge.innerHTML = '<span class="readiness-dot" aria-hidden="true"></span><span>Est. ' + r.score1000 + ' / 1000 · Meta 720</span>';
    }
    badge.title = "Basado en " + r.totalCorrect + "/" + r.totalAnswered + " preguntas respondidas ponderadas por pesos oficiales D1–D5";
  }

  function getLeitnerStatsSafe() {
    if (window.CCARFLeitner && typeof window.CCARFLeitner.getStats === "function") {
      try {
        const stats = window.CCARFLeitner.getStats();
        if (stats && typeof stats === "object") return stats;
      } catch (_) {}
    }
    return { total: 0, due: 0, box1: 0, box2: 0, box3: 0 };
  }

  function removeNotebookLeitnerCards(qid) {
    if (!qid || !window.CCARFLeitner || typeof window.CCARFLeitner.removeCard !== "function") return;
    if (!Array.isArray(progress.leitnerCards)) return;
    const toRemove = progress.leitnerCards
      .filter(function (c) { return c && c.qid === qid && c.source === "notebook"; })
      .map(function (c) { return c.id; });
    toRemove.forEach(function (cardId) {
      window.CCARFLeitner.removeCard(cardId);
    });
  }

  function renderLeitnerDashboardShortcut() {
    const heroActions = document.querySelector("#view-dashboard .hero-actions");
    if (!heroActions) return;

    const stats = getLeitnerStatsSafe();
    const dueCount = typeof stats.due === "number" ? stats.due : 0;

    let btn = document.getElementById("btn-dashboard-leitner-shortcut");
    if (!btn) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.id = "btn-dashboard-leitner-shortcut";
      btn.className = "btn btn-secondary lt-dashboard-shortcut";
      btn.addEventListener("click", function () {
        if (examState.timedPhase === "running") {
          stopTimedTimer();
          examState.timedPhase = "lobby";
        }
        examState.mode = "leitner";
        switchView("exam");
      });
      heroActions.appendChild(btn);
    }

    btn.innerHTML =
      "<span>Entrenador Leitner</span>" +
      '<span class="badge ' + (dueCount > 0 ? "badge-warning" : "badge-success") + '" style="margin-left:6px">' +
        dueCount + " hoy" +
      "</span>";
    btn.title = "Abrir Entrenador Leitner (" + dueCount + " tarjeta(s) pendiente(s) hoy de " + (stats.total || 0) + ")";
  }

  function renderDashboard() {
    updateReadinessBadge();
    renderLeitnerDashboardShortcut();
    renderDomainCards();
    renderScenarioCards();
    renderStudyPlan();
  }

  function renderDomainCards() {
    const grid = document.getElementById("domain-cards-grid");
    if (!grid) return;

    const domains = getDomainsData();
    const stats = computeDomainStats();

    grid.innerHTML = domains.map(function (d) {
      const s = stats[d.code] || { total: 0, answered: 0, correct: 0, accuracy: 0, mastery: 0 };
      const barPct = s.answered > 0 ? s.accuracy : 0;
      const domColor = getDomainColor(d.code);
      const rulesHtml = d.goldenRules.length
        ? '<ul class="ccarf-rules-list">' + d.goldenRules.map(function (r) {
            return "<li>" + formatInlineCode(r) + "</li>";
          }).join("") + "</ul>"
        : '<p style="margin:8px 0 0;color:var(--text-muted)">Abre el laboratorio para ver las reglas interactivas.</p>';

      return `
        <article class="ccarf-domain-card" style="--dom-color:${domColor}">
          <div class="ccarf-domain-top">
            <span class="${getDomainBadgeClass(d.code)}">${escapeHtml(d.code)}</span>
            <span class="ccarf-weight-pill">Peso oficial: ${d.weight}%</span>
          </div>
          <div>
            <h3 class="ccarf-domain-title">${escapeHtml(d.title)}</h3>
            <p class="ccarf-domain-sub">${escapeHtml(d.officialTitle)}</p>
          </div>
          <div>
            <div class="ccarf-mastery-row">
              <span>Dominio (${s.correct}/${s.total} acertadas)</span>
              <strong>${s.answered > 0 ? s.accuracy + "% precisión" : "Sin iniciar"}</strong>
            </div>
            <div class="ccarf-bar-track">
              <div class="ccarf-bar-fill" style="width:${barPct}%;background:${domColor}"></div>
            </div>
          </div>
          <details class="ccarf-rules-details">
            <summary>Reglas de oro ${escapeHtml(d.code)} (${d.goldenRules.length})</summary>
            ${rulesHtml}
          </details>
          <div class="ccarf-card-actions">
            <button type="button" class="btn btn-secondary btn-sm" data-open-lab="${escapeHtml(d.code)}">
              Abrir Laboratorio ${escapeHtml(d.code)}
            </button>
            <button type="button" class="btn btn-primary btn-sm" data-practice-domain="${escapeHtml(d.code)}">
              Practicar Dominio ${escapeHtml(d.code)}
            </button>
          </div>
        </article>
      `;
    }).join("");

    grid.querySelectorAll("[data-open-lab]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        openDomainLab(btn.dataset.openLab);
      });
    });

    grid.querySelectorAll("[data-practice-domain]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        openDomainPractice(btn.dataset.practiceDomain);
      });
    });
  }

  function renderScenarioCards() {
    const grid = document.getElementById("scenarios-grid");
    if (!grid) return;

    const scenarios = getScenariosData();
    const allQ = getAllQuestions();

    grid.innerHTML = scenarios.map(function (sc) {
      const count = allQ.filter(function (q) { return q.scenario === sc.title; }).length;
      const domPills = sc.domains.map(function (d) {
        return '<span class="' + getDomainBadgeClass(d) + '">' + escapeHtml(d) + "</span>";
      }).join("");

      return `
        <article class="ccarf-scenario-card">
          <div class="ccarf-scenario-head">
            <h3 class="ccarf-scenario-title">${escapeHtml(sc.title)}</h3>
            <span class="badge badge-info">${escapeHtml(sc.badge)}</span>
          </div>
          ${domPills ? '<div class="ccarf-scenario-domains">' + domPills + "</div>" : ""}
          ${sc.architecture ? '<p class="ccarf-scenario-meta">' + formatInlineCode(sc.architecture) + "</p>" : ""}
          ${sc.classicTrap ? '<div class="ccarf-scenario-trap"><strong>Trampa frecuente:</strong> ' + formatInlineCode(sc.classicTrap) + "</div>" : ""}
          <div class="ccarf-scenario-foot">
            <span style="font-size:0.82rem;color:var(--text-muted)"><strong>${count}</strong> preguntas en banco</span>
            <button type="button" class="btn btn-secondary btn-sm" data-practice-scenario="${escapeHtml(sc.title)}">
              Practicar Escenario →
            </button>
          </div>
        </article>
      `;
    }).join("");

    grid.querySelectorAll("[data-practice-scenario]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        openScenarioPractice(btn.dataset.practiceScenario);
      });
    });
  }

  function renderStudyPlan() {
    const container = document.getElementById("study-plan-list");
    if (!container) return;

    const plan = getStudyPlanData();
    const doneCount = plan.filter(function (p) { return Boolean(progress.studyPlanDone[String(p.step)]); }).length;
    const pct = plan.length > 0 ? Math.round((doneCount / plan.length) * 100) : 0;

    container.innerHTML = `
      <div class="ccarf-plan-header">
        <span style="font-size:0.9rem;color:var(--text-secondary)">
          Progreso del plan: <strong style="color:var(--text-primary)">${doneCount} / ${plan.length} pasos completados (${pct}%)</strong>
        </span>
        <div class="ccarf-bar-track" style="max-width:240px">
          <div class="ccarf-bar-fill" style="width:${pct}%;background:var(--success)"></div>
        </div>
      </div>
      <div class="ccarf-plan-list">
        ${plan.map(function (p) {
          const checked = Boolean(progress.studyPlanDone[String(p.step)]);
          return `
            <label class="ccarf-plan-item ${checked ? "is-done" : ""}">
              <input type="checkbox" data-plan-step="${p.step}" ${checked ? "checked" : ""}>
              <div class="ccarf-plan-content">
                <div class="ccarf-plan-title-row">
                  <span class="badge badge-info">Paso ${p.step} · ${escapeHtml(p.tag)}</span>
                  <span class="ccarf-plan-title">${escapeHtml(p.title)}</span>
                </div>
                ${p.detail ? '<p class="ccarf-plan-detail">' + escapeHtml(p.detail) + "</p>" : ""}
              </div>
            </label>
          `;
        }).join("")}
      </div>
    `;

    container.querySelectorAll("[data-plan-step]").forEach(function (cb) {
      cb.addEventListener("change", function () {
        progress.studyPlanDone[cb.dataset.planStep] = cb.checked;
        saveProgress();
        renderStudyPlan();
      });
    });
  }

  // =========================================================================
  // 3. Motor de Examen y Práctica (#exam-stage)
  // =========================================================================
  function rebuildGuidedQueue(shuffleOptions) {
    let list = getAllQuestions();
    if (examState.guidedMissedOnly) {
      list = getMissedQuestions();
    } else {
      if (examState.guidedDomain !== "ALL") {
        list = list.filter(function (q) { return q.domain === examState.guidedDomain; });
      }
      if (examState.guidedScenario !== "ALL") {
        list = list.filter(function (q) { return q.scenario === examState.guidedScenario; });
      }
    }

    if (shuffleOptions) {
      list = shuffleArray(list);
    }

    examState.guidedQueue = list.map(function (q) {
      const basePerm = [0, 1, 2, 3];
      return {
        question: q,
        perm: shuffleOptions ? shuffleArray(basePerm) : basePerm,
        shuffled: Boolean(shuffleOptions)
      };
    });
    examState.guidedIndex = 0;
    examState.guidedSelected = null;
  }

  function renderExamStage() {
    const stage = document.getElementById("exam-stage");
    if (!stage) return;

    if (examState.mode !== "timed" && examState.timedTimerId !== null) {
      stopTimedTimer();
    }

    if (examState.guidedQueue.length === 0 && !examState.guidedMissedOnly) {
      rebuildGuidedQueue(false);
    }

    const totalBank = getAllQuestions().length;
    const missedCount = getMissedQuestions().length;
    const leitnerStats = getLeitnerStatsSafe();
    const dueCount = typeof leitnerStats.due === "number" ? leitnerStats.due : 0;

    const topBarHtml = `
      <div class="ccarf-exam-topbar">
        <div>
          <span class="block-kicker">Simulador de Certificación CCAR-F</span>
          <h2 style="margin:2px 0 0;font-size:1.3rem;color:var(--text-primary)">
            Banco Activo: ${totalBank} preguntas (${customQuestions.length} importadas de Chrome)
          </h2>
        </div>
        <div class="ccarf-mode-switch" role="tablist" aria-label="Modo del simulador">
          <button type="button" class="ccarf-mode-btn ${examState.mode === "guided" ? "active" : ""}" data-exam-mode="guided">
            Estudio Guiado por Escenarios
          </button>
          <button type="button" class="ccarf-mode-btn ${examState.mode === "timed" ? "active" : ""}" data-exam-mode="timed">
            Simulacro Cronometrado (Sin Pausa)
          </button>
          <button type="button" class="ccarf-mode-btn ${examState.mode === "leitner" ? "active" : ""}" data-exam-mode="leitner">
            Entrenador Leitner
            <span class="badge ${dueCount > 0 ? "badge-warning" : "badge-success"}" style="margin-left:6px">${dueCount}</span>
          </button>
        </div>
      </div>
    `;

    let bodyHtml = "";
    if (examState.mode === "guided") {
      bodyHtml = buildGuidedModeHtml(missedCount);
    } else if (examState.mode === "leitner") {
      bodyHtml = buildLeitnerModeHtml();
    } else {
      bodyHtml = buildTimedModeHtml();
    }

    stage.innerHTML = topBarHtml + bodyHtml;
    bindExamEvents(stage);
  }

  function buildLeitnerModeHtml() {
    const notebookCount = progress.notebook.length;
    const notebookBar = `
      <div class="ccarf-filter-bar" style="justify-content:flex-end">
        <button type="button" class="btn btn-ghost btn-sm" id="btn-toggle-notebook">
          Cuaderno de Fallos (${notebookCount})
        </button>
      </div>
    `;
    const notebookDrawer = examState.notebookOpen ? buildNotebookDrawerHtml() : "";
    const leitnerHtml = (window.CCARFLeitner && typeof window.CCARFLeitner.renderHtml === "function")
      ? window.CCARFLeitner.renderHtml()
      : '<div class="ccarf-q-card"><p style="margin:0;color:var(--text-secondary)">El módulo Entrenador Leitner no está disponible.</p></div>';
    return notebookBar + notebookDrawer + leitnerHtml;
  }

  function buildGuidedModeHtml(missedCount) {
    const domains = ["ALL", "D1", "D2", "D3", "D4", "D5"];
    const notebookCount = progress.notebook.length;

    const filterBar = `
      <div class="ccarf-filter-bar">
        <div class="ccarf-pill-group" aria-label="Filtrar por dominio">
          ${domains.map(function (d) {
            const active = !examState.guidedMissedOnly && examState.guidedDomain === d;
            return '<button type="button" class="ccarf-filter-pill ' + (active ? "active" : "") + '" data-g-domain="' + d + '">' + (d === "ALL" ? "Todos" : d) + "</button>";
          }).join("")}
        </div>

        <select class="ccarf-select" id="guided-scenario-select" aria-label="Filtrar por escenario oficial">
          ${(function () {
            const scenarioTitles = getScenariosData().map(function (s) { return s.title; });
            return '<option value="ALL" ' + (examState.guidedScenario === "ALL" ? "selected" : "") + '>Todos los escenarios (' + scenarioTitles.length + ')</option>' +
              scenarioTitles.map(function (sc) {
                return '<option value="' + escapeHtml(sc) + '" ' + (examState.guidedScenario === sc ? "selected" : "") + ">" + escapeHtml(sc) + "</option>";
              }).join("");
          })()}
        </select>

        <button type="button" class="ccarf-retry-btn ${examState.guidedMissedOnly ? "active" : ""}" id="btn-retry-missed">
          Reintentar Falladas con Opciones Mezcladas (${missedCount})
        </button>

        <button type="button" class="btn btn-ghost btn-sm" id="btn-toggle-notebook" style="margin-left:auto">
          Cuaderno de Fallos (${notebookCount})
        </button>
      </div>
    `;

    const notebookDrawer = examState.notebookOpen ? buildNotebookDrawerHtml() : "";

    if (examState.guidedQueue.length === 0) {
      const emptyMsg = examState.guidedMissedOnly
        ? "¡Excelente! Actualmente no tienes preguntas falladas pendientes. Practica más dominios o lanza un Simulacro Cronometrado para ponerte a prueba."
        : "No hay preguntas que coincidan con esta combinación de dominio y escenario. Cambia el filtro a 'Todos'.";
      return filterBar + notebookDrawer + `
        <div class="ccarf-q-card" style="text-align:center;padding:38px 24px">
          <p style="font-size:1.05rem;color:var(--text-primary);margin:0 0 14px">${escapeHtml(emptyMsg)}</p>
          <button type="button" class="btn btn-primary" id="btn-reset-guided-filters">Ver todas las preguntas</button>
        </div>
      `;
    }

    const entry = examState.guidedQueue[examState.guidedIndex];
    const q = entry.question;
    const perm = entry.perm;
    const visualCorrectIdx = perm.indexOf(q.correctIndex);
    const hasAnswered = examState.guidedSelected !== null;
    const isSavedInNotebook = progress.notebook.indexOf(q.id) !== -1;

    const optionsHtml = perm.map(function (origIdx, visIdx) {
      let cls = "ccarf-opt-btn";
      if (hasAnswered) {
        if (visIdx === visualCorrectIdx) cls += " is-correct";
        else if (visIdx === examState.guidedSelected) cls += " is-wrong";
      }
      return `
        <button type="button" class="${cls}" data-g-opt="${visIdx}" ${hasAnswered ? "disabled" : ""}>
          <span class="ccarf-opt-letter">${LETTERS[visIdx]}</span>
          <span>${formatInlineCode(q.options[origIdx])}</span>
        </button>
      `;
    }).join("");

    let feedbackHtml = "";
    if (hasAnswered) {
      const isRight = examState.guidedSelected === visualCorrectIdx;
      const breakdownHtml = perm.map(function (origIdx, visIdx) {
        const bd = (q.optionBreakdown && q.optionBreakdown[origIdx])
          ? q.optionBreakdown[origIdx]
          : {
              tag: origIdx === q.correctIndex ? "Arquitectura correcta" : "Distractor",
              reason: origIdx === q.correctIndex ? q.explanation : "Opción descartada por no eliminar la causa raíz."
            };
        const tone = getBreakdownTagTone(bd.tag);
        return `
          <div class="ccarf-bd-item tone-${tone}">
            <div class="ccarf-bd-head">
              <span class="badge badge-${tone}">${LETTERS[visIdx]} · ${escapeHtml(bd.tag)}</span>
            </div>
            <div style="color:var(--text-secondary)">${formatInlineCode(bd.reason)}</div>
          </div>
        `;
      }).join("");

      const contractViewerHtml = (q.domain === "D1" && window.CCARFContractViewer && typeof window.CCARFContractViewer.renderHtml === "function")
        ? `
          <details class="cv-details" ${CONTRACT_D1_IDS.has(q.id) ? "open" : ""}>
            <summary>Ver contrato visual tool_use / tool_result (SVG)</summary>
            ${window.CCARFContractViewer.renderHtml({
              instanceId: "exam-guided-" + q.id,
              compact: true,
              showHeader: false
            })}
          </details>
        `
        : "";

      feedbackHtml = `
        <div class="ccarf-feedback-box">
          <div class="lt-anchor-banner" role="region" aria-label="Ancla de regla en una línea">
            <div class="lt-anchor-text">
              <span class="lt-anchor-badge">Ancla 1L (${escapeHtml(q.domain)})</span>
              <span class="lt-anchor-sep" aria-hidden="true">·</span>
              <span class="lt-anchor-rule">${formatInlineCode(q.oneLineRule)}</span>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" data-leitner-focus="${escapeHtml(q.id)}">
              Practicar en Leitner
            </button>
          </div>

          <div class="ccarf-oneline-card">
            <div style="flex:1;min-width:220px">
              <div class="ccarf-oneline-kicker">
                ${isRight ? "✓ Respuesta Correcta · " : "✕ Fallo Detectado · "}La Regla en 1 Línea (Paso 3)
              </div>
              <p class="ccarf-oneline-text">${formatInlineCode(q.oneLineRule)}</p>
            </div>
            <button type="button" class="btn ${isSavedInNotebook ? "btn-secondary" : "btn-primary"} btn-sm" id="btn-save-rule" data-rule-qid="${escapeHtml(q.id)}">
              ${isSavedInNotebook ? "Guardada en Cuaderno ✓" : "Guardar regla en mi Cuaderno de Fallos"}
            </button>
          </div>

          <div class="ccarf-explanation-card">
            <strong style="color:var(--text-primary)">Por qué esta arquitectura elimina la causa raíz:</strong><br>
            ${formatInlineCode(q.explanation)}
          </div>

          ${contractViewerHtml}

          <div>
            <div style="font-size:0.84rem;font-weight:700;color:var(--text-secondary);margin-bottom:8px;text-transform:uppercase;letter-spacing:0.05em">
              Autopsia de las 4 opciones (Detector de distractores)
            </div>
            <div class="ccarf-breakdown-grid">${breakdownHtml}</div>
          </div>
        </div>
      `;
    }

    return filterBar + notebookDrawer + `
      <article class="ccarf-q-card">
        <div class="ccarf-q-meta">
          <div class="ccarf-q-tags">
            <span class="${getDomainBadgeClass(q.domain)}">${escapeHtml(q.domain)}</span>
            <span class="badge badge-info">${escapeHtml(q.scenario)}</span>
            <span class="badge">${escapeHtml(q.difficulty || "Alta")}</span>
            ${entry.shuffled ? '<span class="badge badge-warning">Opciones Barajadas · Paso 5</span>' : ""}
            ${q.isCustom ? '<span class="badge badge-success">Importada de Chrome</span>' : ""}
          </div>
          <span style="font-family:var(--font-mono);font-size:0.84rem;color:var(--text-muted)">
            ${escapeHtml(q.id)} · Pregunta ${examState.guidedIndex + 1} de ${examState.guidedQueue.length}
          </span>
        </div>

        <p class="ccarf-q-stem">${formatInlineCode(q.stem)}</p>
        ${q.codeContext ? '<pre class="ccarf-code-ctx">' + escapeHtml(q.codeContext) + "</pre>" : ""}

        <div class="ccarf-options-list">${optionsHtml}</div>
        ${feedbackHtml}

        <div class="ccarf-q-nav-row">
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-secondary btn-sm" id="btn-g-prev" ${examState.guidedIndex === 0 ? "disabled" : ""}>← Anterior</button>
            <button type="button" class="btn btn-primary btn-sm" id="btn-g-next" ${examState.guidedIndex >= examState.guidedQueue.length - 1 ? "disabled" : ""}>Siguiente →</button>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" id="btn-g-shuffle">Barajar preguntas y opciones</button>
        </div>
      </article>
    `;
  }

  function buildNotebookDrawerHtml() {
    const allMap = {};
    getAllQuestions().forEach(function (q) { allMap[q.id] = q; });
    const savedItems = progress.notebook.map(function (id) { return allMap[id]; }).filter(Boolean);
    const status = examState.notebookImportStatus;
    const statusToneColor = status && status.type === "error"
      ? "var(--danger)"
      : status && status.type === "success"
        ? "var(--success)"
        : "var(--text-secondary)";
    const statusHtml = status && status.text
      ? `<div id="notebook-import-status" class="lt-feedback lt-feedback--${escapeHtml(status.type || "info")}" role="status" aria-live="polite" style="margin-top:10px;font-size:0.84rem;color:${statusToneColor}">${escapeHtml(status.text)}</div>`
      : '<div id="notebook-import-status" role="status" aria-live="polite" style="display:none"></div>';

    const headerActionsHtml = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <button type="button" class="btn btn-primary btn-sm" id="btn-notebook-open-leitner">Entrenar en Leitner</button>
        <button type="button" class="btn btn-secondary btn-sm" id="btn-export-leitner-json">Exportar JSON</button>
        <button type="button" class="btn btn-secondary btn-sm" id="btn-import-leitner-json">Importar JSON</button>
        <input type="file" id="input-import-leitner-json" accept=".json,application/json" hidden>
        ${savedItems.length > 0 ? '<button type="button" class="btn btn-secondary btn-sm" id="btn-copy-notebook">Copiar Markdown</button>' : ""}
        <button type="button" class="btn btn-ghost btn-sm" id="btn-close-notebook">Cerrar</button>
      </div>
    `;

    if (savedItems.length === 0) {
      return `
        <div class="ccarf-notebook-drawer">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
            <strong style="color:var(--text-primary)">Cuaderno de Fallos (Reglas en 1 Línea)</strong>
            ${headerActionsHtml}
          </div>
          ${statusHtml}
          <p style="margin:10px 0 0;font-size:0.86rem;color:var(--text-secondary)">
            Aún no has guardado reglas. Cuando falles o quieras memorizar una regla clave, pulsa <em>"Guardar regla en mi Cuaderno de Fallos"</em> para revisarla la noche antes del examen (Paso 7).
          </p>
        </div>
      `;
    }

    return `
      <div class="ccarf-notebook-drawer">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
          <div>
            <strong style="color:var(--text-primary)">Cuaderno de Fallos (${savedItems.length} reglas en 1 línea)</strong>
            <span style="display:block;font-size:0.8rem;color:var(--text-muted)">Paso 3 y Paso 7 del plan oficial: memoriza el principio, nunca la letra.</span>
          </div>
          ${headerActionsHtml}
        </div>
        ${statusHtml}
        <div class="ccarf-notebook-list">
          ${savedItems.map(function (q) {
            return `
              <div class="ccarf-notebook-row">
                <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
                  <span class="${getDomainBadgeClass(q.domain)}">${escapeHtml(q.domain)}</span>
                  <span style="color:var(--text-primary)">${formatInlineCode(q.oneLineRule)}</span>
                </div>
                <button type="button" class="btn btn-ghost btn-sm" data-remove-rule="${escapeHtml(q.id)}" title="Quitar del cuaderno">✕</button>
              </div>
            `;
          }).join("")}
        </div>
      </div>
    `;
  }

  // --- Modo 2: Simulacro Cronometrado Realista ---
  function startTimedExam(variant) {
    stopTimedTimer();
    const allQ = getAllQuestions();
    let selected = [];

    if (variant === "quick") {
      // 15 preguntas proporcionales a pesos oficiales: D1:4, D2:3, D3:3, D4:3, D5:2
      const quotas = { D1: 4, D2: 3, D3: 3, D4: 3, D5: 2 };
      Object.keys(quotas).forEach(function (dom) {
        const pool = shuffleArray(allQ.filter(function (q) { return q.domain === dom; }));
        selected = selected.concat(pool.slice(0, quotas[dom]));
      });
      selected = shuffleArray(selected);
      examState.timedTotalSeconds = 30 * 60;
    } else if (variant === "extended") {
      selected = shuffleArray(allQ);
      // 2 minutos por pregunta (ritmo oficial Pearson VUE: 120 min / 60 preg)
      examState.timedTotalSeconds = Math.max(30, selected.length * 2) * 60;
    } else {
      // Simulacro Oficial ("full"): 60 preguntas / 120 min con cuotas oficiales exactas
      if (allQ.length >= 60) {
        const officialQuotas = { D1: 16, D2: 11, D3: 12, D4: 12, D5: 9 };
        const pickedIds = new Set();
        Object.keys(officialQuotas).forEach(function (dom) {
          const pool = shuffleArray(allQ.filter(function (q) { return q.domain === dom; }));
          pool.slice(0, officialQuotas[dom]).forEach(function (q) {
            selected.push(q);
            pickedIds.add(q.id);
          });
        });
        if (selected.length < 60) {
          const remaining = shuffleArray(allQ.filter(function (q) { return !pickedIds.has(q.id); }));
          selected = selected.concat(remaining.slice(0, 60 - selected.length));
        }
        selected = shuffleArray(selected);
        examState.timedTotalSeconds = 120 * 60;
      } else {
        selected = shuffleArray(allQ);
        // 2 minutos por pregunta (ritmo oficial Pearson VUE: 120 min / 60 preg)
        examState.timedTotalSeconds = Math.max(30, selected.length * 2) * 60;
      }
    }

    examState.timedVariant = variant;
    examState.timedQuestions = selected.map(function (q) {
      return { question: q, perm: shuffleArray([0, 1, 2, 3]) };
    });
    examState.timedIndex = 0;
    examState.timedAnswers = {};
    examState.timedFlags = {};
    examState.timedSecondsLeft = examState.timedTotalSeconds;
    examState.timedResult = null;
    examState.timedReviewFilter = "all";
    examState.timedPhase = "running";

    examState.timedTimerId = window.setInterval(function () {
      examState.timedSecondsLeft -= 1;
      const clockEl = document.getElementById("ccarf-live-clock");
      if (clockEl) {
        clockEl.textContent = formatTimeMMSS(examState.timedSecondsLeft);
        clockEl.classList.toggle("is-warn", examState.timedSecondsLeft <= 300 && examState.timedSecondsLeft > 120);
        clockEl.classList.toggle("is-danger", examState.timedSecondsLeft <= 120);
      }
      if (examState.timedSecondsLeft <= 0) {
        finishTimedExam();
      }
    }, 1000);

    renderExamStage();
  }

  function stopTimedTimer() {
    if (examState.timedTimerId !== null) {
      window.clearInterval(examState.timedTimerId);
      examState.timedTimerId = null;
    }
  }

  function finishTimedExam() {
    stopTimedTimer();
    const byDomain = {};
    ["D1", "D2", "D3", "D4", "D5"].forEach(function (d) {
      byDomain[d] = { total: 0, correct: 0, pct: 0 };
    });

    let totalCorrect = 0;
    const details = examState.timedQuestions.map(function (entry) {
      const q = entry.question;
      const visCorrect = entry.perm.indexOf(q.correctIndex);
      const visPicked = examState.timedAnswers[q.id];
      const isCorrect = visPicked !== undefined && visPicked === visCorrect;
      if (isCorrect) totalCorrect += 1;

      const dKey = byDomain[q.domain] ? q.domain : "D1";
      byDomain[dKey].total += 1;
      if (isCorrect) byDomain[dKey].correct += 1;

      // Actualizar progreso global en localStorage
      if (visPicked !== undefined) {
        const prev = progress.answered[q.id] || { attempts: 0, wrongCount: 0 };
        progress.answered[q.id] = {
          correct: isCorrect,
          lastIndex: entry.perm[visPicked],
          attempts: prev.attempts + 1,
          wrongCount: prev.wrongCount + (isCorrect ? 0 : 1),
          ts: Date.now()
        };
      }

      return {
        entry: entry,
        visCorrect: visCorrect,
        visPicked: visPicked,
        isCorrect: isCorrect,
        flagged: Boolean(examState.timedFlags[q.id])
      };
    });

    let weightedSum = 0;
    let coveredWeight = 0;
    Object.keys(byDomain).forEach(function (d) {
      const b = byDomain[d];
      b.pct = b.total > 0 ? Math.round((b.correct / b.total) * 100) : 0;
      if (b.total > 0) {
        weightedSum += (b.correct / b.total) * OFFICIAL_WEIGHTS[d];
        coveredWeight += OFFICIAL_WEIGHTS[d];
      }
    });

    const total = examState.timedQuestions.length;
    const ratio = coveredWeight > 0 ? (weightedSum / coveredWeight) : (total > 0 ? totalCorrect / total : 0);
    const score1000 = Math.round(100 + ratio * 900);
    const passed = score1000 >= 720;
    const elapsedSec = Math.max(0, examState.timedTotalSeconds - examState.timedSecondsLeft);

    examState.timedResult = {
      score1000: score1000,
      passed: passed,
      total: total,
      correct: totalCorrect,
      elapsedSec: elapsedSec,
      byDomain: byDomain,
      details: details
    };

    let modeLabel = "Simulacro Oficial (60p · 120m)";
    if (examState.timedVariant === "quick") {
      modeLabel = "Simulacro Rápido (" + total + "p)";
    } else if (examState.timedVariant === "extended") {
      modeLabel = "Simulacro Extendido (" + total + "p)";
    } else if (total !== 60) {
      modeLabel = "Simulacro Completo (" + total + "p)";
    }

    progress.examHistory.unshift({
      date: new Date().toLocaleString(),
      mode: modeLabel,
      score1000: score1000,
      passed: passed,
      total: total,
      correct: totalCorrect
    });
    if (progress.examHistory.length > 10) progress.examHistory.length = 10;
    saveProgress();
    updateReadinessBadge();

    examState.timedPhase = "results";
    renderExamStage();
  }

  function buildTimedModeHtml() {
    if (examState.timedPhase === "lobby") {
      const baseCount = Array.isArray(window.CCARF_QUESTIONS) ? window.CCARF_QUESTIONS.length : 0;
      const totalAll = getAllQuestions().length;
      const fullMinutes = Math.max(30, totalAll * 2);
      const isOfficialFull = totalAll >= 60;
      const hasExtended = totalAll > 60;
      const historyHtml = progress.examHistory.length
        ? `
          <div class="ccarf-q-card" style="margin-top:16px">
            <h3 style="margin:0 0 12px;font-size:1rem;color:var(--text-primary)">Historial reciente de simulacros</h3>
            <div style="display:flex;flex-direction:column;gap:8px">
              ${progress.examHistory.map(function (h) {
                return `
                  <div class="ccarf-notebook-row">
                    <div>
                      <strong>${escapeHtml(h.mode)}</strong>
                      <span style="color:var(--text-muted);margin-left:8px;font-size:0.8rem">${escapeHtml(h.date)}</span>
                    </div>
                    <div style="display:flex;align-items:center;gap:10px">
                      <span style="font-family:var(--font-mono)">${h.correct}/${h.total}</span>
                      <span class="badge ${h.passed ? "badge-success" : "badge-danger"}">
                        ${h.score1000} / 1000 · ${h.passed ? "APROBADO" : "NO APROBADO"}
                      </span>
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          </div>
        `
        : "";

      return `
        <div class="ccarf-lobby-grid">
          <div class="ccarf-lobby-card">
            <span class="badge badge-info" style="align-self:flex-start">Estilo CertMasterClass · Diagnóstico Rápido</span>
            <h3 style="margin:0;font-size:1.2rem;color:var(--text-primary)">Simulacro Rápido Proporcional</h3>
            <p style="margin:0;font-size:0.9rem;color:var(--text-secondary);line-height:1.5">
              <strong>15 preguntas</strong> seleccionadas respetando los pesos oficiales (D1: 4, D2: 3, D3: 3, D4: 3, D5: 2) con opciones barajadas.
            </p>
            <ul style="margin:0;padding-left:18px;font-size:0.84rem;color:var(--text-secondary);line-height:1.6">
              <li>Cronómetro regresivo de <strong>30 minutos sin botón de pausa</strong>.</li>
              <li>Paleta de navegación con marca <em>"Revisar luego"</em>.</li>
              <li>Calificación ponderada escala <strong>100–1000</strong> (corte 720) + Radar SVG.</li>
            </ul>
            <button type="button" class="btn btn-primary" data-start-timed="quick" style="margin-top:auto">
              Iniciar Simulacro Rápido (30:00)
            </button>
          </div>

          <div class="ccarf-lobby-card">
            <span class="badge badge-d1" style="align-self:flex-start">Estilo Pearson VUE · ${isOfficialFull ? "Examen Oficial Completo" : "Banco Completo"}</span>
            <h3 style="margin:0;font-size:1.2rem;color:var(--text-primary)">${isOfficialFull ? "Simulacro Oficial (60 preguntas)" : "Simulacro Completo (" + totalAll + " preguntas)"}</h3>
            <p style="margin:0;font-size:0.9rem;color:var(--text-secondary);line-height:1.5">
              ${isOfficialFull
                ? "<strong>60 preguntas</strong> con los pesos oficiales exactos (<strong>D1: 16 · D2: 11 · D3: 12 · D4: 12 · D5: 9</strong>) en orden y opciones aleatorias."
                : "Incluye las <strong>" + baseCount + " preguntas oficiales</strong> del banco + las <strong>" + customQuestions.length + " preguntas importadas</strong> desde Chrome, en orden y opciones aleatorias."
              }
            </p>
            <ul style="margin:0;padding-left:18px;font-size:0.84rem;color:var(--text-secondary);line-height:1.6">
              <li>Ritmo real de examen: <strong>${isOfficialFull ? "120:00 sin pausa" : fullMinutes + " minutos sin pausa"}</strong> (2 min / pregunta).</li>
              <li>Sin feedback hasta finalizar, igual que Pearson VUE.</li>
              <li>Prescripción automática de dominios débiles y revisión completa.</li>
            </ul>
            ${hasExtended
              ? `<p style="margin:0;font-size:0.82rem;color:var(--text-muted);line-height:1.45">
                  Tienes <strong>${customQuestions.length}</strong> pregunta(s) importada(s) desde Chrome (${totalAll} en total). También puedes evaluar todo el banco extendido:
                </p>`
              : ""
            }
            <div style="margin-top:auto;display:flex;flex-direction:column;gap:8px">
              <button type="button" class="btn btn-primary" data-start-timed="full">
                ${isOfficialFull ? "Iniciar Simulacro Completo (120:00)" : "Iniciar Simulacro Completo (" + fullMinutes + ":00)"}
              </button>
              ${hasExtended
                ? `<button type="button" class="btn btn-secondary" data-start-timed="extended">
                    Banco Extendido (${totalAll}p · ${fullMinutes}:00)
                  </button>`
                : ""
              }
            </div>
          </div>
        </div>
        ${historyHtml}
      `;
    }

    if (examState.timedPhase === "running") {
      const entry = examState.timedQuestions[examState.timedIndex];
      const q = entry.question;
      const perm = entry.perm;
      const picked = examState.timedAnswers[q.id];
      const isFlagged = Boolean(examState.timedFlags[q.id]);
      const answeredCount = Object.keys(examState.timedAnswers).length;
      const total = examState.timedQuestions.length;
      const clockTone = examState.timedSecondsLeft <= 120 ? "is-danger" : (examState.timedSecondsLeft <= 300 ? "is-warn" : "");

      return `
        <div class="ccarf-timer-bar">
          <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
            <span class="ccarf-clock ${clockTone}" id="ccarf-live-clock">${formatTimeMMSS(examState.timedSecondsLeft)}</span>
            <span class="badge badge-danger">Sin pausa · Modo Examen Real</span>
            <span style="font-size:0.86rem;color:var(--text-secondary)">
              Respondidas: <strong>${answeredCount}/${total}</strong>
            </span>
          </div>
          <div style="display:flex;gap:8px">
            <button type="button" class="btn btn-ghost btn-sm" id="btn-abort-timed">Abandonar</button>
            <button type="button" class="btn btn-primary btn-sm" id="btn-submit-timed">Finalizar y Calificar</button>
          </div>
        </div>

        <div class="ccarf-timed-layout">
          <article class="ccarf-q-card">
            <div class="ccarf-q-meta">
              <div class="ccarf-q-tags">
                <span class="${getDomainBadgeClass(q.domain)}">${escapeHtml(q.domain)}</span>
                <span class="badge badge-info">${escapeHtml(q.scenario)}</span>
                ${isFlagged ? '<span class="badge badge-warning">⚑ Marcada para revisar</span>' : ""}
              </div>
              <span style="font-family:var(--font-mono);font-size:0.84rem;color:var(--text-muted)">
                Pregunta ${examState.timedIndex + 1} de ${total}
              </span>
            </div>

            <p class="ccarf-q-stem">${formatInlineCode(q.stem)}</p>
            ${q.codeContext ? '<pre class="ccarf-code-ctx">' + escapeHtml(q.codeContext) + "</pre>" : ""}

            <div class="ccarf-options-list">
              ${perm.map(function (origIdx, visIdx) {
                const sel = picked === visIdx;
                return `
                  <button type="button" class="ccarf-opt-btn ${sel ? "is-selected" : ""}" data-t-opt="${visIdx}">
                    <span class="ccarf-opt-letter">${LETTERS[visIdx]}</span>
                    <span>${formatInlineCode(q.options[origIdx])}</span>
                  </button>
                `;
              }).join("")}
            </div>

            <div class="ccarf-q-nav-row">
              <div style="display:flex;gap:8px">
                <button type="button" class="btn btn-secondary btn-sm" id="btn-t-prev" ${examState.timedIndex === 0 ? "disabled" : ""}>← Anterior</button>
                <button type="button" class="btn btn-primary btn-sm" id="btn-t-next" ${examState.timedIndex >= total - 1 ? "disabled" : ""}>Siguiente →</button>
              </div>
              <button type="button" class="btn ${isFlagged ? "btn-primary" : "btn-secondary"} btn-sm" id="btn-t-flag">
                ${isFlagged ? "⚑ Quitar marca de revisión" : "⚐ Revisar luego"}
              </button>
            </div>
          </article>

          <aside class="ccarf-palette-card">
            <strong style="font-size:0.9rem;color:var(--text-primary)">Navegador de Preguntas</strong>
            <div class="ccarf-palette-grid">
              ${examState.timedQuestions.map(function (item, idx) {
                const ans = examState.timedAnswers[item.question.id] !== undefined;
                const flg = Boolean(examState.timedFlags[item.question.id]);
                const cur = idx === examState.timedIndex;
                return `
                  <button type="button" class="ccarf-pal-btn ${ans ? "is-answered" : ""} ${cur ? "is-current" : ""} ${flg ? "is-flagged" : ""}" data-t-jump="${idx}">
                    ${idx + 1}
                  </button>
                `;
              }).join("")}
            </div>
            <div style="font-size:0.76rem;color:var(--text-muted);display:flex;flex-direction:column;gap:4px">
              <span>■ Naranja sólido: actual</span>
              <span>■ Terracota suave: respondida</span>
              <span>● Punto ámbar: marcada para revisar</span>
            </div>
          </aside>
        </div>
      `;
    }

    // Phase: results
    return buildTimedResultsHtml();
  }

  function buildRadarSvg(byDomain) {
    const codes = ["D1", "D2", "D3", "D4", "D5"];
    const cx = 140;
    const cy = 138;
    const maxR = 92;

    function polar(idx, ratio) {
      const angle = (-Math.PI / 2) + (idx * 2 * Math.PI / 5);
      return {
        x: (cx + Math.cos(angle) * maxR * ratio).toFixed(1),
        y: (cy + Math.sin(angle) * maxR * ratio).toFixed(1)
      };
    }

    const rings = [0.25, 0.5, 0.72, 1.0].map(function (r) {
      const pts = codes.map(function (_, i) {
        const p = polar(i, r);
        return p.x + "," + p.y;
      }).join(" ");
      const isCut = r === 0.72;
      return '<polygon points="' + pts + '" fill="none" stroke="' + (isCut ? "var(--warning, #D99B26)" : "var(--border-strong)") + '" stroke-width="' + (isCut ? "1.5" : "1") + '" ' + (isCut ? 'stroke-dasharray="4 3"' : "") + "/>";
    }).join("");

    const axes = codes.map(function (c, i) {
      const outer = polar(i, 1.0);
      const labelPos = polar(i, 1.19);
      const pct = byDomain[c] ? byDomain[c].pct : 0;
      return `
        <line x1="${cx}" y1="${cy}" x2="${outer.x}" y2="${outer.y}" stroke="var(--border-strong)" stroke-width="1"/>
        <text x="${labelPos.x}" y="${labelPos.y}" text-anchor="middle" dominant-baseline="middle" fill="var(--text-primary)" font-size="11" font-weight="700" font-family="var(--font-mono)">
          ${c} (${pct}%)
        </text>
      `;
    }).join("");

    const dataPts = codes.map(function (c, i) {
      const ratio = Math.max(0.08, (byDomain[c] ? byDomain[c].pct : 0) / 100);
      const p = polar(i, ratio);
      return p.x + "," + p.y;
    }).join(" ");

    const dots = codes.map(function (c, i) {
      const ratio = Math.max(0.08, (byDomain[c] ? byDomain[c].pct : 0) / 100);
      const p = polar(i, ratio);
      return '<circle cx="' + p.x + '" cy="' + p.y + '" r="4" fill="' + getDomainColor(c) + '" stroke="var(--bg-secondary)" stroke-width="1.5"/>';
    }).join("");

    return `
      <svg viewBox="0 0 280 276" class="ccarf-radar-svg" role="img" aria-label="Radar de rendimiento por dominios D1 a D5">
        ${rings}
        ${axes}
        <polygon points="${dataPts}" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="2.2"/>
        ${dots}
      </svg>
      <span style="font-size:0.75rem;color:var(--text-muted);font-family:var(--font-mono)">
        Línea punteada ámbar = corte de referencia 72%
      </span>
    `;
  }

  function buildTimedResultsHtml() {
    const res = examState.timedResult;
    if (!res) return "";

    const fillPct = Math.max(0, Math.min(100, ((res.score1000 - 100) / 900) * 100));
    const weakDomains = ["D1", "D2", "D3", "D4", "D5"].filter(function (d) {
      return res.byDomain[d] && res.byDomain[d].total > 0 && res.byDomain[d].pct < 72;
    });

    const filteredDetails = res.details.filter(function (item) {
      if (examState.timedReviewFilter === "missed") return !item.isCorrect;
      if (examState.timedReviewFilter === "flagged") return item.flagged;
      return true;
    });

    const missedIds = res.details.filter(function (i) { return !i.isCorrect; }).map(function (i) { return i.entry.question.id; });

    return `
      <div class="ccarf-results-hero">
        <div>
          <span class="badge ${res.passed ? "badge-success" : "badge-danger"}" style="font-size:0.86rem">
            ${res.passed ? "✓ APROBADO · SUPERAS EL CORTE 720" : "✕ NO APROBADO · NECESITAS 720 PARA APROBAR"}
          </span>
          <div class="ccarf-score-big" style="color:${res.passed ? "var(--success)" : "var(--danger)"}">
            ${res.score1000} <span style="font-size:1.2rem;color:var(--text-muted)">/ 1000</span>
          </div>
          <p style="margin:0;color:var(--text-secondary);font-size:0.92rem">
            Aciertos brutos: <strong>${res.correct} de ${res.total}</strong> · Tiempo empleado: <strong>${formatTimeMMSS(res.elapsedSec)}</strong>
          </p>

          <div class="ccarf-scale-bar">
            <div class="ccarf-scale-fill" style="width:${fillPct}%;background:${res.passed ? "var(--success)" : "var(--accent)"}"></div>
            <div class="ccarf-cut-marker"></div>
            <span class="ccarf-cut-label">Corte 720</span>
          </div>

          <div style="display:flex;flex-direction:column;gap:8px;margin-top:26px">
            ${["D1", "D2", "D3", "D4", "D5"].map(function (d) {
              const b = res.byDomain[d];
              const w = Math.round(OFFICIAL_WEIGHTS[d] * 100);
              return `
                <div>
                  <div class="ccarf-mastery-row" style="margin-bottom:4px">
                    <span><strong>${d}</strong> (peso ${w}%) — ${b.correct}/${b.total}</span>
                    <strong style="color:${b.pct >= 72 ? "var(--success)" : "var(--danger)"}">${b.pct}%</strong>
                  </div>
                  <div class="ccarf-bar-track">
                    <div class="ccarf-bar-fill" style="width:${b.pct}%;background:${getDomainColor(d)}"></div>
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        </div>

        <div class="ccarf-radar-wrap">
          ${buildRadarSvg(res.byDomain)}
        </div>
      </div>

      <div class="ccarf-q-card" style="margin-bottom:18px">
        <h3 style="margin:0 0 8px;font-size:1.05rem;color:var(--text-primary)">Prescripción Automática de Estudio</h3>
        ${weakDomains.length > 0
          ? `<p style="margin:0 0 12px;font-size:0.9rem;color:var(--text-secondary)">
              Tus dominios prioritarios por debajo del 72% son: <strong>${weakDomains.join(", ")}</strong>. Refuerza primero los de mayor peso oficial (recuerda que D1 pesa 27%):
            </p>
            <div style="display:flex;flex-wrap:wrap;gap:8px">
              ${weakDomains.map(function (d) {
                return '<button type="button" class="btn btn-secondary btn-sm" data-res-lab="' + d + '">Abrir Laboratorio ' + d + "</button>";
              }).join("")}
              ${missedIds.length > 0 ? '<button type="button" class="btn btn-primary btn-sm" id="btn-add-all-missed-notebook">Guardar ' + missedIds.length + ' reglas falladas al Cuaderno</button>' : ""}
              ${missedIds.length > 0 ? '<button type="button" class="ccarf-retry-btn" id="btn-go-retry-missed">Reintentar Falladas Barajadas →</button>' : ""}
            </div>`
          : `<p style="margin:0 0 12px;font-size:0.9rem;color:var(--success)">
              ¡Sólido en los 5 dominios! Superaste el 72% en todas las áreas evaluadas. Repasa las tácticas anti-trampa y haz un simulacro completo antes del examen oficial.
            </p>`
        }
        <div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-primary btn-sm" id="btn-new-timed">Lanzar otro Simulacro</button>
          <button type="button" class="btn btn-ghost btn-sm" data-goto-view="dashboard">Volver al Dashboard</button>
        </div>
      </div>

      <div class="ccarf-q-card">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:16px">
          <h3 style="margin:0;font-size:1.05rem;color:var(--text-primary)">Revisión Detallada Pregunta por Pregunta</h3>
          <div class="ccarf-pill-group">
            <button type="button" class="ccarf-filter-pill ${examState.timedReviewFilter === "all" ? "active" : ""}" data-rev-filter="all">Todas (${res.details.length})</button>
            <button type="button" class="ccarf-filter-pill ${examState.timedReviewFilter === "missed" ? "active" : ""}" data-rev-filter="missed">Falladas (${missedIds.length})</button>
            <button type="button" class="ccarf-filter-pill ${examState.timedReviewFilter === "flagged" ? "active" : ""}" data-rev-filter="flagged">Marcadas (${res.details.filter(function (i) { return i.flagged; }).length})</button>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:14px">
          ${filteredDetails.map(function (item, idx) {
            const q = item.entry.question;
            const perm = item.entry.perm;
            const pickedText = item.visPicked !== undefined
              ? LETTERS[item.visPicked] + ") " + q.options[perm[item.visPicked]]
              : "Sin responder";
            const correctText = LETTERS[item.visCorrect] + ") " + q.options[perm[item.visCorrect]];
            const timedD1ContractHtml = (q.domain === "D1" && window.CCARFContractViewer && typeof window.CCARFContractViewer.renderHtml === "function")
              ? `
                <details class="cv-details" style="margin-top:10px">
                  <summary>Ver contrato visual tool_use / tool_result (SVG)</summary>
                  ${window.CCARFContractViewer.renderHtml({
                    instanceId: "exam-timed-" + q.id,
                    compact: true,
                    showHeader: false
                  })}
                </details>
              `
              : "";
            return `
              <div style="padding:16px;border-radius:12px;background:var(--bg-elevated);border:1px solid var(--border);border-left:4px solid ${item.isCorrect ? "var(--success)" : "var(--danger)"}">
                <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:8px">
                  <div style="display:flex;gap:6px;flex-wrap:wrap">
                    <span class="${getDomainBadgeClass(q.domain)}">${escapeHtml(q.domain)}</span>
                    <span class="badge ${item.isCorrect ? "badge-success" : "badge-danger"}">${item.isCorrect ? "Correcta" : "Incorrecta"}</span>
                    ${item.flagged ? '<span class="badge badge-warning">⚑ Marcada</span>' : ""}
                  </div>
                  <span style="font-family:var(--font-mono);font-size:0.8rem;color:var(--text-muted)">${escapeHtml(q.id)} · #${idx + 1}</span>
                </div>
                <p style="margin:0 0 10px;color:var(--text-primary);font-size:0.93rem;line-height:1.5">${formatInlineCode(q.stem)}</p>
                <div style="font-size:0.85rem;margin-bottom:6px;color:${item.isCorrect ? "var(--success)" : "var(--danger)"}">
                  <strong>Tu respuesta:</strong> ${formatInlineCode(pickedText)}
                </div>
                ${!item.isCorrect ? '<div style="font-size:0.85rem;margin-bottom:8px;color:var(--success)"><strong>Correcta:</strong> ' + formatInlineCode(correctText) + "</div>" : ""}
                <div style="font-size:0.85rem;padding:8px 10px;border-radius:8px;background:var(--accent-soft);color:var(--text-primary);margin-bottom:6px">
                  <strong>Regla en 1 línea:</strong> ${formatInlineCode(q.oneLineRule)}
                </div>
                <div style="font-size:0.83rem;color:var(--text-secondary);line-height:1.48">${formatInlineCode(q.explanation)}</div>
                ${timedD1ContractHtml}
              </div>
            `;
          }).join("")}
        </div>
      </div>
    `;
  }

  function bindExamEvents(stage) {
    if (window.CCARFContractViewer && typeof window.CCARFContractViewer.bind === "function") {
      window.CCARFContractViewer.bind(stage);
    }
    if (window.CCARFLeitner && typeof window.CCARFLeitner.bind === "function") {
      window.CCARFLeitner.bind(stage);
    }

    stage.querySelectorAll("[data-exam-mode]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const nextMode = btn.dataset.examMode;
        if (nextMode === examState.mode) return;
        if (examState.mode === "timed" && examState.timedPhase === "running" && nextMode !== "timed") {
          if (!window.confirm("Tienes un simulacro cronometrado activo sin pausa. ¿Deseas abandonarlo y cambiar de modo?")) {
            return;
          }
          stopTimedTimer();
          examState.timedPhase = "lobby";
        }
        examState.mode = nextMode;
        renderExamStage();
      });
    });

    stage.querySelectorAll("[data-leitner-focus]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const qid = btn.getAttribute("data-leitner-focus");
        if (window.CCARFLeitner && typeof window.CCARFLeitner.focusQuestion === "function") {
          window.CCARFLeitner.focusQuestion(qid);
        }
        if (examState.timedPhase === "running") {
          stopTimedTimer();
          examState.timedPhase = "lobby";
        }
        examState.mode = "leitner";
        examState.notebookOpen = false;
        renderDashboard();
        renderExamStage();
      });
    });

    // Guided mode bindings
    stage.querySelectorAll("[data-g-domain]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        examState.guidedMissedOnly = false;
        examState.guidedDomain = btn.dataset.gDomain;
        rebuildGuidedQueue(false);
        renderExamStage();
      });
    });

    const scenSelect = stage.querySelector("#guided-scenario-select");
    if (scenSelect) {
      scenSelect.addEventListener("change", function () {
        examState.guidedMissedOnly = false;
        examState.guidedScenario = scenSelect.value;
        rebuildGuidedQueue(false);
        renderExamStage();
      });
    }

    const retryBtn = stage.querySelector("#btn-retry-missed");
    if (retryBtn) {
      retryBtn.addEventListener("click", function () {
        examState.guidedMissedOnly = !examState.guidedMissedOnly;
        rebuildGuidedQueue(examState.guidedMissedOnly);
        renderExamStage();
      });
    }

    const resetBtn = stage.querySelector("#btn-reset-guided-filters");
    if (resetBtn) {
      resetBtn.addEventListener("click", function () {
        examState.guidedDomain = "ALL";
        examState.guidedScenario = "ALL";
        examState.guidedMissedOnly = false;
        rebuildGuidedQueue(false);
        renderExamStage();
      });
    }

    const toggleNb = stage.querySelector("#btn-toggle-notebook");
    if (toggleNb) {
      toggleNb.addEventListener("click", function () {
        examState.notebookOpen = !examState.notebookOpen;
        renderExamStage();
      });
    }

    const closeNb = stage.querySelector("#btn-close-notebook");
    if (closeNb) {
      closeNb.addEventListener("click", function () {
        examState.notebookOpen = false;
        renderExamStage();
      });
    }

    const copyNb = stage.querySelector("#btn-copy-notebook");
    if (copyNb) {
      copyNb.addEventListener("click", function () {
        const allMap = {};
        getAllQuestions().forEach(function (q) { allMap[q.id] = q; });
        const lines = ["# Cuaderno de Fallos CCAR-F (Reglas en 1 Línea)"];
        progress.notebook.forEach(function (id) {
          const q = allMap[id];
          if (q) lines.push("- **[" + q.domain + " · " + q.id + "]** " + q.oneLineRule);
        });
        const text = lines.join("\n");
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function () {
            copyNb.textContent = "Copiado ✓";
          }).catch(function () {});
        }
      });
    }

    const openLeitnerFromNb = stage.querySelector("#btn-notebook-open-leitner");
    if (openLeitnerFromNb) {
      openLeitnerFromNb.addEventListener("click", function () {
        if (window.CCARFLeitner && typeof window.CCARFLeitner.syncFromNotebook === "function") {
          window.CCARFLeitner.syncFromNotebook();
        }
        if (examState.timedPhase === "running") {
          stopTimedTimer();
          examState.timedPhase = "lobby";
        }
        examState.mode = "leitner";
        examState.notebookOpen = false;
        renderDashboard();
        renderExamStage();
      });
    }

    const exportLeitnerBtn = stage.querySelector("#btn-export-leitner-json");
    if (exportLeitnerBtn) {
      exportLeitnerBtn.addEventListener("click", function () {
        if (window.CCARFLeitner && typeof window.CCARFLeitner.downloadExport === "function") {
          window.CCARFLeitner.downloadExport();
          examState.notebookImportStatus = {
            type: "success",
            text: "Mazo Leitner exportado en formato JSON."
          };
          renderExamStage();
        }
      });
    }

    const importTriggerBtn = stage.querySelector("#btn-import-leitner-json");
    const importInput = stage.querySelector("#input-import-leitner-json");
    if (importTriggerBtn && importInput) {
      importTriggerBtn.addEventListener("click", function () {
        importInput.click();
      });
    }
    if (importInput) {
      importInput.addEventListener("change", function () {
        const file = importInput.files && importInput.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function () {
          const raw = String(reader.result || "");
          let res = { ok: false, error: "Módulo Entrenador Leitner no disponible." };
          if (window.CCARFLeitner && typeof window.CCARFLeitner.importJson === "function") {
            res = window.CCARFLeitner.importJson(raw);
          }
          importInput.value = "";
          if (res && res.ok) {
            examState.notebookImportStatus = {
              type: "success",
              text: "Importado JSON: +" + res.added + " nueva(s), " + res.updated + " actualizada(s) · Total " + res.total + " tarjeta(s)."
            };
          } else {
            examState.notebookImportStatus = {
              type: "error",
              text: (res && res.error) ? res.error : "No se pudo importar el archivo JSON."
            };
          }
          renderDashboard();
          renderExamStage();
        };
        reader.onerror = function () {
          importInput.value = "";
          examState.notebookImportStatus = {
            type: "error",
            text: "Error al leer el archivo JSON seleccionado."
          };
          renderExamStage();
        };
        reader.readAsText(file);
      });
    }

    stage.querySelectorAll("[data-remove-rule]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const qid = btn.dataset.removeRule;
        progress.notebook = progress.notebook.filter(function (id) { return id !== qid; });
        saveProgress();
        removeNotebookLeitnerCards(qid);
        renderDashboard();
        renderExamStage();
      });
    });

    stage.querySelectorAll("[data-g-opt]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (examState.guidedSelected !== null) return;
        const visIdx = parseInt(btn.dataset.gOpt, 10);
        const entry = examState.guidedQueue[examState.guidedIndex];
        const q = entry.question;
        const origIdx = entry.perm[visIdx];
        const isCorrect = origIdx === q.correctIndex;

        examState.guidedSelected = visIdx;
        const prev = progress.answered[q.id] || { attempts: 0, wrongCount: 0 };
        progress.answered[q.id] = {
          correct: isCorrect,
          lastIndex: origIdx,
          attempts: prev.attempts + 1,
          wrongCount: prev.wrongCount + (isCorrect ? 0 : 1),
          ts: Date.now()
        };
        saveProgress();
        updateReadinessBadge();
        renderExamStage();
      });
    });

    const saveRuleBtn = stage.querySelector("#btn-save-rule");
    if (saveRuleBtn) {
      saveRuleBtn.addEventListener("click", function () {
        const qid = saveRuleBtn.dataset.ruleQid;
        if (progress.notebook.indexOf(qid) === -1) {
          progress.notebook.push(qid);
          saveProgress();
          if (window.CCARFLeitner && typeof window.CCARFLeitner.syncFromNotebook === "function") {
            window.CCARFLeitner.syncFromNotebook();
          }
        } else {
          progress.notebook = progress.notebook.filter(function (id) { return id !== qid; });
          saveProgress();
          removeNotebookLeitnerCards(qid);
        }
        renderDashboard();
        renderExamStage();
      });
    }

    const gPrev = stage.querySelector("#btn-g-prev");
    if (gPrev) {
      gPrev.addEventListener("click", function () {
        if (examState.guidedIndex > 0) {
          examState.guidedIndex -= 1;
          examState.guidedSelected = null;
          renderExamStage();
        }
      });
    }

    const gNext = stage.querySelector("#btn-g-next");
    if (gNext) {
      gNext.addEventListener("click", function () {
        if (examState.guidedIndex < examState.guidedQueue.length - 1) {
          examState.guidedIndex += 1;
          examState.guidedSelected = null;
          renderExamStage();
        }
      });
    }

    const gShuffle = stage.querySelector("#btn-g-shuffle");
    if (gShuffle) {
      gShuffle.addEventListener("click", function () {
        rebuildGuidedQueue(true);
        renderExamStage();
      });
    }

    // Timed mode bindings
    stage.querySelectorAll("[data-start-timed]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        startTimedExam(btn.dataset.startTimed);
      });
    });

    stage.querySelectorAll("[data-t-opt]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const visIdx = parseInt(btn.dataset.tOpt, 10);
        const q = examState.timedQuestions[examState.timedIndex].question;
        examState.timedAnswers[q.id] = visIdx;
        renderExamStage();
      });
    });

    const tPrev = stage.querySelector("#btn-t-prev");
    if (tPrev) {
      tPrev.addEventListener("click", function () {
        if (examState.timedIndex > 0) {
          examState.timedIndex -= 1;
          renderExamStage();
        }
      });
    }

    const tNext = stage.querySelector("#btn-t-next");
    if (tNext) {
      tNext.addEventListener("click", function () {
        if (examState.timedIndex < examState.timedQuestions.length - 1) {
          examState.timedIndex += 1;
          renderExamStage();
        }
      });
    }

    const tFlag = stage.querySelector("#btn-t-flag");
    if (tFlag) {
      tFlag.addEventListener("click", function () {
        const q = examState.timedQuestions[examState.timedIndex].question;
        examState.timedFlags[q.id] = !examState.timedFlags[q.id];
        renderExamStage();
      });
    }

    stage.querySelectorAll("[data-t-jump]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        examState.timedIndex = parseInt(btn.dataset.tJump, 10);
        renderExamStage();
      });
    });

    const submitTimed = stage.querySelector("#btn-submit-timed");
    if (submitTimed) {
      submitTimed.addEventListener("click", function () {
        const answeredCount = Object.keys(examState.timedAnswers).length;
        const total = examState.timedQuestions.length;
        if (answeredCount < total) {
          if (!window.confirm("Te faltan " + (total - answeredCount) + " preguntas sin responder. ¿Seguro que deseas finalizar y calificar?")) {
            return;
          }
        }
        finishTimedExam();
      });
    }

    const abortTimed = stage.querySelector("#btn-abort-timed");
    if (abortTimed) {
      abortTimed.addEventListener("click", function () {
        if (window.confirm("¿Seguro que deseas abandonar el simulacro actual?")) {
          stopTimedTimer();
          examState.timedPhase = "lobby";
          renderExamStage();
        }
      });
    }

    // Results bindings
    stage.querySelectorAll("[data-res-lab]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        openDomainLab(btn.dataset.resLab);
      });
    });

    const addAllMissed = stage.querySelector("#btn-add-all-missed-notebook");
    if (addAllMissed && examState.timedResult) {
      addAllMissed.addEventListener("click", function () {
        examState.timedResult.details.forEach(function (item) {
          const id = item.entry.question.id;
          if (!item.isCorrect && progress.notebook.indexOf(id) === -1) {
            progress.notebook.push(id);
          }
        });
        saveProgress();
        if (window.CCARFLeitner && typeof window.CCARFLeitner.syncFromNotebook === "function") {
          window.CCARFLeitner.syncFromNotebook();
        }
        renderDashboard();
        addAllMissed.textContent = "Reglas añadidas al Cuaderno ✓";
        addAllMissed.disabled = true;
      });
    }

    const goRetryMissed = stage.querySelector("#btn-go-retry-missed");
    if (goRetryMissed) {
      goRetryMissed.addEventListener("click", function () {
        examState.mode = "guided";
        examState.guidedMissedOnly = true;
        rebuildGuidedQueue(true);
        renderExamStage();
      });
    }

    const newTimed = stage.querySelector("#btn-new-timed");
    if (newTimed) {
      newTimed.addEventListener("click", function () {
        examState.timedPhase = "lobby";
        renderExamStage();
      });
    }

    stage.querySelectorAll("[data-rev-filter]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        examState.timedReviewFilter = btn.dataset.revFilter;
        renderExamStage();
      });
    });
  }

  // =========================================================================
  // 4. Analizador e Importador de Preguntas de Chrome (#importer-stage)
  // =========================================================================
  const DOMAIN_KEYWORDS = {
    D1: [
      "stop_reason", "pause_turn", "server_tool_use", "web_search", "tool_result",
      "max_tokens", "end_turn", "subagent", "subagente", "orchestrator", "orquestador",
      "coordinator", "coordinador", "dag", "checkpoint", "resume", "reanudar", "parallel",
      "paralelo", "loop", "bucle", "multi-agent", "multi-agente", "stop condition"
    ],
    D2: [
      "mcp", "readOnlyHint", "destructiveHint", "annotations", "inputSchema", "resources",
      "disjoint", "disjunto", "namespace", "namespacing", "side effect", "efecto secundario",
      "isError", "sql", "bypass", "audit", "auditoría", "read/grep/glob", "write/edit",
      "tool description", "colisión", "collision"
    ],
    D3: [
      "claude.md", "claude.local.md", "pretooluse", "posttooluse", "matcher", "stdin",
      "tool_input", "exit 2", "exit 0", "stderr", "claude -p", "--claude-md", "cwd",
      "working directory", "hooks", "hook", ".claude/rules", "glob", "lazy-load",
      "settings.json", "bash(rm *)"
    ],
    D4: [
      "zero-shot", "few-shot", "multishot", "multi-label", "system prompt", "tool_choice",
      "strict: true", "strict", "output_config", "structured output", "nullable",
      "batches", "batch", "/v1/messages/batches", "50%", "json schema", "formato",
      "runtime flag", "clasificador", "classifier"
    ],
    D5: [
      "/compact", "compact", "summarize", "resumir", "resumen", "append", "anexar",
      "lost-in-the-middle", "hierarchical", "jerárquica", "stratified", "estratificado",
      "confidence bucket", "citation", "cita", "http 200", "[]", "empty result",
      "resultado vacío", "<document>", "long context", "contexto largo", "context window"
    ]
  };

  const SCENARIO_KEYWORDS = {
    "Customer Support Resolution Agent": ["support", "soporte", "ticket", "refund", "reembolso", "customer", "cliente", "warranty", "garantía", "sla", "shipment", "envío"],
    "Code Generation with Claude Code": ["claude code", "monorepo", "refactor", "vitest", "jest", "rm -rf", "write", "edit", "claude.md", "/compact"],
    "Multi-Agent Research System": ["research", "investigación", "web_search", "pause_turn", "synthes", "síntesis", "citation", "cita", "lost-in-the-middle", "report", "informe"],
    "Developer Productivity & Agent Skills": ["jira", "github", "confluence", "slack", "skill", "developer", "desarrollador", "runbook", "mcp resource", "wiki"],
    "Claude Code in CI/CD": ["ci/cd", "github actions", "gitlab", "pipeline", "claude -p", "headless", "pull request", "pr ", "runner", "terraform", "migration"],
    "Structured Data Extraction": ["extract", "extrac", "invoice", "factura", "contract", "contrato", "claim", "reclamación", "schema", "batch", "json", "pdf", "multi-label"]
  };

  function analyzeChromeQuestion(rawText) {
    const text = String(rawText || "").trim();
    const lower = text.toLowerCase();

    // 1. Puntuación de dominio probable
    const domScores = {};
    const domMatches = {};
    Object.keys(DOMAIN_KEYWORDS).forEach(function (d) {
      domScores[d] = 0;
      domMatches[d] = [];
      DOMAIN_KEYWORDS[d].forEach(function (kw) {
        if (lower.indexOf(kw.toLowerCase()) !== -1) {
          domScores[d] += kw.length >= 8 ? 2 : 1;
          domMatches[d].push(kw);
        }
      });
    });

    let bestDomain = "D1";
    let bestScore = -1;
    Object.keys(domScores).forEach(function (d) {
      if (domScores[d] > bestScore) {
        bestScore = domScores[d];
        bestDomain = d;
      }
    });

    // 2. Escenario probable
    let bestScenario = OFFICIAL_SCENARIOS[0];
    let bestScenScore = -1;
    Object.keys(SCENARIO_KEYWORDS).forEach(function (sc) {
      let scScore = 0;
      SCENARIO_KEYWORDS[sc].forEach(function (kw) {
        if (lower.indexOf(kw) !== -1) scScore += 1;
      });
      if (scScore > bestScenScore) {
        bestScenScore = scScore;
        bestScenario = sc;
      }
    });

    // 3. Detección de trampas clásicas del examen CCAR-F
    const alerts = [];

    if (/\b(temperature|temperatura|temp\s*=\s*0|temp\s+0)\b/i.test(text)) {
      alerts.push({
        type: "danger",
        title: "Trampa de Temperatura detectada",
        tactic: "Táctica 04 (Guía PDF): «Bajar la temperatura» apareció como distractor en 8 preguntas de un solo examen.",
        detail: "Casi NUNCA es la respuesta correcta. Descarta la opción que propone `temperature: 0` salvo que la pregunta sea literalmente sobre creatividad de texto."
      });
    }

    if (/\b(opus|larger model|bigger model|more capable model|stronger model|modelo más grande|modelo más potente|mayor capacidad)\b/i.test(text)) {
      alerts.push({
        type: "danger",
        title: "Trampa de Modelo Más Grande detectada",
        tactic: "Táctica 05 (Guía PDF): El examen evalúa un cambio de diseño arquitectónico, NO comprar más capacidad.",
        detail: "Desconfía inmediatamente de opciones que sugieran migrar a un modelo más grande sin corregir la causa estructural."
      });
    }

    const absMatches = text.match(/\b(always|never|must always|every time|all requests|siempre|nunca|prohibir completamente|para siempre|100%)\b/gi);
    if (absMatches && absMatches.length > 0) {
      const uniqueAbs = Array.from(new Set(absMatches.map(function (m) { return m.toLowerCase(); }))).slice(0, 5);
      alerts.push({
        type: "danger",
        title: "Banderas Rojas Absolutas (" + uniqueAbs.join(", ") + ")",
        tactic: "Táctica 03 (Guía PDF): Los absolutos («always», «never», «must») casi nunca son correctos.",
        detail: "Revisa en qué opción aparecen estos absolutos: suelen marcar distractores que ignoran trade-offs de producción."
      });
    }

    const bluntHits = [];
    if (/allowlist|whitelist|lista blanca/i.test(text)) bluntHits.push("allowlist rígida");
    if (/escalate all|escalar todo|escalar todos|human review for all|100%.*human/i.test(text)) bluntHits.push("escalar todo a humanos");
    if (/posttooluse/i.test(text)) bluntHits.push("mover seguridad a PostToolUse");
    if (/append.*summar|anexar.*resumen|añadir.*resumen/i.test(text)) bluntHits.push("anexar resumen sin reemplazar historial");
    if (/larger random sample|bigger random sample|muestra aleatoria más grande|duplicar.*muestra/i.test(text)) bluntHits.push("agrandar muestra aleatoria simple");
    if (/--claude-md/i.test(text)) bluntHits.push("flag inexistente --claude-md");
    if (/(continue|continuar).*pause_turn|pause_turn.*(continue|continuar)/i.test(text)) bluntHits.push("enviar 'continue' tras pause_turn");

    if (bluntHits.length > 0) {
      alerts.push({
        type: "danger",
        title: "Trampa de Fuerza Bruta / Anti-Patrón Oficial (" + bluntHits.join(" · ") + ")",
        tactic: "Táctica 02 (Guía PDF): «Lo preciso vence a lo brusco».",
        detail: "Las opciones que proponen medidas bruscas o anti-patrones conocidos (PostToolUse para seguridad, allowlists extremas, --claude-md, anexar resúmenes) son trampas clásicas. Busca la corrección quirúrgica sobre la causa raíz."
      });
    }

    if (/(what does this reveal|what does this highlight|what principle|qué revela|qué evidencia|qué destaca|qué principio)/i.test(text)) {
      alerts.push({
        type: "info",
        title: "Pista de Lectura: «Nombra la propiedad, no el parche»",
        tactic: "Táctica 06 (Guía PDF): El enunciado pregunta QUÉ REVELA / EVIDENCIA el fallo.",
        detail: "¡Cuidado! No elijas la opción que propone un arreglo operativo si otra opción describe con precisión el principio arquitectónico que falló."
      });
    }

    // 4. Reglas aplicables del dominio detectado
    const domObj = getDomainsData().find(function (d) { return d.code === bestDomain; });
    const rules = domObj ? domObj.goldenRules : [];

    // 5. Parseo ligero para autocompletar el formulario
    const parsed = parsePastedQuestion(text);

    return {
      domain: bestDomain,
      domainConfidence: bestScore > 0 ? Math.min(99, 45 + bestScore * 12) : 30,
      matchedKeywords: domMatches[bestDomain] || [],
      scenario: bestScenario,
      alerts: alerts,
      applicableRules: rules,
      parsed: parsed
    };
  }

  function parsePastedQuestion(rawText) {
    const lines = String(rawText || "").split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    const optRegex = /^(?:[A-Da-d][\)\.\:\-]\s+)(.+)$/;
    const stemLines = [];
    const options = [];

    lines.forEach(function (line) {
      const m = line.match(optRegex);
      if (m && options.length < 4) {
        options.push(m[1].trim());
      } else if (options.length === 0) {
        stemLines.push(line);
      } else if (options.length > 0 && options.length <= 4) {
        options[options.length - 1] += " " + line;
      }
    });

    return {
      stem: stemLines.join("\n"),
      options: [
        options[0] || "",
        options[1] || "",
        options[2] || "",
        options[3] || ""
      ]
    };
  }

  function renderImporterStage() {
    const stage = document.getElementById("importer-stage");
    if (!stage) return;

    const a = importerState.lastAnalysis;
    let analysisHtml = "";

    if (a) {
      const alertsHtml = a.alerts.length > 0
        ? a.alerts.map(function (al) {
            return `
              <div class="ccarf-trap-alert ${al.type === "info" ? "is-info" : ""}">
                <strong style="color:var(--text-primary);display:block;margin-bottom:3px">⚠ ${escapeHtml(al.title)}</strong>
                <div style="color:var(--text-primary);font-size:0.82rem;margin-bottom:4px">${escapeHtml(al.tactic)}</div>
                <div style="color:var(--text-secondary)">${formatInlineCode(al.detail)}</div>
              </div>
            `;
          }).join("")
        : `
          <div class="ccarf-trap-alert is-ok">
            <strong style="color:var(--text-primary)">Sin distractores obvios por palabras clave</strong>
            <div style="color:var(--text-secondary);margin-top:4px">
              Aplica la <strong>Táctica 01</strong>: identifica las 2 opciones más plausibles y elige la que <em>elimina la causa raíz</em> en lugar de gestionar el síntoma.
            </div>
          </div>
        `;

      analysisHtml = `
        <div style="margin-top:18px;padding-top:16px;border-top:1px solid var(--border)">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:12px">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <span class="${getDomainBadgeClass(a.domain)}">Dominio probable: ${escapeHtml(a.domain)} (${a.domainConfidence}%)</span>
              <span class="badge badge-info">${escapeHtml(a.scenario)}</span>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-autofill-form">
              Autocompletar en el Formulario →
            </button>
          </div>

          ${a.matchedKeywords.length > 0
            ? '<div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:12px">Señales técnicas detectadas: ' + a.matchedKeywords.map(function (k) { return '<code class="ccarf-inline-code">' + escapeHtml(k) + "</code>"; }).join(" ") + "</div>"
            : ""
          }

          <h4 style="margin:0 0 8px;font-size:0.9rem;color:var(--text-primary)">Alertas de Distractores CCAR-F</h4>
          ${alertsHtml}

          <details class="ccarf-rules-details" open style="margin-top:12px">
            <summary>Reglas Oficiales Aplicables (${escapeHtml(a.domain)})</summary>
            <ul class="ccarf-rules-list">
              ${a.applicableRules.map(function (r) { return "<li>" + formatInlineCode(r) + "</li>"; }).join("")}
            </ul>
          </details>
        </div>
      `;
    }

    const customListHtml = customQuestions.length > 0
      ? customQuestions.map(function (q) {
          return `
            <div class="ccarf-custom-item">
              <div style="flex:1">
                <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
                  <span class="${getDomainBadgeClass(q.domain)}">${escapeHtml(q.domain)}</span>
                  <span class="badge badge-info">${escapeHtml(q.id)}</span>
                  <span class="badge badge-success">Correcta: ${LETTERS[q.correctIndex] || "A"}</span>
                </div>
                <div style="font-size:0.86rem;color:var(--text-primary);margin-bottom:4px">${escapeHtml(q.stem.slice(0, 140))}${q.stem.length > 140 ? "..." : ""}</div>
                <div style="font-size:0.8rem;color:var(--accent)"><strong>Regla:</strong> ${escapeHtml(q.oneLineRule)}</div>
              </div>
              <button type="button" class="btn btn-ghost btn-sm" data-del-custom="${escapeHtml(q.id)}" title="Eliminar">✕</button>
            </div>
          `;
        }).join("")
      : '<p style="font-size:0.85rem;color:var(--text-muted);margin:8px 0 0">Aún no has guardado preguntas personalizadas. Las que añadas aquí se integrarán automáticamente en el Simulador de Examen.</p>';

    stage.innerHTML = `
      <div class="view-intro-card" style="margin-bottom:20px">
        <div class="view-intro-copy">
          <span class="block-kicker">Compañero de Estudio para tu Pestaña de Chrome</span>
          <h2 class="view-title" style="font-size:1.55rem">Analizador Anti-Trampas &amp; Banco Personal</h2>
          <p class="view-subtitle">
            Copia cualquier pregunta y sus 4 opciones desde tu examen de práctica en Chrome (español o inglés), detecta al instante <strong>dominios, reglas aplicables y distractores trampa</strong>, y guárdala en tu banco local para reintentarla barajada.
          </p>
        </div>
      </div>

      <div class="ccarf-importer-grid">
        <!-- Panel A: Escáner Instantáneo Anti-Trampas -->
        <section class="ccarf-panel">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:12px">
            <h3 style="margin:0;font-size:1.08rem;color:var(--text-primary)">1. Escáner Instantáneo Anti-Trampas</h3>
            <button type="button" class="btn btn-ghost btn-sm" id="btn-load-sample">Cargar ejemplo real</button>
          </div>
          <p style="margin:0 0 10px;font-size:0.85rem;color:var(--text-secondary)">
            Pega aquí el enunciado y las opciones A, B, C, D copiadas de Chrome (<code>Ctrl+C</code> / <code>Ctrl+V</code>):
          </p>
          <textarea id="chrome-raw-input" class="ccarf-textarea" placeholder="Pega aquí la pregunta con sus opciones A) ... B) ... C) ... D) ...">${escapeHtml(importerState.rawText)}</textarea>

          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
            <button type="button" class="btn btn-primary" id="btn-analyze-chrome">
              Analizar Patrones y Trampas CCAR-F
            </button>
            <button type="button" class="btn btn-ghost btn-sm" id="btn-clear-chrome">Limpiar</button>
          </div>

          ${analysisHtml}
        </section>

        <!-- Panel B: Formulario Rápido para Guardar en Banco Local -->
        <section class="ccarf-panel">
          <h3 style="margin:0 0 12px;font-size:1.08rem;color:var(--text-primary)">2. Añadir a mi Banco de Práctica</h3>
          ${importerState.toastMessage
            ? '<div class="ccarf-trap-alert is-ok" style="margin-bottom:12px">' + escapeHtml(importerState.toastMessage) + "</div>"
            : ""
          }
          <form id="custom-q-form">
            <div style="display:grid;grid-template-columns:1fr 1.6fr;gap:10px">
              <div class="ccarf-field">
                <label for="cq-domain">Dominio</label>
                <select id="cq-domain" class="ccarf-input">
                  <option value="D1">D1 · Agentic Architecture (27%)</option>
                  <option value="D2">D2 · Tool Design &amp; MCP (18%)</option>
                  <option value="D3">D3 · Claude Code &amp; Hooks (20%)</option>
                  <option value="D4">D4 · Prompts &amp; Output (20%)</option>
                  <option value="D5">D5 · Context &amp; Reliability (15%)</option>
                </select>
              </div>
              <div class="ccarf-field">
                <label for="cq-scenario">Escenario Oficial</label>
                <select id="cq-scenario" class="ccarf-input">
                  ${getScenariosData().map(function (s) {
                    const sc = s.title;
                    return '<option value="' + escapeHtml(sc) + '">' + escapeHtml(sc) + "</option>";
                  }).join("")}
                </select>
              </div>
            </div>

            <div class="ccarf-field">
              <label for="cq-stem">Enunciado de la pregunta *</label>
              <textarea id="cq-stem" class="ccarf-input" rows="3" required placeholder="Describe el escenario de producción..."></textarea>
            </div>

            <div class="ccarf-field">
              <label for="cq-opt-0">Opción A *</label>
              <input id="cq-opt-0" class="ccarf-input" type="text" required placeholder="Texto opción A">
            </div>
            <div class="ccarf-field">
              <label for="cq-opt-1">Opción B *</label>
              <input id="cq-opt-1" class="ccarf-input" type="text" required placeholder="Texto opción B">
            </div>
            <div class="ccarf-field">
              <label for="cq-opt-2">Opción C *</label>
              <input id="cq-opt-2" class="ccarf-input" type="text" required placeholder="Texto opción C">
            </div>
            <div class="ccarf-field">
              <label for="cq-opt-3">Opción D *</label>
              <input id="cq-opt-3" class="ccarf-input" type="text" required placeholder="Texto opción D">
            </div>

            <div style="display:grid;grid-template-columns:140px 1fr;gap:10px">
              <div class="ccarf-field">
                <label for="cq-correct">Opción Correcta</label>
                <select id="cq-correct" class="ccarf-input">
                  <option value="0">Opción A</option>
                  <option value="1">Opción B</option>
                  <option value="2">Opción C</option>
                  <option value="3">Opción D</option>
                </select>
              </div>
              <div class="ccarf-field">
                <label for="cq-rule">Regla en 1 Línea (Paso 3) *</label>
                <input id="cq-rule" class="ccarf-input" type="text" required placeholder="Ej. Ante pause_turn reenvía el mensaje assistant intacto sin tool_result">
              </div>
            </div>

            <div class="ccarf-field">
              <label for="cq-explanation">Explicación breve (opcional)</label>
              <input id="cq-explanation" class="ccarf-input" type="text" placeholder="Por qué esta opción elimina la causa raíz...">
            </div>

            <button type="submit" class="btn btn-primary" style="width:100%">
              Guardar Pregunta en mi Banco Local
            </button>
          </form>

          <div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--border)">
            <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
              <strong style="font-size:0.92rem;color:var(--text-primary)">Preguntas Importadas (${customQuestions.length})</strong>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                ${customQuestions.length > 0 ? '<button type="button" class="btn btn-secondary btn-sm" id="btn-export-custom">Exportar JSON</button>' : ""}
                ${customQuestions.length > 0 ? '<button type="button" class="btn btn-ghost btn-sm" id="btn-clear-custom">Borrar todas</button>' : ""}
              </div>
            </div>
            ${customListHtml}
          </div>
        </section>
      </div>
    `;

    bindImporterEvents(stage);
  }

  function bindImporterEvents(stage) {
    const rawInput = stage.querySelector("#chrome-raw-input");
    const analyzeBtn = stage.querySelector("#btn-analyze-chrome");
    const clearBtn = stage.querySelector("#btn-clear-chrome");
    const sampleBtn = stage.querySelector("#btn-load-sample");

    if (rawInput) {
      rawInput.addEventListener("input", function () {
        importerState.rawText = rawInput.value;
      });
    }

    if (sampleBtn) {
      sampleBtn.addEventListener("click", function () {
        importerState.rawText = [
          "A Claude Code PreToolUse safety hook blocking destructive commands is causing false positives on safe developer commands. What should you do?",
          "A) Move the hook to PostToolUse so it only logs commands that actually caused damage.",
          "B) Replace the hook with a strict allowlist that only permits npm test and git status.",
          "C) Lower the temperature to 0 and upgrade to a larger model so Claude never runs dangerous commands.",
          "D) Keep the hook in PreToolUse, tighten the pattern using stdin tool_input or an if filter like Bash(rm *), and exit 2 with actionable stderr."
        ].join("\n");
        importerState.lastAnalysis = analyzeChromeQuestion(importerState.rawText);
        renderImporterStage();
      });
    }

    if (analyzeBtn) {
      analyzeBtn.addEventListener("click", function () {
        const text = rawInput ? rawInput.value.trim() : "";
        if (!text) return;
        importerState.rawText = text;
        importerState.lastAnalysis = analyzeChromeQuestion(text);
        importerState.toastMessage = "";
        renderImporterStage();
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener("click", function () {
        importerState.rawText = "";
        importerState.lastAnalysis = null;
        importerState.toastMessage = "";
        renderImporterStage();
      });
    }

    const autofillBtn = stage.querySelector("#btn-autofill-form");
    if (autofillBtn && importerState.lastAnalysis) {
      autofillBtn.addEventListener("click", function () {
        const a = importerState.lastAnalysis;
        const domEl = stage.querySelector("#cq-domain");
        const scEl = stage.querySelector("#cq-scenario");
        const stemEl = stage.querySelector("#cq-stem");
        if (domEl) domEl.value = a.domain;
        if (scEl) scEl.value = a.scenario;
        if (stemEl) stemEl.value = a.parsed.stem || importerState.rawText;
        for (let i = 0; i < 4; i++) {
          const el = stage.querySelector("#cq-opt-" + i);
          if (el) el.value = a.parsed.options[i] || "";
        }
        const ruleEl = stage.querySelector("#cq-rule");
        if (ruleEl && !ruleEl.value && a.applicableRules[0]) {
          ruleEl.value = a.applicableRules[0].slice(0, 140);
        }
        if (stemEl) stemEl.focus();
      });
    }

    const form = stage.querySelector("#custom-q-form");
    if (form) {
      form.addEventListener("submit", function (ev) {
        ev.preventDefault();
        const domain = stage.querySelector("#cq-domain").value;
        const scenario = stage.querySelector("#cq-scenario").value;
        const stem = stage.querySelector("#cq-stem").value.trim();
        const options = [
          stage.querySelector("#cq-opt-0").value.trim(),
          stage.querySelector("#cq-opt-1").value.trim(),
          stage.querySelector("#cq-opt-2").value.trim(),
          stage.querySelector("#cq-opt-3").value.trim()
        ];
        const correctIndex = parseInt(stage.querySelector("#cq-correct").value, 10) || 0;
        const oneLineRule = stage.querySelector("#cq-rule").value.trim();
        const explanation = stage.querySelector("#cq-explanation").value.trim() || oneLineRule;

        if (!stem || options.some(function (o) { return !o; }) || !oneLineRule) return;

        const nextNum = customQuestions.length + 1;
        const id = "CHROME-" + String(nextNum).padStart(2, "0");
        const newQ = {
          id: id,
          domain: domain,
          scenario: scenario,
          difficulty: "Personalizada",
          isCustom: true,
          stem: stem,
          codeContext: null,
          options: options,
          correctIndex: correctIndex,
          oneLineRule: oneLineRule,
          explanation: explanation,
          optionBreakdown: options.map(function (_, idx) {
            return idx === correctIndex
              ? { tag: "Arquitectura correcta · Tu nota", reason: explanation }
              : { tag: "Distractor · Pregunta importada", reason: "Descartada frente a la regla: " + oneLineRule };
          })
        };

        customQuestions.push(newQ);
        saveCustomQuestions();
        rebuildGuidedQueue(false);
        importerState.toastMessage = "Pregunta " + id + " guardada e integrada al Simulador de Examen (" + getAllQuestions().length + " preguntas totales).";
        renderImporterStage();
      });
    }

    stage.querySelectorAll("[data-del-custom]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const id = btn.dataset.delCustom;
        customQuestions = customQuestions.filter(function (q) { return q.id !== id; });
        saveCustomQuestions();
        rebuildGuidedQueue(false);
        renderImporterStage();
      });
    });

    const exportBtn = stage.querySelector("#btn-export-custom");
    if (exportBtn) {
      exportBtn.addEventListener("click", function () {
        const blob = new Blob([JSON.stringify(customQuestions, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "ccarf-custom-questions.json";
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      });
    }

    const clearCustomBtn = stage.querySelector("#btn-clear-custom");
    if (clearCustomBtn) {
      clearCustomBtn.addEventListener("click", function () {
        if (!window.confirm("¿Seguro que deseas eliminar todas las preguntas personalizadas importadas?")) return;
        customQuestions = [];
        saveCustomQuestions();
        rebuildGuidedQueue(false);
        importerState.toastMessage = "Preguntas personalizadas eliminadas.";
        renderImporterStage();
      });
    }
  }

  // =========================================================================
  // Inicialización pública
  // =========================================================================
  function init() {
    if (initialized) return;
    initialized = true;

    injectScopedStyles();
    initTheme();
    bindGlobalNavigation();

    if (window.CCARFLabs && typeof window.CCARFLabs.init === "function") {
      try {
        window.CCARFLabs.init();
      } catch (err) {
        console.error("[CCARFApp] Error iniciando CCARFLabs:", err);
      }
    }

    if (window.CCARFMemory && typeof window.CCARFMemory.init === "function") {
      try {
        window.CCARFMemory.init();
      } catch (err) {
        console.error("[CCARFApp] Error iniciando CCARFMemory:", err);
      }
    }

    if (window.CCARFArchitectures && typeof window.CCARFArchitectures.init === "function") {
      try {
        window.CCARFArchitectures.init();
      } catch (err) {
        console.error("[CCARFApp] Error iniciando CCARFArchitectures:", err);
      }
    }

    if (window.CCARFCommands && typeof window.CCARFCommands.init === "function") {
      try {
        window.CCARFCommands.init();
      } catch (err) {
        console.error("[CCARFApp] Error iniciando CCARFCommands:", err);
      }
    }

    let domReadyForLeitnerMutate = false;
    let isHandlingLeitnerMutate = false;
    if (window.CCARFLeitner && typeof window.CCARFLeitner.init === "function") {
      try {
        window.CCARFLeitner.init({
          getProgress: function () { return progress; },
          saveProgress: function () { saveProgress(); },
          getAllQuestions: function () { return getAllQuestions(); },
          getMissedQuestions: function () { return getMissedQuestions(); },
          onMutate: function () {
            if (!domReadyForLeitnerMutate || isHandlingLeitnerMutate) return;
            isHandlingLeitnerMutate = true;
            try {
              renderDashboard();
              if (examState.mode === "leitner" && activeView === "exam") {
                renderExamStage();
              }
            } finally {
              isHandlingLeitnerMutate = false;
            }
          }
        });
      } catch (err) {
        console.error("[CCARFApp] Error iniciando CCARFLeitner:", err);
      }
    }

    rebuildGuidedQueue(false);
    renderDashboard();
    renderExamStage();
    renderImporterStage();
    switchView("dashboard");
    domReadyForLeitnerMutate = true;
  }

  window.CCARFApp = {
    init: init,
    switchView: switchView,
    openDomainLab: openDomainLab,
    openGuidedQuestion: openGuidedQuestion
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
