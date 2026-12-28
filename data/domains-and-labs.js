/* ============================================================================
 * CCAR-F Study Studio — Datos Maestros de Dominios, Escenarios, Tácticas y Retos
 * Fuente: Guía de estudio CCAR-F local + Especificación oficial Anthropic
 * Global expuesto: window.CCARF_DATA
 * ============================================================================ */

(function () {
  "use strict";

  const CCARF_DATA = {
    examMeta: {
      code: "CCAR-F",
      name: "Claude Certified Architect – Foundations",
      questions: 60,
      durationMinutes: 120,
      scaleMin: 100,
      scaleMax: 1000,
      passingScore: 720,
      scenariosSelected: 4,
      totalScenarios: 6,
      allowPause: false,
      tagline:
        "Evalúa criterio arquitectónico en producción sobre 4 de 6 escenarios oficiales; no memorización de campos de API."
    },

    domains: [
      {
        id: "D1",
        code: "D1",
        labId: "lab-d1",
        title: "Arquitectura Agéntica y Orquestación",
        officialTitle: "Agentic Architecture & Orchestration",
        weight: 27,
        colorVar: "--d1-color",
        summary:
          "Es el dominio con mayor peso del examen (27%). Cubre el ciclo completo de ejecución agéntica con Claude: ramificación exacta por stop_reason, ejecución paralela de client tools vs server tools, descomposición de sistemas multi-agente en DAGs y reanudación mediante estado persistente.",
        taskStatements: [
          "Orquestar loops agénticos seguros inspeccionando stop_reason (tool_use, pause_turn, max_tokens, end_turn) sin asumir que el fin del turno equivale al objetivo cumplido.",
          "Ejecutar múltiples tool_use en paralelo dentro de un mismo turno devolviendo todos los tool_result en un único mensaje user.",
          "Diferenciar el protocolo de client tools (ejecutadas por tu harness) frente a server tools (ejecutadas por Anthropic con pause_turn).",
          "Descomponer flujos complejos en arquitecturas Coordinador-Subagentes y DAGs con dependencias explícitas, permisos mínimos y checkpointing."
        ],
        goldenRules: [
          "Cuando Claude emite varios tool_use en un mismo turno, devuelve TODOS los tool_result en UN SOLO mensaje user. El historial actúa como ejemplo few-shot permanente: dividir los resultados en múltiples mensajes user entrena a Claude para hacer solo una llamada por turno.",
          "Ramifica siempre según stop_reason: tool_use → ejecuta tus client tools y responde con tool_result; pause_turn → una server tool pausó un turno largo, así que reenvía la conversación dejando el mensaje assistant pausado al final, sin modificarlo y SIN añadir tool_result ni 'Continue'; max_tokens dentro de un tool_use → esa llamada truncada nunca existió, descártala y reintenta con mayor max_tokens.",
          "Una condición de parada satisfecha NO garantiza un objetivo de negocio cumplido. Un agente puede detenerse por un criterio más débil; valida siempre el resultado real fuera del loop agéntico.",
          "Descompón por responsabilidad (separation of concerns) cuando cambian las capacidades y los inputs (ej. investigación vs redacción). El orquestador coordina el flujo y NO redacta contenido final.",
          "Modela subtareas con dependencias explícitas como un DAG: el orquestador lanza en paralelo nodos independientes y ejecuta en secuencia solo los que dependen de resultados previos.",
          "Asigna a cada subagente únicamente las tools estrictamente necesarias para su rol y persiste checkpoints intermedios para reanudar tras un fallo sin reiniciar todo el pipeline.",
          "Los subagentes arrancan en contexto fresco aislado sin el historial de la conversación padre: delegar con frases implícitas ('aplica el plan acordado') falla si el orquestador no pasa el plan, restricciones y artefactos explícitamente en el prompt de delegación.",
          "Elige el patrón canónico según el determinismo del flujo: Workflow + Router cuando la gran mayoría (~92%) de trazas sigue pasos fijos; Orchestrator-Workers cuando el conjunto de subtareas/archivos no se conoce a priori (frente a Parallelization/Sectioning fijo); y Evaluator-Optimizer para refinamiento iterativo con rúbrica explícita.",
          "Centraliza la propiedad del estado mutable en el Orquestador para evitar escrituras concurrentes directas de subagentes sobre bases de datos compartidas, y aplica reglas de effort-scaling en el Lead Agent para ajustar número de subagentes y presupuesto de tools según la complejidad."
        ],
        extraFocus: [
          "Emitir múltiples llamadas a tools en un único turno para ejecutar subtareas independientes en paralelo y reducir latencia total.",
          "Configurar subagentes con restricciones de tools, contexto fresco aislado (pasando el plan explícito al delegar) y system prompts dedicados que mantengan a cada uno en su rol.",
          "Diseñar persistencia de estado (checkpointing), propiedad única de estado en el Orquestador y degradación elegante (agregar resultados parciales señalizando qué sub-query hizo timeout).",
          "Elegir conscientemente entre Workflow + Router, Orchestrator-Workers, Sectioning paralelo y Evaluator-Optimizer aplicando effort-scaling para balancear cobertura, latencia y coste."
        ],
        officialDocs: [
          {
            title: "Building effective agents",
            url: "https://www.anthropic.com/engineering/building-effective-agents",
            topic: "Patrones agénticos, workflows vs agentes autónomos"
          },
          {
            title: "How we built our multi-agent research system",
            url: "https://www.anthropic.com/engineering/multi-agent-research-system",
            topic: "Coordinador-subagentes, DAG paralelo y estado"
          },
          {
            title: "How to implement tool use",
            url: "https://docs.anthropic.com/en/docs/agents-and-tools/tool-use/implement-tool-use",
            topic: "Ciclo tool_use / tool_result en paralelo"
          },
          {
            title: "Handling stop reasons",
            url: "https://docs.anthropic.com/en/api/handling-stop-reasons",
            topic: "tool_use, pause_turn, max_tokens y end_turn"
          },
          {
            title: "Server tools (Web Search & Code Execution)",
            url: "https://docs.anthropic.com/en/docs/agents-and-tools/tool-use/web-search-tool",
            topic: "server_tool_use y reanudación con pause_turn"
          },
          {
            title: "Subagents in the Agent SDK",
            url: "https://docs.anthropic.com/en/docs/claude-code/sub-agents",
            topic: "Aislamiento de contexto y permisos por subagente"
          }
        ]
      },
      {
        id: "D2",
        code: "D2",
        labId: "lab-d2",
        title: "Diseño de Tools e Integración MCP",
        officialTitle: "Tool Design & MCP Integration",
        weight: 18,
        colorVar: "--d2-color",
        summary:
          "Se centra en cómo diseñar interfaces de herramientas sin ambigüedad para agentes y cómo estructurar servidores MCP seguros: clasificación por efectos secundarios, anotaciones MCP, aislamiento estricto de scopes para impedir bypasses de auditoría y distinción entre MCP Resources y Tools.",
        taskStatements: [
          "Clasificar herramientas según sus efectos secundarios reales (observación solo lectura vs mutación destructiva) y reflejarlo en anotaciones MCP.",
          "Garantizar scopes de herramientas disjuntos entre orquestador y subagentes auditados para evitar rutas de bypass.",
          "Diseñar descripciones claras, contratos sin solapamiento y namespacing consistente al conectar múltiples servidores MCP.",
          "Exponer contexto estático o de solo lectura mediante MCP Resources controlados por la aplicación en lugar de sobrecargar el catálogo de Tools."
        ],
        goldenRules: [
          "Juzga siempre las tools por sus efectos secundarios: Read, Grep y Glob observan (solo lectura); Write y Edit mutan estado. La restricción 'no toques ningún archivo' impide mutaciones, NO lecturas.",
          "En MCP, las anotaciones (readOnlyHint, destructiveHint, idempotentHint, openWorldHint) viven dentro del objeto annotations como propiedad hermana de inputSchema y aplican únicamente a Tools.",
          "Mantén los scopes de tools estrictamente disjuntos: si un subagente envuelve una tool sensible (ej. process_refund) con auditoría o validación obligatoria, el orquestador NO debe tener acceso directo a esa misma tool, o podrá saltarse los controles.",
          "Da a cada tool un propósito bien delimitado y una descripción nítida; usa namespacing (ej. billing__process_refund vs crm__process_refund) cuando conviven varios servidores MCP para eliminar colisiones.",
          "MCP Resources son contexto controlado por la aplicación (resources/read); MCP Tools son acciones controladas por el modelo (tools/call). Exponer documentación o catálogos de solo lectura como Resources reduce llamadas exploratorias innecesarias.",
          "Seguridad en servidores MCP Streamable HTTP locales: exponer el servidor en 0.0.0.0 sin autenticación ni validación estricta de cabecera Origin abre la puerta a ataques de DNS rebinding desde el navegador.",
          "Estandariza parámetros ambiguos (floats libres 0–1 o strings de modelo/estrategia sin acotar) usando enums explícitos en inputSchema, marca required selectivamente y NO reenvíes notificaciones de progreso MCP (ej. '40% completado') al contexto del modelo."
        ],
        extraFocus: [
          "Detectar fugas de control cuando un orquestador y un subagente comparten la misma tool de escritura o pago.",
          "Distinguir cuándo el host/aplicación debe inyectar contexto (MCP Resource) frente a cuándo Claude debe invocar una acción dinámica (MCP Tool).",
          "Entender que readOnlyHint: true y destructiveHint: false guían al cliente MCP y al usuario en aprobaciones de seguridad sin bloquear observaciones legítimas.",
          "Prevenir DNS rebinding en MCP Streamable HTTP (vincular a 127.0.0.1, validar Origin y autenticar) y filtrar notificaciones de progreso MCP en la capa de UI/host sin contaminar el historial de Claude."
        ],
        officialDocs: [
          {
            title: "Writing effective tools for agents",
            url: "https://www.anthropic.com/engineering/writing-tools-for-agents",
            topic: "Diseño ergonómico, consolidación y descripciones"
          },
          {
            title: "Understanding MCP servers (Model Context Protocol)",
            url: "https://modelcontextprotocol.io/docs/concepts/tools",
            topic: "Tools, Resources, Prompts y anotaciones MCP"
          },
          {
            title: "Claude Code tools reference",
            url: "https://docs.anthropic.com/en/docs/claude-code/settings",
            topic: "Read/Grep/Glob vs Write/Edit/Bash y permisos"
          }
        ]
      },
      {
        id: "D3",
        code: "D3",
        labId: "lab-d3",
        title: "Configuración y Flujos de Claude Code",
        officialTitle: "Claude Code Configuration & Workflows",
        weight: 20,
        colorVar: "--d3-color",
        summary:
          "Evalúa el dominio operativo de Claude Code en monorepos y CI/CD: cascada jerárquica de archivos CLAUDE.md, descubrimiento basado en el directorio de trabajo (cwd), reglas con globs en .claude/rules/ y enforcement determinista con PreToolUse hooks (Code over Prompts).",
        taskStatements: [
          "Estructurar instrucciones por niveles usando la cascada tipo CSS de CLAUDE.md (Managed Policy, usuario, proyecto, local, rules con globs y subdirectorios con lazy-load).",
          "Controlar la carga de contexto en automatizaciones headless (claude -p) ajustando el working directory (cwd), sabiendo que no existe flag CLI para un CLAUDE.md arbitrario.",
          "Implementar controles de seguridad deterministas en PreToolUse filtrando por nombre de tool (matcher), sintaxis if o inspección de tool_input vía stdin con exit 2.",
          "Refinar hooks con falsos positivos estrechando el patrón dentro de PreToolUse sin degradar a PostToolUse ni paralizar el flujo con allowlists rígidas."
        ],
        goldenRules: [
          "Los archivos CLAUDE.md se apilan en cascada como CSS: Managed Policy → ~/.claude/CLAUDE.md → ./CLAUDE.md → ./CLAUDE.local.md → ./.claude/rules/*.md (filtrables por paths/globs) → subdirectorios anidados. Cuando hay conflicto, gana la regla más específica.",
          "Los CLAUDE.md de subdirectorios se cargan bajo demanda (lazy-load) cuando Claude lee o edita archivos dentro de esa carpeta, evitando inflar el contexto inicial del monorepo.",
          "El descubrimiento de CLAUDE.md sigue estrictamente el directorio de trabajo (cwd), incluso en ejecuciones no interactivas con claude -p. NO existe ningún flag CLI como --claude-md para apuntar a una ruta arbitraria.",
          "En hooks de Claude Code, el campo matcher filtra nombres de tools (Bash, Edit|Write), NUNCA rutas de archivo. El filtrado de rutas o argumentos se hace en el script leyendo tool_input desde stdin o usando el filtro if en sintaxis de regla de permiso (ej. Bash(rm *)).",
          "En PreToolUse: exit 0 permite la ejecución; exit 2 bloquea la tool de forma determinista y devuelve stderr a Claude como feedback accionable.",
          "Si un hook de seguridad genera falsos positivos, haz más preciso su patrón manteniendo el control en PreToolUse. Moverlo a PostToolUse deja que el comando destructivo ya se ejecute; cambiar a una allowlist rígida bloquea trabajo legítimo.",
          "CLAUDE.md es guía probabilística; los hooks son enforcement determinista (Code over Prompts). Si una regla crítica sigue incumpliéndose, muévela a un hook.",
          "Control de contexto en Claude Code: los imports @path dentro de CLAUDE.md se expanden eagerly al inicio (consumen contexto desde el turno 0), mientras que .claude/rules/*.md con frontmatter paths: cargan lazy solo al tocar rutas coincidentes; para runbooks largos ocasionales sin ruta fija usa Skills (progressive disclosure: solo su description carga al inicio).",
          "Precedencia de seguridad en hooks y permisos: un permissionDecision: \"allow\" devuelto por un hook PreToolUse NUNCA puede saltarse una regla deny explícita en settings.json (ej. Bash(git push *)). Y en hooks PostToolUse de formateo/lint usa matcher: \"Edit|Write\" (solo \"Write\" ignora ediciones de archivos existentes)."
        ],
        extraFocus: [
          "CI/CD headless con claude -p: ejecutar desde el subdirectorio correcto (cd apps/checkout && claude -p ...) cuando necesitas la configuración de ese paquete.",
          "Diferencia crítica entre matcher (regex sobre tool_name como \"Edit|Write\") y validación del payload JSON recibido por stdin (tool_input.command o tool_input.file_path).",
          "Por qué exit 2 en PreToolUse es superior a abortar el proceso entero: Claude recibe el motivo por stderr y puede autocorregirse en el siguiente paso.",
          "Elegir correctamente entre @path (eager), .claude/rules/*.md con paths: (lazy por glob) y Skills (progressive disclosure por description) para no saturar el contexto inicial."
        ],
        officialDocs: [
          {
            title: "CLAUDE.md and memory",
            url: "https://docs.anthropic.com/en/docs/claude-code/memory",
            topic: "Jerarquía en cascada, .claude/rules y lazy-load"
          },
          {
            title: "Hooks reference",
            url: "https://docs.anthropic.com/en/docs/claude-code/hooks",
            topic: "PreToolUse, PostToolUse, matcher, if y exit codes"
          },
          {
            title: "Automate actions with hooks",
            url: "https://docs.anthropic.com/en/docs/claude-code/hooks-guide",
            topic: "Guardrails deterministas sobre Bash y Edit|Write"
          },
          {
            title: "Custom subagents & Claude Code best practices",
            url: "https://docs.anthropic.com/en/docs/claude-code/best-practices",
            topic: "Flujos CI/CD, headless claude -p y subagentes"
          }
        ]
      },
      {
        id: "D4",
        code: "D4",
        labId: "lab-d4",
        title: "Prompt Engineering y Salidas Estructuradas",
        officialTitle: "Prompt Engineering & Structured Output",
        weight: 20,
        colorVar: "--d4-color",
        summary:
          "Abarca ingeniería de prompts orientada a fiabilidad y coste: cuándo usar zero-shot preciso frente a few-shot representativo, aislamiento de system prompts especializados, garantía dura de formato con Structured Outputs / strict tools / tool_choice y optimización económica con Message Batches API.",
        taskStatements: [
          "Elegir entre especificaciones zero-shot precisas (formatos estándar) y ejemplos few-shot que cubran todo el espacio de salida real (multi-label, casos vacíos, juicio ambiguo).",
          "Separar system prompts especializados por tarea en lugar de combinarlos tras flags en runtime que introducen interferencia.",
          "Garantizar invocación de tools mediante tool_choice (any o tool nombrada) y cumplimiento estricto de esquema JSON con output_config.format o strict: true.",
          "Desacoplar cargas masivas no bloqueantes hacia Message Batches API (POST /v1/messages/batches) para obtener un 50% de ahorro."
        ],
        goldenRules: [
          "Para formatos comunes y bien definidos, una especificación zero-shot precisa iguala al few-shot sin pagar tokens de ejemplos en cada llamada. Usa few-shot cuando el criterio de juicio o los bordes de clasificación no pueden expresarse en reglas claras.",
          "Los ejemplos few-shot definen el espacio de salida que el modelo cree válido. Si ningún ejemplo incluye múltiples etiquetas o listas vacías, el modelo evitará producirlos: muestra explícitamente cada variante que debe manejar.",
          "Mantén separados los system prompts especializados salvo que la deduplicación aporte una ventaja masiva. Unificarlos detrás de un flag en runtime introduce ramificación e interferencia entre tareas; los mensajes user no aíslan un system prompt compartido.",
          "Para garantizar que Claude llame a una herramienta usa tool_choice: {\"type\": \"any\"} o {\"type\": \"tool\", \"name\": \"...\"}. Para garantizar cumplimiento exacto de esquema JSON usa Structured Outputs (output_config.format) o tools con strict: true.",
          "Usa la Message Batches API (POST /v1/messages/batches) siempre que nada bloquee esperando la respuesta en tiempo real: intercambia latencia (ventana de hasta 24h, hasta 100.000 requests/lote) por un 50% de reducción de coste.",
          "Para trazabilidad auditable por frase sobre documentos de política o búsqueda, devuelve los extractos como bloques nativos search_result (con source y title) y citations habilitado, en lugar de prefijos manuales [filename] o arrays JSON ad hoc.",
          "Ante stop_reason: \"max_tokens\" truncando un tool_use (como un batch enorme save_records), JAMÁS parsees el JSON parcial ni envíes \"continue\": descarta y sube max_tokens si había margen, o en batches gigantes responde con tool_result (is_error: true) indicando al modelo dividir el lote en llamadas más pequeñas."
        ],
        extraFocus: [
          "Distinguir 'garantizar que llame a una tool' (tool_choice) de 'garantizar tipos y estructura JSON válidos' (strict: true / output_config.format).",
          "Evitar el distractor 'bajar temperature a 0' para arreglar errores de esquema JSON o alucinaciones de formato: el examen exige restricciones estructurales.",
          "Evaluar coste vs SLA: Batches API jamás aplica a chats síncronos en vivo, pero es la respuesta canónica para backfills, auditorías nocturnas y pipelines de extracción masiva.",
          "Usar bloques search_result + citations habilitado para citas nativas auditables por frase, y distinguir la recuperación de max_tokens en tool_use normal vs batch sobredimensionado (is_error: true para partir el lote)."
        ],
        officialDocs: [
          {
            title: "Use examples (multishot prompting)",
            url: "https://docs.anthropic.com/en/docs/build-with-claude/prompt-engineering/multishot-prompting",
            topic: "Cobertura del espacio de salida y edge cases"
          },
          {
            title: "Prompting best practices",
            url: "https://docs.anthropic.com/en/docs/build-with-claude/prompt-engineering/claude-4-best-practices",
            topic: "Claridad zero-shot y separación de system prompts"
          },
          {
            title: "Structured outputs",
            url: "https://docs.anthropic.com/en/docs/build-with-claude/structured-outputs",
            topic: "output_config.format y strict: true"
          },
          {
            title: "Define tools and force tool use",
            url: "https://docs.anthropic.com/en/docs/agents-and-tools/tool-use/implement-tool-use#forcing-tool-use",
            topic: "tool_choice: auto, any, tool"
          },
          {
            title: "Message Batches API",
            url: "https://docs.anthropic.com/en/docs/build-with-claude/batch-processing",
            topic: "50% ahorro, lotes asíncronos hasta 24h"
          }
        ]
      },
      {
        id: "D5",
        code: "D5",
        labId: "lab-d5",
        title: "Gestión de Contexto y Fiabilidad",
        officialTitle: "Context Management & Reliability",
        weight: 15,
        colorVar: "--d5-color",
        summary:
          "Cubre la ingeniería de contexto en sesiones largas y pipelines de alta fiabilidad: compactación real que reemplaza historial, mitigación arquitectónica de lost-in-the-middle mediante agregación jerárquica, validación automática de citas, muestreo estratificado para revisión humana y correcta semántica de respuestas vacías vs errores de acceso.",
        taskStatements: [
          "Liberar ventana de contexto reemplazando el historial antiguo con resúmenes estructurados (/compact o contexto nuevo) en lugar de anexar resúmenes al final.",
          "Estructurar prompts de contexto largo con documentos en etiquetas XML con metadatos al inicio, extracción previa de citas y pregunta al final.",
          "Combatir lost-in-the-middle mediante agregación jerárquica (grupos pequeños → síntesis de síntesis) y validar citas automáticamente antes de la revisión humana.",
          "Diseñar revisión humana con muestreo estratificado por bucket de confianza/segmento y diferenciar HTTP 200 [] de errores de acceso HTTP 403/503."
        ],
        goldenRules: [
          "Resumir SOLO libera ventana de contexto si el resumen REEMPLAZA el historial previo. Anexar un resumen al final de una ventana al 92% empeora la saturación; inicia un contexto fresco con el resumen o usa /compact en Claude Code.",
          "En inputs largos: coloca los documentos al principio dentro de etiquetas <document> con metadatos de fuente (<source>), la pregunta al final, y pide extraer citas literales relevantes antes de redactar la respuesta.",
          "Contra lost-in-the-middle en grandes colecciones, agrega jerárquicamente (lotes pequeños → síntesis intermedias → síntesis final), NO con índices añadidos ni reordenando documentos.",
          "Para revisión humana (HITL), usa muestreo estratificado por bucket de confianza y segmento de negocio. Aumentar el tamaño de una muestra aleatoria simple es la trampa clásica y no mejora la detección de fallos en colas largas.",
          "Exige citas específicas y verificables (fuente + fragmento exacto) y valídalas programáticamente contra el texto origen antes de enviar el resultado a revisión humana.",
          "Un fallo de acceso NO es lo mismo que un resultado vacío. HTTP 200 con [] significa que la consulta funcionó y no encontró coincidencias; la escalación debe seguir la política de negocio, no tratar [] como caída del sistema.",
          "Separa las estrategias de recuperación según el tipo de fallo: los errores transitorios de tools MCP (timeout/503) se reintentan en el harness con backoff sin re-promptear al modelo, mientras que los errores de validación de esquema/contenido requieren re-prompt con el error exacto y un presupuesto acotado de reintentos.",
          "Al sintetizar fuentes conflictivas o versionadas (ej. estudios clínicos o normativas 2018/2021/2024), atribuye explícitamente cada cifra y requisito a su fuente, población y fecha/versión sin promediar ni ocultar divergencias; para continuidad entre múltiples sesiones de refactor, persiste un scratchpad (NOTES.md / CONTEXT.md) en disco, léelo al iniciar y compáctalo al cerrar."
        ],
        extraFocus: [
          "Reconocer por qué añadir un índice o tabla de contenidos al inicio de 120 documentos es un parche sobre el síntoma (lost-in-the-middle), mientras que la agregación jerárquica elimina la causa.",
          "Separar degradación de infraestructura (503/timeout/403) de ausencia legítima de registros (200 []), y separar retry/backoff de red MCP del re-prompt acotado por fallo de validación de esquema.",
          "Diseñar pipelines de verificación determinista de citas (substring/hash check), atribución explícita sin promediar en fuentes conflictivas y continuidad multi-sesión mediante scratchpad NOTES.md / CONTEXT.md en disco."
        ],
        officialDocs: [
          {
            title: "Long context prompting tips",
            url: "https://docs.anthropic.com/en/docs/build-with-claude/prompt-engineering/long-context-tips",
            topic: "Documentos al inicio, citas previas y pregunta al final"
          },
          {
            title: "Effective context engineering for AI agents",
            url: "https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents",
            topic: "Compactación real, atención y estado externo"
          },
          {
            title: "Effective harnesses for long-running agents",
            url: "https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents",
            topic: "Resúmenes que reemplazan historial y continuidad"
          }
        ]
      }
    ],

    scenarios: [
      {
        id: "sc-support",
        title: "Customer Support Resolution Agent",
        badge: "Soporte & Reembolsos",
        domains: ["D1", "D2", "D5"],
        architectures: ["augmented-llm", "routing", "autonomous-agent", "confidence-escalation", "mcp-integration"],
        architecture:
          "Parte de un Augmented LLM con retrieval y tools MCP; cuando el volumen diverge, aplica Routing (Haiku para FAQ vs Sonnet+tools para disputas) y un subagente especializado de reembolsos (RefundSubagent con auditoría) más escalamiento por confianza.",
        examFocus:
          "Evitar sobre-ingeniería multi-agente cuando basta un Augmented LLM, Routing sin mezclar system prompts, scopes disjuntos de auditoría, llamadas paralelas get_customer + lookup_order + check_policy en un turno y diferenciar HTTP 200 [] de caída de API.",
        classicTrap:
          "Dar process_refund también al Orquestador 'por si acaso', desplegar 4 subagentes (~15× tokens) para una simple consulta de estado, o escalar a humano ante cada HTTP 200 []."
      },
      {
        id: "sc-codegen",
        title: "Code Generation with Claude Code",
        badge: "Monorepo & Guardrails",
        domains: ["D2", "D3", "D5"],
        architectures: ["orchestrator-workers", "forked-sessions", "context-engineering", "deterministic-hooks"],
        architecture:
          "Monorepo multi-paquete usando cascada de CLAUDE.md, reglas con globs en .claude/rules/, hooks PreToolUse para comandos destructivos y /compact en sesiones largas de refactorización.",
        examFocus:
          "Prioridad tipo CSS y lazy-load de CLAUDE.md en subdirectorios, clasificación Read/Grep/Glob vs Write/Edit, y ajuste preciso de PreToolUse (exit 2 + stderr).",
        classicTrap:
          "Mover un hook con falsos positivos a PostToolUse, sustituirlo por una allowlist rígida o confiar en una nota de CLAUDE.md para prohibir rm -rf."
      },
      {
        id: "sc-research",
        title: "Multi-Agent Research System",
        badge: "DAG & Síntesis",
        domains: ["D1", "D2", "D5"],
        architectures: ["hub-and-spoke", "evaluator-optimizer", "client-vs-server-tools"],
        architecture:
          "Coordinador puro que descompone consultas en un DAG con subagentes investigadores paralelos (web_search server tool + repositorios internos), checkpointing por nodo y un subagente sintetizador secuencial.",
        examFocus:
          "Protocolo pause_turn en server tools sin tool_result, agregación jerárquica contra lost-in-the-middle, reanudación desde estado guardado y validación automática de citas.",
        classicTrap:
          "Enviar un mensaje user 'Continue' tras pause_turn, dejar que el coordinador redacte el informe o reiniciar todo el grafo cuando falla un solo subagente."
      },
      {
        id: "sc-devprod",
        title: "Developer Productivity & Agent Skills",
        badge: "MCP & Herramientas",
        domains: ["D2", "D3", "D4"],
        architectures: ["mcp-integration", "augmented-llm", "context-engineering"],
        architecture:
          "Asistente de ingeniería integrado con múltiples servidores MCP (Git, Jira, Docs internos expuestos como MCP Resources) y system prompts especializados por flujo de trabajo.",
        examFocus:
          "Modelar documentación estática como MCP Resources para evitar tool calls exploratorias, namespacing entre servidores MCP y mantener system prompts separados.",
        classicTrap:
          "Exponer toda la wiki como una tool más, combinar 5 skills en un único system prompt controlado por un flag de runtime, o usar un modelo más grande para compensar malas descripciones de tools."
      },
      {
        id: "sc-cicd",
        title: "Claude Code in CI/CD",
        badge: "Headless & Pipelines",
        domains: ["D1", "D3", "D4"],
        architectures: ["parallelization", "deterministic-hooks", "headless-structured", "caching-and-batches"],
        architecture:
          "Ejecución desatendida con claude -p en GitHub Actions / GitLab CI para revisión de PRs (incluyendo Parallelization: Sectioning y Voting en cambios críticos), generación de tests y auditorías nocturnas con Batches API.",
        examFocus:
          "Descubrimiento de CLAUDE.md ligado al cwd en claude -p (no existe flag --claude-md), Voting multi-evaluador en cambios sensibles de seguridad, verificación externa (tests/linters reales) y Batches API para auditorías nocturnas.",
        classicTrap:
          "Buscar un flag inexistente como --claude-md-path, confiar en que stop_reason: 'end_turn' significa que los tests pasan, o pagar tarifa síncrona en auditorías masivas nocturnas."
      },
      {
        id: "sc-extraction",
        title: "Structured Data Extraction",
        badge: "Schemas & Batches",
        domains: ["D4", "D5", "D1"],
        architectures: ["prompt-chaining", "caching-and-batches", "headless-structured", "confidence-escalation"],
        architecture:
          "Pipeline de Prompt Chaining con programmatic gates (extracción JSON estricta → validación determinista → resumen), combinando Prompt Caching + Message Batches API en jobs nocturnos y revisión humana estratificada.",
        examFocus:
          "Gates deterministas entre pasos de extracción y síntesis, cobertura completa del espacio de salida en few-shot, recuperación ante max_tokens truncando tool_use, acumulación de Prompt Caching + Batches API (-50%) y muestreo estratificado por confianza.",
        classicTrap:
          "Bajar temperature a 0 para garantizar JSON válido, omitir ejemplos multi-label en few-shot, o asumir que Prompt Caching y Batches API no son combinables."
      },
      {
        id: "sc-longrunning",
        title: "Long-Running Multi-Session Engineering Agent",
        badge: "Agentes Multi-Sesión",
        domains: ["D1", "D3", "D5"],
        architectures: ["long-running-harness", "autonomous-agent", "context-engineering", "deterministic-hooks"],
        architecture:
          "Harness de dos fases según Effective Harnesses for Long-Running Agents: un Initializer Agent crea init.sh, feature_list.json (requisitos en passing: false), claude-progress.txt y el commit base; un Incremental Agent implementa una sola feature por sesión, ejecuta smoke test end-to-end y hace commit Git.",
        examFocus:
          "Estado estructurado persistente entre sesiones, alcance incremental de una feature por ventana de contexto, prohibición de borrar requisitos de feature_list.json y verificación real antes de marcar passing: true.",
        classicTrap:
          "Intentar construir la aplicación completa en una sola sesión, reinyectar historiales íntegros de sesiones pasadas o permitir que el agente declare éxito sin ejecutar tests de humo."
      }
    ],

    tactics: [
      {
        id: "tac-1",
        number: "01",
        title: "Elimina la causa, no gestiones el síntoma",
        englishRef: "Remove the cause, don't manage the symptom",
        rule:
          "Cuando una opción mitiga el problema (cachear la parte cara, añadir un índice, devolver un error) y otra elimina la causa estructural, elige SIEMPRE la que elimina la causa.",
        whyItFails:
          "Los parches dejan viva la arquitectura defectuosa: más coste, más complejidad y fallos recurrentes cuando escala el volumen.",
        badExample:
          "Añadir un índice manual al inicio de un volcado plano de 120 documentos para mitigar lost-in-the-middle.",
        goodExample:
          "Cambiar a agregación jerárquica (lotes pequeños → síntesis de síntesis) para eliminar la saturación de atención.",
        triggerKeywords: ["cachear", "añadir índice", "reintentar con error", "parche"]
      },
      {
        id: "tac-2",
        number: "02",
        title: "Lo preciso vence a lo brusco",
        englishRef: "Precise beats blunt",
        rule:
          "Escalar todo a humanos, prohibir un comportamiento entero, imponer una allowlist rígida, fijar un valor por defecto o agrandar la muestra aleatoria suelen ser trampas. Busca la corrección quirúrgica sobre el fallo exacto.",
        whyItFails:
          "Las medidas bruscas rompen casos legítimos, disparan costes humanos o encubren datos reales con valores por defecto falsos.",
        badExample:
          "Cambiar un hook PreToolUse con falsos positivos por una allowlist estricta o escalar todos los tickets con resultado vacío.",
        goodExample:
          "Refinar el patrón exacto dentro de PreToolUse (if / stdin) y escalar únicamente según la política de negocio.",
        triggerKeywords: ["allowlist rígida", "escalar todo", "prohibir todo", "duplicar muestra"]
      },
      {
        id: "tac-3",
        number: "03",
        title: "Los absolutos son banderas rojas",
        englishRef: "Absolutes are red flags",
        rule:
          "Desconfía de opciones que usan 'siempre', 'nunca', 'todos los casos' o 'debe obligatoriamente' para reglas que dependen del contexto arquitectónico.",
        whyItFails:
          "En arquitectura de producción casi todo es un trade-off (latencia vs coste, lectura vs mutación, few-shot vs zero-shot).",
        badExample:
          "Usar 'siempre' few-shot en todos los prompts o prohibir 'nunca' leer archivos cuando el requisito es no modificar código.",
        goodExample:
          "Usar zero-shot preciso en formatos estándar y reservar few-shot para criterios ambiguos; restringir solo Write/Edit y permitir Read/Grep/Glob.",
        triggerKeywords: ["siempre", "nunca", "en todos los casos", "prohibir completamente"]
      },
      {
        id: "tac-4",
        number: "04",
        title: "«Bajar la temperatura» casi nunca es la respuesta",
        englishRef: "\"Lower the temperature\" is almost never the answer",
        rule:
          "En un solo examen de práctica apareció como distractor en 8 preguntas. Bajar temperature NO arregla schemas JSON rotos, violaciones de reglas críticas ni fallos de orquestación.",
        whyItFails:
          "temperature ajusta la aleatoriedad del muestreo, pero no aporta enforcement determinista de esquemas, herramientas ni permisos.",
        badExample:
          "Fijar temperature: 0 para garantizar que el modelo cumpla un esquema JSON o respete una política de seguridad.",
        goodExample:
          "Usar Structured Outputs (output_config.format / strict: true) para esquemas y PreToolUse hooks para seguridad determinista.",
        triggerKeywords: ["temperature: 0", "bajar temperatura", "más determinista con temperature"]
      },
      {
        id: "tac-5",
        number: "05",
        title: "«Usar un modelo más grande» es un distractor",
        englishRef: "\"Use a bigger model\" is the same kind of distractor",
        rule:
          "El examen CCAR-F evalúa rediseño arquitectónico, NO comprar más capacidad de cómputo. Cambiar a un modelo mayor casi siempre es el señuelo caro.",
        whyItFails:
          "Un modelo más grande sigue sufriendo scopes solapados, prompts mezclados, falta de ejemplos multi-label o contextos saturados.",
        badExample:
          "Migrar al modelo más grande porque el agente ignora una regla de seguridad o falla al clasificar casos multi-etiqueta.",
        goodExample:
          "Mover la regla crítica a un PreToolUse hook o incluir ejemplos multi-etiqueta explícitos en el prompt.",
        triggerKeywords: ["modelo más grande", "más parámetros", "upgrade de modelo", "más capacidad"]
      },
      {
        id: "tac-6",
        number: "06",
        title: "Nombra la propiedad, no el parche",
        englishRef: "Name the property, not the fix",
        rule:
          "Lee con lupa el verbo final del enunciado: si pregunta qué «revela», «evidencia» o «destaca» un fallo, elige la opción que describe el principio arquitectónico, NO una acción correctiva.",
        whyItFails:
          "Muchos candidatos ven una solución técnicamente razonable y la marcan sin notar que la pregunta pedía un diagnóstico de principio.",
        badExample:
          "Ante '¿Qué revela que el orquestador haya emitido reembolsos sin auditoría?', marcar 'Añadir un log en el endpoint de pagos'.",
        goodExample:
          "Marcar 'Los scopes de tools no eran disjuntos: el orquestador poseía acceso directo a una tool que debía quedar encapsulada en el subagente'.",
        triggerKeywords: ["¿qué revela?", "¿qué evidencia?", "¿qué principio ilustra?", "diagnóstico vs parche"]
      }
    ],

    trapChallenges: [
      {
        id: "tc-1",
        domain: "D4",
        tacticRef: "Táctica 04 · Temperatura",
        scenario: "Structured Data Extraction",
        prompt:
          "Un pipeline que extrae campos financieros devuelve ocasionalmente JSON con campos extra o tipos incorrectos (string en vez de number). ¿Qué cambio arquitectónico elimina el problema?",
        options: [
          {
            text: "Reducir temperature a 0.0 y repetir en mayúsculas 'DEVUELVE SOLO JSON VÁLIDO' en el system prompt.",
            isCorrect: false,
            trapTag: "Trampa: Bajar Temperatura",
            feedback:
              "temperature: 0 reduce variabilidad pero NO impone restricciones gramaticales deterministas sobre el esquema JSON."
          },
          {
            text: "Migrar la extracción al modelo de mayor capacidad disponible manteniendo el prompt libre actual.",
            isCorrect: false,
            trapTag: "Trampa: Modelo Más Grande",
            feedback:
              "Escalar capacidad de modelo es el distractor clásico; el examen busca garantía estructural en la API."
          },
          {
            text: "Definir un esquema estricto con Structured Outputs (output_config.format) o una tool con strict: true.",
            isCorrect: true,
            trapTag: "Respuesta de Arquitecto",
            feedback:
              "Exacto: elimina la causa garantizando cumplimiento exacto del esquema a nivel de decodificación."
          },
          {
            text: "Añadir un bucle de hasta 5 reintentos automáticos cuando JSON.parse() lance una excepción.",
            isCorrect: false,
            trapTag: "Trampa: Gestionar Síntoma",
            feedback:
              "Reintentar gestiona el síntoma pagando más tokens y latencia en lugar de eliminar la causa estructural."
          }
        ]
      },
      {
        id: "tc-2",
        domain: "D3",
        tacticRef: "Táctica 02 · Preciso vs Brusco",
        scenario: "Code Generation with Claude Code",
        prompt:
          "Un hook PreToolUse diseñado para bloquear comandos destructivos como 'rm -rf /' está bloqueando por error comandos seguros como 'rm -f ./tmp/test.log'. ¿Cuál es la corrección adecuada?",
        options: [
          {
            text: "Mover el hook de PreToolUse a PostToolUse para inspeccionar si el comando realmente causó daño.",
            isCorrect: false,
            trapTag: "Trampa: Seguridad Tardía",
            feedback:
              "En PostToolUse el comando destructivo ya se ejecutó; nunca degrades un guardrail de seguridad a PostToolUse."
          },
          {
            text: "Sustituir el hook por una allowlist estricta que solo permita 'npm test' y 'git status'.",
            isCorrect: false,
            trapTag: "Trampa: Solución Brusca",
            feedback:
              "Una allowlist rígida bloquea demasiado trabajo legítimo del desarrollador; preciso vence a brusco."
          },
          {
            text: "Mantener el hook en PreToolUse y afinar el patrón de validación (filtro if o script inspeccionando tool_input por stdin) para bloquear solo rutas/flags peligrosos.",
            isCorrect: true,
            trapTag: "Respuesta de Arquitecto",
            feedback:
              "Correcto: conserva la prevención determinista antes de ejecutar y elimina exactamente los falsos positivos."
          },
          {
            text: "Eliminar el hook y escribir la regla de borrado seguro en CLAUDE.md con formato de alerta.",
            isCorrect: false,
            trapTag: "Trampa: Prompts sobre Código",
            feedback:
              "CLAUDE.md es guía probabilística; las reglas de seguridad que no pueden fallar deben seguir siendo deterministas en PreToolUse."
          }
        ]
      },
      {
        id: "tc-3",
        domain: "D1",
        tacticRef: "Táctica 01 · Causa vs Síntoma",
        scenario: "Customer Support Resolution Agent",
        prompt:
          "Tras varias semanas en producción, el agente de soporte pasó de consultar 3 tools en paralelo a invocar solo 1 tool por turno, triplicando la latencia. Al revisar el harness, cada tool_result se añade como un mensaje user independiente. ¿Qué debes hacer?",
        options: [
          {
            text: "Cachear en Redis las respuestas de get_customer para acelerar los turnos secuenciales.",
            isCorrect: false,
            trapTag: "Trampa: Gestionar Síntoma",
            feedback:
              "Cachear reduce algo de tiempo, pero deja intacta la causa que está enseñando a Claude a ejecutar 1 tool por turno."
          },
          {
            text: "Agrupar TODOS los tool_result de un mismo turno en UN ÚNICO mensaje user.",
            isCorrect: true,
            trapTag: "Respuesta de Arquitecto",
            feedback:
              "Exacto: el historial funciona como few-shot implícito. Un único mensaje user con todos los tool_result restaura el paralelismo nativo."
          },
          {
            text: "Subir al modelo más grande y bajar temperature a 0.1 para que planifique mejor el paralelismo.",
            isCorrect: false,
            trapTag: "Trampa: Modelo + Temperatura",
            feedback:
              "Doble distractor clásico: el problema está en la forma en que tu harness construye el array messages."
          },
          {
            text: "Añadir al system prompt: 'SIEMPRE debes llamar al menos a 3 herramientas en cada turno sin excepción'.",
            isCorrect: false,
            trapTag: "Trampa: Absoluto",
            feedback:
              "Forzar un absoluto provoca llamadas innecesarias en turnos que solo requieren 1 consulta y no corrige el historial roto."
          }
        ]
      },
      {
        id: "tc-4",
        domain: "D2",
        tacticRef: "Táctica 06 · Propiedad vs Parche",
        scenario: "Customer Support Resolution Agent",
        prompt:
          "Una auditoría descubre que el agente orquestador emitió reembolsos superiores a $500 saltándose el flujo de revisión del RefundSubagent. ¿Qué principio arquitectónico EVIDENCIA este incidente?",
        options: [
          {
            text: "Se debe añadir un campo de motivo obligatorio dentro de inputSchema en process_refund.",
            isCorrect: false,
            trapTag: "Trampa: Parche en vez de Propiedad",
            feedback:
              "La pregunta pide qué principio evidencia el fallo, no una propuesta de parche menor (que además no evita el bypass)."
          },
          {
            text: "Violación de scopes disjuntos: el orquestador conservaba acceso directo a la tool encapsulada, permitiéndole evadir el subagente auditado.",
            isCorrect: true,
            trapTag: "Respuesta de Arquitecto",
            feedback:
              "Impecable: nombra exactamente la propiedad violada (disjoint tool scopes) en lugar de proponer un parche."
          },
          {
            text: "Se debe bajar la temperature del orquestador para que obedezca las instrucciones de delegación.",
            isCorrect: false,
            trapTag: "Trampa: Bajar Temperatura",
            feedback:
              "Además de no responder qué principio revela, temperature jamás garantiza control de acceso."
          },
          {
            text: "El orquestador siempre debe solicitar aprobación humana antes de llamar a cualquier tool del sistema.",
            isCorrect: false,
            trapTag: "Trampa: Absoluto / Brusco",
            feedback:
              "Es un absoluto brusco e inviable para tools de solo lectura; el fallo concreto era el solapamiento de scopes."
          }
        ]
      },
      {
        id: "tc-5",
        domain: "D5",
        tacticRef: "Táctica 01 · Causa vs Síntoma",
        scenario: "Multi-Agent Research System",
        prompt:
          "Al analizar 120 contratos en un solo prompt, Claude omite cláusulas críticas situadas entre los documentos 40 y 85 (lost-in-the-middle). ¿Qué cambio arquitectónico resuelve el problema?",
        options: [
          {
            text: "Añadir una tabla de contenidos al inicio del prompt listando los 120 contratos.",
            isCorrect: false,
            trapTag: "Trampa: Gestionar Síntoma",
            feedback:
              "Un índice no resuelve la degradación de atención en el centro de un volcado masivo plano."
          },
          {
            text: "Reordenar los documentos aleatoriamente y ejecutar dos veces el mismo prompt para promediar.",
            isCorrect: false,
            trapTag: "Trampa: Parche Costoso",
            feedback:
              "Duplica coste y mantiene zonas medias con baja atención en cada pasada."
          },
          {
            text: "Implementar agregación jerárquica: procesar grupos pequeños de documentos con citas verificables y luego sintetizar las síntesis.",
            isCorrect: true,
            trapTag: "Respuesta de Arquitecto",
            feedback:
              "Exacto: elimina el efecto lost-in-the-middle reduciendo el volumen por llamada y preservando trazabilidad."
          },
          {
            text: "Aumentar max_tokens de salida y bajar temperature a 0 para mejorar la concentración del modelo.",
            isCorrect: false,
            trapTag: "Trampa: Temperatura",
            feedback:
              "Ni max_tokens ni temperature corrigen la dilución de atención en entradas masivas."
          }
        ]
      },
      {
        id: "tc-6",
        domain: "D5",
        tacticRef: "Táctica 02 · Preciso vs Brusco",
        scenario: "Structured Data Extraction",
        prompt:
          "El equipo de QA revisa 500 documentos aleatorios al mes y rara vez detecta los errores graves que sí ocurren en facturas complejas de baja confianza. ¿Qué ajuste debes proponer?",
        options: [
          {
            text: "Duplicar la muestra aleatoria simple de 500 a 1.000 documentos mensuales.",
            isCorrect: false,
            trapTag: "Trampa: Solución Brusca",
            feedback:
              "Agrandar una muestra aleatoria sigue destinando casi todo el esfuerzo humano a casos fáciles de alta confianza."
          },
          {
            text: "Enviar el 100% de las facturas a revisión humana obligatoria antes de guardarlas.",
            isCorrect: false,
            trapTag: "Trampa: Absoluto / Brusco",
            feedback:
              "Destruye la automatización; el examen busca precisión quirúrgica en la asignación de revisión humana."
          },
          {
            text: "Aplicar muestreo estratificado por bucket de confianza y segmento de documento, concentrando revisión en buckets de baja confianza y segmentos críticos.",
            isCorrect: true,
            trapTag: "Respuesta de Arquitecto",
            feedback:
              "Correcto: el muestreo estratificado dirige el presupuesto humano donde se concentran los fallos reales sin perder visibilidad global."
          },
          {
            text: "Cambiar el extractor a un modelo más grande para prescindir de la revisión humana.",
            isCorrect: false,
            trapTag: "Trampa: Modelo Más Grande",
            feedback:
              "Un modelo mayor no sustituye un diseño sólido de muestreo y control de calidad."
          }
        ]
      },
      {
        id: "tc-7",
        domain: "D1",
        tacticRef: "Táctica 01 · Protocolo Exacto",
        scenario: "Multi-Agent Research System",
        prompt:
          "Tu agente usa la server tool web_search y la API responde con stop_reason: 'pause_turn' tras varios bloques server_tool_use y web_search_tool_result. ¿Cómo debe construir el harness el siguiente request?",
        options: [
          {
            text: "Añadir un mensaje user con un bloque tool_result confirmando la última búsqueda web.",
            isCorrect: false,
            trapTag: "Trampa: Confundir Client vs Server Tool",
            feedback:
              "Un tool_result es el recibo de una tool que ejecutó TU harness. web_search corrió en servidores de Anthropic; no hay recibo que enviar."
          },
          {
            text: "Añadir un mensaje user con el texto 'Continue' para indicarle que siga buscando.",
            isCorrect: false,
            trapTag: "Trampa: Parche Conversacional",
            feedback:
              "Agregar 'Continue' rompe el mecanismo de continuación tipo prefill del turno pausado."
          },
          {
            text: "Reenviar el historial dejando el mensaje assistant pausado al final, exactamente sin cambios y sin añadir ningún mensaje user.",
            isCorrect: true,
            trapTag: "Respuesta de Arquitecto",
            feedback:
              "Exacto: al dejar el mensaje assistant pausado como último elemento, Claude retoma el mismo turno de forma transparente."
          },
          {
            text: "Tratar pause_turn como un error de límite de tokens y reiniciar la consulta desde cero con menos contexto.",
            isCorrect: false,
            trapTag: "Trampa: Confundir stop_reason",
            feedback:
              "pause_turn no es un error ni max_tokens; es una pausa limpia del bucle interno de server tools."
          }
        ]
      },
      {
        id: "tc-8",
        domain: "D4",
        tacticRef: "Táctica 03 · Absolutos y Diseño",
        scenario: "Developer Productivity & Agent Skills",
        prompt:
          "Un clasificador few-shot de tickets nunca asigna múltiples etiquetas a la vez aunque el esquema permite un array de strings. Al inspeccionar los 4 ejemplos few-shot, todos tienen exactamente una etiqueta. ¿Cuál es la solución más precisa?",
        options: [
          {
            text: "Añadir ejemplos few-shot que muestren explícitamente tickets con múltiples etiquetas (y sin etiquetas si aplica) para cubrir el espacio real de salida.",
            isCorrect: true,
            trapTag: "Respuesta de Arquitecto",
            feedback:
              "Exacto: los ejemplos few-shot definen el espacio de salida implícito; si nunca muestras casos multi-label, el modelo no los produce."
          },
          {
            text: "Subir temperature a 0.9 para que el modelo sea más creativo y elija varias etiquetas.",
            isCorrect: false,
            trapTag: "Trampa: Ajustar Temperatura",
            feedback:
              "Subir temperature introduce ruido aleatorio en lugar de enseñar al modelo el espacio de salida esperado."
          },
          {
            text: "Añadir en el prompt que el modelo debe asignar SIEMPRE al menos dos etiquetas a cada ticket.",
            isCorrect: false,
            trapTag: "Trampa: Absoluto",
            feedback:
              "Un absoluto fuerza etiquetas falsas en tickets que legítimamente solo tienen una categoría."
          },
          {
            text: "Reemplazar el modelo por uno de mayor tamaño manteniendo exactamente los mismos 4 ejemplos.",
            isCorrect: false,
            trapTag: "Trampa: Modelo Más Grande",
            feedback:
              "Incluso un modelo mayor respetará la distribución implícita de tus ejemplos single-label."
          }
        ]
      }
    ],

    studyPlan: [
      {
        step: 1,
        title: "Estudia la guía oficial y los pesos de los 5 dominios",
        detail:
          "Revisa los task statements de los 5 dominios en Anthropic Partner Academy. Recuerda que D1 pesa 27%: si repasas un dominio dos veces, que sea D1.",
        tag: "Base"
      },
      {
        step: 2,
        title: "Haz un simulacro completo en frío y cronometrado (120 min)",
        detail:
          "Sin pausas, igual que el examen real (60 preguntas, escala 100–1000, corte 720). Te dará una línea base honesta de tus brechas arquitectónicas.",
        tag: "Diagnóstico"
      },
      {
        step: 3,
        title: "Destila cada fallo en UNA regla de una línea por dominio",
        detail:
          "Nunca memorices la letra de la respuesta correcta; anota el principio arquitectónico detrás de cada error y agrúpalo en D1–D5.",
        tag: "Reglas"
      },
      {
        step: 4,
        title: "Profundiza en la documentación oficial de tus dominios más débiles",
        detail:
          "Lee los artículos 'Go deeper' de Anthropic (Building effective agents, Multi-agent research system, Hooks reference, Structured outputs, Long context tips).",
        tag: "Profundización"
      },
      {
        step: 5,
        title: "Repite los fallos con opciones barajadas",
        detail:
          "Cualquier concepto que vuelvas a fallar es una laguna real: practícalo con nuestros Laboratorios Interactivos y variantes trampa hasta acertarlo sin dudar.",
        tag: "Refuerzo"
      },
      {
        step: 6,
        title: "Haz un segundo simulacro unos días después",
        detail:
          "Repite los pasos 3 a 5 exclusivamente sobre los nuevos fallos y verifica que tu puntuación supere con holgura los 720 puntos.",
        tag: "Validación"
      },
      {
        step: 7,
        title: "La noche anterior: solo tácticas anti-trampa, reglas de oro y descanso",
        detail:
          "No estudies temas nuevos a última hora. Repasa las 6 tácticas para leer preguntas, las reglas de oro por dominio y duerme bien.",
        tag: "Día D"
      }
    ]
  };

  window.CCARF_DATA = CCARF_DATA;
})();
