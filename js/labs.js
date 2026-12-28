/* ============================================================================
 * CCAR-F Study Studio — 5 Laboratorios Arquitectónicos Interactivos + Radar Anti-Trampas
 * Global expuesto: window.CCARFLabs = { init(), openLab(labId) }
 * Depende de: window.CCARF_DATA (data/domains-and-labs.js)
 * Contenedores DOM: #labs-nav, #labs-stage, #traps-stage
 * ============================================================================ */

(function () {
  "use strict";

  const LAB_META = [
    { id: "lab-d1", code: "D1", weight: 27, short: "Orquestación & stop_reason", colorVar: "--d1-color", fallback: "#d97757" },
    { id: "lab-d2", code: "D2", weight: 18, short: "Tools, MCP & Scopes", colorVar: "--d2-color", fallback: "#38bdf8" },
    { id: "lab-d3", code: "D3", weight: 20, short: "CLAUDE.md & PreToolUse", colorVar: "--d3-color", fallback: "#a78bfa" },
    { id: "lab-d4", code: "D4", weight: 20, short: "Prompts, Schema & Batches", colorVar: "--d4-color", fallback: "#34d399" },
    { id: "lab-d5", code: "D5", weight: 15, short: "Contexto & Fiabilidad", colorVar: "--d5-color", fallback: "#fbbf24" }
  ];

  const state = {
    initialized: false,
    activeLab: "lab-d1",
    // Lab D1
    d1Tab: "parallel",
    d1ParallelMode: "bundled", // "bundled" | "split"
    d1PauseChoice: "resend",   // "resend" | "tool_result" | "continue"
    d1MaxTokChoice: "discard", // "discard" | "repair" | "error_result"
    d1VerifierOn: true,
    d1DagState: "healthy",     // "healthy" | "failed" | "restart" | "resume"
    // Lab D2
    d2Cap: "handbook",         // "read" | "write" | "refund" | "handbook"
    d2Namespace: true,
    d2BypassEnabled: true,
    // Lab D3
    d3Cwd: "/repo",            // "/repo" | "/repo/apps/checkout" | "/repo/apps/analytics"
    d3TouchedCheckout: false,
    d3SelectedNode: "project",
    d3HookCmd: "rm_dist",      // "rm_dist" | "npm_test" | "psql_drop" | "rm_tmp"
    d3HookStrategy: "pre_precise", // "pre_precise" | "post" | "allowlist" | "claudemd"
    // Lab D4
    d4TaskType: "judgment",    // "standard" | "judgment"
    d4MultiLabel: true,
    d4Guarantee: "structured", // "structured" | "tool_any" | "tool_named"
    d4Latency: "batch",        // "sync" | "batch"
    d4PromptArch: "separate",  // "separate" | "merged_flag"
    d4BatchVolume: 40000,
    // Lab D5
    d5Tab: "context",          // "context" | "middle" | "reliability"
    d5ContextMode: "full",     // "full" | "append" | "compact"
    d5MiddleMode: "hierarchical", // "flat" | "hierarchical"
    d5HttpStatus: "200_empty", // "200_empty" | "503" | "403"
    d5SampleMode: "stratified", // "random" | "stratified"
    // Traps Trainer
    trapIndex: 0,
    trapAnswers: {} // { [challengeId]: optionIndex }
  };

  function esc(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normalizeLabId(input) {
    if (!input) return "lab-d1";
    const s = String(input).trim().toLowerCase();
    if (s.startsWith("lab-d") && s.length === 6) return s;
    if (/^d[1-5]$/.test(s)) return "lab-" + s;
    return "lab-d1";
  }

  /* ==========================================================================
   * 1. SCOPED STYLES (dark & light theme friendly using CSS custom properties)
   * ========================================================================== */
  function injectScopedStyles() {
    if (document.getElementById("labs-scoped-styles")) return;
    const style = document.createElement("style");
    style.id = "labs-scoped-styles";
    style.textContent = `
      /* --- Scoped Tokens mapped to host theme variables --- */
      #labs-nav, #labs-stage, #traps-stage {
        --l-surface: var(--bg-secondary, var(--bg-elevated, #161b26));
        --l-elevated: var(--bg-elevated, #1d2433);
        --l-code-bg: var(--bg-code, #0d1117);
        --l-code-fg: #e6edf3;
        --l-border: var(--border, rgba(148, 163, 184, 0.22));
        --l-text: var(--text-primary, #f1f5f9);
        --l-muted: var(--text-secondary, var(--text-muted, #94a3b8));
        --l-accent: var(--accent, #d97757);
        --l-success: var(--success, #22c55e);
        --l-danger: var(--danger, #ef4444);
        --l-warning: var(--warning, #f59e0b);
        --l-radius: 14px;
      }

      [data-theme="light"] #labs-nav,
      [data-theme="light"] #labs-stage,
      [data-theme="light"] #traps-stage {
        --l-surface: var(--bg-secondary, #ffffff);
        --l-elevated: var(--bg-elevated, #f8fafc);
        --l-code-bg: #0f172a;
        --l-code-fg: #e2e8f0;
        --l-border: var(--border, rgba(15, 23, 42, 0.14));
        --l-text: var(--text-primary, #0f172a);
        --l-muted: var(--text-secondary, #475569);
      }

      /* --- Labs Top Selector Bar --- */
      .lab-nav-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(185px, 1fr));
        gap: 10px;
        margin-bottom: 18px;
      }
      .lab-pill {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 4px;
        padding: 12px 14px;
        border-radius: 12px;
        border: 1px solid var(--l-border);
        background: var(--l-surface);
        color: var(--l-text);
        cursor: pointer;
        text-align: left;
        transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease, background 0.18s ease;
        position: relative;
        overflow: hidden;
      }
      .lab-pill:hover {
        transform: translateY(-2px);
        border-color: var(--pill-color, var(--l-accent));
      }
      .lab-pill.active {
        border-color: var(--pill-color, var(--l-accent));
        background: linear-gradient(135deg, color-mix(in srgb, var(--pill-color, var(--l-accent)) 16%, var(--l-surface)), var(--l-surface));
        box-shadow: 0 6px 22px -10px var(--pill-color, var(--l-accent));
      }
      .lab-pill-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        width: 100%;
        font-weight: 700;
        font-size: 0.9rem;
      }
      .lab-pill-dot {
        display: inline-flex;
        align-items: center;
        gap: 7px;
      }
      .lab-pill-dot::before {
        content: "";
        width: 9px;
        height: 9px;
        border-radius: 999px;
        background: var(--pill-color, var(--l-accent));
        box-shadow: 0 0 8px var(--pill-color, var(--l-accent));
      }
      .lab-pill-weight {
        font-size: 0.74rem;
        font-weight: 700;
        padding: 2px 7px;
        border-radius: 999px;
        background: color-mix(in srgb, var(--pill-color, var(--l-accent)) 18%, transparent);
        color: var(--pill-color, var(--l-accent));
      }
      .lab-pill-sub {
        font-size: 0.78rem;
        color: var(--l-muted);
        line-height: 1.3;
      }

      /* --- Lab Container & Header --- */
      .lab-shell {
        background: var(--l-surface);
        border: 1px solid var(--l-border);
        border-radius: var(--l-radius);
        padding: 22px;
        display: flex;
        flex-direction: column;
        gap: 18px;
      }
      .lab-header {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
        border-bottom: 1px solid var(--l-border);
        padding-bottom: 14px;
      }
      .lab-title-group h3 {
        margin: 0 0 4px 0;
        font-size: 1.25rem;
        color: var(--l-text);
      }
      .lab-title-group p {
        margin: 0;
        color: var(--l-muted);
        font-size: 0.9rem;
        max-width: 760px;
      }
      .lab-domain-chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 0.78rem;
        font-weight: 700;
        padding: 5px 11px;
        border-radius: 999px;
        border: 1px solid var(--lab-color, var(--l-accent));
        color: var(--lab-color, var(--l-accent));
        background: color-mix(in srgb, var(--lab-color, var(--l-accent)) 12%, transparent);
      }

      /* --- Subtabs inside a Lab --- */
      .lab-subtabs {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .lab-subtab {
        padding: 8px 14px;
        border-radius: 10px;
        border: 1px solid var(--l-border);
        background: var(--l-elevated);
        color: var(--l-muted);
        font-size: 0.84rem;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.16s ease;
      }
      .lab-subtab:hover {
        color: var(--l-text);
        border-color: var(--lab-color, var(--l-accent));
      }
      .lab-subtab.active {
        background: var(--lab-color, var(--l-accent));
        border-color: var(--lab-color, var(--l-accent));
        color: #0b101b;
      }

      /* --- Split Grids & Cards --- */
      .lab-grid-2 {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(310px, 1fr));
        gap: 16px;
        align-items: stretch;
      }
      .lab-panel {
        background: var(--l-elevated);
        border: 1px solid var(--l-border);
        border-radius: 12px;
        padding: 16px;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .lab-panel h4 {
        margin: 0;
        font-size: 0.96rem;
        color: var(--l-text);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .lab-muted {
        color: var(--l-muted);
        font-size: 0.85rem;
        line-height: 1.5;
        margin: 0;
      }

      /* --- Interactive Controls / Choice Buttons --- */
      .lab-btn-row {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .lab-btn {
        padding: 9px 13px;
        border-radius: 9px;
        border: 1px solid var(--l-border);
        background: var(--l-surface);
        color: var(--l-text);
        font-size: 0.83rem;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.16s ease;
        text-align: left;
      }
      .lab-btn:hover {
        border-color: var(--l-accent);
        transform: translateY(-1px);
      }
      .lab-btn.active-ok {
        border-color: var(--l-success);
        background: color-mix(in srgb, var(--l-success) 15%, var(--l-surface));
        color: var(--l-text);
        box-shadow: 0 0 0 1px color-mix(in srgb, var(--l-success) 40%, transparent);
      }
      .lab-btn.active-bad {
        border-color: var(--l-danger);
        background: color-mix(in srgb, var(--l-danger) 15%, var(--l-surface));
        color: var(--l-text);
        box-shadow: 0 0 0 1px color-mix(in srgb, var(--l-danger) 40%, transparent);
      }
      .lab-btn.active-accent {
        border-color: var(--lab-color, var(--l-accent));
        background: color-mix(in srgb, var(--lab-color, var(--l-accent)) 18%, var(--l-surface));
      }

      /* --- Callouts & Verdict Banners --- */
      .lab-verdict {
        padding: 12px 14px;
        border-radius: 10px;
        font-size: 0.86rem;
        line-height: 1.5;
        border-left: 4px solid var(--l-accent);
        background: color-mix(in srgb, var(--l-accent) 10%, var(--l-surface));
        color: var(--l-text);
      }
      .lab-verdict.ok {
        border-left-color: var(--l-success);
        background: color-mix(in srgb, var(--l-success) 12%, var(--l-surface));
      }
      .lab-verdict.bad {
        border-left-color: var(--l-danger);
        background: color-mix(in srgb, var(--l-danger) 12%, var(--l-surface));
      }
      .lab-verdict.warn {
        border-left-color: var(--l-warning);
        background: color-mix(in srgb, var(--l-warning) 12%, var(--l-surface));
      }
      .lab-verdict strong {
        display: block;
        margin-bottom: 3px;
      }

      /* --- Code Blocks --- */
      .lab-code {
        margin: 0;
        padding: 13px 14px;
        border-radius: 10px;
        background: var(--l-code-bg);
        color: var(--l-code-fg);
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 0.78rem;
        line-height: 1.5;
        overflow-x: auto;
        border: 1px solid rgba(148, 163, 184, 0.18);
      }
      .lab-code-label {
        font-size: 0.72rem;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        font-weight: 700;
        color: var(--l-muted);
        display: flex;
        justify-content: space-between;
        align-items: center;
      }

      /* --- SVG Diagrams --- */
      .lab-svg-wrap {
        width: 100%;
        background: var(--l-surface);
        border: 1px solid var(--l-border);
        border-radius: 10px;
        padding: 10px;
        overflow-x: auto;
      }
      .lab-svg {
        width: 100%;
        height: auto;
        display: block;
      }
      @keyframes labDashFlow {
        to { stroke-dashoffset: -28; }
      }
      @keyframes labPulse {
        0%, 100% { opacity: 1; }
        50% { opacity: 0.45; }
      }
      .lab-flow-line {
        stroke-dasharray: 8 6;
        animation: labDashFlow 1.1s linear infinite;
      }
      .lab-pulse {
        animation: labPulse 1.3s ease-in-out infinite;
      }

      /* --- Comparison Table --- */
      .lab-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.81rem;
      }
      .lab-table th, .lab-table td {
        padding: 8px 10px;
        border-bottom: 1px solid var(--l-border);
        text-align: left;
        vertical-align: top;
      }
      .lab-table th {
        color: var(--l-muted);
        font-weight: 700;
        font-size: 0.74rem;
        text-transform: uppercase;
        letter-spacing: 0.04em;
      }
      .lab-badge {
        display: inline-block;
        padding: 2px 8px;
        border-radius: 999px;
        font-size: 0.73rem;
        font-weight: 700;
      }
      .lab-badge.ok { background: color-mix(in srgb, var(--l-success) 18%, transparent); color: var(--l-success); }
      .lab-badge.bad { background: color-mix(in srgb, var(--l-danger) 18%, transparent); color: var(--l-danger); }
      .lab-badge.warn { background: color-mix(in srgb, var(--l-warning) 18%, transparent); color: var(--l-warning); }
      .lab-badge.info { background: color-mix(in srgb, var(--l-accent) 18%, transparent); color: var(--l-accent); }

      /* --- Toggle Switch --- */
      .lab-switch-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 10px 12px;
        border-radius: 10px;
        background: var(--l-surface);
        border: 1px solid var(--l-border);
        cursor: pointer;
        font-size: 0.85rem;
      }
      .lab-switch-row input[type="checkbox"] {
        width: 18px;
        height: 18px;
        accent-color: var(--l-accent);
        cursor: pointer;
      }

      /* --- File Tree (Lab D3) --- */
      .lab-tree {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .lab-tree-node {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 9px 12px;
        border-radius: 9px;
        border: 1px solid var(--l-border);
        background: var(--l-surface);
        cursor: pointer;
        font-size: 0.82rem;
        transition: border-color 0.15s ease, background 0.15s ease;
      }
      .lab-tree-node:hover {
        border-color: var(--l-accent);
      }
      .lab-tree-node.selected {
        border-color: var(--d3-color, #a78bfa);
        background: color-mix(in srgb, var(--d3-color, #a78bfa) 14%, var(--l-surface));
      }
      .lab-tree-path {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-weight: 600;
        color: var(--l-text);
      }

      /* --- Context Window Meter (Lab D5) --- */
      .ctx-meter-track {
        height: 30px;
        width: 100%;
        border-radius: 999px;
        background: var(--l-surface);
        border: 1px solid var(--l-border);
        overflow: hidden;
        display: flex;
        position: relative;
      }
      .ctx-seg {
        height: 100%;
        transition: width 0.55s cubic-bezier(0.22, 1, 0.36, 1), background 0.3s ease;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 0.72rem;
        font-weight: 700;
        color: #0b101b;
        white-space: nowrap;
        overflow: hidden;
      }
      .ctx-legend {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        font-size: 0.78rem;
        color: var(--l-muted);
      }
      .ctx-legend span {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .ctx-swatch {
        width: 10px;
        height: 10px;
        border-radius: 3px;
        display: inline-block;
      }

      /* --- Batch Calculator (Lab D4) --- */
      .batch-metrics {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(135px, 1fr));
        gap: 10px;
      }
      .batch-kpi {
        padding: 11px 12px;
        border-radius: 10px;
        background: var(--l-surface);
        border: 1px solid var(--l-border);
      }
      .batch-kpi-label {
        font-size: 0.73rem;
        color: var(--l-muted);
        display: block;
      }
      .batch-kpi-val {
        font-size: 1.15rem;
        font-weight: 800;
        color: var(--l-text);
      }

      /* --- Radar Anti-Trampas (#traps-stage) --- */
      .traps-wrap {
        display: flex;
        flex-direction: column;
        gap: 24px;
      }
      .tactics-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
        gap: 14px;
      }
      .tactic-card {
        background: var(--l-surface);
        border: 1px solid var(--l-border);
        border-radius: var(--l-radius);
        padding: 16px;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .tactic-head {
        display: flex;
        align-items: flex-start;
        gap: 10px;
      }
      .tactic-num {
        font-size: 0.78rem;
        font-weight: 800;
        padding: 4px 8px;
        border-radius: 8px;
        background: color-mix(in srgb, var(--l-accent) 18%, transparent);
        color: var(--l-accent);
        flex-shrink: 0;
      }
      .tactic-title {
        margin: 0;
        font-size: 0.98rem;
        color: var(--l-text);
      }
      .tactic-en {
        font-size: 0.75rem;
        color: var(--l-muted);
        font-style: italic;
      }
      .tactic-compare {
        display: grid;
        grid-template-columns: 1fr;
        gap: 7px;
        font-size: 0.81rem;
      }
      .tactic-bad, .tactic-good {
        padding: 8px 10px;
        border-radius: 8px;
        line-height: 1.4;
      }
      .tactic-bad {
        background: color-mix(in srgb, var(--l-danger) 10%, var(--l-elevated));
        border-left: 3px solid var(--l-danger);
      }
      .tactic-good {
        background: color-mix(in srgb, var(--l-success) 10%, var(--l-elevated));
        border-left: 3px solid var(--l-success);
      }
      .tactic-tags {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: auto;
      }
      .tactic-tag {
        font-size: 0.71rem;
        padding: 2px 7px;
        border-radius: 999px;
        background: var(--l-elevated);
        border: 1px solid var(--l-border);
        color: var(--l-muted);
      }

      /* --- Quick Trap Trainer --- */
      .trainer-box {
        background: var(--l-surface);
        border: 1px solid var(--l-border);
        border-radius: var(--l-radius);
        padding: 20px;
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      .trainer-top {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        border-bottom: 1px solid var(--l-border);
        padding-bottom: 12px;
      }
      .trainer-options {
        display: flex;
        flex-direction: column;
        gap: 9px;
      }
      .trainer-opt {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 12px 14px;
        border-radius: 10px;
        border: 1px solid var(--l-border);
        background: var(--l-elevated);
        color: var(--l-text);
        cursor: pointer;
        text-align: left;
        transition: border-color 0.16s ease, transform 0.14s ease;
      }
      .trainer-opt:hover:not(:disabled) {
        border-color: var(--l-accent);
        transform: translateX(2px);
      }
      .trainer-opt:disabled {
        cursor: default;
      }
      .trainer-opt.revealed-ok {
        border-color: var(--l-success);
        background: color-mix(in srgb, var(--l-success) 13%, var(--l-elevated));
      }
      .trainer-opt.revealed-bad-picked {
        border-color: var(--l-danger);
        background: color-mix(in srgb, var(--l-danger) 14%, var(--l-elevated));
      }
      .trainer-opt.revealed-bad {
        opacity: 0.85;
      }
      .trainer-opt-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 10px;
        font-size: 0.88rem;
        line-height: 1.45;
      }
      .trainer-opt-fb {
        font-size: 0.8rem;
        color: var(--l-muted);
        padding-top: 4px;
        border-top: 1px dashed var(--l-border);
      }
      .trainer-nav {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding-top: 6px;
      }
    `;
    document.head.appendChild(style);
  }

  /* ==========================================================================
   * 2. LAB NAVIGATION BAR (#labs-nav)
   * ========================================================================== */
  function renderLabsNav() {
    const navEl = document.getElementById("labs-nav");
    if (!navEl) return;

    navEl.innerHTML = `
      <div class="lab-nav-grid" role="tablist" aria-label="Laboratorios por dominio">
        ${LAB_META.map(
          (m) => `
          <button
            type="button"
            role="tab"
            aria-selected="${state.activeLab === m.id ? "true" : "false"}"
            class="lab-pill ${state.activeLab === m.id ? "active" : ""}"
            style="--pill-color: var(${m.colorVar}, ${m.fallback});"
            data-lab-select="${m.id}">
            <span class="lab-pill-top">
              <span class="lab-pill-dot">Lab ${m.code}</span>
              <span class="lab-pill-weight">${m.weight}%</span>
            </span>
            <span class="lab-pill-sub">${esc(m.short)}</span>
          </button>
        `
        ).join("")}
      </div>
    `;

    navEl.querySelectorAll("[data-lab-select]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openLab(btn.getAttribute("data-lab-select"));
      });
    });
  }

  /* ==========================================================================
   * 3. LAB D1 — ORQUESTACIÓN AGÉNTICA, CLIENT vs SERVER TOOLS, stop_reason & DAG
   * ========================================================================== */
  function renderLabD1(stage) {
    const color = "var(--d1-color, #d97757)";
    let bodyHtml = "";

    if (state.d1Tab === "parallel") {
      const isBundled = state.d1ParallelMode === "bundled";
      const payloadJson = isBundled
        ? JSON.stringify(
            {
              messages: [
                { role: "user", content: "Revisa el pedido #ORD-884 y dime si aplica reembolso." },
                {
                  role: "assistant",
                  content: [
                    { type: "tool_use", id: "toolu_01", name: "get_customer", input: { customer_id: "C-42" } },
                    { type: "tool_use", id: "toolu_02", name: "lookup_order", input: { order_id: "ORD-884" } },
                    { type: "tool_use", id: "toolu_03", name: "check_policy", input: { tier: "enterprise" } }
                  ]
                },
                {
                  role: "user",
                  content: [
                    { type: "tool_result", tool_use_id: "toolu_01", content: "{\"vip\": true}" },
                    { type: "tool_result", tool_use_id: "toolu_02", content: "{\"status\": \"damaged\", \"total\": 240}" },
                    { type: "tool_result", tool_use_id: "toolu_03", content: "{\"auto_refund_limit\": 500}" }
                  ]
                }
              ]
            },
            null,
            2
          )
        : JSON.stringify(
            {
              messages: [
                { role: "assistant", content: [{ type: "tool_use", id: "toolu_01", name: "get_customer" }, { type: "tool_use", id: "toolu_02", name: "lookup_order" }, { type: "tool_use", id: "toolu_03", name: "check_policy" }] },
                { role: "user", content: [{ type: "tool_result", tool_use_id: "toolu_01", content: "{\"vip\": true}" }] },
                { role: "user", content: [{ type: "tool_result", tool_use_id: "toolu_02", content: "{\"status\": \"damaged\"}" }] },
                { role: "user", content: [{ type: "tool_result", tool_use_id: "toolu_03", content: "{\"auto_refund_limit\": 500}" }] }
              ]
            },
            null,
            2
          );

      const strokeCol = isBundled ? "#22c55e" : "#ef4444";

      bodyHtml = `
        <div class="lab-grid-2">
          <div class="lab-panel">
            <h4>A) Client Tools en Paralelo (<code>stop_reason: "tool_use"</code>)</h4>
            <p class="lab-muted">Claude emitió <strong>3 llamadas paralelas</strong> en un único turno. Elige cómo devuelve tu harness los <code>tool_result</code>:</p>
            <div class="lab-btn-row">
              <button type="button" class="lab-btn ${!isBundled ? "active-bad" : ""}" data-d1-parallel="split">❌ Enviar 3 mensajes <code>user</code> separados</button>
              <button type="button" class="lab-btn ${isBundled ? "active-ok" : ""}" data-d1-parallel="bundled">✅ Enviar los 3 <code>tool_result</code> en UN solo mensaje <code>user</code></button>
            </div>
            <div class="lab-svg-wrap">
              <svg class="lab-svg" viewBox="0 0 540 215" role="img" aria-label="Diagrama de tool_use paralelo">
                <defs>
                  <marker id="arr-d1" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                    <path d="M 0 0 L 10 5 L 0 10 z" fill="${strokeCol}" />
                  </marker>
                </defs>
                <!-- Claude Turn -->
                <rect x="12" y="68" width="122" height="76" rx="10" fill="#1e293b" stroke="#d97757" stroke-width="2" />
                <text x="73" y="98" text-anchor="middle" fill="#f8fafc" font-size="12" font-weight="700">Claude</text>
                <text x="73" y="116" text-anchor="middle" fill="#cbd5e1" font-size="10">1 turno: 3 tool_use</text>
                <text x="73" y="131" text-anchor="middle" fill="#fdba74" font-size="9">stop_reason: tool_use</text>

                <!-- 3 Tools -->
                <rect x="195" y="16" width="136" height="44" rx="8" fill="#1e293b" stroke="${strokeCol}" stroke-width="1.6" />
                <text x="263" y="36" text-anchor="middle" fill="#f8fafc" font-size="11" font-weight="700">get_customer</text>
                <text x="263" y="50" text-anchor="middle" fill="#94a3b8" font-size="9">id: toolu_01</text>

                <rect x="195" y="84" width="136" height="44" rx="8" fill="#1e293b" stroke="${strokeCol}" stroke-width="1.6" />
                <text x="263" y="104" text-anchor="middle" fill="#f8fafc" font-size="11" font-weight="700">lookup_order</text>
                <text x="263" y="118" text-anchor="middle" fill="#94a3b8" font-size="9">id: toolu_02</text>

                <rect x="195" y="152" width="136" height="44" rx="8" fill="#1e293b" stroke="${strokeCol}" stroke-width="1.6" />
                <text x="263" y="172" text-anchor="middle" fill="#f8fafc" font-size="11" font-weight="700">check_policy</text>
                <text x="263" y="186" text-anchor="middle" fill="#94a3b8" font-size="9">id: toolu_03</text>

                <!-- Fan-out arrows -->
                <path d="M 134 94 L 191 40" stroke="${strokeCol}" stroke-width="2" fill="none" class="lab-flow-line" marker-end="url(#arr-d1)" />
                <path d="M 134 106 L 191 106" stroke="${strokeCol}" stroke-width="2" fill="none" class="lab-flow-line" marker-end="url(#arr-d1)" />
                <path d="M 134 118 L 191 172" stroke="${strokeCol}" stroke-width="2" fill="none" class="lab-flow-line" marker-end="url(#arr-d1)" />

                ${
                  isBundled
                    ? `
                <!-- Single bundled user message -->
                <path d="M 331 38 L 392 92" stroke="#22c55e" stroke-width="2" fill="none" class="lab-flow-line" marker-end="url(#arr-d1)" />
                <path d="M 331 106 L 392 106" stroke="#22c55e" stroke-width="2" fill="none" class="lab-flow-line" marker-end="url(#arr-d1)" />
                <path d="M 331 174 L 392 120" stroke="#22c55e" stroke-width="2" fill="none" class="lab-flow-line" marker-end="url(#arr-d1)" />
                <rect x="396" y="60" width="132" height="92" rx="10" fill="#052e16" stroke="#22c55e" stroke-width="2" />
                <text x="462" y="88" text-anchor="middle" fill="#bbf7d0" font-size="11" font-weight="700">1 mensaje user</text>
                <text x="462" y="106" text-anchor="middle" fill="#86efac" font-size="10">[tool_result × 3]</text>
                <text x="462" y="128" text-anchor="middle" fill="#4ade80" font-size="9">✓ Paralelismo preservado</text>
                `
                    : `
                <!-- 3 split user messages (Anti-pattern) -->
                <path d="M 331 38 L 392 38" stroke="#ef4444" stroke-width="2" fill="none" class="lab-flow-line" marker-end="url(#arr-d1)" />
                <path d="M 331 106 L 392 106" stroke="#ef4444" stroke-width="2" fill="none" class="lab-flow-line" marker-end="url(#arr-d1)" />
                <path d="M 331 174 L 392 174" stroke="#ef4444" stroke-width="2" fill="none" class="lab-flow-line" marker-end="url(#arr-d1)" />
                <rect x="396" y="16" width="132" height="44" rx="8" fill="#450a0a" stroke="#ef4444" stroke-width="1.8" class="lab-pulse" />
                <text x="462" y="42" text-anchor="middle" fill="#fecaca" font-size="10" font-weight="700">user #1 (1 result)</text>
                <rect x="396" y="84" width="132" height="44" rx="8" fill="#450a0a" stroke="#ef4444" stroke-width="1.8" class="lab-pulse" />
                <text x="462" y="110" text-anchor="middle" fill="#fecaca" font-size="10" font-weight="700">user #2 (1 result)</text>
                <rect x="396" y="152" width="132" height="44" rx="8" fill="#450a0a" stroke="#ef4444" stroke-width="1.8" class="lab-pulse" />
                <text x="462" y="178" text-anchor="middle" fill="#fecaca" font-size="10" font-weight="700">user #3 (1 result)</text>
                `
                }
              </svg>
            </div>
            <div class="lab-verdict ${isBundled ? "ok" : "bad"}">
              ${
                isBundled
                  ? "<strong>✅ Arquitectura correcta: Un único mensaje user con los 3 tool_result</strong>El historial demuestra que múltiples resultados vuelven agrupados en un turno. Claude conserva el patrón de ejecución paralela y minimiza latencia y rondas de API."
                  : "<strong>❌ Alerta Arquitectónica: Few-Shot Implícito Destructivo</strong>Además de incumplir el contrato estricto de alternancia/agrupación, dividir los tool_result en mensajes separados enseña a Claude (por ejemplo implícito en el historial) a emitir <strong>solo 1 llamada por turno</strong> en futuras rondas, multiplicando la latencia."
              }
            </div>
          </div>
          <div class="lab-panel">
            <div class="lab-code-label">
              <span>Payload <code>messages</code> enviado a Anthropic API</span>
              <span class="lab-badge ${isBundled ? "ok" : "bad"}">${isBundled ? "PARALELO OK" : "ANTI-PATRÓN"}</span>
            </div>
            <pre class="lab-code">${esc(payloadJson)}</pre>
          </div>
        </div>
      `;
    } else if (state.d1Tab === "pause") {
      const choice = state.d1PauseChoice;
      const nextPayload =
        choice === "resend"
          ? JSON.stringify(
              {
                model: "claude-sonnet-4-20250514",
                max_tokens: 4096,
                tools: [{ type: "web_search_20250305", name: "web_search" }],
                messages: [
                  { role: "user", content: "Investiga las políticas regulatorias de 2026 para IA financiera." },
                  {
                    role: "assistant",
                    content: [
                      { type: "server_tool_use", id: "srvtoolu_01", name: "web_search", input: { query: "AI finance regulation 2026" } },
                      { type: "web_search_tool_result", tool_use_id: "srvtoolu_01", content: ["...resultados ejecutados por Anthropic..."] }
                    ]
                  }
                ]
              },
              null,
              2
            )
          : choice === "tool_result"
          ? JSON.stringify(
              {
                messages: [
                  { role: "user", content: "Investiga las políticas regulatorias..." },
                  { role: "assistant", content: [{ type: "server_tool_use", id: "srvtoolu_01", name: "web_search" }, { type: "web_search_tool_result", tool_use_id: "srvtoolu_01" }] },
                  { role: "user", content: [{ type: "tool_result", tool_use_id: "srvtoolu_01", content: "OK" }] }
                ],
                error: "INVALID_REQUEST: server_tool_use ya fue ejecutada por Anthropic; NO espera tool_result del cliente."
              },
              null,
              2
            )
          : JSON.stringify(
              {
                messages: [
                  { role: "user", content: "Investiga las políticas regulatorias..." },
                  { role: "assistant", content: [{ type: "server_tool_use", id: "srvtoolu_01", name: "web_search" }, { type: "web_search_tool_result", tool_use_id: "srvtoolu_01" }] },
                  { role: "user", content: "Continue" }
                ],
                warning: "Anti-patrón: añade un turno nuevo y rompe la continuación tipo prefill del turno pausado."
              },
              null,
              2
            );

      bodyHtml = `
        <div class="lab-grid-2">
          <div class="lab-panel">
            <h4>B) Server Tool (<code>web_search</code>) y <code>stop_reason: "pause_turn"</code></h4>
            <p class="lab-muted">Anthropic ejecutó <code>server_tool_use</code> + <code>web_search_tool_result</code> en su propio servidor y devolvió <code>stop_reason: "pause_turn"</code>. ¿Qué envías en el siguiente request?</p>
            <div class="lab-btn-row">
              <button type="button" class="lab-btn ${choice === "tool_result" ? "active-bad" : ""}" data-d1-pause="tool_result">❌ Añadir <code>user</code> con <code>tool_result</code></button>
              <button type="button" class="lab-btn ${choice === "continue" ? "active-bad" : ""}" data-d1-pause="continue">❌ Añadir <code>user: "Continue"</code></button>
              <button type="button" class="lab-btn ${choice === "resend" ? "active-ok" : ""}" data-d1-pause="resend">✅ Reenviar dejando <code>assistant</code> pausado al final sin cambios</button>
            </div>
            <div class="lab-svg-wrap">
              <svg class="lab-svg" viewBox="0 0 540 165" role="img" aria-label="Flujo server tool pause_turn">
                <rect x="10" y="20" width="140" height="125" rx="10" fill="#1e293b" stroke="#38bdf8" stroke-width="1.8" />
                <text x="80" y="45" text-anchor="middle" fill="#7dd3fc" font-size="11" font-weight="700">Tu Harness</text>
                <text x="80" y="72" text-anchor="middle" fill="#e2e8f0" font-size="10">No ejecuta web_search</text>
                <text x="80" y="92" text-anchor="middle" fill="${choice === "resend" ? "#4ade80" : "#f87171"}" font-size="10" font-weight="700">${choice === "resend" ? "Reenvía assistant último" : choice === "tool_result" ? "Envía tool_result ❌" : "Envía 'Continue' ❌"}</text>

                <rect x="215" y="14" width="315" height="137" rx="10" fill="#172033" stroke="#d97757" stroke-width="1.8" />
                <text x="372" y="36" text-anchor="middle" fill="#fdba74" font-size="11" font-weight="700">Servidor API de Anthropic (Loop Interno)</text>
                <rect x="232" y="50" width="130" height="44" rx="7" fill="#0f172a" stroke="#94a3b8" />
                <text x="297" y="70" text-anchor="middle" fill="#f8fafc" font-size="10" font-weight="700">server_tool_use</text>
                <text x="297" y="84" text-anchor="middle" fill="#94a3b8" font-size="9">web_search</text>
                <rect x="384" y="50" width="132" height="44" rx="7" fill="#0f172a" stroke="#22c55e" />
                <text x="450" y="70" text-anchor="middle" fill="#bbf7d0" font-size="9.5" font-weight="700">web_search_tool_result</text>
                <text x="450" y="84" text-anchor="middle" fill="#86efac" font-size="9">ya incluido por Anthropic</text>
                <text x="372" y="122" text-anchor="middle" fill="#fbbf24" font-size="10" font-weight="700">→ Devuelve stop_reason: "pause_turn"</text>

                <path d="M 150 66 L 213 66" stroke="${choice === "resend" ? "#22c55e" : "#ef4444"}" stroke-width="2.2" fill="none" class="lab-flow-line" />
                <path d="M 213 118 L 150 118" stroke="#fbbf24" stroke-width="2" fill="none" class="lab-flow-line" />
              </svg>
            </div>
            <div class="lab-verdict ${choice === "resend" ? "ok" : "bad"}">
              ${
                choice === "resend"
                  ? "<strong>✅ Exacto — Mecanismo tipo Prefill</strong>Cuando el último mensaje del array <code>messages</code> tiene <code>role: \"assistant\"</code>, Claude retoma exactamente ese mismo turno donde se pausó. Un <code>tool_result</code> es el recibo de algo que TÚ ejecutaste; aquí no ejecutaste nada."
                  : choice === "tool_result"
                  ? "<strong>❌ Error de Protocolo: No hay recibo que entregar</strong><code>tool_result</code> solo existe para <em>client tools</em> que corren en tu harness. Aquí Anthropic ya ejecutó la búsqueda e incluyó <code>web_search_tool_result</code>."
                  : "<strong>❌ Anti-Patrón: No añadas un mensaje 'Continue'</strong>Agregar un mensaje <code>user</code> artificial rompe la continuación transparente del turno pausado. Basta dejar el mensaje <code>assistant</code> pausado al final sin cambios."
              }
            </div>
          </div>
          <div class="lab-panel">
            <div class="lab-code-label">
              <span>Siguiente request a <code>POST /v1/messages</code></span>
              <span class="lab-badge ${choice === "resend" ? "ok" : "bad"}">${choice === "resend" ? "PROTOCOLO VÁLIDO" : "ERROR"}</span>
            </div>
            <pre class="lab-code">${esc(nextPayload)}</pre>
            <table class="lab-table">
              <thead>
                <tr><th>Propiedad</th><th>Client Tool (tuya)</th><th>Server Tool (Anthropic)</th></tr>
              </thead>
              <tbody>
                <tr><td>Bloque emitido</td><td><code>tool_use</code></td><td><code>server_tool_use</code> + <code>*_tool_result</code></td></tr>
                <tr><td>Quién ejecuta</td><td>Tu harness</td><td>Anthropic dentro de la API</td></tr>
                <tr><td><code>stop_reason</code></td><td><code>tool_use</code></td><td><code>pause_turn</code></td></tr>
                <tr><td>Siguiente request</td><td>Añadir <code>user</code> con <code>tool_result</code></td><td>Reenviar <code>assistant</code> último sin cambios</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      `;
    } else if (state.d1Tab === "maxtokens") {
      const ch = state.d1MaxTokChoice;
      const truncatedResponse = JSON.stringify(
        {
          id: "msg_01Trunc",
          http_status: 200,
          stop_reason: "max_tokens",
          content: [
            {
              type: "tool_use",
              id: "toolu_99",
              name: "create_refund",
              input: "{\"order_id\": \"ORD-9921\", \"reason\": \"damaged_in_tran"
            }
          ]
        },
        null,
        2
      );

      bodyHtml = `
        <div class="lab-grid-2">
          <div class="lab-panel">
            <h4>C) <code>max_tokens</code> dentro de <code>tool_use</code></h4>
            <p class="lab-muted">Recibes <strong>HTTP 200</strong> pero <code>stop_reason: "max_tokens"</code> cortó el JSON del argumento a la mitad. ¿Cómo debe reaccionar el harness?</p>
            <div class="lab-btn-row">
              <button type="button" class="lab-btn ${ch === "repair" ? "active-bad" : ""}" data-d1-maxtok="repair">❌ Reparar el JSON truncado y ejecutar la tool</button>
              <button type="button" class="lab-btn ${ch === "error_result" ? "active-bad" : ""}" data-d1-maxtok="error_result">❌ Enviar un <code>tool_result</code> con error</button>
              <button type="button" class="lab-btn ${ch === "discard" ? "active-ok" : ""}" data-d1-maxtok="discard">✅ Descartar la llamada inexistente y reintentar con más <code>max_tokens</code></button>
            </div>
            <div class="lab-code-label"><span>Respuesta truncada recibida (HTTP 200)</span><span class="lab-badge warn">stop_reason: max_tokens</span></div>
            <pre class="lab-code">${esc(truncatedResponse)}</pre>
            <div class="lab-verdict ${ch === "discard" ? "ok" : "bad"}">
              ${
                ch === "discard"
                  ? "<strong>✅ Regla de Oro D1: Esa llamada nunca existió</strong>Cuando <code>stop_reason === \"max_tokens\"</code> trunca un bloque <code>tool_use</code>, NO ejecutes ni envíes <code>tool_result</code>. Descarta esa respuesta parcial y reintenta la petición con un <code>max_tokens</code> mayor."
                  : ch === "repair"
                  ? "<strong>❌ Peligro de Corrupción de Datos</strong>Autocompletar o reparar un JSON financiero cortado puede emitir reembolsos con importes o motivos corruptos. Esa invocación jamás se completó."
                  : "<strong>❌ Contaminación del Historial</strong>Enviar un <code>tool_result</code> valida en el historial una llamada que nunca existió de forma completa. Descarta el turno truncado y amplía <code>max_tokens</code>."
              }
            </div>
          </div>
          <div class="lab-panel">
            <h4>Verificación Externa del Objetivo (Fuera del Loop)</h4>
            <p class="lab-muted">El agente de CI/CD devolvió <code>stop_reason: "end_turn"</code> diciendo: <em>"Refactorización completada y validada"</em>, pero solo ejecutó 1 test unitario aislado.</p>
            <label class="lab-switch-row">
              <span><strong>Verificador externo determinista</strong> (ejecutar <code>npm test</code> + linter fuera del loop)</span>
              <input type="checkbox" id="d1-verifier-toggle" ${state.d1VerifierOn ? "checked" : ""} />
            </label>
            <div class="lab-verdict ${state.d1VerifierOn ? "ok" : "bad"}">
              ${
                state.d1VerifierOn
                  ? "<strong>✅ Objetivo validado fuera del loop agéntico</strong>El verificador externo detectó 2 tests de integración rotos aunque el agente había decidido parar (<code>end_turn</code>). Regla CCAR-F: <em>Una condición de parada satisfecha NO equivale a un objetivo de negocio cumplido.</em>"
                  : "<strong>❌ Falso Positivo en Producción</strong>Confiaste en que <code>stop_reason: \"end_turn\"</code> significaba éxito real. El agente paró bajo un criterio más débil que el objetivo real y rompió la rama principal."
              }
            </div>
          </div>
        </div>
      `;
    } else if (state.d1Tab === "contracts") {
      bodyHtml = `
        <div class="lab-panel">
          <h4>E) Contratos Messages API: <code>tool_use</code> / <code>tool_result</code> (SVG inline)</h4>
          <p class="lab-muted">Inspecciona el contrato estricto entre turnos <code>assistant</code> y <code>user</code> para evitar rechazos HTTP 400 por orden incorrecto o fragmentación de respuestas paralelas.</p>
          ${
            window.CCARFContractViewer
              ? window.CCARFContractViewer.renderHtml({
                  instanceId: "lab-d1-contracts",
                  title: "Contratos tool_use / tool_result (SVG inline)"
                })
              : "<p class=\"lab-muted\">Visor no disponible.</p>"
          }
        </div>
      `;
    } else {
      // DAG & Checkpointing
      const ds = state.d1DagState;
      const nodeAColor = ds === "restart" ? "#f59e0b" : "#22c55e";
      const nodeBColor = ds === "failed" ? "#ef4444" : ds === "resume" ? "#22c55e" : ds === "restart" ? "#f59e0b" : "#22c55e";
      const nodeCColor = ds === "restart" ? "#f59e0b" : "#22c55e";
      const synthColor = ds === "failed" ? "#64748b" : "#22c55e";
      const statusA = ds === "restart" ? "RE-EJECUTANDO 💸" : ds === "resume" ? "CHECKPOINT ✓" : "COMPLETADO ✓";
      const statusB = ds === "failed" ? "TIMEOUT ❌" : ds === "resume" ? "REANUDADO ✓" : ds === "restart" ? "RE-EJECUTANDO" : "COMPLETADO ✓";
      const statusC = ds === "restart" ? "RE-EJECUTANDO 💸" : ds === "resume" ? "CHECKPOINT ✓" : "COMPLETADO ✓";

      bodyHtml = `
        <div class="lab-panel">
          <h4>D) Pipeline Multi-Agente Hub-and-Spoke / DAG & Checkpointing</h4>
          <p class="lab-muted">El <strong>Coordinador</strong> orquesta sin redactar contenido; lanza 3 subagentes investigadores independientes en <strong>paralelo</strong> (cada uno con tools mínimas) y ejecuta el <strong>Sintetizador</strong> de forma secuencial solo cuando todos terminan.</p>
          <div class="lab-btn-row">
            <button type="button" class="lab-btn ${ds === "healthy" ? "active-accent" : ""}" data-d1-dag="healthy">▶ Flujo normal DAG</button>
            <button type="button" class="lab-btn ${ds === "failed" ? "active-bad" : ""}" data-d1-dag="failed">⚡ Simular fallo en Subagente B</button>
            <button type="button" class="lab-btn ${ds === "restart" ? "active-bad" : ""}" data-d1-dag="restart">❌ Reiniciar todo el pipeline</button>
            <button type="button" class="lab-btn ${ds === "resume" ? "active-ok" : ""}" data-d1-dag="resume">✅ Reanudar desde Checkpoint guardado</button>
          </div>
          <div class="lab-svg-wrap">
            <svg class="lab-svg" viewBox="0 0 680 230" role="img" aria-label="Pipeline DAG multi-agente con checkpointing">
              <!-- Coordinator -->
              <rect x="14" y="75" width="138" height="80" rx="10" fill="#1e293b" stroke="#d97757" stroke-width="2" />
              <text x="83" y="102" text-anchor="middle" fill="#f8fafc" font-size="11.5" font-weight="700">Coordinador</text>
              <text x="83" y="120" text-anchor="middle" fill="#fdba74" font-size="9.5">Solo orquesta DAG</text>
              <text x="83" y="136" text-anchor="middle" fill="#94a3b8" font-size="9">No redacta informe</text>

              <!-- Parallel Group Box -->
              <rect x="194" y="10" width="246" height="210" rx="12" fill="none" stroke="#475569" stroke-dasharray="5 5" />
              <text x="317" y="26" text-anchor="middle" fill="#94a3b8" font-size="9.5" font-weight="700">CAPA PARALELA (INDEPENDIENTE)</text>

              <!-- Subagent A -->
              <rect x="210" y="36" width="214" height="50" rx="8" fill="#0f172a" stroke="${nodeAColor}" stroke-width="2" />
              <text x="317" y="55" text-anchor="middle" fill="#f8fafc" font-size="10.5" font-weight="700">Subagente A · Docs (Read/Grep)</text>
              <text x="317" y="73" text-anchor="middle" fill="${nodeAColor}" font-size="9.5" font-weight="700">${statusA}</text>

              <!-- Subagent B -->
              <rect x="210" y="96" width="214" height="50" rx="8" fill="#0f172a" stroke="${nodeBColor}" stroke-width="2" class="${ds === "failed" ? "lab-pulse" : ""}" />
              <text x="317" y="115" text-anchor="middle" fill="#f8fafc" font-size="10.5" font-weight="700">Subagente B · Web (web_search)</text>
              <text x="317" y="133" text-anchor="middle" fill="${nodeBColor}" font-size="9.5" font-weight="700">${statusB}</text>

              <!-- Subagent C -->
              <rect x="210" y="156" width="214" height="50" rx="8" fill="#0f172a" stroke="${nodeCColor}" stroke-width="2" />
              <text x="317" y="175" text-anchor="middle" fill="#f8fafc" font-size="10.5" font-weight="700">Subagente C · SQL (read_only)</text>
              <text x="317" y="193" text-anchor="middle" fill="${nodeCColor}" font-size="9.5" font-weight="700">${statusC}</text>

              <!-- Synthesizer -->
              <rect x="502" y="75" width="162" height="80" rx="10" fill="#1e293b" stroke="${synthColor}" stroke-width="2" />
              <text x="583" y="102" text-anchor="middle" fill="#f8fafc" font-size="11.5" font-weight="700">Sintetizador</text>
              <text x="583" y="120" text-anchor="middle" fill="#cbd5e1" font-size="9.5">Nodo secuencial (espera A+B+C)</text>
              <text x="583" y="137" text-anchor="middle" fill="${synthColor}" font-size="9.5" font-weight="700">${ds === "failed" ? "BLOQUEADO (falta B)" : "LISTO PARA REDACTAR ✓"}</text>

              <!-- Connectors -->
              <path d="M 152 100 L 208 61" stroke="${nodeAColor}" stroke-width="2" fill="none" class="${ds === "restart" ? "lab-flow-line" : ""}" />
              <path d="M 152 115 L 208 121" stroke="${nodeBColor}" stroke-width="2" fill="none" class="lab-flow-line" />
              <path d="M 152 130 L 208 181" stroke="${nodeCColor}" stroke-width="2" fill="none" class="${ds === "restart" ? "lab-flow-line" : ""}" />

              <path d="M 424 61 L 500 100" stroke="${nodeAColor}" stroke-width="2" fill="none" />
              <path d="M 424 121 L 500 115" stroke="${nodeBColor}" stroke-width="2" fill="none" stroke-dasharray="${ds === "failed" ? "4 4" : "none"}" />
              <path d="M 424 181 L 500 130" stroke="${nodeCColor}" stroke-width="2" fill="none" />
            </svg>
          </div>
          <div class="lab-verdict ${ds === "resume" || ds === "healthy" ? "ok" : ds === "failed" ? "warn" : "bad"}">
            ${
              ds === "healthy"
                ? "<strong>✅ Descomposición óptima por responsabilidad + DAG</strong>A, B y C corren en paralelo con scopes mínimos y contexto aislado. El Sintetizador recibe artefactos consolidados y es el único que redacta."
                : ds === "failed"
                ? "<strong>⚡ Interrupción en Subagente B (timeout de red)</strong>A y C ya persistieron sus artefactos en estado guardado. Elige abajo si reiniciar todo o reanudar desde checkpoint."
                : ds === "restart"
                ? "<strong>❌ Anti-Patrón: Reiniciar todo el pipeline</strong>Desperdicias los resultados válidos de A y C, triplicas coste de tokens/API y multiplicas la latencia total de recuperación."
                : "<strong>✅ Arquitectura Resiliente: Reanudación desde Checkpoint</strong>A y C se leen instantáneamente desde el estado persistido; solo se re-ejecuta Subagente B y el Sintetizador finaliza con mínimo coste y latencia."
            }
          </div>
        </div>
      `;
    }

    stage.innerHTML = `
      <div class="lab-shell" style="--lab-color: ${color};">
        <div class="lab-header">
          <div class="lab-title-group">
            <h3>Lab D1 · Orquestación Agéntica, Client vs Server Tools y DAG</h3>
            <p>Domina las mecánicas del 27% del examen: agrupación de <code>tool_result</code>, ramificación por <code>stop_reason</code>, recuperación ante <code>max_tokens</code> y pipelines multi-agente con checkpointing.</p>
          </div>
          <span class="lab-domain-chip">D1 · Peso 27% (El más alto)</span>
        </div>
        <div class="lab-subtabs" role="tablist">
          <button type="button" class="lab-subtab ${state.d1Tab === "parallel" ? "active" : ""}" data-d1-tab="parallel">A) Client Tool Paralelo</button>
          <button type="button" class="lab-subtab ${state.d1Tab === "pause" ? "active" : ""}" data-d1-tab="pause">B) Server Tool (pause_turn)</button>
          <button type="button" class="lab-subtab ${state.d1Tab === "maxtokens" ? "active" : ""}" data-d1-tab="maxtokens">C) max_tokens + Verificación</button>
          <button type="button" class="lab-subtab ${state.d1Tab === "dag" ? "active" : ""}" data-d1-tab="dag">D) DAG & Checkpointing</button>
          <button type="button" class="lab-subtab ${state.d1Tab === "contracts" ? "active" : ""}" data-d1-tab="contracts">Contratos tool_use / tool_result</button>
        </div>
        ${bodyHtml}
      </div>
    `;

    if (window.CCARFContractViewer) {
      window.CCARFContractViewer.bind(stage);
    }

    stage.querySelectorAll("[data-d1-tab]").forEach((b) =>
      b.addEventListener("click", () => {
        state.d1Tab = b.getAttribute("data-d1-tab");
        renderActiveLab();
      })
    );
    stage.querySelectorAll("[data-d1-parallel]").forEach((b) =>
      b.addEventListener("click", () => {
        state.d1ParallelMode = b.getAttribute("data-d1-parallel");
        renderActiveLab();
      })
    );
    stage.querySelectorAll("[data-d1-pause]").forEach((b) =>
      b.addEventListener("click", () => {
        state.d1PauseChoice = b.getAttribute("data-d1-pause");
        renderActiveLab();
      })
    );
    stage.querySelectorAll("[data-d1-maxtok]").forEach((b) =>
      b.addEventListener("click", () => {
        state.d1MaxTokChoice = b.getAttribute("data-d1-maxtok");
        renderActiveLab();
      })
    );
    const vToggle = stage.querySelector("#d1-verifier-toggle");
    if (vToggle) {
      vToggle.addEventListener("change", () => {
        state.d1VerifierOn = vToggle.checked;
        renderActiveLab();
      });
    }
    stage.querySelectorAll("[data-d1-dag]").forEach((b) =>
      b.addEventListener("click", () => {
        state.d1DagState = b.getAttribute("data-d1-dag");
        renderActiveLab();
      })
    );
  }

  /* ==========================================================================
   * 4. LAB D2 — DISEÑO DE TOOLS, ANOTACIONES MCP, RESOURCES vs TOOLS & SCOPES
   * ========================================================================== */
  function renderLabD2(stage) {
    const color = "var(--d2-color, #38bdf8)";
    const capMap = {
      read: {
        label: "Read / Grep / Glob",
        kind: "MCP Tool (Solo Lectura)",
        kindBadge: "ok",
        effect: "Observa (Sin mutación)",
        rule: "La regla «no toques ningún archivo» restringe mutaciones (Write/Edit), NO operaciones de lectura (Read/Grep/Glob). Juzga siempre por efectos secundarios.",
        json: {
          name: state.d2Namespace ? "repo__read_file" : "read_file",
          description: "Lee el contenido de un archivo sin modificar el sistema de archivos.",
          inputSchema: { type: "object", properties: { path: { type: "string" } }, required: ["path"] },
          annotations: {
            readOnlyHint: true,
            destructiveHint: false,
            idempotentHint: true,
            openWorldHint: false
          }
        }
      },
      write: {
        label: "Write / Edit",
        kind: "MCP Tool (Mutación Local)",
        kindBadge: "warn",
        effect: "Muta archivos del workspace",
        rule: "Write y Edit modifican estado local: readOnlyHint: false y destructiveHint: true (pueden sobrescribir código). Deben restringirse cuando un agente solo debe auditar.",
        json: {
          name: state.d2Namespace ? "repo__edit_file" : "edit_file",
          description: "Reemplaza un bloque exacto en un archivo existente del repositorio.",
          inputSchema: { type: "object", properties: { path: { type: "string" }, old: { type: "string" }, next: { type: "string" } }, required: ["path", "old", "next"] },
          annotations: {
            readOnlyHint: false,
            destructiveHint: true,
            idempotentHint: false,
            openWorldHint: false
          }
        }
      },
      refund: {
        label: "process_refund",
        kind: "MCP Tool (Acción Externa Sensible)",
        kindBadge: "bad",
        effect: "Muta dinero / sistema externo",
        rule: "Acción controlada por el modelo con efecto externo irreversible (openWorldHint: true, destructiveHint: true). Usa namespacing entre servidores (billing__process_refund vs crm__process_refund) y encapsúlala en un subagente con scope disjunto.",
        json: {
          name: state.d2Namespace ? "billing__process_refund" : "process_refund",
          description: "Ejecuta un reembolso monetario en la pasarela de pagos tras validar auditoría.",
          inputSchema: { type: "object", properties: { order_id: { type: "string" }, amount_cents: { type: "integer" } }, required: ["order_id", "amount_cents"] },
          annotations: {
            readOnlyHint: false,
            destructiveHint: true,
            idempotentHint: false,
            openWorldHint: true
          }
        }
      },
      handbook: {
        label: "company_handbook_docs",
        kind: "MCP Resource (resources/read)",
        kindBadge: "info",
        effect: "Contexto controlado por la app",
        rule: "Exponer documentación estática o políticas como MCP Resource permite que la aplicación cargue contexto directamente sin gastar llamadas exploratorias de Tools (y sin annotations de Tools).",
        json: {
          uri: "docs://company/handbook/refund-policy-v4",
          name: "company_handbook_docs",
          description: "Política oficial vigente de devoluciones y SLA (contexto de solo lectura controlado por la aplicación).",
          mimeType: "text/markdown"
        }
      }
    };

    const current = capMap[state.d2Cap];
    const bypass = state.d2BypassEnabled;

    stage.innerHTML = `
      <div class="lab-shell" style="--lab-color: ${color};">
        <div class="lab-header">
          <div class="lab-title-group">
            <h3>Lab D2 · Diseño de Tools, Anotaciones MCP, Resources vs Tools y Scopes Disjuntos</h3>
            <p>Inspecciona en vivo cuándo modelar una capacidad como <strong>MCP Resource</strong> frente a <strong>MCP Tool</strong>, dónde van las <code>annotations</code> y por qué los scopes solapados rompen la auditoría.</p>
          </div>
          <span class="lab-domain-chip">D2 · Peso 18%</span>
        </div>

        <div class="lab-grid-2">
          <!-- Panel 1: MCP Inspector -->
          <div class="lab-panel">
            <h4>1) Inspector Interactivo MCP (Resources vs Tools)</h4>
            <div class="lab-btn-row">
              ${Object.entries(capMap)
                .map(
                  ([k, v]) => `
                <button type="button" class="lab-btn ${state.d2Cap === k ? "active-accent" : ""}" data-d2-cap="${k}">${esc(v.label)}</button>
              `
                )
                .join("")}
            </div>
            <label class="lab-switch-row">
              <span><strong>Namespacing multi-servidor MCP</strong> (<code>billing__process_refund</code> vs <code>crm__process_refund</code>)</span>
              <input type="checkbox" id="d2-ns-toggle" ${state.d2Namespace ? "checked" : ""} />
            </label>
            <div class="lab-verdict ${state.d2Cap === "handbook" || state.d2Cap === "read" ? "ok" : "warn"}">
              <strong>${esc(current.kind)} · Efecto: ${esc(current.effect)}</strong>
              ${esc(current.rule)}
            </div>
            <div class="lab-code-label">
              <span>${state.d2Cap === "handbook" ? "Definición MCP Resource (resources/read)" : "Definición MCP Tool (annotations hermano de inputSchema)"}</span>
              <span class="lab-badge ${state.d2Namespace ? "ok" : "bad"}">${state.d2Namespace ? "SIN COLISIÓN" : "RIESGO COLISIÓN"}</span>
            </div>
            <pre class="lab-code">${esc(JSON.stringify(current.json, null, 2))}</pre>
          </div>

          <!-- Panel 2: Audit Bypass Simulator -->
          <div class="lab-panel">
            <h4>2) Simulador Visual de Bypass de Auditoría</h4>
            <p class="lab-muted">El <code>RefundSubagent</code> envuelve <code>billing__process_refund</code> con registro de auditoría y tope de $500. Activa o desactiva el acceso directo del Orquestador:</p>
            <label class="lab-switch-row">
              <span>¿Dar también <code>billing__process_refund</code> al <strong>Orchestrator</strong>?</span>
              <input type="checkbox" id="d2-bypass-toggle" ${bypass ? "checked" : ""} />
            </label>
            <div class="lab-svg-wrap">
              <svg class="lab-svg" viewBox="0 0 520 225" role="img" aria-label="Simulador de scopes disjuntos vs bypass de auditoría">
                <defs>
                  <marker id="arr-ok" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                    <path d="M 0 0 L 10 5 L 0 10 z" fill="#22c55e" />
                  </marker>
                  <marker id="arr-bad" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                    <path d="M 0 0 L 10 5 L 0 10 z" fill="#ef4444" />
                  </marker>
                </defs>

                <!-- Orchestrator -->
                <rect x="14" y="74" width="136" height="76" rx="10" fill="#1e293b" stroke="${bypass ? "#ef4444" : "#38bdf8"}" stroke-width="2" />
                <text x="82" y="102" text-anchor="middle" fill="#f8fafc" font-size="11.5" font-weight="700">Orchestrator</text>
                <text x="82" y="120" text-anchor="middle" fill="#94a3b8" font-size="9">Tools: delegate_refund</text>
                <text x="82" y="135" text-anchor="middle" fill="${bypass ? "#fca5a5" : "#4ade80"}" font-size="9" font-weight="700">${bypass ? "+ billing__process_refund ❌" : "Scope disjunto ✓"}</text>

                <!-- RefundSubagent -->
                <rect x="192" y="128" width="154" height="82" rx="10" fill="${bypass ? "#1e293b" : "#052e16"}" stroke="${bypass ? "#64748b" : "#22c55e"}" stroke-width="2" opacity="${bypass ? "0.55" : "1"}" />
                <text x="269" y="154" text-anchor="middle" fill="#f8fafc" font-size="11" font-weight="700">RefundSubagent</text>
                <text x="269" y="172" text-anchor="middle" fill="#86efac" font-size="9.5">🛡️ Auditoría + Límite $500</text>
                <text x="269" y="191" text-anchor="middle" fill="#cbd5e1" font-size="9">${bypass ? "(Evadido por bypass)" : "Único dueño de la tool ✓"}</text>

                <!-- MCP Server -->
                <rect x="382" y="74" width="126" height="76" rx="10" fill="#0f172a" stroke="${bypass ? "#ef4444" : "#22c55e"}" stroke-width="2" />
                <text x="445" y="100" text-anchor="middle" fill="#f8fafc" font-size="10.5" font-weight="700">MCP Billing</text>
                <text x="445" y="118" text-anchor="middle" fill="#7dd3fc" font-size="9">billing__process_refund</text>
                <text x="445" y="136" text-anchor="middle" fill="${bypass ? "#f87171" : "#4ade80"}" font-size="9" font-weight="700">${bypass ? "SIN AUDITORÍA ❌" : "AUDITADO ✓"}</text>

                <!-- Verified Path -->
                <path d="M 150 132 L 188 164" stroke="${bypass ? "#475569" : "#22c55e"}" stroke-width="2.2" fill="none" class="${bypass ? "" : "lab-flow-line"}" marker-end="url(#arr-ok)" />
                <path d="M 346 168 L 380 132" stroke="${bypass ? "#475569" : "#22c55e"}" stroke-width="2.2" fill="none" class="${bypass ? "" : "lab-flow-line"}" marker-end="url(#arr-ok)" />

                ${
                  bypass
                    ? `
                <!-- Red Bypass Arrow -->
                <path d="M 150 88 Q 266 10 380 88" stroke="#ef4444" stroke-width="3" fill="none" class="lab-flow-line" marker-end="url(#arr-bad)" />
                <rect x="190" y="18" width="154" height="28" rx="6" fill="#450a0a" stroke="#ef4444" stroke-width="1.5" class="lab-pulse" />
                <text x="267" y="36" text-anchor="middle" fill="#fecaca" font-size="10" font-weight="700">🚨 RUTA DE BYPASS DIRECTA</text>
                `
                    : `
                <rect x="192" y="24" width="154" height="28" rx="6" fill="#052e16" stroke="#22c55e" stroke-width="1.5" />
                <text x="269" y="42" text-anchor="middle" fill="#bbf7d0" font-size="10" font-weight="700">🔒 BYPASS IMPOSIBLE</text>
                `
                }
              </svg>
            </div>
            <div class="lab-verdict ${bypass ? "bad" : "ok"}">
              ${
                bypass
                  ? "<strong>❌ Vulnerabilidad: Scopes Solapados</strong>Al conceder <code>billing__process_refund</code> al Orquestador, este puede invocarla directamente saltándose la validación de tope y el registro de auditoría del <code>RefundSubagent</code>."
                  : "<strong>✅ Control Determinista: Scopes Disjuntos</strong>El Orquestador NO posee <code>billing__process_refund</code>. La única forma física de emitir un reembolso es delegando en <code>RefundSubagent</code>, garantizando auditoría en el 100% de los casos."
              }
            </div>
          </div>
        </div>
      </div>
    `;

    stage.querySelectorAll("[data-d2-cap]").forEach((b) =>
      b.addEventListener("click", () => {
        state.d2Cap = b.getAttribute("data-d2-cap");
        renderActiveLab();
      })
    );
    const nsToggle = stage.querySelector("#d2-ns-toggle");
    if (nsToggle) {
      nsToggle.addEventListener("change", () => {
        state.d2Namespace = nsToggle.checked;
        renderActiveLab();
      });
    }
    const bypassToggle = stage.querySelector("#d2-bypass-toggle");
    if (bypassToggle) {
      bypassToggle.addEventListener("change", () => {
        state.d2BypassEnabled = bypassToggle.checked;
        renderActiveLab();
      });
    }
  }

  /* ==========================================================================
   * 5. LAB D3 — CASCADA CLAUDE.md EN MONOREPO & SIMULADOR PreToolUse HOOKS
   * ========================================================================== */
  function renderLabD3(stage) {
    const color = "var(--d3-color, #a78bfa)";
    const cwd = state.d3Cwd;
    const touchedCheckout = state.d3TouchedCheckout;
    const inCheckout = cwd === "/repo/apps/checkout";

    const layers = [
      {
        id: "managed",
        path: "/etc/claude-code/CLAUDE.md (Managed Policy)",
        priority: 1,
        status: "CARGADO AL INICIO",
        badge: "info",
        rule: "Prohibido exponer secretos en logs; usar librería interna de telemetría."
      },
      {
        id: "user",
        path: "~/.claude/CLAUDE.md (Usuario)",
        priority: 2,
        status: "CARGADO AL INICIO",
        badge: "info",
        rule: "Estilo preferido: respuestas concisas y ejecutar lint tras editar."
      },
      {
        id: "project",
        path: "./CLAUDE.md (Raíz del monorepo)",
        priority: 3,
        status: "CARGADO AL INICIO",
        badge: "ok",
        rule: "Test runner por defecto del repo: `pnpm test`."
      },
      {
        id: "local",
        path: "./CLAUDE.local.md (Override local gitignored)",
        priority: 4,
        status: "CARGADO AL INICIO",
        badge: "ok",
        rule: "Usar base de datos local en puerto 5433 para pruebas."
      },
      {
        id: "rules",
        path: "./.claude/rules/security.md  [paths: apps/checkout/**]",
        priority: 5,
        status: inCheckout || touchedCheckout ? "ACTIVO (MATCH GLOB)" : "EN ESPERA (SIN MATCH)",
        badge: inCheckout || touchedCheckout ? "ok" : "warn",
        rule: "Cualquier cambio en checkout requiere validar firma webhook Stripe y tests de pagos."
      },
      {
        id: "nested",
        path: "./apps/checkout/CLAUDE.md (Subdirectorio)",
        priority: 6,
        status: inCheckout ? "CARGADO AL INICIO (cwd)" : touchedCheckout ? "LAZY-LOAD ACTIVO" : "NO CARGADO (lazy-load)",
        badge: inCheckout || touchedCheckout ? "ok" : "warn",
        rule: "Test runner en checkout: `pnpm --filter checkout test:e2e` (SOBRESCRIBE ./CLAUDE.md)."
      }
    ];

    const winnerForTests = inCheckout || touchedCheckout ? "./apps/checkout/CLAUDE.md (`pnpm --filter checkout test:e2e`)" : "./CLAUDE.md (`pnpm test`)";
    const selectedLayer = layers.find((l) => l.id === state.d3SelectedNode) || layers[2];

    // Hook simulator data
    const cmds = {
      rm_dist: { label: "rm -rf dist/", destructive: true, isSafeTmp: false, cmd: "rm -rf dist/" },
      npm_test: { label: "npm run test", destructive: false, isSafeTmp: false, cmd: "npm run test" },
      psql_drop: { label: 'psql -c "DROP TABLE orders;"', destructive: true, isSafeTmp: false, cmd: 'psql -c "DROP TABLE orders;"' },
      rm_tmp: { label: "rm -f ./tmp/cache.log", destructive: false, isSafeTmp: true, cmd: "rm -f ./tmp/cache.log" }
    };
    const activeCmd = cmds[state.d3HookCmd];
    const strat = state.d3HookStrategy;

    let hookOutcome = { cls: "ok", title: "", detail: "", exitCode: "exit 0", ran: false };
    if (strat === "pre_precise") {
      if (activeCmd.destructive) {
        hookOutcome = {
          cls: "ok",
          title: "✅ BLOQUEADO DETERMINISTAMENTE EN PreToolUse (exit 2)",
          detail: `El hook inspeccionó tool_input.command por stdin y devolvió exit 2 + stderr explicando por qué "${activeCmd.cmd}" está prohibido. El shell NUNCA lo ejecutó y Claude recibe el feedback para autocorregirse.`,
          exitCode: "exit 2 → stderr a Claude",
          ran: false
        };
      } else {
        hookOutcome = {
          cls: "ok",
          title: "✅ PERMITIDO SIN FALSOS POSITIVOS (exit 0)",
          detail: `El patrón preciso en PreToolUse distinguió "${activeCmd.cmd}" como seguro y devolvió exit 0. Cero fricción para el desarrollador.`,
          exitCode: "exit 0 → permitido",
          ran: true
        };
      }
    } else if (strat === "post") {
      hookOutcome = {
        cls: activeCmd.destructive ? "bad" : "warn",
        title: activeCmd.destructive ? "❌ DEMASIADO TARDE: El comando destructivo YA SE EJECUTÓ" : "⚠️ PostToolUse no protege ante comandos destructivos",
        detail: activeCmd.destructive
          ? `Mover la validación a PostToolUse dejó correr "${activeCmd.cmd}" antes de inspeccionarlo. La tabla o carpeta ya fue destruida.`
          : "Aunque este comando era seguro, mover un hook de seguridad a PostToolUse deja abierta la puerta a cualquier comando destructivo.",
        exitCode: "PostToolUse (tardío)",
        ran: true
      };
    } else if (strat === "allowlist") {
      const allowed = state.d3HookCmd === "npm_test";
      hookOutcome = {
        cls: allowed ? "warn" : activeCmd.destructive ? "warn" : "bad",
        title: allowed ? "⚠️ Permitido, pero la allowlist rígida rompe el flujo real" : activeCmd.destructive ? "⚠️ Bloqueado, pero a costa de una solución brusca" : "❌ FALSO POSITIVO: Allowlist rígida bloqueó trabajo legítimo",
        detail: `Una allowlist que solo permite 'npm run test' bloquea limpieza de temporales ("${activeCmd.cmd}"), git, linters y scripts legítimos. Regla CCAR-F: Lo preciso vence a lo brusco.`,
        exitCode: allowed ? "exit 0" : "exit 2 (brusco)",
        ran: allowed
      };
    } else {
      hookOutcome = {
        cls: activeCmd.destructive ? "bad" : "warn",
        title: activeCmd.destructive ? "❌ FALLO DE CUMPLIMIENTO: CLAUDE.md es guía, no guardrail" : "⚠️ Sin enforcement determinista",
        detail:
          "CLAUDE.md ofrece orientación probabilística; bajo contexto largo o presión de tareas puede ignorarse. Regla D3 (Code over Prompts): si una regla crítica debe cumplirse siempre, muévela a PreToolUse.",
        exitCode: "Sin hook",
        ran: true
      };
    }

    const settingsSnippet =
      strat === "pre_precise"
        ? JSON.stringify(
            {
              hooks: {
                PreToolUse: [
                  {
                    matcher: "Bash",
                    if: "Bash(rm -rf *)",
                    hooks: [{ type: "command", command: "node ./scripts/guard-bash.js" }]
                  }
                ]
              }
            },
            null,
            2
          )
        : strat === "post"
        ? JSON.stringify(
            {
              hooks: {
                PostToolUse: [
                  { matcher: "Bash", hooks: [{ type: "command", command: "node ./scripts/guard-bash.js" }] }
                ]
              }
            },
            null,
            2
          )
        : strat === "allowlist"
        ? JSON.stringify(
            {
              permissions: {
                allow: ["Bash(npm run test)"],
                deny: ["Bash(*)"]
              }
            },
            null,
            2
          )
        : "// ./CLAUDE.md (solo texto en lenguaje natural)\n- Por favor nunca ejecutes rm -rf ni DROP TABLE.\n// ❌ Sin hook PreToolUse determinista.";

    stage.innerHTML = `
      <div class="lab-shell" style="--lab-color: ${color};">
        <div class="lab-header">
          <div class="lab-title-group">
            <h3>Lab D3 · Cascada <code>CLAUDE.md</code> en Monorepo y Simulador <code>PreToolUse</code></h3>
            <p>Explora cómo se apilan los archivos <code>CLAUDE.md</code> estilo CSS según tu <code>cwd</code> y comprueba por qué la seguridad determinista vive en <code>PreToolUse</code> (<em>Code over Prompts</em>).</p>
          </div>
          <span class="lab-domain-chip">D3 · Peso 20%</span>
        </div>

        <div class="lab-grid-2">
          <!-- Panel 1: CLAUDE.md Cascade -->
          <div class="lab-panel">
            <h4>1) Cascada <code>CLAUDE.md</code> (Estilo CSS)</h4>
            <p class="lab-muted">Selecciona el <strong>directorio de trabajo (<code>cwd</code>)</strong> desde el que lanzas <code>claude -p</code>:</p>
            <div class="lab-btn-row">
              <button type="button" class="lab-btn ${cwd === "/repo" ? "active-accent" : ""}" data-d3-cwd="/repo"><code>cwd: /repo</code></button>
              <button type="button" class="lab-btn ${cwd === "/repo/apps/checkout" ? "active-accent" : ""}" data-d3-cwd="/repo/apps/checkout"><code>cwd: /repo/apps/checkout</code></button>
              <button type="button" class="lab-btn ${cwd === "/repo/apps/analytics" ? "active-accent" : ""}" data-d3-cwd="/repo/apps/analytics"><code>cwd: /repo/apps/analytics</code></button>
            </div>
            <label class="lab-switch-row">
              <span>Simular que Claude edita <code>apps/checkout/src/stripe.ts</code> (dispara lazy-load + glob)</span>
              <input type="checkbox" id="d3-touch-toggle" ${touchedCheckout ? "checked" : ""} />
            </label>

            <div class="lab-tree">
              ${layers
                .map(
                  (l) => `
                <button type="button" class="lab-tree-node ${state.d3SelectedNode === l.id ? "selected" : ""}" data-d3-node="${l.id}">
                  <span class="lab-tree-path">${l.priority}. ${esc(l.path)}</span>
                  <span class="lab-badge ${l.badge}">${esc(l.status)}</span>
                </button>
              `
                )
                .join("")}
            </div>

            <div class="lab-verdict ok">
              <strong>Regla seleccionada (${esc(selectedLayer.path)})</strong>
              ${esc(selectedLayer.rule)}
              <br /><strong>Resolución de conflicto (test runner ganador):</strong> ${esc(winnerForTests)}
            </div>
            <div class="lab-verdict warn">
              <strong>⚠️ Trampa clásica de examen (<code>claude -p</code> en CI/CD)</strong>
              El descubrimiento de <code>CLAUDE.md</code> sigue SIEMPRE el <code>cwd</code>. <strong>NO existe ningún flag CLI</strong> (como <code>--claude-md</code>) para apuntar a un archivo arbitrario: haz <code>cd apps/checkout &amp;&amp; claude -p ...</code>.
            </div>
          </div>

          <!-- Panel 2: PreToolUse Hook Tester -->
          <div class="lab-panel">
            <h4>2) Probador en Vivo de <code>PreToolUse</code> Hooks</h4>
            <p class="lab-muted">Elige un comando que Claude intenta ejecutar con <code>Bash</code>:</p>
            <div class="lab-btn-row">
              ${Object.entries(cmds)
                .map(
                  ([k, c]) => `
                <button type="button" class="lab-btn ${state.d3HookCmd === k ? "active-accent" : ""}" data-d3-cmd="${k}"><code>${esc(c.label)}</code></button>
              `
                )
                .join("")}
            </div>
            <p class="lab-muted">Compara 4 estrategias de control:</p>
            <div class="lab-btn-row">
              <button type="button" class="lab-btn ${strat === "pre_precise" ? "active-ok" : ""}" data-d3-strat="pre_precise">✅ PreToolUse preciso (<code>matcher:"Bash"</code> + <code>if</code>/<code>stdin</code> → <code>exit 2</code>)</button>
              <button type="button" class="lab-btn ${strat === "post" ? "active-bad" : ""}" data-d3-strat="post">❌ PostToolUse</button>
              <button type="button" class="lab-btn ${strat === "allowlist" ? "active-bad" : ""}" data-d3-strat="allowlist">❌ Allowlist rígida</button>
              <button type="button" class="lab-btn ${strat === "claudemd" ? "active-bad" : ""}" data-d3-strat="claudemd">❌ Solo en CLAUDE.md</button>
            </div>

            <div class="lab-verdict ${hookOutcome.cls}">
              <strong>${esc(hookOutcome.title)}</strong>
              ${esc(hookOutcome.detail)}
            </div>

            <div class="lab-code-label">
              <span>Configuración <code>.claude/settings.json</code> (matcher = nombre de tool, NUNCA ruta)</span>
              <span class="lab-badge ${hookOutcome.cls === "ok" ? "ok" : "bad"}">${esc(hookOutcome.exitCode)}</span>
            </div>
            <pre class="lab-code">${esc(settingsSnippet)}</pre>
          </div>
        </div>
      </div>
    `;

    stage.querySelectorAll("[data-d3-cwd]").forEach((b) =>
      b.addEventListener("click", () => {
        state.d3Cwd = b.getAttribute("data-d3-cwd");
        renderActiveLab();
      })
    );
    const touchToggle = stage.querySelector("#d3-touch-toggle");
    if (touchToggle) {
      touchToggle.addEventListener("change", () => {
        state.d3TouchedCheckout = touchToggle.checked;
        renderActiveLab();
      });
    }
    stage.querySelectorAll("[data-d3-node]").forEach((b) =>
      b.addEventListener("click", () => {
        state.d3SelectedNode = b.getAttribute("data-d3-node");
        renderActiveLab();
      })
    );
    stage.querySelectorAll("[data-d3-cmd]").forEach((b) =>
      b.addEventListener("click", () => {
        state.d3HookCmd = b.getAttribute("data-d3-cmd");
        renderActiveLab();
      })
    );
    stage.querySelectorAll("[data-d3-strat]").forEach((b) =>
      b.addEventListener("click", () => {
        state.d3HookStrategy = b.getAttribute("data-d3-strat");
        renderActiveLab();
      })
    );
  }

  /* ==========================================================================
   * 6. LAB D4 — DECISOR DE PROMPTS, STRUCTURED OUTPUTS & MESSAGE BATCHES API
   * ========================================================================== */
  function renderLabD4(stage) {
    const color = "var(--d4-color, #34d399)";
    const isJudgment = state.d4TaskType === "judgment";
    const isBatch = state.d4Latency === "batch";
    const isMerged = state.d4PromptArch === "merged_flag";
    const vol = state.d4BatchVolume;

    // Illustrative unit cost: $0.008 per doc sync -> $0.004 per doc batch (50% savings)
    const syncCost = (vol * 0.008).toFixed(0);
    const batchCost = (vol * 0.004).toFixed(0);
    const saved = (vol * 0.004).toFixed(0);

    const schemaBlock = {
      type: "object",
      properties: {
        invoice_id: { type: "string" },
        tags: { type: "array", items: { type: "string" } },
        total_amount: { type: "number" }
      },
      required: ["invoice_id", "tags", "total_amount"],
      additionalProperties: false
    };

    const apiBody = {
      model: "claude-sonnet-4-20250514",
      max_tokens: 1024,
      system: isMerged
        ? "Modo={{MODE_FLAG}}: Si MODE=EXTRACT extrae facturas; si MODE=REVIEW revisa contratos... (❌ interferencia entre tareas)"
        : "Eres un extractor especializado de facturas B2B. (✅ system prompt dedicado y aislado)"
    };

    if (state.d4Guarantee === "structured") {
      apiBody.output_config = {
        format: {
          type: "json_schema",
          schema: schemaBlock
        }
      };
    } else if (state.d4Guarantee === "tool_any") {
      apiBody.tool_choice = { type: "any" };
      apiBody.tools = [
        { name: "extract_invoice", strict: true, input_schema: schemaBlock },
        { name: "flag_unreadable", strict: true, input_schema: { type: "object", properties: { reason: { type: "string" } }, required: ["reason"], additionalProperties: false } }
      ];
    } else {
      apiBody.tool_choice = { type: "tool", name: "extract_invoice" };
      apiBody.tools = [{ name: "extract_invoice", strict: true, input_schema: schemaBlock }];
    }

    const finalPayload = isBatch
      ? {
          endpoint: "POST /v1/messages/batches",
          requests: [
            { custom_id: "doc-00001", params: apiBody },
            { custom_id: `doc-${String(vol).padStart(5, "0")}`, params: "...hasta 100.000 requests por batch..." }
          ]
        }
      : { endpoint: "POST /v1/messages", ...apiBody };

    stage.innerHTML = `
      <div class="lab-shell" style="--lab-color: ${color};">
        <div class="lab-header">
          <div class="lab-title-group">
            <h3>Lab D4 · Decisor Interactivo de Prompts, <code>Structured Outputs</code> y <code>Message Batches API</code></h3>
            <p>Configura las condiciones reales de tu pipeline y observa la arquitectura óptima, el payload JSON exacto y el ahorro del 50% con Batches API.</p>
          </div>
          <span class="lab-domain-chip">D4 · Peso 20%</span>
        </div>

        <div class="lab-grid-2">
          <!-- Controls -->
          <div class="lab-panel">
            <h4>1) Condiciones del Escenario</h4>
            <div class="lab-btn-row">
              <button type="button" class="lab-btn ${!isJudgment ? "active-accent" : ""}" data-d4-task="standard">Formato estándar bien definido</button>
              <button type="button" class="lab-btn ${isJudgment ? "active-accent" : ""}" data-d4-task="judgment">Juicio ambiguo / taxonomía compleja</button>
            </div>
            <label class="lab-switch-row">
              <span>¿Puede haber <strong>múltiples etiquetas o listas vacías</strong> en la salida?</span>
              <input type="checkbox" id="d4-multilabel" ${state.d4MultiLabel ? "checked" : ""} />
            </label>
            <p class="lab-muted">Garantía técnica requerida:</p>
            <div class="lab-btn-row">
              <button type="button" class="lab-btn ${state.d4Guarantee === "structured" ? "active-ok" : ""}" data-d4-guar="structured">Schema JSON (<code>output_config.format</code>)</button>
              <button type="button" class="lab-btn ${state.d4Guarantee === "tool_any" ? "active-ok" : ""}" data-d4-guar="tool_any">Obligar alguna tool (<code>tool_choice: any</code>)</button>
              <button type="button" class="lab-btn ${state.d4Guarantee === "tool_named" ? "active-ok" : ""}" data-d4-guar="tool_named">Tool específica (<code>tool_choice: tool</code>)</button>
            </div>
            <p class="lab-muted">Perfil de latencia y arquitectura de system prompts:</p>
            <div class="lab-btn-row">
              <button type="button" class="lab-btn ${!isBatch ? "active-accent" : ""}" data-d4-lat="sync">⚡ Interactivo síncrono</button>
              <button type="button" class="lab-btn ${isBatch ? "active-ok" : ""}" data-d4-lat="batch">🌙 Lote nocturno (no bloqueante)</button>
            </div>
            <div class="lab-btn-row">
              <button type="button" class="lab-btn ${!isMerged ? "active-ok" : ""}" data-d4-arch="separate">✅ System prompts separados por tarea</button>
              <button type="button" class="lab-btn ${isMerged ? "active-bad" : ""}" data-d4-arch="merged_flag">❌ Unificar 1 prompt con flag runtime</button>
            </div>

            <div class="lab-verdict ${isMerged ? "bad" : "ok"}">
              <strong>Arquitectura Recomendada</strong>
              • <strong>Prompting:</strong> ${
                isJudgment
                  ? `Usa <strong>Few-Shot</strong> porque el criterio de juicio no cabe en reglas simples.${state.d4MultiLabel ? " Incluye ejemplos con 0, 1 y varias etiquetas para cubrir todo el espacio de salida." : ""}`
                  : "Usa <strong>Zero-Shot preciso</strong>: iguala a few-shot en formatos estándar sin pagar tokens de ejemplos en cada llamada."
              }<br />
              • <strong>System Prompts:</strong> ${
                isMerged
                  ? "❌ ALERTA: Mezclar tareas detrás de un flag añade ramificación e interferencia cruzada; los mensajes user NO aíslan un system prompt compartido."
                  : "✅ Mantener system prompts especializados separados evita interferencia cruzada entre tareas."
              }<br />
              • <strong>Nota anti-trampa:</strong> Nunca uses <code>temperature: 0</code> para intentar garantizar JSON válido.
            </div>
          </div>

          <!-- Live JSON & Batch Calculator -->
          <div class="lab-panel">
            <div class="lab-code-label">
              <span>JSON exacto de la API de Anthropic</span>
              <span class="lab-badge ${isBatch ? "ok" : "info"}">${isBatch ? "BATCHES -50%" : "SÍNCRONO"}</span>
            </div>
            <pre class="lab-code">${esc(JSON.stringify(finalPayload, null, 2))}</pre>

            <h4>2) Calculadora Visual · Message Batches API</h4>
            <label class="lab-muted" for="d4-vol-slider">
              Volumen del lote: <strong>${vol.toLocaleString("es-ES")} documentos</strong> (límite: 100.000 reqs/lote · ventana hasta 24h)
            </label>
            <input type="range" id="d4-vol-slider" min="2000" max="100000" step="2000" value="${vol}" style="width:100%; accent-color: var(--d4-color, #34d399);" />
            <div class="batch-metrics">
              <div class="batch-kpi">
                <span class="batch-kpi-label">API Síncrona (100%)</span>
                <span class="batch-kpi-val">$${Number(syncCost).toLocaleString("es-ES")}</span>
              </div>
              <div class="batch-kpi">
                <span class="batch-kpi-label">Batches API (-50%)</span>
                <span class="batch-kpi-val" style="color: var(--l-success);">$${Number(batchCost).toLocaleString("es-ES")}</span>
              </div>
              <div class="batch-kpi">
                <span class="batch-kpi-label">Ahorro Neto</span>
                <span class="batch-kpi-val" style="color: var(--d4-color, #34d399);">-$${Number(saved).toLocaleString("es-ES")}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    stage.querySelectorAll("[data-d4-task]").forEach((b) =>
      b.addEventListener("click", () => {
        state.d4TaskType = b.getAttribute("data-d4-task");
        renderActiveLab();
      })
    );
    const ml = stage.querySelector("#d4-multilabel");
    if (ml) {
      ml.addEventListener("change", () => {
        state.d4MultiLabel = ml.checked;
        renderActiveLab();
      });
    }
    stage.querySelectorAll("[data-d4-guar]").forEach((b) =>
      b.addEventListener("click", () => {
        state.d4Guarantee = b.getAttribute("data-d4-guar");
        renderActiveLab();
      })
    );
    stage.querySelectorAll("[data-d4-lat]").forEach((b) =>
      b.addEventListener("click", () => {
        state.d4Latency = b.getAttribute("data-d4-lat");
        renderActiveLab();
      })
    );
    stage.querySelectorAll("[data-d4-arch]").forEach((b) =>
      b.addEventListener("click", () => {
        state.d4PromptArch = b.getAttribute("data-d4-arch");
        renderActiveLab();
      })
    );
    const slider = stage.querySelector("#d4-vol-slider");
    if (slider) {
      slider.addEventListener("input", () => {
        state.d4BatchVolume = Number(slider.value);
        renderActiveLab();
      });
    }
  }

  /* ==========================================================================
   * 7. LAB D5 — VENTANA DE CONTEXTO, /compact, LOST-IN-THE-MIDDLE & FIABILIDAD
   * ========================================================================== */
  function renderLabD5(stage) {
    const color = "var(--d5-color, #fbbf24)";
    let bodyHtml = "";

    if (state.d5Tab === "context") {
      const m = state.d5ContextMode;
      const pct = m === "full" ? 92 : m === "append" ? 99 : 18;
      const usedK = m === "full" ? 184 : m === "append" ? 198 : 36;
      const histPct = m === "full" ? 84 : m === "append" ? 84 : 0;
      const sumPct = m === "full" ? 0 : m === "append" ? 7 : 10;

      bodyHtml = `
        <div class="lab-panel">
          <h4>A) Simulador Visual de Ventana de Contexto (200.000 tokens)</h4>
          <p class="lab-muted">Tu sesión de refactorización en Claude Code llegó al <strong>92% de capacidad</strong> tras 45 turnos de logs y diffs. Prueba las dos estrategias:</p>
          <div class="lab-btn-row">
            <button type="button" class="lab-btn ${m === "append" ? "active-bad" : ""}" data-d5-ctx="append">❌ Anexar resumen al historial actual</button>
            <button type="button" class="lab-btn ${m === "compact" ? "active-ok" : ""}" data-d5-ctx="compact">✅ Reemplazar historial con resumen + hechos fijados (<code>/compact</code>)</button>
            <button type="button" class="lab-btn ${m === "full" ? "active-accent" : ""}" data-d5-ctx="full">↺ Reiniciar al 92%</button>
          </div>

          <div style="display:flex; justify-content:space-between; font-size:0.85rem; font-weight:700;">
            <span>Uso de ventana: ${usedK}k / 200k tokens</span>
            <span class="lab-badge ${pct >= 90 ? "bad" : "ok"}">${pct}% ocupado</span>
          </div>
          <div class="ctx-meter-track" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
            <div class="ctx-seg" style="width:8%; background:#38bdf8;">Sys+Tools</div>
            ${histPct > 0 ? `<div class="ctx-seg ${m === "append" ? "lab-pulse" : ""}" style="width:${histPct}%; background:${m === "append" ? "#ef4444" : "#f59e0b"};">Historial antiguo (168k)</div>` : ""}
            ${sumPct > 0 ? `<div class="ctx-seg" style="width:${sumPct}%; background:#22c55e;">Resumen</div>` : ""}
          </div>
          <div class="ctx-legend">
            <span><i class="ctx-swatch" style="background:#38bdf8;"></i> System + Schemas (16k)</span>
            <span><i class="ctx-swatch" style="background:#f59e0b;"></i> Historial acumulado sin purgar</span>
            <span><i class="ctx-swatch" style="background:#22c55e;"></i> Resumen estructurado + hechos fijados</span>
          </div>

          <div class="lab-verdict ${m === "compact" ? "ok" : m === "append" ? "bad" : "warn"}">
            ${
              m === "compact"
                ? "<strong>✅ Contexto liberado (bajó del 92% al 18%)</strong>Resumir SOLO libera ventana si el resumen <strong>reemplaza</strong> el historial previo (con <code>/compact</code> o abriendo una sesión fresca con el estado fijado). Se recuperaron 148k tokens de margen limpio."
                : m === "append"
                ? "<strong>❌ Saturación Crítica (99%): Anexar empeora el problema</strong>Agregar un resumen al final sin eliminar los turnos viejos consume aún más tokens, empuja instrucciones críticas fuera de la ventana y acelera la degradación de atención."
                : "<strong>⚠️ Ventana al 92% (184k / 200k tokens)</strong>El historial contiene 168k tokens de outputs antiguos. Ejecuta una acción arriba para observar el impacto real en la barra."
            }
          </div>
        </div>
      `;
    } else if (state.d5Tab === "middle") {
      const isHier = state.d5MiddleMode === "hierarchical";
      const longPromptExample = `<documents>
  <document index="1">
    <source>contrato_2026_acme.pdf</source>
    <document_content>...cláusula de penalización del 15%...</document_content>
  </document>
  <!-- Documentos SIEMPRE al principio con metadatos de fuente -->
