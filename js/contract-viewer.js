/* ============================================================================
 * CCAR-F Study Studio — Visor Interactivo de Contratos tool_use / tool_result
 * Global expuesto: window.CCARFContractViewer = {
 *   renderHtml(opts), bind(rootEl), getTab(id), setTab(id, tab), TABS
 * }
 * Vanilla JS clásico (defer), sin dependencias externas ni <iframe>, file:// OK.
 * ============================================================================ */

(function () {
  "use strict";

  const TABS = Object.freeze(["bundled", "text-first", "fragmented"]);

  const TAB_META = {
    bundled: {
      id: "bundled",
      shortLabel: "(a) Lote agrupado",
      badge: "200 OK",
      tone: "ok",
      title: "Lote agrupado válido: 1 turno assistant con 2 tool_use respondido por 1 único turno user",
      desc: "El asistente emite tu_1 y tu_2 en un turno. El mensaje user inmediato contiene tool_result para tu_1 en índice 0, tool_result para tu_2 en índice 1 y un bloque text opcional al final en índice 2."
    },
    "text-first": {
      id: "text-first",
      shortLabel: "(b) Error 400: text primero",
      badge: "400",
      tone: "err",
      title: "Error HTTP 400: bloque text colocado antes de tool_result en el mensaje user",
      desc: "El asistente emite tool_use tu_1. El mensaje user coloca un bloque text en índice 0 antes de tool_result tu_1 en índice 1, provocando HTTP 400 invalid_request_error."
    },
    fragmented: {
      id: "fragmented",
      shortLabel: "(c) Anti-patrón fragmentado",
      badge: "400",
      tone: "err",
      title: "Anti-patrón fragmentado: dividir resultados paralelos en múltiples mensajes user",
      desc: "El asistente emite tu_1 y tu_2. Enviar user #1 solo con tu_1 y user #2 solo con tu_2 deja a tu_2 sin respuesta en el turno inmediato y produce dos turnos user consecutivos inválidos."
    }
  };

  // Estado en memoria por instancia para sobrevivir a re-renders con innerHTML
  const tabByInstance = Object.create(null);
  const optsByInstance = Object.create(null);
  const boundRoots = typeof WeakSet !== "undefined" ? new WeakSet() : null;

  function normalizeInstanceId(id) {
    if (typeof id === "string" && id.trim().length > 0) {
      return id.trim();
    }
    return "default";
  }

  function isValidTab(tab) {
    return typeof tab === "string" && TABS.indexOf(tab) !== -1;
  }

  function sanitizeDomId(str) {
    return String(str).replace(/[^a-zA-Z0-9_-]/g, "_");
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getTab(id) {
    const key = normalizeInstanceId(id);
    const stored = tabByInstance[key];
    return isValidTab(stored) ? stored : "bundled";
  }

  function setTab(id, tab) {
    const key = normalizeInstanceId(id);
    if (isValidTab(tab)) {
      tabByInstance[key] = tab;
    } else if (!isValidTab(tabByInstance[key])) {
      tabByInstance[key] = "bundled";
    }
    return tabByInstance[key];
  }

  function buildSvgBundled(safeId) {
    const m = TAB_META.bundled;
    const arrId = "cv-arr-ok-" + safeId;
    return [
      '<svg class="cv-svg" viewBox="0 0 820 330" role="img"',
      ' aria-labelledby="cv-svg-t-' + safeId + ' cv-svg-d-' + safeId + '"',
      ' xmlns="http://www.w3.org/2000/svg">',
      '  <title id="cv-svg-t-' + safeId + '">' + escapeHtml(m.title) + "</title>",
      '  <desc id="cv-svg-d-' + safeId + '">' + escapeHtml(m.desc) + "</desc>",
      "  <defs>",
      '    <marker id="' + arrId + '" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">',
      '      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--success)"/>',
      "    </marker>",
      "  </defs>",

      // Fondo del lienzo
      '  <rect x="1" y="1" width="818" height="328" rx="12" fill="var(--bg-code)" stroke="var(--border-strong)" stroke-width="1"/>',

      // Banda superior de estado (dentro del SVG, sin split attention)
      '  <rect x="18" y="14" width="224" height="26" rx="13" fill="var(--success)" fill-opacity="0.18" stroke="var(--success)" stroke-width="1"/>',
      '  <text x="130" y="31" text-anchor="middle" font-family="var(--font-mono)" font-size="11.5" font-weight="700" fill="var(--success)">HTTP 200 OK · CONTRATO VÁLIDO</text>',
      '  <text x="256" y="31" font-family="var(--font-sans)" font-size="12" fill="var(--text-secondary)">1 turno assistant (2 tool_use) → 1 único turno user (tool_result primero)</text>',

      // Caja izquierda: assistant
      '  <rect x="18" y="56" width="292" height="196" rx="10" fill="var(--bg-elevated)" stroke="var(--border-strong)" stroke-width="1.2"/>',
      '  <rect x="18" y="56" width="292" height="34" rx="10" fill="var(--accent)" fill-opacity="0.14"/>',
      '  <text x="32" y="77" font-family="var(--font-mono)" font-size="12.5" font-weight="700" fill="var(--accent)">role: "assistant"</text>',
      '  <text x="296" y="77" text-anchor="end" font-family="var(--font-mono)" font-size="10.5" fill="var(--text-muted)">stop_reason: "tool_use"</text>',

      // Bloque assistant [0]
      '  <rect x="30" y="102" width="268" height="62" rx="8" fill="var(--bg-code)" stroke="var(--accent)" stroke-opacity="0.55" stroke-width="1"/>',
      '  <text x="42" y="122" font-family="var(--font-mono)" font-size="11.5" font-weight="700" fill="var(--text-primary)">[0] type: "tool_use"</text>',
      '  <text x="42" y="140" font-family="var(--font-mono)" font-size="11" fill="var(--accent)">id: "tu_1"</text>',
      '  <text x="132" y="140" font-family="var(--font-mono)" font-size="11" fill="var(--text-secondary)">name: "get_order"</text>',
      '  <text x="42" y="156" font-family="var(--font-mono)" font-size="10.5" fill="var(--text-muted)">input: { "order_id": "ORD-42" }</text>',

      // Bloque assistant [1]
      '  <rect x="30" y="176" width="268" height="62" rx="8" fill="var(--bg-code)" stroke="var(--accent)" stroke-opacity="0.55" stroke-width="1"/>',
      '  <text x="42" y="196" font-family="var(--font-mono)" font-size="11.5" font-weight="700" fill="var(--text-primary)">[1] type: "tool_use"</text>',
      '  <text x="42" y="214" font-family="var(--font-mono)" font-size="11" fill="var(--accent)">id: "tu_2"</text>',
      '  <text x="132" y="214" font-family="var(--font-mono)" font-size="11" fill="var(--text-secondary)">name: "get_stock"</text>',
      '  <text x="42" y="230" font-family="var(--font-mono)" font-size="10.5" fill="var(--text-muted)">input: { "sku": "SKU-99" }</text>',

      // Flecha verde hacia el turno user único
      '  <line x1="316" y1="154" x2="394" y2="154" stroke="var(--success)" stroke-width="2.5" marker-end="url(#' + arrId + ')"/>',
      '  <rect x="314" y="114" width="82" height="28" rx="6" fill="var(--success)" fill-opacity="0.14" stroke="var(--success)" stroke-opacity="0.5" stroke-width="1"/>',
      '  <text x="355" y="132" text-anchor="middle" font-family="var(--font-mono)" font-size="10.5" font-weight="700" fill="var(--success)">2/2 IDs</text>',
      '  <text x="355" y="174" text-anchor="middle" font-family="var(--font-sans)" font-size="10.5" fill="var(--text-muted)">turno</text>',
      '  <text x="355" y="187" text-anchor="middle" font-family="var(--font-sans)" font-size="10.5" fill="var(--text-muted)">inmediato</text>',

      // Caja derecha: 1 único mensaje user
      '  <rect x="404" y="56" width="398" height="196" rx="10" fill="var(--bg-elevated)" stroke="var(--success)" stroke-width="1.5"/>',
      '  <rect x="404" y="56" width="398" height="34" rx="10" fill="var(--success)" fill-opacity="0.14"/>',
      '  <text x="418" y="77" font-family="var(--font-mono)" font-size="12.5" font-weight="700" fill="var(--success)">role: "user" (1 único mensaje)</text>',
      '  <text x="790" y="77" text-anchor="end" font-family="var(--font-mono)" font-size="10.5" fill="var(--text-secondary)">content[3]</text>',

      // Bloque user [0] tool_result tu_1
      '  <rect x="416" y="100" width="374" height="42" rx="7" fill="var(--success)" fill-opacity="0.10" stroke="var(--success)" stroke-width="1"/>',
      '  <text x="428" y="118" font-family="var(--font-mono)" font-size="11.5" font-weight="700" fill="var(--text-primary)">[0] tool_result</text>',
      '  <text x="556" y="118" font-family="var(--font-mono)" font-size="11" fill="var(--success)">tool_use_id: "tu_1"</text>',
      '  <text x="428" y="134" font-family="var(--font-mono)" font-size="10.5" fill="var(--text-secondary)">content: "{ status: \'paid\' }"</text>',
      '  <rect x="734" y="109" width="46" height="22" rx="5" fill="var(--success)" fill-opacity="0.22"/>',
      '  <text x="757" y="124" text-anchor="middle" font-family="var(--font-mono)" font-size="10" font-weight="700" fill="var(--success)">OK</text>',

      // Bloque user [1] tool_result tu_2
      '  <rect x="416" y="150" width="374" height="42" rx="7" fill="var(--success)" fill-opacity="0.10" stroke="var(--success)" stroke-width="1"/>',
      '  <text x="428" y="168" font-family="var(--font-mono)" font-size="11.5" font-weight="700" fill="var(--text-primary)">[1] tool_result</text>',
      '  <text x="556" y="168" font-family="var(--font-mono)" font-size="11" fill="var(--success)">tool_use_id: "tu_2"</text>',
      '  <text x="428" y="184" font-family="var(--font-mono)" font-size="10.5" fill="var(--text-secondary)">content: "{ available: 14 }"</text>',
      '  <rect x="734" y="159" width="46" height="22" rx="5" fill="var(--success)" fill-opacity="0.22"/>',
      '  <text x="757" y="174" text-anchor="middle" font-family="var(--font-mono)" font-size="10" font-weight="700" fill="var(--success)">OK</text>',

      // Bloque user [2] text opcional al final
      '  <rect x="416" y="200" width="374" height="40" rx="7" fill="var(--info)" fill-opacity="0.10" stroke="var(--info)" stroke-opacity="0.6" stroke-width="1"/>',
      '  <text x="428" y="217" font-family="var(--font-mono)" font-size="11.5" font-weight="700" fill="var(--text-primary)">[2] text</text>',
      '  <text x="504" y="217" font-family="var(--font-mono)" font-size="11" fill="var(--info)">"Resume prioridad y stock"</text>',
      '  <text x="428" y="232" font-family="var(--font-sans)" font-size="10.5" fill="var(--text-secondary)">Bloque text permitido únicamente después de todos los tool_result</text>',

      // Callout inferior integrado
      '  <rect x="18" y="266" width="784" height="48" rx="9" fill="var(--success)" fill-opacity="0.10" stroke="var(--success)" stroke-opacity="0.55" stroke-width="1"/>',
      '  <text x="32" y="286" font-family="var(--font-mono)" font-size="11.5" font-weight="700" fill="var(--success)">REGLA DE ORO · EMPAREJAMIENTO EN LOTE</text>',
      '  <text x="32" y="304" font-family="var(--font-sans)" font-size="12" fill="var(--text-primary)">Todos los tool_use pendientes se responden juntos en el siguiente turno user, con tool_result[0..N-1] antes de cualquier text.</text>',
      "</svg>"
    ].join("\n");
  }

  function buildSvgTextFirst(safeId) {
    const m = TAB_META["text-first"];
    const arrId = "cv-arr-err-" + safeId;
    return [
      '<svg class="cv-svg" viewBox="0 0 820 330" role="img"',
      ' aria-labelledby="cv-svg-t-' + safeId + ' cv-svg-d-' + safeId + '"',
      ' xmlns="http://www.w3.org/2000/svg">',
      '  <title id="cv-svg-t-' + safeId + '">' + escapeHtml(m.title) + "</title>",
      '  <desc id="cv-svg-d-' + safeId + '">' + escapeHtml(m.desc) + "</desc>",
      "  <defs>",
      '    <marker id="' + arrId + '" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">',
      '      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--danger)"/>',
      "    </marker>",
      "  </defs>",

      // Fondo
      '  <rect x="1" y="1" width="818" height="328" rx="12" fill="var(--bg-code)" stroke="var(--border-strong)" stroke-width="1"/>',

      // Banda superior de estado
      '  <rect x="18" y="14" width="234" height="26" rx="13" fill="var(--danger)" fill-opacity="0.18" stroke="var(--danger)" stroke-width="1"/>',
      '  <text x="135" y="31" text-anchor="middle" font-family="var(--font-mono)" font-size="11.5" font-weight="700" fill="var(--danger)">HTTP 400 · ORDEN INVÁLIDO</text>',
      '  <text x="266" y="31" font-family="var(--font-sans)" font-size="12" fill="var(--text-secondary)">El bloque text aparece en [0] antes del tool_result requerido</text>',

      // Caja izquierda: assistant con tu_1
      '  <rect x="18" y="56" width="276" height="184" rx="10" fill="var(--bg-elevated)" stroke="var(--border-strong)" stroke-width="1.2"/>',
      '  <rect x="18" y="56" width="276" height="34" rx="10" fill="var(--accent)" fill-opacity="0.14"/>',
      '  <text x="32" y="77" font-family="var(--font-mono)" font-size="12.5" font-weight="700" fill="var(--accent)">role: "assistant"</text>',
      '  <text x="282" y="77" text-anchor="end" font-family="var(--font-mono)" font-size="10.5" fill="var(--text-muted)">stop_reason: "tool_use"</text>',

      '  <rect x="30" y="114" width="252" height="78" rx="8" fill="var(--bg-code)" stroke="var(--accent)" stroke-opacity="0.55" stroke-width="1"/>',
      '  <text x="42" y="136" font-family="var(--font-mono)" font-size="11.5" font-weight="700" fill="var(--text-primary)">[0] type: "tool_use"</text>',
      '  <text x="42" y="156" font-family="var(--font-mono)" font-size="11.5" fill="var(--accent)">id: "tu_1"</text>',
      '  <text x="130" y="156" font-family="var(--font-mono)" font-size="11" fill="var(--text-secondary)">name: "get_order"</text>',
      '  <text x="42" y="176" font-family="var(--font-mono)" font-size="10.5" fill="var(--text-muted)">Espera tool_result(tu_1) en [0]</text>',

      // Flecha roja punteada
      '  <line x1="300" y1="148" x2="384" y2="148" stroke="var(--danger)" stroke-width="2.5" stroke-dasharray="6 4" marker-end="url(#' + arrId + ')"/>',
      '  <rect x="304" y="108" width="76" height="26" rx="6" fill="var(--danger)" fill-opacity="0.18" stroke="var(--danger)" stroke-width="1"/>',
      '  <text x="342" y="125" text-anchor="middle" font-family="var(--font-mono)" font-size="11" font-weight="700" fill="var(--danger)">400 ERR</text>',
      '  <text x="342" y="170" text-anchor="middle" font-family="var(--font-sans)" font-size="10.5" fill="var(--danger)">rechazado</text>',

      // Caja derecha: user con text en [0] resaltado en rojo
      '  <rect x="394" y="56" width="408" height="184" rx="10" fill="var(--bg-elevated)" stroke="var(--danger)" stroke-width="1.6"/>',
      '  <rect x="394" y="56" width="408" height="34" rx="10" fill="var(--danger)" fill-opacity="0.14"/>',
      '  <text x="408" y="77" font-family="var(--font-mono)" font-size="12.5" font-weight="700" fill="var(--danger)">role: "user" (orden roto)</text>',
      '  <text x="790" y="77" text-anchor="end" font-family="var(--font-mono)" font-size="10.5" fill="var(--text-secondary)">content[2]</text>',

      // Bloque [0] text resaltado en rojo
      '  <rect x="406" y="102" width="384" height="58" rx="8" fill="var(--danger)" fill-opacity="0.18" stroke="var(--danger)" stroke-width="1.6"/>',
      '  <text x="418" y="122" font-family="var(--font-mono)" font-size="12" font-weight="700" fill="var(--danger)">[0] type: "text"</text>',
      '  <rect x="668" y="109" width="112" height="22" rx="5" fill="var(--danger)" fill-opacity="0.28"/>',
      '  <text x="724" y="124" text-anchor="middle" font-family="var(--font-mono)" font-size="10" font-weight="700" fill="var(--danger)">ILEGAL EN [0]</text>',
      '  <text x="418" y="144" font-family="var(--font-mono)" font-size="11" fill="var(--text-primary)">text: "Aquí tienes el resultado de la consulta:"</text>',

      // Bloque [1] tool_result desplazado
      '  <rect x="406" y="170" width="384" height="56" rx="8" fill="var(--bg-code)" stroke="var(--warning)" stroke-dasharray="4 3" stroke-width="1.2"/>',
      '  <text x="418" y="191" font-family="var(--font-mono)" font-size="11.5" font-weight="700" fill="var(--text-primary)">[1] type: "tool_result"</text>',
      '  <text x="588" y="191" font-family="var(--font-mono)" font-size="11" fill="var(--warning)">tool_use_id: "tu_1"</text>',
      '  <text x="418" y="211" font-family="var(--font-sans)" font-size="11" fill="var(--warning)">Llega tarde: quedó detrás de un bloque text en el mismo content[]</text>',

      // Callout de error HTTP 400 integrado
      '  <rect x="18" y="254" width="784" height="62" rx="9" fill="var(--danger)" fill-opacity="0.12" stroke="var(--danger)" stroke-width="1.2"/>',
      '  <text x="32" y="276" font-family="var(--font-mono)" font-size="11.5" font-weight="700" fill="var(--danger)">HTTP 400 invalid_request_error: tool_result must precede text / match immediately</text>',
      '  <text x="32" y="298" font-family="var(--font-sans)" font-size="12" fill="var(--text-primary)">Solución: mueve [tool_result(tu_1)] al índice [0] y deja cualquier instrucción o comentario text después de los tool_result.</text>',
      "</svg>"
    ].join("\n");
  }

  function buildSvgFragmented(safeId) {
    const m = TAB_META.fragmented;
    const arrId = "cv-arr-warn-" + safeId;
    return [
      '<svg class="cv-svg" viewBox="0 0 820 330" role="img"',
      ' aria-labelledby="cv-svg-t-' + safeId + ' cv-svg-d-' + safeId + '"',
      ' xmlns="http://www.w3.org/2000/svg">',
      '  <title id="cv-svg-t-' + safeId + '">' + escapeHtml(m.title) + "</title>",
      '  <desc id="cv-svg-d-' + safeId + '">' + escapeHtml(m.desc) + "</desc>",
      "  <defs>",
      '    <marker id="' + arrId + '" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">',
      '      <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--warning)"/>',
      "    </marker>",
      "  </defs>",

      // Fondo
      '  <rect x="1" y="1" width="818" height="328" rx="12" fill="var(--bg-code)" stroke="var(--border-strong)" stroke-width="1"/>',

      // Banda superior de estado
      '  <rect x="18" y="14" width="268" height="26" rx="13" fill="var(--danger)" fill-opacity="0.18" stroke="var(--danger)" stroke-width="1"/>',
      '  <text x="152" y="31" text-anchor="middle" font-family="var(--font-mono)" font-size="11.5" font-weight="700" fill="var(--danger)">HTTP 400 · ANTI-PATRÓN FRAGMENTADO</text>',
      '  <text x="300" y="31" font-family="var(--font-sans)" font-size="12" fill="var(--text-secondary)">Partir resultados paralelos en 2 mensajes user rompe el protocolo</text>',

      // Caja izquierda: assistant con tu_1 y tu_2
      '  <rect x="18" y="56" width="256" height="184" rx="10" fill="var(--bg-elevated)" stroke="var(--border-strong)" stroke-width="1.2"/>',
      '  <rect x="18" y="56" width="256" height="34" rx="10" fill="var(--accent)" fill-opacity="0.14"/>',
      '  <text x="32" y="77" font-family="var(--font-mono)" font-size="12.5" font-weight="700" fill="var(--accent)">role: "assistant"</text>',
      '  <text x="262" y="77" text-anchor="end" font-family="var(--font-mono)" font-size="10.5" fill="var(--text-muted)">2 tool_use</text>',

      '  <rect x="30" y="102" width="232" height="58" rx="8" fill="var(--bg-code)" stroke="var(--accent)" stroke-opacity="0.55" stroke-width="1"/>',
      '  <text x="42" y="123" font-family="var(--font-mono)" font-size="11.5" font-weight="700" fill="var(--text-primary)">[0] tool_use</text>',
      '  <text x="42" y="143" font-family="var(--font-mono)" font-size="11" fill="var(--accent)">id: "tu_1"</text>',
      '  <text x="128" y="143" font-family="var(--font-mono)" font-size="10.5" fill="var(--text-muted)">get_order</text>',

      '  <rect x="30" y="170" width="232" height="58" rx="8" fill="var(--danger)" fill-opacity="0.10" stroke="var(--danger)" stroke-width="1.3"/>',
      '  <text x="42" y="191" font-family="var(--font-mono)" font-size="11.5" font-weight="700" fill="var(--text-primary)">[1] tool_use</text>',
      '  <text x="42" y="211" font-family="var(--font-mono)" font-size="11" fill="var(--danger)">id: "tu_2"</text>',
      '  <text x="118" y="211" font-family="var(--font-sans)" font-size="10.5" font-weight="700" fill="var(--danger)">sin respuesta en #1</text>',

      // Flecha parcial hacia user #1
      '  <line x1="280" y1="112" x2="342" y2="96" stroke="var(--warning)" stroke-width="2.2" marker-end="url(#' + arrId + ')"/>',
      '  <text x="311" y="92" text-anchor="middle" font-family="var(--font-mono)" font-size="10" font-weight="700" fill="var(--warning)">solo tu_1</text>',

      // Línea rota hacia user #2
      '  <line x1="280" y1="198" x2="344" y2="202" stroke="var(--danger)" stroke-width="2" stroke-dasharray="4 4"/>',
      '  <text x="312" y="218" text-anchor="middle" font-family="var(--font-mono)" font-size="10" font-weight="700" fill="var(--danger)">tarde ✕</text>',

      // Derecha arriba: user #1 (incompleto)
      '  <rect x="352" y="56" width="450" height="74" rx="10" fill="var(--bg-elevated)" stroke="var(--warning)" stroke-width="1.4"/>',
      '  <rect x="352" y="56" width="450" height="28" rx="10" fill="var(--warning)" fill-opacity="0.14"/>',
      '  <text x="366" y="74" font-family="var(--font-mono)" font-size="11.5" font-weight="700" fill="var(--warning)">role: "user" (#1 · turno inmediato incompleto)</text>',
      '  <rect x="364" y="92" width="248" height="28" rx="6" fill="var(--bg-code)" stroke="var(--border-strong)" stroke-width="1"/>',
      '  <text x="374" y="110" font-family="var(--font-mono)" font-size="11" fill="var(--text-primary)">[0] tool_result(tu_1)</text>',
      '  <rect x="624" y="92" width="166" height="28" rx="6" fill="var(--danger)" fill-opacity="0.18" stroke="var(--danger)" stroke-width="1"/>',
      '  <text x="707" y="110" text-anchor="middle" font-family="var(--font-mono)" font-size="10.5" font-weight="700" fill="var(--danger)">FALTA tu_2 AQUÍ</text>',

      // Conector inválido entre user #1 y user #2
      '  <line x1="577" y1="130" x2="577" y2="166" stroke="var(--danger)" stroke-width="2" stroke-dasharray="3 3"/>',
      '  <rect x="404" y="136" width="346" height="24" rx="12" fill="var(--danger)" fill-opacity="0.20" stroke="var(--danger)" stroke-width="1"/>',
      '  <text x="577" y="152" text-anchor="middle" font-family="var(--font-mono)" font-size="10.5" font-weight="700" fill="var(--danger)">✕ 2 TURNOS user CONSECUTIVOS INVÁLIDOS</text>',

      // Derecha abajo: user #2 (inválido)
      '  <rect x="352" y="166" width="450" height="74" rx="10" fill="var(--bg-elevated)" stroke="var(--danger)" stroke-width="1.5"/>',
      '  <rect x="352" y="166" width="450" height="28" rx="10" fill="var(--danger)" fill-opacity="0.14"/>',
      '  <text x="366" y="184" font-family="var(--font-mono)" font-size="11.5" font-weight="700" fill="var(--danger)">role: "user" (#2 · mensaje separado ilegal)</text>',
      '  <rect x="364" y="202" width="248" height="28" rx="6" fill="var(--bg-code)" stroke="var(--danger)" stroke-opacity="0.7" stroke-width="1"/>',
      '  <text x="374" y="220" font-family="var(--font-mono)" font-size="11" fill="var(--text-primary)">[0] tool_result(tu_2)</text>',
      '  <rect x="624" y="202" width="166" height="28" rx="6" fill="var(--danger)" fill-opacity="0.18" stroke="var(--danger)" stroke-width="1"/>',
      '  <text x="707" y="220" text-anchor="middle" font-family="var(--font-mono)" font-size="10.5" font-weight="700" fill="var(--danger)">TURNO RECHAZADO</text>',

      // Callout inferior integrado
      '  <rect x="18" y="254" width="784" height="62" rx="9" fill="var(--danger)" fill-opacity="0.12" stroke="var(--danger)" stroke-width="1.2"/>',
      '  <text x="32" y="276" font-family="var(--font-mono)" font-size="11.5" font-weight="700" fill="var(--danger)">DOBLE VIOLACIÓN: tu_2 sin respuesta en el turno inmediato + roles user consecutivos</text>',
      '  <text x="32" y="298" font-family="var(--font-sans)" font-size="12" fill="var(--text-primary)">Solución: espera a completar todas las llamadas paralelas y envía [tool_result(tu_1), tool_result(tu_2)] en un solo mensaje user.</text>',
      "</svg>"
    ].join("\n");
  }

  function renderDiagramSvg(tab, safeId) {
    if (tab === "text-first") {
      return buildSvgTextFirst(safeId);
    }
    if (tab === "fragmented") {
      return buildSvgFragmented(safeId);
    }
    return buildSvgBundled(safeId);
  }

  function buildInnerHtml(instanceId, activeTab, cfg) {
    const safeId = sanitizeDomId(instanceId);
    const escId = escapeHtml(instanceId);
    const showHeader = cfg.showHeader;
    const titleText = cfg.title || "Contrato Messages API: tool_use / tool_result";

    const headerHtml = showHeader
      ? [
          '<div class="cv-header">',
          '  <div class="cv-header-main">',
          '    <h4 class="cv-title">' + escapeHtml(titleText) + "</h4>",
          '    <p class="cv-subtitle">Compara el emparejamiento válido en lote frente a los dos errores HTTP 400 más frecuentes en D1.</p>',
          "  </div>",
          "</div>"
        ].join("\n")
      : "";

    const tabsHtml = TABS.map(function (tabId) {
      const meta = TAB_META[tabId];
      const isSelected = tabId === activeTab;
      const badgeClass = meta.tone === "ok" ? "cv-badge-ok" : "cv-badge-err";
      return [
        '<button type="button"',
        ' class="cv-tab' + (isSelected ? " is-active" : "") + '"',
        ' role="tab"',
        ' id="cv-tab-' + safeId + "-" + tabId + '"',
        ' aria-selected="' + (isSelected ? "true" : "false") + '"',
        ' aria-controls="cv-panel-' + safeId + '"',
        ' tabindex="' + (isSelected ? "0" : "-1") + '"',
        ' data-cv-tab="' + tabId + '"',
        ' data-cv-instance="' + escId + '">',
        '  <span class="cv-tab-label">' + escapeHtml(meta.shortLabel) + "</span>",
        '  <span class="cv-tab-badge ' + badgeClass + '">' + escapeHtml(meta.badge) + "</span>",
        "</button>"
      ].join("");
    }).join("\n");

    const panelHtml = [
      '<div class="cv-panel"',
      ' role="tabpanel"',
      ' id="cv-panel-' + safeId + '"',
      ' aria-labelledby="cv-tab-' + safeId + "-" + activeTab + '"',
      ' data-cv-panel="' + activeTab + '">',
      '  <div class="cv-svg-frame">',
      renderDiagramSvg(activeTab, safeId),
      "  </div>",
      "</div>"
    ].join("\n");

    return [
      headerHtml,
      '<div class="cv-tablist" role="tablist" aria-label="Casos del contrato tool_use y tool_result">',
      tabsHtml,
      "</div>",
      panelHtml
    ].join("\n");
  }

  function renderHtml(opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const instanceId = normalizeInstanceId(o.instanceId);
    const compact = Boolean(o.compact);
    const showHeader = typeof o.showHeader === "boolean" ? o.showHeader : !compact;
    const title = typeof o.title === "string" && o.title.trim() ? o.title.trim() : "";

    if (!isValidTab(tabByInstance[instanceId])) {
      tabByInstance[instanceId] = isValidTab(o.initialTab) ? o.initialTab : "bundled";
    }

    const cfg = { compact: compact, showHeader: showHeader, title: title };
    optsByInstance[instanceId] = cfg;

    const activeTab = tabByInstance[instanceId];
    const classes = "cv-root" + (compact ? " cv-compact" : "");

    return [
      '<section class="' + classes + '" data-cv-root="' + escapeHtml(instanceId) + '">',
      buildInnerHtml(instanceId, activeTab, cfg),
      "</section>"
    ].join("\n");
  }

  function findWrapper(rootEl, instanceId, triggerEl) {
    if (triggerEl && typeof triggerEl.closest === "function") {
      const nearest = triggerEl.closest("[data-cv-root]");
      if (nearest && nearest.getAttribute("data-cv-root") === instanceId) {
        return nearest;
      }
    }
    if (rootEl && typeof rootEl.querySelectorAll === "function") {
      const nodes = rootEl.querySelectorAll("[data-cv-root]");
      for (let i = 0; i < nodes.length; i += 1) {
        if (nodes[i].getAttribute("data-cv-root") === instanceId) {
          return nodes[i];
        }
      }
    }
    return null;
  }

  function switchTabInWrapper(rootEl, instanceId, nextTab, triggerEl, shouldFocus) {
    const resolvedTab = setTab(instanceId, nextTab);
    const wrapper = findWrapper(rootEl, instanceId, triggerEl);
    if (!wrapper) return;

    const cfg = optsByInstance[instanceId] || {
      compact: wrapper.classList.contains("cv-compact"),
      showHeader: !wrapper.classList.contains("cv-compact"),
      title: ""
    };

    wrapper.innerHTML = buildInnerHtml(instanceId, resolvedTab, cfg);

    if (shouldFocus) {
      const nextBtn = wrapper.querySelector('[data-cv-tab="' + resolvedTab + '"]');
      if (nextBtn && typeof nextBtn.focus === "function") {
        nextBtn.focus();
      }
    }
  }

  function bind(rootEl) {
    if (!rootEl || typeof rootEl.addEventListener !== "function") return;

    if (boundRoots) {
      if (boundRoots.has(rootEl)) return;
      boundRoots.add(rootEl);
    } else if (rootEl.__cvBound) {
      return;
    } else {
      rootEl.__cvBound = true;
    }

    rootEl.addEventListener("click", function (ev) {
      const target = ev.target && typeof ev.target.closest === "function"
        ? ev.target.closest("[data-cv-tab]")
        : null;
      if (!target || !rootEl.contains(target)) return;

      const tab = target.getAttribute("data-cv-tab");
      const instanceId = normalizeInstanceId(target.getAttribute("data-cv-instance"));
      if (!isValidTab(tab)) return;

      switchTabInWrapper(rootEl, instanceId, tab, target, true);
    });

    rootEl.addEventListener("keydown", function (ev) {
      const target = ev.target && typeof ev.target.closest === "function"
        ? ev.target.closest("[data-cv-tab]")
        : null;
      if (!target || !rootEl.contains(target)) return;

      const key = ev.key;
      if (key !== "ArrowLeft" && key !== "ArrowRight" && key !== "Home" && key !== "End") {
        return;
      }

      const currentTab = target.getAttribute("data-cv-tab");
      const currentIdx = TABS.indexOf(currentTab);
      if (currentIdx === -1) return;

      ev.preventDefault();

      let nextIdx = currentIdx;
      if (key === "ArrowRight") {
        nextIdx = (currentIdx + 1) % TABS.length;
      } else if (key === "ArrowLeft") {
        nextIdx = (currentIdx - 1 + TABS.length) % TABS.length;
      } else if (key === "Home") {
        nextIdx = 0;
      } else if (key === "End") {
        nextIdx = TABS.length - 1;
      }

      const instanceId = normalizeInstanceId(target.getAttribute("data-cv-instance"));
      switchTabInWrapper(rootEl, instanceId, TABS[nextIdx], target, true);
    });
  }

  window.CCARFContractViewer = {
    renderHtml: renderHtml,
    bind: bind,
    getTab: getTab,
    setTab: setTab,
    TABS: TABS
  };
})();
