/* ============================================================================
 * CCARF — Módulo de Arquitecturas Oficiales de Anthropic
 * Renderiza el catálogo interactivo en #architectures-root.
 * ============================================================================ */

(function () {
  "use strict";

  const state = {
    category: "all",
    domain: "all",
    search: "",
    initialized: false
  };

  const DOMAIN_IDS = ["D1", "D2", "D3", "D4", "D5"];

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeUrl(url) {
    const raw = String(url ?? "").trim();
    if (/^https?:\/\//i.test(raw)) return raw;
    return "#";
  }

  function getData() {
    const data = window.CCARF_ARCHITECTURES;
    if (!data || !Array.isArray(data.items) || !Array.isArray(data.categories)) {
      return { categories: [], items: [] };
    }
    return data;
  }

  function getStats(data) {
    const archCount = data.items.length;
    const catCount = data.categories.length;
    const scenarioSet = new Set();
    const questionSet = new Set();

    data.items.forEach((item) => {
      if (item.useCase && item.useCase.scenario) {
        scenarioSet.add(item.useCase.scenario);
      }
      if (Array.isArray(item.relatedQuestions)) {
        item.relatedQuestions.forEach((q) => questionSet.add(q));
      }
    });

    const totalScenarios =
      Array.isArray(window.CCARF_SCENARIOS) && window.CCARF_SCENARIOS.length > 0
        ? window.CCARF_SCENARIOS.length
        : scenarioSet.size || 7;

    const totalQuestions =
      Array.isArray(window.CCARF_QUESTIONS) && window.CCARF_QUESTIONS.length > 0
        ? window.CCARF_QUESTIONS.length
        : questionSet.size || 66;

    return {
      archCount,
      catCount,
      scenarioCount: totalScenarios,
      questionCount: totalQuestions
    };
  }

  function getCategoryMap(categories) {
    const map = {};
    categories.forEach((cat) => {
      map[cat.id] = cat;
    });
    return map;
  }

  function filterItems(items, categoryMap) {
    const q = state.search.trim().toLowerCase();
    return items.filter((item) => {
      if (state.category !== "all" && item.category !== state.category) {
        return false;
      }
      if (
        state.domain !== "all" &&
        (!Array.isArray(item.domains) || !item.domains.includes(state.domain))
      ) {
        return false;
      }
      if (!q) return true;

      const catLabel = categoryMap[item.category]?.label || "";
      const haystack = [
        item.id,
        item.name,
        item.nameEs,
        catLabel,
        item.summary,
        ...(Array.isArray(item.domains) ? item.domains : []),
        ...(Array.isArray(item.flowSteps) ? item.flowSteps : []),
        ...(Array.isArray(item.whenToUse) ? item.whenToUse : []),
        ...(Array.isArray(item.whenNotToUse) ? item.whenNotToUse : []),
        ...(Array.isArray(item.keyComponents) ? item.keyComponents : []),
        item.useCase?.scenario,
        item.useCase?.title,
        item.useCase?.problem,
        item.useCase?.solution,
        item.useCase?.outcome,
        ...(Array.isArray(item.relatedQuestions) ? item.relatedQuestions : []),
        item.officialSource?.title
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return haystack.includes(q);
    });
  }

  function renderDomainBadge(domainId) {
    const d = String(domainId || "").toUpperCase();
    const cls = `badge badge-${d.toLowerCase()}`;
    return `<span class="${escapeHtml(cls)}">${escapeHtml(d)}</span>`;
  }

  function renderCard(item, categoryMap) {
    const cat = categoryMap[item.category] || { id: item.category, label: item.category };
    const domainsHtml = (item.domains || []).map(renderDomainBadge).join("");

    const flowHtml = (item.flowSteps || [])
      .map(
        (step, idx, arr) => `
          <span class="arch-flow-step">${escapeHtml(step)}</span>
          ${idx < arr.length - 1 ? '<span class="arch-flow-arrow" aria-hidden="true">→</span>' : ""}
        `
      )
      .join("");

    const whenToUseHtml = (item.whenToUse || [])
      .map((point) => `<li>${escapeHtml(point)}</li>`)
      .join("");

    const whenNotToUseHtml = (item.whenNotToUse || [])
      .map((point) => `<li>${escapeHtml(point)}</li>`)
      .join("");

    const componentsHtml = (item.keyComponents || [])
      .map((comp) => `<li class="arch-component-chip">${escapeHtml(comp)}</li>`)
      .join("");

    const useCase = item.useCase || {};
    const questionsHtml = (item.relatedQuestions || [])
      .map(
        (qid) =>
          `<button type="button" class="arch-q-chip" data-open-question="${escapeHtml(qid)}" title="Abrir pregunta ${escapeHtml(qid)} en modo guiado">${escapeHtml(qid)}</button>`
      )
      .join("");

    const source = item.officialSource || {};
    const sourceUrl = safeUrl(source.url);

    return `
      <article class="arch-card" data-arch-id="${escapeHtml(item.id)}" data-category="${escapeHtml(item.category)}">
        <header class="arch-card-header">
          <div class="arch-card-badges">
            <span class="arch-cat-badge arch-cat-${escapeHtml(cat.id)}">${escapeHtml(cat.label)}</span>
            <div class="arch-domain-badges">${domainsHtml}</div>
          </div>
          <h3 class="arch-card-title">${escapeHtml(item.name)}</h3>
          <p class="arch-card-subtitle">${escapeHtml(item.nameEs)}</p>
        </header>

        <p class="arch-card-summary">${escapeHtml(item.summary)}</p>

        <div class="arch-flow" role="list" aria-label="Diagrama de flujo de ${escapeHtml(item.name)}">
          ${flowHtml}
        </div>

        <div class="arch-tradeoffs">
          <div class="arch-tradeoff-col arch-use-yes">
            <h4>Cuándo usar</h4>
            <ul>${whenToUseHtml}</ul>
          </div>
          <div class="arch-tradeoff-col arch-use-no">
            <h4>Cuándo NO usar</h4>
            <ul>${whenNotToUseHtml}</ul>
          </div>
        </div>

        <div class="arch-components">
          <h4>Componentes clave</h4>
          <ul class="arch-component-list">${componentsHtml}</ul>
        </div>

        <section class="arch-usecase" aria-label="Ejemplo de caso de uso">
          <div class="arch-usecase-head">
            <span class="arch-usecase-label">Ejemplo de Caso de Uso</span>
            <span class="arch-usecase-scenario">${escapeHtml(useCase.scenario)}</span>
          </div>
          <h4 class="arch-usecase-title">${escapeHtml(useCase.title)}</h4>
          <div class="arch-usecase-grid">
            <div class="arch-usecase-step">
              <span class="arch-usecase-step-tag">Problema</span>
              <p>${escapeHtml(useCase.problem)}</p>
            </div>
            <div class="arch-usecase-step">
              <span class="arch-usecase-step-tag">Solución</span>
              <p>${escapeHtml(useCase.solution)}</p>
            </div>
            <div class="arch-usecase-step">
              <span class="arch-usecase-step-tag">Resultado</span>
              <p>${escapeHtml(useCase.outcome)}</p>
            </div>
          </div>
        </section>

        <footer class="arch-card-footer">
          <div class="arch-questions">
            <span class="arch-questions-label">Preguntas relacionadas:</span>
            <div class="arch-questions-list">${questionsHtml}</div>
          </div>
          <a
            class="arch-source-link"
            href="${escapeHtml(sourceUrl)}"
            target="_blank"
            rel="noopener noreferrer"
          >
            <span>${escapeHtml(source.title || "Documentación oficial de Anthropic")}</span>
            <span aria-hidden="true">↗</span>
          </a>
        </footer>
      </article>
    `;
  }

  function buildShellHtml(data) {
    const stats = getStats(data);

    const catButtonsHtml = [
      `<button type="button" class="arch-filter-btn${state.category === "all" ? " is-active" : ""}" data-arch-category="all">Todas</button>`,
      ...data.categories.map(
        (cat) =>
          `<button type="button" class="arch-filter-btn${state.category === cat.id ? " is-active" : ""}" data-arch-category="${escapeHtml(cat.id)}" title="${escapeHtml(cat.description || "")}">${escapeHtml(cat.label)}</button>`
      )
    ].join("");

    const domainButtonsHtml = [
      `<button type="button" class="arch-domain-btn${state.domain === "all" ? " is-active" : ""}" data-arch-domain="all">Todos</button>`,
      ...DOMAIN_IDS.map(
        (d) =>
          `<button type="button" class="arch-domain-btn${state.domain === d ? " is-active" : ""}" data-arch-domain="${escapeHtml(d)}">${escapeHtml(d)}</button>`
      )
    ].join("");

    return `
      <div class="arch-shell">
        <header class="arch-hero">
          <div class="arch-hero-copy">
            <span class="arch-eyebrow">Guía de Referencia Oficial · Anthropic</span>
            <h2 class="arch-title">Arquitecturas Oficiales de Anthropic</h2>
            <p class="arch-lead">
              Catálogo curado de workflows deterministas, patrones agénticos y prácticas de infraestructura en producción, conectado directamente con los escenarios de estudio y el banco de preguntas del examen.
            </p>
          </div>
          <div class="arch-stats" aria-label="Resumen de cobertura">
            <div class="arch-stat">
              <strong class="arch-stat-num">${escapeHtml(stats.archCount)}</strong>
              <span class="arch-stat-label">arquitecturas</span>
            </div>
            <div class="arch-stat">
              <strong class="arch-stat-num">${escapeHtml(stats.catCount)}</strong>
              <span class="arch-stat-label">categorías</span>
            </div>
            <div class="arch-stat">
              <strong class="arch-stat-num">${escapeHtml(stats.scenarioCount)}</strong>
              <span class="arch-stat-label">casos de estudio</span>
            </div>
            <div class="arch-stat">
              <strong class="arch-stat-num">${escapeHtml(stats.questionCount)}</strong>
              <span class="arch-stat-label">preguntas</span>
            </div>
          </div>
        </header>

        <section class="arch-controls" aria-label="Filtros de arquitecturas">
          <div class="arch-control-row">
            <div class="arch-filter-group" role="group" aria-label="Filtrar por categoría">
              ${catButtonsHtml}
            </div>
            <div class="arch-search-wrap">
              <input
                type="search"
                id="arch-search-input"
                class="arch-search-input"
                placeholder="Buscar arquitectura, patrón, caso de uso o Q01–Q66..."
                value="${escapeHtml(state.search)}"
                aria-label="Buscar arquitecturas"
              />
            </div>
          </div>
          <div class="arch-control-row arch-control-row-secondary">
            <div class="arch-domain-group" role="group" aria-label="Filtrar por dominio">
              <span class="arch-control-label">Dominio:</span>
              ${domainButtonsHtml}
            </div>
            <div class="arch-results-meta" id="arch-results-meta" aria-live="polite"></div>
          </div>
        </section>

        <div class="arch-grid" id="arch-grid"></div>
      </div>
    `;
  }

  function updateResults(root) {
    const data = getData();
    const categoryMap = getCategoryMap(data.categories);
    const filtered = filterItems(data.items, categoryMap);

    root.querySelectorAll("[data-arch-category]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-arch-category") === state.category);
    });

    root.querySelectorAll("[data-arch-domain]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-arch-domain") === state.domain);
    });

    const metaEl = root.querySelector("#arch-results-meta");
    if (metaEl) {
      const total = data.items.length;
      const shown = filtered.length;
      metaEl.textContent =
        shown === total
          ? `Mostrando las ${total} arquitecturas`
          : `Mostrando ${shown} de ${total} arquitecturas`;
    }

    const gridEl = root.querySelector("#arch-grid");
    if (!gridEl) return;

    if (filtered.length === 0) {
      gridEl.innerHTML = `
        <div class="arch-empty">
          <p>No se encontraron arquitecturas que coincidan con los filtros actuales.</p>
          <button type="button" class="arch-reset-btn" data-arch-reset="true">Limpiar filtros</button>
        </div>
      `;
      return;
    }

    gridEl.innerHTML = filtered.map((item) => renderCard(item, categoryMap)).join("");
  }

  function bindEvents(root) {
    if (root.dataset.archBound === "1") return;
    root.dataset.archBound = "1";

    root.addEventListener("click", (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;

      const catBtn = target.closest("[data-arch-category]");
      if (catBtn && root.contains(catBtn)) {
        state.category = catBtn.getAttribute("data-arch-category") || "all";
        updateResults(root);
        return;
      }

      const domainBtn = target.closest("[data-arch-domain]");
      if (domainBtn && root.contains(domainBtn)) {
        state.domain = domainBtn.getAttribute("data-arch-domain") || "all";
        updateResults(root);
        return;
      }

      const resetBtn = target.closest("[data-arch-reset]");
      if (resetBtn && root.contains(resetBtn)) {
        state.category = "all";
        state.domain = "all";
        state.search = "";
        const input = root.querySelector("#arch-search-input");
        if (input) input.value = "";
        updateResults(root);
        return;
      }

      const qBtn = target.closest("[data-open-question]");
      if (qBtn && root.contains(qBtn)) {
        const qid = qBtn.getAttribute("data-open-question");
        if (qid) {
          window.CCARFApp?.openGuidedQuestion?.(qid);
        }
      }
    });

    root.addEventListener("input", (event) => {
      const target = event.target;
      if (target && target.id === "arch-search-input") {
        state.search = target.value || "";
        updateResults(root);
      }
    });
  }

  function render() {
    const root = document.getElementById("architectures-root");
    if (!root) return;

    const data = getData();
    if (!root.querySelector(".arch-shell")) {
      root.innerHTML = buildShellHtml(data);
    }

    bindEvents(root);
    updateResults(root);
  }

  function init() {
    state.initialized = true;
    render();
  }

  window.CCARFArchitectures = {
    init,
    render
  };
})();