</documents>

Paso 1: Extrae citas literales exactas (<quote source="...">) relevantes.
Paso 2: Responde la pregunta usando solo citas verificables.
Pregunta final: ¿Qué contratos imponen penalización > 10%?`;

      bodyHtml = `
        <div class="lab-grid-2">
          <div class="lab-panel">
            <h4>B) Contra <code>Lost-in-the-Middle</code> (120 documentos)</h4>
            <div class="lab-btn-row">
              <button type="button" class="lab-btn ${!isHier ? "active-bad" : ""}" data-d5-mid="flat">❌ Volcado plano de 120 docs (+ índice)</button>
              <button type="button" class="lab-btn ${isHier ? "active-ok" : ""}" data-d5-mid="hierarchical">✅ Agregación Jerárquica (grupos → síntesis)</button>
            </div>
            <div class="lab-svg-wrap">
              ${
                isHier
                  ? `
              <svg class="lab-svg" viewBox="0 0 520 190" role="img" aria-label="Agregación jerárquica">
                <rect x="14" y="14" width="110" height="36" rx="7" fill="#052e16" stroke="#22c55e" />
                <text x="69" y="36" text-anchor="middle" fill="#bbf7d0" font-size="10" font-weight="700">Lote 1 (10 docs)</text>
                <rect x="14" y="60" width="110" height="36" rx="7" fill="#052e16" stroke="#22c55e" />
                <text x="69" y="82" text-anchor="middle" fill="#bbf7d0" font-size="10" font-weight="700">Lote 2 (10 docs)</text>
                <rect x="14" y="106" width="110" height="36" rx="7" fill="#052e16" stroke="#22c55e" />
                <text x="69" y="128" text-anchor="middle" fill="#bbf7d0" font-size="10" font-weight="700">... Lotes 3–12</text>

                <rect x="184" y="34" width="136" height="44" rx="8" fill="#1e293b" stroke="#34d399" stroke-width="1.8" />
                <text x="252" y="53" text-anchor="middle" fill="#f8fafc" font-size="10" font-weight="700">Síntesis Parcial A</text>
                <text x="252" y="68" text-anchor="middle" fill="#86efac" font-size="8.5">+ citas verificadas</text>

                <rect x="184" y="96" width="136" height="44" rx="8" fill="#1e293b" stroke="#34d399" stroke-width="1.8" />
                <text x="252" y="115" text-anchor="middle" fill="#f8fafc" font-size="10" font-weight="700">Síntesis Parcial B</text>
                <text x="252" y="130" text-anchor="middle" fill="#86efac" font-size="8.5">+ citas verificadas</text>

                <rect x="372" y="60" width="136" height="58" rx="10" fill="#052e16" stroke="#22c55e" stroke-width="2" />
                <text x="440" y="85" text-anchor="middle" fill="#bbf7d0" font-size="10.5" font-weight="700">Síntesis Final</text>
                <text x="440" y="103" text-anchor="middle" fill="#4ade80" font-size="9">100% atención alta ✓</text>

                <path d="M 124 32 L 182 52" stroke="#22c55e" stroke-width="2" fill="none" class="lab-flow-line" />
                <path d="M 124 78 L 182 62" stroke="#22c55e" stroke-width="2" fill="none" class="lab-flow-line" />
                <path d="M 124 124 L 182 118" stroke="#22c55e" stroke-width="2" fill="none" class="lab-flow-line" />
                <path d="M 320 56 L 370 82" stroke="#22c55e" stroke-width="2" fill="none" class="lab-flow-line" />
                <path d="M 320 118 L 370 96" stroke="#22c55e" stroke-width="2" fill="none" class="lab-flow-line" />
                <text x="260" y="175" text-anchor="middle" fill="#86efac" font-size="10" font-weight="700">Cada llamada procesa pocos documentos → elimina la zona muerta central</text>
              </svg>
              `
                  : `
              <svg class="lab-svg" viewBox="0 0 520 190" role="img" aria-label="Curva U lost in the middle">
                <text x="260" y="22" text-anchor="middle" fill="#fca5a5" font-size="10.5" font-weight="700">Curva de Atención en Volcado Plano (120 documentos)</text>
                <rect x="30" y="42" width="460" height="96" rx="8" fill="#0f172a" stroke="#334155" />
                <!-- Danger middle zone -->
                <rect x="155" y="42" width="210" height="96" fill="#7f1d1d" opacity="0.45" />
                <text x="260" y="88" text-anchor="middle" fill="#fecaca" font-size="11" font-weight="700">ZONA MUERTA (Docs 35–85)</text>
                <text x="260" y="106" text-anchor="middle" fill="#fca5a5" font-size="9.5">Cláusulas omitidas silenciosamente</text>
                <!-- U curve -->
                <path d="M 40 56 Q 260 175 480 56" stroke="#ef4444" stroke-width="3.2" fill="none" />
                <text x="68" y="156" text-anchor="middle" fill="#86efac" font-size="9.5">Inicio (Alta)</text>
                <text x="260" y="156" text-anchor="middle" fill="#f87171" font-size="9.5">Centro (Baja ❌)</text>
                <text x="452" y="156" text-anchor="middle" fill="#86efac" font-size="9.5">Final (Alta)</text>
              </svg>
              `
              }
            </div>
            <div class="lab-verdict ${isHier ? "ok" : "bad"}">
              ${
                isHier
                  ? "<strong>✅ Agregación Jerárquica + Validación Automática de Citas</strong>Reduce la longitud efectiva por llamada y valida programáticamente cada cita contra su documento origen antes de la revisión humana."
                  : "<strong>❌ Parche Insuficiente</strong>Ni añadir un índice ni reordenar los 120 documentos elimina el efecto <em>lost-in-the-middle</em>."
              }
            </div>
          </div>

          <div class="lab-panel">
            <h4>Anatomía Óptima de Prompt de Contexto Largo</h4>
            <p class="lab-muted">Orden verificado por Anthropic: <strong>1)</strong> Documentos en etiquetas XML con metadatos al principio, <strong>2)</strong> Extracción literal de citas antes de responder, <strong>3)</strong> Pregunta al final.</p>
            <pre class="lab-code">${esc(longPromptExample)}</pre>
          </div>
        </div>
      `;
    } else {
      // Reliability: HTTP 200 [] vs 503/403 + Stratified Sampling
      const st = state.d5HttpStatus;
      const isStrat = state.d5SampleMode === "stratified";

      bodyHtml = `
        <div class="lab-grid-2">
          <div class="lab-panel">
            <h4>C1) Semántica HTTP: <code>200 []</code> vs Fallos de Acceso</h4>
            <p class="lab-muted">El agente consulta el historial de incidentes de un cliente. Selecciona la respuesta recibida de la API:</p>
            <div class="lab-btn-row">
              <button type="button" class="lab-btn ${st === "200_empty" ? "active-ok" : ""}" data-d5-http="200_empty"><code>HTTP 200 OK · []</code></button>
              <button type="button" class="lab-btn ${st === "503" ? "active-bad" : ""}" data-d5-http="503"><code>HTTP 503 Service Unavailable</code></button>
              <button type="button" class="lab-btn ${st === "403" ? "active-bad" : ""}" data-d5-http="403"><code>HTTP 403 Forbidden</code></button>
            </div>
            <div class="lab-verdict ${st === "200_empty" ? "ok" : "bad"}">
              ${
                st === "200_empty"
                  ? "<strong>✅ Consulta exitosa SIN coincidencias (NO es un fallo de acceso)</strong>El servicio respondió correctamente que no existen registros. No reintentes ni trates <code>[]</code> como caída: aplica la política de negocio normal (y escala solo si la política lo exige)."
                  : st === "503"
                  ? "<strong>🚨 Fallo Transitorio de Infraestructura (503)</strong>Aquí SÍ existe un problema de disponibilidad. Aplica backoff exponencial / circuit breaker y notifica degradación si persiste."
                  : "<strong>🚨 Fallo Real de Permisos / Acceso (403)</strong>El agente carece de autorización para leer el recurso. Escala como error de acceso/credenciales; jamás lo confundas con un <code>200 []</code>."
              }
            </div>
          </div>

          <div class="lab-panel">
            <h4>C2) Revisión Humana (HITL): Muestreo Estratificado</h4>
            <div class="lab-btn-row">
              <button type="button" class="lab-btn ${!isStrat ? "active-bad" : ""}" data-d5-sample="random">❌ Duplicar muestra aleatoria (500 → 1000)</button>
              <button type="button" class="lab-btn ${isStrat ? "active-ok" : ""}" data-d5-sample="stratified">✅ Muestreo estratificado por confianza y segmento</button>
            </div>
            <div class="lab-panel" style="background: var(--l-surface); gap: 8px;">
              ${
                isStrat
                  ? `
                <div style="font-size:0.81rem;"><strong>Confianza Baja (&lt;0.65) · Riesgo Alto:</strong> <span class="lab-badge ok">60% revisado</span></div>
                <div class="ctx-meter-track" style="height:14px;"><div class="ctx-seg" style="width:60%; background:#ef4444;"></div></div>
                <div style="font-size:0.81rem;"><strong>Confianza Media (0.65–0.85) · Segmentos clave:</strong> <span class="lab-badge warn">25% revisado</span></div>
                <div class="ctx-meter-track" style="height:14px;"><div class="ctx-seg" style="width:25%; background:#f59e0b;"></div></div>
                <div style="font-size:0.81rem;"><strong>Confianza Alta (&gt;0.85) · Control de deriva:</strong> <span class="lab-badge info">5% revisado</span></div>
                <div class="ctx-meter-track" style="height:14px;"><div class="ctx-seg" style="width:5%; background:#22c55e;"></div></div>
              `
                  : `
                <div style="font-size:0.81rem;"><strong>Casos fáciles de alta confianza revisados (desperdicio):</strong> <span class="lab-badge bad">94% del esfuerzo</span></div>
                <div class="ctx-meter-track" style="height:14px;"><div class="ctx-seg" style="width:94%; background:#64748b;"></div></div>
                <div style="font-size:0.81rem;"><strong>Casos complejos de baja confianza detectados:</strong> <span class="lab-badge bad">Solo 6%</span></div>
                <div class="ctx-meter-track" style="height:14px;"><div class="ctx-seg" style="width:6%; background:#ef4444;"></div></div>
              `
              }
            </div>
            <div class="lab-verdict ${isStrat ? "ok" : "bad"}">
              ${
                isStrat
                  ? "<strong>✅ Cobertura inteligente donde viven los fallos</strong>Estratificar por bucket de confianza y segmento maximiza detección de errores reales sin disparar costes humanos."
                  : "<strong>❌ Trampa Brusca: Agrandar la muestra aleatoria</strong>Duplicar una muestra aleatoria simple revisa el doble de casos triviales mientras las colas raras siguen escapando."
              }
            </div>
          </div>
        </div>
      `;
    }

    stage.innerHTML = `
      <div class="lab-shell" style="--lab-color: ${color};">
        <div class="lab-header">
          <div class="lab-title-group">
            <h3>Lab D5 · Ventana de Contexto, <code>/compact</code>, <code>Lost-in-the-Middle</code> y Fiabilidad</h3>
            <p>Visualiza por qué compactar requiere <strong>reemplazar</strong> historial, cómo eliminar zonas muertas con agregación jerárquica y cómo distinguir <code>HTTP 200 []</code> de errores de acceso.</p>
          </div>
          <span class="lab-domain-chip">D5 · Peso 15%</span>
        </div>
        <div class="lab-subtabs" role="tablist">
          <button type="button" class="lab-subtab ${state.d5Tab === "context" ? "active" : ""}" data-d5-tab="context">A) Ventana 200k & /compact</button>
          <button type="button" class="lab-subtab ${state.d5Tab === "middle" ? "active" : ""}" data-d5-tab="middle">B) Lost-in-the-Middle & Citas</button>
          <button type="button" class="lab-subtab ${state.d5Tab === "reliability" ? "active" : ""}" data-d5-tab="reliability">C) HTTP 200 [] & Muestreo</button>
        </div>
        ${bodyHtml}
      </div>
    `;

    stage.querySelectorAll("[data-d5-tab]").forEach((b) =>
      b.addEventListener("click", () => {
        state.d5Tab = b.getAttribute("data-d5-tab");
        renderActiveLab();
      })
    );
    stage.querySelectorAll("[data-d5-ctx]").forEach((b) =>
      b.addEventListener("click", () => {
        state.d5ContextMode = b.getAttribute("data-d5-ctx");
        renderActiveLab();
      })
    );
    stage.querySelectorAll("[data-d5-mid]").forEach((b) =>
      b.addEventListener("click", () => {
        state.d5MiddleMode = b.getAttribute("data-d5-mid");
        renderActiveLab();
      })
    );
    stage.querySelectorAll("[data-d5-http]").forEach((b) =>
      b.addEventListener("click", () => {
        state.d5HttpStatus = b.getAttribute("data-d5-http");
        renderActiveLab();
      })
    );
    stage.querySelectorAll("[data-d5-sample]").forEach((b) =>
      b.addEventListener("click", () => {
        state.d5SampleMode = b.getAttribute("data-d5-sample");
        renderActiveLab();
      })
    );
  }

  function renderActiveLab() {
    const stage = document.getElementById("labs-stage");
    if (!stage) return;
    renderLabsNav();

    switch (state.activeLab) {
      case "lab-d1":
        renderLabD1(stage);
        break;
      case "lab-d2":
        renderLabD2(stage);
        break;
      case "lab-d3":
        renderLabD3(stage);
        break;
      case "lab-d4":
        renderLabD4(stage);
        break;
      case "lab-d5":
        renderLabD5(stage);
        break;
      default:
        renderLabD1(stage);
        break;
    }
  }

  /* ==========================================================================
   * 8. RADAR ANTI-TRAMPAS (#traps-stage) — 6 TÁCTICAS + 8 RETOS INTERACTIVOS
   * ========================================================================== */
  function renderTrapsStage() {
    const stage = document.getElementById("traps-stage");
    const data = window.CCARF_DATA;
    if (!stage || !data) return;

    const tactics = data.tactics || [];
    const challenges = data.trapChallenges || [];
    const total = challenges.length;
    const idx = Math.max(0, Math.min(state.trapIndex, Math.max(0, total - 1)));
    const current = challenges[idx];

    let correctCount = 0;
    let answeredCount = 0;
    challenges.forEach((ch) => {
      if (Object.prototype.hasOwnProperty.call(state.trapAnswers, ch.id)) {
        answeredCount += 1;
        const picked = state.trapAnswers[ch.id];
        if (ch.options[picked] && ch.options[picked].isCorrect) {
          correctCount += 1;
        }
      }
    });

    const pickedIdx = current && Object.prototype.hasOwnProperty.call(state.trapAnswers, current.id)
      ? state.trapAnswers[current.id]
      : null;
    const isAnswered = pickedIdx !== null;

    stage.innerHTML = `
      <div class="traps-wrap">
        <!-- Section 1: 6 Tactic Cards -->
        <div>
          <div class="lab-header" style="border-bottom:none; padding-bottom:8px;">
            <div class="lab-title-group">
              <h3>Radar Anti-Trampas · Las 6 Tácticas para Leer Preguntas CCAR-F</h3>
              <p>Casi todas las preguntas ofrecen dos opciones plausibles. Reconocer estos 6 patrones de distractor importa más que memorizar cualquier campo individual.</p>
            </div>
            <span class="lab-domain-chip" style="--lab-color: var(--l-accent);">Guía Oficial + PDF</span>
          </div>
          <div class="tactics-grid">
            ${tactics
              .map(
                (t) => `
              <article class="tactic-card">
                <div class="tactic-head">
                  <span class="tactic-num">#${esc(t.number)}</span>
                  <div>
                    <h4 class="tactic-title">${esc(t.title)}</h4>
                    <span class="tactic-en">${esc(t.englishRef)}</span>
                  </div>
                </div>
                <p class="lab-muted">${esc(t.rule)}</p>
                <div class="tactic-compare">
                  <div class="tactic-bad"><strong>❌ Trampa típica:</strong> ${esc(t.badExample)}</div>
                  <div class="tactic-good"><strong>✅ Respuesta de Arquitecto:</strong> ${esc(t.goodExample)}</div>
                </div>
                <div class="tactic-tags">
                  ${(t.triggerKeywords || []).map((kw) => `<span class="tactic-tag">🚩 ${esc(kw)}</span>`).join("")}
                </div>
              </article>
            `
              )
              .join("")}
          </div>
        </div>

        <!-- Section 2: Interactive 8-Challenge Quick Trainer -->
        ${
          current
            ? `
        <section class="trainer-box" aria-label="Entrenador rápido anti-trampas">
          <div class="trainer-top">
            <div>
              <h3 style="margin:0 0 4px 0; font-size:1.1rem;">Entrenador Rápido Anti-Trampas (Detecta Distractores)</h3>
              <p class="lab-muted">Reto <strong>${idx + 1} de ${total}</strong> · Al responder se revelan las etiquetas de trampa de las 4 opciones.</p>
            </div>
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <span class="lab-badge info">${esc(current.domain)} · ${esc(current.tacticRef)}</span>
              <span class="lab-badge ${answeredCount > 0 && correctCount === answeredCount ? "ok" : "warn"}">Aciertos: ${correctCount} / ${answeredCount} (${total} total)</span>
              <button type="button" class="lab-btn" id="trap-reset-btn">↺ Reiniciar retos</button>
            </div>
          </div>

          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            ${challenges
              .map((ch, i) => {
                const ans = state.trapAnswers[ch.id];
                const cls =
                  ans === undefined
                    ? i === idx
                      ? "active-accent"
                      : ""
                    : ch.options[ans].isCorrect
                    ? "active-ok"
                    : "active-bad";
                return `<button type="button" class="lab-btn ${cls}" style="padding:5px 10px; font-size:0.78rem;" data-trap-jump="${i}">#${i + 1} ${esc(ch.domain)}</button>`;
              })
              .join("")}
          </div>

          <div class="lab-panel">
            <div class="lab-code-label">
              <span>Escenario: ${esc(current.scenario)}</span>
              <span class="lab-badge info">${esc(current.tacticRef)}</span>
            </div>
            <p style="margin:0; font-size:0.95rem; font-weight:600; line-height:1.5; color:var(--l-text);">${esc(current.prompt)}</p>
          </div>

          <div class="trainer-options">
            ${current.options
              .map((opt, oi) => {
                let optCls = "";
                if (isAnswered) {
                  if (opt.isCorrect) optCls = "revealed-ok";
                  else if (oi === pickedIdx) optCls = "revealed-bad-picked";
                  else optCls = "revealed-bad";
                }
                const letter = String.fromCharCode(65 + oi);
                return `
                <button type="button" class="trainer-opt ${optCls}" data-trap-opt="${oi}" ${isAnswered ? "disabled" : ""}>
                  <div class="trainer-opt-head">
                    <span><strong>${letter}.</strong> ${esc(opt.text)}</span>
                    ${
                      isAnswered
                        ? `<span class="lab-badge ${opt.isCorrect ? "ok" : "bad"}" style="flex-shrink:0;">${opt.isCorrect ? "✅ " : "🚩 "}${esc(opt.trapTag)}</span>`
                        : ""
                    }
                  </div>
                  ${isAnswered ? `<div class="trainer-opt-fb">${esc(opt.feedback)}</div>` : ""}
                </button>
              `;
              })
              .join("")}
          </div>

          ${
            answeredCount === total
              ? `
          <div class="lab-verdict ${correctCount >= 7 ? "ok" : "warn"}">
            <strong>Resumen del Entrenador Anti-Trampas: ${correctCount} / ${total} aciertos (${Math.round((correctCount / total) * 100)}%)</strong>
            ${
              correctCount >= 7
                ? "Tu radar de distractores está afilado para CCAR-F. Pasa al Simulador de Examen cronometrado para probarlo bajo presión."
                : "Repasa las etiquetas 🚩 en los retos fallados y pulsa «Reiniciar retos» hasta detectar cada distractor en menos de 15 segundos."
            }
          </div>
          `
              : ""
          }

          <div class="trainer-nav">
            <button type="button" class="lab-btn" id="trap-prev-btn" ${idx === 0 ? "disabled" : ""}>← Anterior</button>
            <span class="lab-muted">Progreso: ${answeredCount}/${total} completados</span>
            <button type="button" class="lab-btn active-accent" id="trap-next-btn" ${idx >= total - 1 ? "disabled" : ""}>Siguiente reto →</button>
          </div>
        </section>
        `
            : ""
        }
      </div>
    `;

    stage.querySelectorAll("[data-trap-opt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!current) return;
        state.trapAnswers[current.id] = Number(btn.getAttribute("data-trap-opt"));
        renderTrapsStage();
      });
    });
    stage.querySelectorAll("[data-trap-jump]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.trapIndex = Number(btn.getAttribute("data-trap-jump"));
        renderTrapsStage();
      });
    });
    const prevBtn = stage.querySelector("#trap-prev-btn");
    if (prevBtn) {
      prevBtn.addEventListener("click", () => {
        if (state.trapIndex > 0) {
          state.trapIndex -= 1;
          renderTrapsStage();
        }
      });
    }
    const nextBtn = stage.querySelector("#trap-next-btn");
    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        if (state.trapIndex < total - 1) {
          state.trapIndex += 1;
          renderTrapsStage();
        }
      });
    }
    const resetBtn = stage.querySelector("#trap-reset-btn");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        state.trapAnswers = {};
        state.trapIndex = 0;
        renderTrapsStage();
      });
    }
  }

  /* ==========================================================================
   * 9. PUBLIC API (IDEMPOTENT)
   * ========================================================================== */
  function init() {
    injectScopedStyles();
    if (state.initialized) return;
    state.initialized = true;
    renderActiveLab();
    renderTrapsStage();
  }

  function openLab(labId) {
    injectScopedStyles();
    state.initialized = true;
    state.activeLab = normalizeLabId(labId);
    renderActiveLab();
    const stage = document.getElementById("labs-stage");
    if (stage && typeof stage.scrollIntoView === "function") {
      // Smooth scroll only if user is far down and labs view is visible
      const rect = stage.getBoundingClientRect();
      if (rect.height > 0 && (rect.top < 0 || rect.top > window.innerHeight)) {
        stage.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  }

  window.CCARFLabs = {
    init,
    openLab
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      if (!state.initialized && (document.getElementById("labs-stage") || document.getElementById("traps-stage"))) {
        init();
      }
    });
  }
})();
