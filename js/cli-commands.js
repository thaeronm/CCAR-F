/* ============================================================================
 * CCARF — Módulo de Comandos & SDK de Claude Code
 * Renderiza el catálogo interactivo en #commands-root.
 * ============================================================================ */

(function () {
  "use strict";

  const state = {
    category: "all",
    surface: "all",
    search: "",
    initialized: false
  };

  const SURFACES = [
    { id: "all", label: "Todas" },
    { id: "CLI", label: "CLI" },
    { id: "Python SDK", label: "Python SDK" },
    { id: "TypeScript SDK", label: "TypeScript SDK" },
    { id: "Slash", label: "Slash" }
  ];

  const ALLOWED_CATEGORIES = new Set([
    "limits",
    "headless",
    "permissions",
    "sessions",
    "extensibility",
    "slash"
  ]);

  const copyTimers = new WeakMap();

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

  function getCategoryClass(categoryId) {
    const id = String(categoryId ?? "").trim();
    return ALLOWED_CATEGORIES.has(id) ? "cmd-cat-" + id : "cmd-cat-slash";
  }

  function getData() {
    const data = window.CCARF_COMMANDS;
    if (!data || !Array.isArray(data.items) || !Array.isArray(data.categories)) {
      return { categories: [], items: [] };
    }
    return data;
  }

  function getCategoryMap(categories) {
    const map = Object.create(null);
    categories.forEach((cat) => {
      if (cat && cat.id) {
        map[cat.id] = cat;
      }
    });
    return map;
  }

  function getStats(data) {
    const commandCount = data.items.length;
    const categoryCount = data.categories.length;
    const surfaceSet = new Set();

    data.items.forEach((item) => {
      if (Array.isArray(item.surface)) {
        item.surface.forEach((s) => {
          if (s) surfaceSet.add(s);
        });
      }
    });

    return {
      commandCount,
      categoryCount,
      surfaceCount: surfaceSet.size || SURFACES.length - 1
    };
  }

  function filterItems(items, categoryMap) {
    const q = state.search.trim().toLowerCase();

    return items.filter((item) => {
      if (state.category !== "all" && item.category !== state.category) {
        return false;
      }

      if (
        state.surface !== "all" &&
        (!Array.isArray(item.surface) || !item.surface.includes(state.surface))
      ) {
        return false;
      }

      if (!q) return true;

      const cat = categoryMap[item.category];
      const haystack = [
        item.id,
        item.name,
        item.summary,
        item.didacticExplanation,
        item.gotcha,
        item.cliFlag,
        item.sdkPython,
        item.sdkTs,
        item.values,
        Array.isArray(item.surface) ? item.surface.join(" ") : "",
        cat ? cat.label : "",
        cat ? cat.description : "",
        item.useCase ? item.useCase.title : "",
        item.useCase ? item.useCase.scenario : "",
        item.useCase ? item.useCase.code : "",
        item.officialSource ? item.officialSource.title : ""
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return haystack.includes(q);
    });
  }

  function renderSyntaxBlock(item) {
    const entries = [];

    if (item.cliFlag) {
      entries.push({ label: "CLI", code: item.cliFlag });
    }
    if (item.sdkPython) {
      entries.push({ label: "Python SDK", code: item.sdkPython });
    }
    if (item.sdkTs) {
      entries.push({ label: "TypeScript SDK", code: item.sdkTs });
    }

    if (entries.length === 0) {
      entries.push({ label: "Sintaxis", code: "—" });
    }

    return (
      '<div class="cmd-syntax-grid">' +
      entries
        .map(
          (entry) =>
            '<div class="cmd-syntax-item">' +
            '<span class="cmd-syntax-label">' +
            escapeHtml(entry.label) +
            "</span>" +
            '<code class="cmd-syntax-code">' +
            escapeHtml(entry.code) +
            "</code>" +
            "</div>"
        )
        .join("") +
      "</div>"
    );
  }

  function renderCard(item, categoryMap) {
    const cat = categoryMap[item.category] || { id: item.category, label: item.category };
    const catClass = getCategoryClass(cat.id);
    const surfaces = Array.isArray(item.surface) ? item.surface : [];
    const useCase = item.useCase || null;
    const source = item.officialSource || null;
    const href = source ? safeUrl(source.url) : "#";
    const isExternal = href !== "#";
    const codeLang = useCase && useCase.codeLang ? String(useCase.codeLang) : "text";

    const surfaceBadgesHtml = surfaces
      .map(
        (surface) =>
          '<span class="cmd-surface-badge">' + escapeHtml(surface) + "</span>"
      )
      .join("");

    const valuesHtml = item.values
      ? '<p class="cmd-values"><strong>Valores:</strong> ' +
        escapeHtml(item.values) +
        "</p>"
      : "";

    const didacticHtml = item.didacticExplanation
      ? '<p class="cmd-didactic">' + escapeHtml(item.didacticExplanation) + "</p>"
      : "";

    const gotchaHtml = item.gotcha
      ? '<div class="cmd-gotcha">' +
        '<span class="cmd-gotcha-label">Matiz / trampa</span>' +
        escapeHtml(item.gotcha) +
        "</div>"
      : "";

    const useCaseHtml = useCase
      ? '<div class="cmd-usecase">' +
        '<div class="cmd-usecase-head">' +
        '<div>' +
        '<div class="cmd-usecase-title">' +
        escapeHtml(useCase.title || "Caso de uso") +
        "</div>" +
        '<div class="cmd-usecase-meta">' +
        escapeHtml(
          [useCase.scenario, codeLang].filter(Boolean).join(" · ")
        ) +
        "</div>" +
        "</div>" +
        '<button type="button" class="cmd-copy-btn" data-cmd-copy="' +
        escapeHtml(item.id) +
        '" aria-label="Copiar ejemplo de ' +
        escapeHtml(item.name) +
        '">Copiar</button>' +
        "</div>" +
        '<pre class="cmd-code-block"><code class="language-' +
        escapeHtml(codeLang) +
        '">' +
        escapeHtml(useCase.code || "") +
        "</code></pre>" +
        "</div>"
      : "";

    const footerHtml = source
      ? '<footer class="cmd-card-footer">' +
        '<a class="cmd-source-link" href="' +
        escapeHtml(href) +
        '"' +
        (isExternal ? ' target="_blank" rel="noopener noreferrer"' : "") +
        ">" +
        escapeHtml(source.title || "Documentación oficial") +
        "</a>" +
        "</footer>"
      : '<footer class="cmd-card-footer"></footer>';

    return (
      '<article class="cmd-card" data-cmd-id="' +
      escapeHtml(item.id) +
      '">' +
      '<div class="cmd-card-head">' +
      '<div class="cmd-badges">' +
      '<span class="cmd-cat-badge ' +
      escapeHtml(catClass) +
      '">' +
      escapeHtml(cat.label) +
      "</span>" +
      '<div class="cmd-surface-badges">' +
      surfaceBadgesHtml +
      "</div>" +
      "</div>" +
      '<h3 class="cmd-title">' +
      escapeHtml(item.name) +
      "</h3>" +
      (item.summary
        ? '<p class="cmd-summary">' + escapeHtml(item.summary) + "</p>"
        : "") +
      "</div>" +
      renderSyntaxBlock(item) +
      valuesHtml +
      didacticHtml +
      gotchaHtml +
      useCaseHtml +
      footerHtml +
      "</article>"
    );
  }

  function renderEmptyState() {
    return (
      '<div class="cmd-empty">' +
      "<p>No se encontraron comandos ni opciones con los filtros actuales.</p>" +
      '<button type="button" class="cmd-reset-btn">Limpiar filtros</button>' +
      "</div>"
    );
  }

  function copyWithFallback(text) {
    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === "function"
    ) {
      return navigator.clipboard.writeText(text).catch(() => fallbackExecCopy(text));
    }
    return fallbackExecCopy(text);
  }

  function fallbackExecCopy(text) {
    return new Promise((resolve, reject) => {
      try {
        const textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.top = "-9999px";
        textarea.style.left = "-9999px";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(textarea);
        if (ok) {
          resolve();
        } else {
          reject(new Error("execCommand copy failed"));
        }
      } catch (err) {
        reject(err);
      }
    });
  }

  function flashCopied(btn) {
    const prevTimer = copyTimers.get(btn);
    if (prevTimer) {
      clearTimeout(prevTimer);
    }

    if (!btn.dataset.originalLabel) {
      btn.dataset.originalLabel = btn.textContent || "Copiar";
    }

    btn.textContent = "Copiado";
    btn.dataset.copied = "true";

    const timer = setTimeout(() => {
      btn.textContent = btn.dataset.originalLabel || "Copiar";
      delete btn.dataset.copied;
      copyTimers.delete(btn);
    }, 1600);

    copyTimers.set(btn, timer);
  }

  function render() {
    const root = document.getElementById("commands-root");
    if (!root) return;

    const active = document.activeElement;
    const preserveFocus =
      active &&
      root.contains(active) &&
      active.classList &&
      active.classList.contains("cmd-search-input");
    const selStart = preserveFocus ? active.selectionStart : null;
    const selEnd = preserveFocus ? active.selectionEnd : null;

    const data = getData();
    const categoryMap = getCategoryMap(data.categories);
    const stats = getStats(data);
    const filtered = filterItems(data.items, categoryMap);

    const categoryCounts = Object.create(null);
    data.items.forEach((item) => {
      categoryCounts[item.category] = (categoryCounts[item.category] || 0) + 1;
    });

    const catButtonsHtml =
      '<button type="button" class="cmd-filter-btn' +
      (state.category === "all" ? " is-active" : "") +
      '" data-cmd-cat="all">Todas (' +
      escapeHtml(data.items.length) +
      ")</button>" +
      data.categories
        .map(
          (cat) =>
            '<button type="button" class="cmd-filter-btn' +
            (state.category === cat.id ? " is-active" : "") +
            '" data-cmd-cat="' +
            escapeHtml(cat.id) +
            '">' +
            escapeHtml(cat.label) +
            " (" +
            escapeHtml(categoryCounts[cat.id] || 0) +
            ")</button>"
        )
        .join("");

    const surfaceButtonsHtml = SURFACES.map(
      (surface) =>
        '<button type="button" class="cmd-surface-btn' +
        (state.surface === surface.id ? " is-active" : "") +
        '" data-cmd-surface="' +
        escapeHtml(surface.id) +
        '">' +
        escapeHtml(surface.label) +
        "</button>"
    ).join("");

    const activeFilters =
      state.category !== "all" ||
      state.surface !== "all" ||
      state.search.trim().length > 0;

    const metaText =
      "Mostrando " +
      filtered.length +
      " de " +
      data.items.length +
      " entradas";

    const contentHtml =
      filtered.length > 0
        ? '<div class="cmd-grid">' +
          filtered.map((item) => renderCard(item, categoryMap)).join("") +
          "</div>"
        : renderEmptyState();

    root.innerHTML =
      '<div class="cmd-shell">' +
      '<header class="cmd-hero">' +
      '<div class="cmd-hero-copy">' +
      "<h2>Comandos &amp; SDK de Claude Code</h2>" +
      '<p class="cmd-lead">Referencia didáctica de flags del CLI, comandos slash y opciones del Claude Agent SDK (Python y TypeScript) con sintaxis exacta, trampas de producción y ejemplos listos para copiar.</p>' +
      "</div>" +
      '<div class="cmd-stats">' +
      '<div class="cmd-stat"><span class="cmd-stat-num">' +
      escapeHtml(stats.commandCount) +
      "</span><span>Comandos</span></div>" +
      '<div class="cmd-stat"><span class="cmd-stat-num">' +
      escapeHtml(stats.categoryCount) +
      "</span><span>Categorías</span></div>" +
      '<div class="cmd-stat"><span class="cmd-stat-num">' +
      escapeHtml(stats.surfaceCount) +
      "</span><span>Superficies</span></div>" +
      "</div>" +
      "</header>" +
      '<section class="cmd-controls" aria-label="Filtros de comandos y SDK">' +
      '<div class="cmd-control-row">' +
      '<span class="cmd-control-label">Categoría</span>' +
      '<div class="cmd-filter-group" role="group" aria-label="Filtrar por categoría">' +
      catButtonsHtml +
      "</div>" +
      "</div>" +
      '<div class="cmd-control-row cmd-control-row-secondary">' +
      '<div class="cmd-surface-group" role="group" aria-label="Filtrar por superficie">' +
      '<span class="cmd-control-label">Superficie</span>' +
      surfaceButtonsHtml +
      "</div>" +
      '<div class="cmd-search-wrap">' +
      '<input type="search" class="cmd-search-input" value="' +
      escapeHtml(state.search) +
      '" placeholder="Buscar flag, opción SDK, slash o caso de uso..." aria-label="Buscar comandos y opciones" autocomplete="off" />' +
      "</div>" +
      "</div>" +
      '<div class="cmd-results-meta">' +
      "<span>" +
      escapeHtml(metaText) +
      "</span>" +
      (activeFilters
        ? '<button type="button" class="cmd-reset-btn">Limpiar filtros</button>'
        : "") +
      "</div>" +
      "</section>" +
      contentHtml +
      "</div>";

    if (preserveFocus) {
      const nextInput = root.querySelector(".cmd-search-input");
      if (nextInput) {
        nextInput.focus();
        if (typeof selStart === "number" && typeof selEnd === "number") {
          try {
            nextInput.setSelectionRange(selStart, selEnd);
          } catch (_err) {
            // Ignora tipos de input que no admiten setSelectionRange
          }
        }
      }
    }
  }

  function bindEvents(root) {
    if (root.dataset.cmdBound === "1") return;
    root.dataset.cmdBound = "1";

    root.addEventListener("click", (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;

      const catBtn = target.closest(".cmd-filter-btn");
      if (catBtn && root.contains(catBtn)) {
        const nextCat = catBtn.getAttribute("data-cmd-cat") || "all";
        if (state.category !== nextCat) {
          state.category = nextCat;
          render();
        }
        return;
      }

      const surfaceBtn = target.closest(".cmd-surface-btn");
      if (surfaceBtn && root.contains(surfaceBtn)) {
        const nextSurface = surfaceBtn.getAttribute("data-cmd-surface") || "all";
        if (state.surface !== nextSurface) {
          state.surface = nextSurface;
          render();
        }
        return;
      }

      const resetBtn = target.closest(".cmd-reset-btn");
      if (resetBtn && root.contains(resetBtn)) {
        state.category = "all";
        state.surface = "all";
        state.search = "";
        render();
        return;
      }

      const copyBtn = target.closest(".cmd-copy-btn");
      if (copyBtn && root.contains(copyBtn)) {
        const cmdId = copyBtn.getAttribute("data-cmd-copy");
        if (!cmdId) return;
        const data = getData();
        const item = data.items.find((entry) => entry && entry.id === cmdId);
        const code = item && item.useCase ? String(item.useCase.code ?? "") : "";
        if (!code) return;

        copyWithFallback(code)
          .then(() => {
            flashCopied(copyBtn);
          })
          .catch(() => {
            // Silencioso si el navegador bloquea el portapapeles
          });
      }
    });

    root.addEventListener("input", (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (!target.classList.contains("cmd-search-input")) return;

      state.search = target.value;
      render();
    });
  }

  function init() {
    const root = document.getElementById("commands-root");
    if (!root) return;

    bindEvents(root);
    state.initialized = true;
    render();
  }

  window.CCARFCommands = {
    init,
    render
  };
})();
