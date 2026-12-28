/* ============================================================================
 * CCARF — Comandos CLI, Slash Commands y Agent SDK (Python & TypeScript)
 * Referencia didáctica de 46 comandos y opciones oficiales de Claude Code.
 * JS clásico (sin export/import) compatible con file:// y defer.
 * ============================================================================ */

window.CCARF_COMMANDS = {
  categories: [
    {
      id: "limits",
      label: "Límites, Presupuesto y Modelos",
      description:
        "Controles de iteraciones, gasto en USD, selección y fallback de modelos, esfuerzo de razonamiento, thinking adaptativo y diagnóstico de ejecución."
    },
    {
      id: "headless",
      label: "Headless y Salidas Estructuradas",
      description:
        "Ejecución no interactiva para CI/CD, scripting y pipelines automatizados con formatos de entrada/salida en JSON, streaming y validación por esquema."
    },
    {
      id: "permissions",
      label: "Herramientas, Permisos y Seguridad",
      description:
        "Listas de auto-aprobación, bloqueo y disponibilidad de herramientas, modos de permisos, callbacks de autorización y aislamiento con sandbox."
    },
    {
      id: "sessions",
      label: "Sesiones, Contexto y Entorno",
      description:
        "Continuidad y bifurcación de conversaciones, persistencia de sesión, directorios adicionales, git worktrees, orígenes de settings y variables de entorno."
    },
    {
      id: "extensibility",
      label: "Prompts, Agentes, Hooks y MCP",
      description:
        "Personalización del system prompt, servidores MCP, subagentes declarativos, hooks del ciclo de vida, plugins, skills y betas de la API."
    },
    {
      id: "slash",
      label: "Comandos Slash y Diagnóstico",
      description:
        "Comandos interactivos dentro de la sesión de Claude Code para gestionar contexto, memoria, costos, permisos, MCP, modelos, revisión y recuperación."
    }
  ],
  items: [
    /* ------------------------------------------------------------------------
     * CATEGORÍA: limits (8)
     * ------------------------------------------------------------------------ */
    {
      id: "max-turns",
      name: "Límite de turnos agénticos",
      category: "limits",
      surface: ["CLI", "Python SDK", "TypeScript SDK"],
      cliFlag: "--max-turns <n>",
      sdkPython: "max_turns: int | None = None",
      sdkTs: "maxTurns?: number",
      values: "Entero positivo (sin límite estricto por defecto en interactivo; recomendado acotar en CI/SDK).",
      summary: "Detiene el ciclo agéntico tras alcanzar un número máximo de turnos.",
      didacticExplanation:
        "Cada turno agéntico representa una ronda de razonamiento y llamada a herramientas de Claude. Definir max_turns es la primera línea de defensa contra bucles infinitos en automatizaciones headless o agentes con herramientas de edición y bash. Cuando se alcanza el tope, la ejecución finaliza con un error de límite de turnos (error_max_turns en el SDK) en lugar de seguir consumiendo tokens indefinidamente.",
      gotcha:
        "No mide dinero ni tokens directamente: 5 turnos con respuestas largas o lecturas grandes de archivos pueden costar más que 20 turnos cortos. Combínalo siempre con max_budget_usd en tareas de producción.",
      useCase: {
        title: "Acotar un triage automático en CI",
        scenario: "Ejecutar una revisión headless impidiendo que el agente entre en bucle reparando un test inestable.",
        codeLang: "bash",
        code: "claude -p \"Revisa el fallo de tests en tests/auth.spec.ts y propón un parche mínimo\" \\\n  --max-turns 8 \\\n  --output-format json"
      },
      officialSource: {
        title: "Claude Code CLI Reference",
        url: "https://code.claude.com/docs/en/cli-reference"
      }
    },
    {
      id: "max-budget-usd",
      name: "Presupuesto máximo en USD",
      category: "limits",
      surface: ["CLI", "Python SDK", "TypeScript SDK"],
      cliFlag: "--max-budget-usd <amount>",
      sdkPython: "max_budget_usd: float | None = None",
      sdkTs: "maxBudgetUsd?: number",
      values: "Número decimal positivo en dólares estadounidenses (ej. 0.50, 2.0).",
      summary: "Corta la ejecución cuando el costo acumulado de la llamada supera el umbral en USD.",
      didacticExplanation:
        "Permite fijar un techo financiero explícito por ejecución. Es especialmente útil en pipelines CI/CD, bots internos y lotes de migración donde quieres predecir el gasto máximo por tarea antes de lanzarla. Si el agente alcanza el límite, se detiene y devuelve un resultado de tipo error_max_budget_usd.",
      gotcha:
        "La comprobación ocurre después de cada llamada a la API, por lo que una respuesta individual muy grande o el uso de subagentes puede sobrepasar ligeramente el monto configurado antes de abortar. Úsalo junto a max_turns.",
      useCase: {
        title: "Tope de gasto en script con Python SDK",
        scenario: "Limitar a 1.50 USD el análisis de un repositorio en un job automatizado.",
        codeLang: "python",
        code: "from claude_agent_sdk import ClaudeAgentOptions, query\n\noptions = ClaudeAgentOptions(\n    max_turns=12,\n    max_budget_usd=1.50,\n    allowed_tools=[\"Read\", \"Grep\"],\n)"
      },
      officialSource: {
        title: "Claude Agent SDK — Python",
        url: "https://code.claude.com/docs/en/agent-sdk/python"
      }
    },
    {
      id: "model",
      name: "Selección de modelo",
      category: "limits",
      surface: ["CLI", "Python SDK", "TypeScript SDK"],
      cliFlag: "--model <alias-or-id>",
      sdkPython: "model: str | None = None",
      sdkTs: "model?: string",
      values: "Alias oficiales (ej. sonnet, opus, haiku) o ID completo de modelo de Anthropic.",
      summary: "Define el modelo principal que ejecutará la sesión o consulta.",
      didacticExplanation:
        "Permite equilibrar costo, latencia y capacidad de razonamiento según la tarea. En flujos de trabajo reales conviene usar alias como sonnet o haiku para tareas rápidas y repetitivas (linting, clasificación, resúmenes) y reservar opus para arquitectura compleja o depuración profunda.",
      gotcha:
        "Fijar un ID de modelo antiguo en scripts de CI impide beneficiarse de actualizaciones de alias y puede fallar si el modelo se retira. Usa alias salvo que requieras reproducibilidad estricta de versión.",
      useCase: {
        title: "Elegir modelo económico para resumen de diff",
        scenario: "Usar un modelo rápido y económico en un hook de pre-commit o pipeline de PR.",
        codeLang: "bash",
        code: "claude -p \"Resume los cambios de este diff en 5 bullets\" \\\n  --model haiku \\\n  --max-turns 1"
      },
      officialSource: {
        title: "Claude Code CLI Reference",
        url: "https://code.claude.com/docs/en/cli-reference"
      }
    },
    {
      id: "fallback-model",
      name: "Modelo de respaldo automático",
      category: "limits",
      surface: ["CLI", "Python SDK", "TypeScript SDK"],
      cliFlag: "--fallback-model <alias-or-id>",
      sdkPython: "fallback_model: str | None = None",
      sdkTs: "fallbackModel?: string",
      values: "Alias o ID de modelo distinto al modelo principal (solo efectivo en modo no interactivo / SDK).",
      summary: "Cambia automáticamente a un modelo alternativo si el principal está sobrecargado.",
      didacticExplanation:
        "En pipelines críticos o servicios batch, la sobrecarga temporal de un modelo insignia puede interrumpir el flujo completo. Configurar fallback_model indica a Claude Code y al SDK que reintenten la solicitud usando un modelo secundario (por ejemplo, caer de opus a sonnet) sin romper la automatización.",
      gotcha:
        "El modelo de respaldo debe estar disponible en tu proveedor/plan actual y no se activa ante errores de autenticación o presupuestos excedidos; está pensado para sobrecarga/disponibilidad.",
      useCase: {
        title: "Resiliencia en TypeScript SDK",
        scenario: "Garantizar continuidad si el modelo principal experimenta picos de carga.",
        codeLang: "typescript",
        code: "import { query } from \"@anthropic-ai/claude-agent-sdk\";\n\nconst stream = query({\n  prompt: \"Audita los cambios recientes de seguridad en src/api/\",\n  options: {\n    model: \"opus\",\n    fallbackModel: \"sonnet\",\n    maxTurns: 10,\n  },\n});"
      },
      officialSource: {
        title: "Claude Agent SDK — TypeScript",
        url: "https://code.claude.com/docs/en/agent-sdk/typescript"
      }
    },
    {
      id: "effort",
      name: "Nivel de esfuerzo de razonamiento",
      category: "limits",
      surface: ["CLI", "Python SDK", "TypeScript SDK"],
      cliFlag: "--effort <level>",
      sdkPython: "effort: Literal[\"low\", \"medium\", \"high\", \"max\"] | None = None",
      sdkTs: "effort?: \"low\" | \"medium\" | \"high\" | \"max\"",
      values: "low | medium | high | max (la disponibilidad de max depende del modelo).",
      summary: "Ajusta cuánto esfuerzo y profundidad dedica el modelo a razonar antes de responder.",
      didacticExplanation:
        "El parámetro effort permite modular la relación entre latencia, consumo de tokens y calidad analítica sin cambiar de modelo. Es ideal bajar el esfuerzo a low en tareas mecánicas o consultas simples, y subirlo a high o max cuando el problema involucra invariantes complejos, refactorizaciones amplias o bugs difíciles de reproducir.",
      gotcha:
        "Un nivel de esfuerzo alto incrementa tanto los tokens de razonamiento facturados como el tiempo total de respuesta. No lo dejes en max globalmente para consultas triviales.",
      useCase: {
        title: "Depuración profunda con esfuerzo alto",
        scenario: "Investigar una condición de carrera en un servicio concurrente.",
        codeLang: "bash",
        code: "claude -p \"Analiza la condición de carrera en worker/queue.ts\" \\\n  --model opus \\\n  --effort high"
      },
      officialSource: {
        title: "Claude Code CLI Reference",
        url: "https://code.claude.com/docs/en/cli-reference"
      }
    },
    {
      id: "thinking",
      name: "Configuración de Thinking (reemplaza max_thinking_tokens)",
      category: "limits",
      surface: ["Python SDK", "TypeScript SDK"],
      cliFlag: null,
      sdkPython: "thinking: ThinkingConfig | None = None",
      sdkTs: "thinking?: ThinkingConfig",
      values: "adaptive | enabled (con budget_tokens / budgetTokens) | disabled.",
      summary: "Controla el modo de pensamiento extendido o adaptativo en el Agent SDK.",
      didacticExplanation:
        "El Agent SDK unifica el control de razonamiento bajo el campo thinking, permitiendo elegir entre adaptive (el modelo decide cuánto pensar según la complejidad), enabled con un presupuesto explícito de tokens de thinking, o disabled para respuestas directas de mínima latencia. Es la forma moderna y recomendada en ambos SDKs.",
      gotcha:
        "El antiguo parámetro max_thinking_tokens está deprecado. Si migras código heredado que aún usa max_thinking_tokens, sustitúyelo por thinking para evitar incompatibilidades con modelos que usan thinking adaptativo.",
      useCase: {
        title: "Activar thinking adaptativo en Python",
        scenario: "Permitir que Claude ajuste dinámicamente su razonamiento sin sobrepensar tareas simples.",
        codeLang: "python",
        code: "from claude_agent_sdk import ClaudeAgentOptions\n\noptions = ClaudeAgentOptions(\n    thinking={\"type\": \"adaptive\"},\n    effort=\"medium\",\n    max_turns=6,\n)"
      },
      officialSource: {
        title: "Claude Agent SDK — Python",
        url: "https://code.claude.com/docs/en/agent-sdk/python"
      }
    },
    {
      id: "task-budget",
      name: "Presupuesto de tokens por tarea (Alpha)",
      category: "limits",
      surface: ["Python SDK", "TypeScript SDK"],
      cliFlag: null,
      sdkPython: "task_budget: TaskBudget | None = None",
      sdkTs: "taskBudget?: TaskBudget",
      values: "Objeto con total de tokens (ej. { total: 50000 }); función Alpha del lado de la API.",
      summary: "Declara un presupuesto de tokens a nivel de API para que el modelo dosifique su trabajo.",
      didacticExplanation:
        "A diferencia de max_turns o max_budget_usd (que cortan externamente desde el cliente), task_budget comunica un límite total de tokens directamente a la API para que el modelo planifique y priorice su esfuerzo dentro de ese margen. Permite entregas más coherentes al acercarse al límite en tareas largas.",
      gotcha:
        "Es una capacidad en estado Alpha del lado de la API: requiere compatibilidad del modelo y puede cambiar de firma o comportamiento. Mantenlo complementado con max_budget_usd como salvaguarda dura en cliente.",
      useCase: {
        title: "Declarar taskBudget en TypeScript SDK",
        scenario: "Guiar una tarea de refactorización para que administre un presupuesto fijo de tokens.",
        codeLang: "typescript",
        code: "import { query } from \"@anthropic-ai/claude-agent-sdk\";\n\nconst q = query({\n  prompt: \"Refactoriza el módulo de validación y ejecuta tests\",\n  options: {\n    taskBudget: { total: 60000 },\n    maxBudgetUsd: 2.0,\n  },\n});"
      },
      officialSource: {
        title: "Claude Agent SDK — TypeScript",
        url: "https://code.claude.com/docs/en/agent-sdk/typescript"
      }
    },
    {
      id: "verbose-debug",
      name: "Salida detallada y depuración filtrada",
      category: "limits",
      surface: ["CLI", "Python SDK", "TypeScript SDK"],
      cliFlag: "--verbose | --debug [filter]",
      sdkPython: "extra_args={\"debug\": \"api,hooks\"}",
      sdkTs: "debug?: boolean",
      values: "--verbose (booleano); --debug opcionalmente acepta filtros separados por coma (ej. \"api,hooks\" o \"!statsig\").",
      summary: "Activa trazas detalladas de eventos, llamadas de herramientas, API y hooks.",
      didacticExplanation:
        "Cuando una ejecución headless, un servidor MCP o un hook no se comporta como esperas, --verbose expone cada turno completo (indispensable en stream-json con -p) y --debug activa logs internos filtrables por categoría. Permite diagnosticar problemas de permisos, conexión MCP o latencia de API sin adivinar.",
      gotcha:
        "En modo print con --output-format stream-json, omitir --verbose puede hacer que el flujo no incluya todos los eventos esperados. Tampoco actives --debug sin filtro en logs públicos de CI porque genera salida extensa.",
      useCase: {
        title: "Depurar solo llamadas de API y hooks",
        scenario: "Aislar por qué un hook PreToolUse no bloqueó una acción.",
        codeLang: "bash",
        code: "claude -p \"Verifica el estado de git\" \\\n  --debug \"api,hooks\" \\\n  --verbose"
      },
      officialSource: {
        title: "Claude Code CLI Reference",
        url: "https://code.claude.com/docs/en/cli-reference"
      }
    },

    /* ------------------------------------------------------------------------
     * CATEGORÍA: headless (6)
     * ------------------------------------------------------------------------ */
    {
      id: "print-headless",
      name: "Modo headless no interactivo",
      category: "headless",
      surface: ["CLI"],
      cliFlag: "-p, --print [prompt]",
      sdkPython: null,
      sdkTs: null,
      values: "Booleano con prompt como argumento o recibido por stdin (pipe).",
      summary: "Ejecuta Claude Code una sola vez sin interfaz TUI y escribe la respuesta en stdout.",
      didacticExplanation:
        "Es la base de toda automatización con Claude Code desde shell, GitHub Actions, Makefiles o scripts internos. Recibe un prompt por argumento o tubería (stdin), ejecuta las herramientas permitidas de forma no interactiva, imprime el resultado en stdout y sale con un código de estado estándar.",
      gotcha:
        "Al no haber interfaz interactiva para aprobar prompts de permisos, cualquier herramienta no pre-aprobada mediante --allowedTools o --permission-mode quedará bloqueada o fallará según la configuración.",
      useCase: {
        title: "Analizar logs por pipe en CI",
        scenario: "Enviar la salida de error de un build directamente a Claude Code para obtener la causa raíz.",
        codeLang: "bash",
        code: "cat build.log | claude -p \"Identifica el error raíz y el archivo afectado\" \\\n  --max-turns 1"
      },
      officialSource: {
        title: "Run Claude Code programmatically (Headless)",
        url: "https://code.claude.com/docs/en/headless"
      }
    },
    {
      id: "output-format",
      name: "Formato de salida programática",
      category: "headless",
      surface: ["CLI"],
      cliFlag: "--output-format <format>",
      sdkPython: null,
      sdkTs: null,
      values: "text (default) | json | stream-json",
      summary: "Controla si la salida headless es texto plano, un objeto JSON final o streaming NDJSON.",
      didacticExplanation:
        "Permite integrar Claude Code limpiamente con otras herramientas. Usa text para lectura humana rápida, json para capturar un único objeto con result, session_id y metadatos de uso/costo, y stream-json para procesar cada mensaje y evento en tiempo real como JSON delimitado por líneas (NDJSON).",
      gotcha:
        "Al usar --output-format stream-json con -p, suele ser necesario combinarlo con --verbose para recibir el flujo completo de eventos en CLI. Además, recuerda parsear json con jq en lugar de regex sobre texto.",
      useCase: {
        title: "Extraer resultado y session_id en bash",
        scenario: "Capturar el costo y el texto final de una ejecución headless usando jq.",
        codeLang: "bash",
        code: "claude -p \"Lista los endpoints REST en src/routes/\" \\\n  --output-format json | jq -r '{session_id, total_cost_usd, result}'"
      },
      officialSource: {
        title: "Run Claude Code programmatically (Headless)",
        url: "https://code.claude.com/docs/en/headless"
      }
    },
    {
      id: "json-schema",
      name: "Salida estructurada con JSON Schema",
      category: "headless",
      surface: ["CLI", "Python SDK", "TypeScript SDK"],
      cliFlag: "--json-schema '<schema>'",
      sdkPython: "output_format={\"type\": \"json_schema\", \"schema\": ...}",
      sdkTs: "outputFormat?: { type: \"json_schema\"; schema: Record<string, unknown> }",
      values: "JSON Schema válido (objeto JSON serializado en CLI o diccionario/objeto en SDK).",
      summary: "Garantiza una salida estructurada validada contra un esquema JSON específico.",
      didacticExplanation:
        "Cuando un sistema posterior (base de datos, comentario de PR, ticket de Jira) consume la respuesta de Claude, pedir 'responde en JSON' en el prompt no garantiza estructura estricta. Con --json-schema o output_format/outputFormat, la salida final se entrega en un campo estructurado (structured_output) ajustado exactamente al contrato definido.",
      gotcha:
        "El esquema debe ser válido y razonablemente acotado. Evita usar el mismo nombre que --output-format en CLI: --output-format define el transporte (json/stream-json) mientras --json-schema define el esquema del dato resultante.",
      useCase: {
        title: "Clasificación de hallazgos de seguridad",
        scenario: "Exigir severidad, archivo y recomendación en formato JSON estricto.",
        codeLang: "bash",
        code: "claude -p \"Evalúa si src/auth.ts tiene vulnerabilidades\" \\\n  --output-format json \\\n  --json-schema '{\"type\":\"object\",\"properties\":{\"severity\":{\"enum\":[\"low\",\"medium\",\"high\"]},\"summary\":{\"type\":\"string\"}},\"required\":[\"severity\",\"summary\"]}'"
      },
      officialSource: {
        title: "Run Claude Code programmatically (Headless)",
        url: "https://code.claude.com/docs/en/headless"
      }
    },
    {
      id: "input-format",
      name: "Formato de entrada streaming",
      category: "headless",
      surface: ["CLI"],
      cliFlag: "--input-format <format>",
      sdkPython: null,
      sdkTs: null,
      values: "text (default) | stream-json",
      summary: "Permite enviar múltiples mensajes estructurados por stdin en modo streaming.",
      didacticExplanation:
        "Con --input-format stream-json (usualmente acompañado de --output-format stream-json), un proceso padre puede mantener una sesión viva de Claude Code enviando mensajes NDJSON por stdin y leyendo respuestas incrementales por stdout. Esto habilita protocolos bidireccionales, pausas controladas e integración con wrappers personalizados.",
      gotcha:
        "No mezcles texto plano por stdin cuando activas stream-json: cada línea debe ser un objeto JSON válido con la estructura de mensaje esperada, o el parser de entrada fallará.",
      useCase: {
        title: "Sesión bidireccional controlada desde un wrapper",
        scenario: "Abrir Claude Code en modo NDJSON para inyectar turnos sucesivos desde otro proceso.",
        codeLang: "bash",
        code: "claude -p \\\n  --input-format stream-json \\\n  --output-format stream-json \\\n  --verbose"
      },
      officialSource: {
        title: "Claude Code CLI Reference",
        url: "https://code.claude.com/docs/en/cli-reference"
      }
    },
    {
      id: "include-partial-messages",
      name: "Mensajes parciales en streaming",
      category: "headless",
      surface: ["CLI", "Python SDK", "TypeScript SDK"],
      cliFlag: "--include-partial-messages",
      sdkPython: "include_partial_messages: bool = False",
      sdkTs: "includePartialMessages?: boolean",
      values: "Booleano (default: false).",
      summary: "Emite fragmentos incrementales de respuesta conforme el modelo los genera.",
      didacticExplanation:
        "Por defecto, stream-json y el SDK entregan mensajes completos al finalizar cada bloque. Activar include_partial_messages emite eventos de stream en vivo (token a token / delta a delta), esencial para interfaces de usuario reactivas, barras de progreso o consolas donde la latencia percibida importa.",
      gotcha:
        "Incrementa drásticamente el volumen de eventos emitidos. Si tu consumidor solo necesita el resultado final o los bloques completos de herramientas, déjalo desactivado para simplificar el procesamiento.",
      useCase: {
        title: "Streaming token a token en TypeScript SDK",
        scenario: "Mostrar la respuesta en una UI web conforme se genera en tiempo real.",
        codeLang: "typescript",
        code: "import { query } from \"@anthropic-ai/claude-agent-sdk\";\n\nfor await (const msg of query({\n  prompt: \"Explica este stack trace paso a paso\",\n  options: { includePartialMessages: true },\n})) {\n  if (msg.type === \"stream_event\") process.stdout.write(\".\");\n}"
      },
      officialSource: {
        title: "Claude Agent SDK — TypeScript",
        url: "https://code.claude.com/docs/en/agent-sdk/typescript"
      }
    },
    {
      id: "bare-mode",
      name: "Modo mínimo aislado (--bare)",
      category: "headless",
      surface: ["CLI"],
      cliFlag: "--bare",
      sdkPython: null,
      sdkTs: null,
      values: "Booleano (pensado para llamadas programáticas rápidas y reproducibles).",
      summary: "Ejecuta -p omitiendo hooks, skills, plugins, MCP, memoria y descubrimiento automático.",
      didacticExplanation:
        "En scripts de CI o automatizaciones estrictamente deterministas, cargar archivos CLAUDE.md, hooks locales, servidores MCP y plugins del desarrollador puede introducir latencia innecesaria o efectos secundarios imprevistos. --bare arranca Claude Code en un estado limpio y predecible para ejecuciones rápidas y reproducibles.",
      gotcha:
        "Con --bare no se heredan tus hooks ni MCP globales ni CLAUDE.md; si tu script necesita un system prompt, reglas o herramientas MCP específicas, debes pasarlas explícitamente por flags.",
      useCase: {
        title: "Ejecución limpia y rápida en CI",
        scenario: "Generar una nota de release sin depender de la configuración local de la máquina.",
        codeLang: "bash",
        code: "claude -p \"Redacta el changelog para v2.4.0\" \\\n  --bare \\\n  --model haiku \\\n  --output-format text"
      },
      officialSource: {
        title: "Claude Code CLI Reference",
        url: "https://code.claude.com/docs/en/cli-reference"
      }
    },

    /* ------------------------------------------------------------------------
     * CATEGORÍA: permissions (8)
     * ------------------------------------------------------------------------ */
    {
      id: "allowed-tools",
      name: "Herramientas auto-aprobadas",
      category: "permissions",
      surface: ["CLI", "Python SDK", "TypeScript SDK"],
      cliFlag: "--allowedTools <rules...>",
      sdkPython: "allowed_tools: list[str] = field(default_factory=list)",
      sdkTs: "allowedTools?: string[]",
      values: "Lista de nombres o patrones de herramientas (ej. \"Read\", \"Edit\", \"Bash(git diff *)\").",
      summary: "Auto-aprueba las herramientas listadas sin pedir confirmación interactiva.",
      didacticExplanation:
        "Facilita automatizar flujos seguros permitiendo que Claude ejecute operaciones específicas (como leer archivos o correr tests unitarios) sin detenerse a pedir permiso al usuario. Soporta reglas granulares sobre comandos Bash para aprobar únicamente subcomandos seguros.",
      gotcha:
        "Trampa clásica de producción y CCAR-F: allowed_tools NO restringe el conjunto de herramientas disponibles ni impide usar otras herramientas. Solo las auto-aprueba. Si quieres impedir herramientas, usa disallowed_tools; si quieres limitar cuáles existen, usa tools.",
      useCase: {
        title: "Auto-aprobar lectura y comandos git seguros",
        scenario: "Permitir inspección de código y git status/diff sin interrumpir al usuario.",
        codeLang: "python",
        code: "from claude_agent_sdk import ClaudeAgentOptions\n\noptions = ClaudeAgentOptions(\n    allowed_tools=[\"Read\", \"Grep\", \"Bash(git diff *)\", \"Bash(git status)\"],\n)"
      },
      officialSource: {
        title: "Claude Agent SDK — Python",
        url: "https://code.claude.com/docs/en/agent-sdk/python"
      }
    },
    {
      id: "disallowed-tools",
      name: "Herramientas prohibidas",
      category: "permissions",
      surface: ["CLI", "Python SDK", "TypeScript SDK"],
      cliFlag: "--disallowedTools <rules...>",
      sdkPython: "disallowed_tools: list[str] = field(default_factory=list)",
      sdkTs: "disallowedTools?: string[]",
      values: "Lista de nombres o patrones de herramientas (ej. \"Write\", \"Edit\", \"Bash(rm *)\").",
      summary: "Bloquea explícitamente las herramientas o patrones especificados.",
      didacticExplanation:
        "Funciona como lista de denegación (denylist). Úsala cuando un agente debe operar en modo de solo lectura o cuando necesitas prohibir comandos destructivos específicos (como rm o git push --force) independientemente de otros permisos otorgados.",
      gotcha:
        "A diferencia de tools (que define el inventario exacto), disallowed_tools resta sobre el conjunto existente. Si se añade una nueva herramienta MCP, seguirá disponible salvo que también la bloquees o uses una allowlist real con tools.",
      useCase: {
        title: "Agente revisor sin capacidad de escritura",
        scenario: "Garantizar que un revisor automático no modifique archivos ni ejecute shell.",
        codeLang: "bash",
        code: "claude -p \"Audita el módulo de pagos\" \\\n  --disallowedTools \"Edit\" \"Write\" \"Bash\""
      },
      officialSource: {
        title: "Claude Code CLI Reference",
        url: "https://code.claude.com/docs/en/cli-reference"
      }
    },
    {
      id: "tools-list",
      name: "Conjunto exacto de herramientas disponibles",
      category: "permissions",
      surface: ["CLI", "Python SDK", "TypeScript SDK"],
      cliFlag: "--tools <names...>",
      sdkPython: "tools: list[str] | ToolsPreset | None = None",
      sdkTs: "tools?: string[] | { type: \"preset\"; preset: \"claude_code\" }",
      values: "Lista explícita de herramientas, cadena vacía \"\" para desactivar todas, o preset claude_code.",
      summary: "Restringe el conjunto de herramientas integradas expuestas al modelo.",
      didacticExplanation:
        "Esta es la opción correcta cuando necesitas una allowlist real del catálogo de herramientas. Reducir el número de herramientas no solo refuerza la seguridad, sino que también ahorra tokens de contexto (menos definiciones de esquemas en cada turno) y mejora la precisión del modelo al elegir.",
      gotcha:
        "No confundas --tools con --allowedTools: --tools controla qué herramientas existen para Claude; --allowedTools solo evita el diálogo de confirmación para las que coincidan.",
      useCase: {
        title: "Exponer únicamente Read y Grep",
        scenario: "Crear un asistente de búsqueda documental con mínimo surface area.",
        codeLang: "typescript",
        code: "import { query } from \"@anthropic-ai/claude-agent-sdk\";\n\nconst q = query({\n  prompt: \"¿Dónde se configura el pool de conexiones a Postgres?\",\n  options: {\n    tools: [\"Read\", \"Grep\", \"Glob\"],\n  },\n});"
      },
      officialSource: {
        title: "Claude Agent SDK — TypeScript",
        url: "https://code.claude.com/docs/en/agent-sdk/typescript"
      }
    },
    {
      id: "permission-mode",
      name: "Modo de permisos de la sesión",
      category: "permissions",
      surface: ["CLI", "Python SDK", "TypeScript SDK"],
      cliFlag: "--permission-mode <mode>",
      sdkPython: "permission_mode: PermissionMode | None = None",
      sdkTs: "permissionMode?: PermissionMode",
      values: "default | acceptEdits | plan | bypassPermissions | dontAsk | auto (según superficie/versión).",
      summary: "Define la política global con la que se evalúan y aprueban llamadas a herramientas.",
      didacticExplanation:
        "Permite adaptar el nivel de autonomía al entorno: plan para diseñar sin tocar archivos, acceptEdits para agilizar refactors supervisados en local, dontAsk para denegar todo lo no pre-aprobado en scripts headless, o bypassPermissions únicamente en contenedores efímeros y aislados.",
      gotcha:
        "Evita bypassPermissions en estaciones de trabajo con credenciales reales o repositorios sin respaldo. En CI no interactivo, suele ser mucho más seguro usar dontAsk junto con allowed_tools explícitas.",
      useCase: {
        title: "Generar un plan técnico sin modificar el repo",
        scenario: "Ejecutar un análisis arquitectónico garantizando que no se escriba ningún archivo.",
        codeLang: "bash",
        code: "claude -p \"Diseña la migración de Express a Fastify\" \\\n  --permission-mode plan"
      },
      officialSource: {
        title: "Claude Code CLI Reference",
        url: "https://code.claude.com/docs/en/cli-reference"
      }
    },
    {
      id: "skip-permissions",
      name: "Omitir comprobaciones de permisos (Sandbox)",
      category: "permissions",
      surface: ["CLI", "TypeScript SDK"],
      cliFlag: "--dangerously-skip-permissions | --allow-dangerously-skip-permissions",
      sdkPython: null,
      sdkTs: "allowDangerouslySkipPermissions?: boolean",
      values: "Booleano. Usar exclusivamente en entornos aislados (contenedores/VMs sin secretos).",
      summary: "Desactiva o habilita la opción de omitir todos los diálogos y barreras de permisos.",
      didacticExplanation:
        "--dangerously-skip-permissions salta todas las confirmaciones de herramientas para máxima velocidad en sandboxes desechables (por ejemplo, un runner Docker sin acceso a red externa). La variante --allow-dangerously-skip-permissions / allowDangerouslySkipPermissions solo desbloquea la posibilidad de cambiar al modo bypassPermissions sin activarlo de inmediato.",
      gotcha:
        "Un prompt injection en un archivo del repositorio o en salida web puede ejecutar comandos arbitrarios con todos los privilegios del proceso. Nunca lo uses en máquinas con acceso directo a producción.",
      useCase: {
        title: "Habilitar bypass solo dentro de un contenedor CI",
        scenario: "Permitir ejecución completamente autónoma dentro de un sandbox efímero de pruebas.",
        codeLang: "bash",
        code: "docker run --rm -v \"$PWD:/repo\" -w /repo claude-runner \\\n  claude -p \"Ejecuta y repara los tests unitarios\" \\\n  --dangerously-skip-permissions"
      },
      officialSource: {
        title: "Claude Code CLI Reference",
        url: "https://code.claude.com/docs/en/cli-reference"
      }
    },
    {
      id: "can-use-tool",
      name: "Callback programático de autorización",
      category: "permissions",
      surface: ["Python SDK", "TypeScript SDK"],
      cliFlag: "--permission-prompt-tool <name>",
      sdkPython: "can_use_tool: CanUseTool | None = None  # vs permission_prompt_tool_name",
      sdkTs: "canUseTool?: CanUseTool  // vs permissionPromptToolName",
      values: "Función async que retorna allow o deny (con mensaje/input actualizado) o nombre de herramienta MCP.",
      summary: "Intercepta cada solicitud de permiso en código propio para decidir si se aprueba o deniega.",
      didacticExplanation:
        "Cuando las reglas estáticas de allowed_tools no bastan (por ejemplo, aprobar comandos solo si afectan a /tmp, consultar una tabla RBAC o pedir confirmación en Slack/UI), el callback can_use_tool / canUseTool permite implementar lógica dinámica de autorización en tu propia aplicación. Alternativamente, permission_prompt_tool_name delega esa decisión a una herramienta MCP externa.",
      gotcha:
        "can_use_tool y permission_prompt_tool_name son excluyentes en la práctica: no configures ambos esperando que se encadenen. Si usas can_use_tool, asegúrate de validar errores y retornar explícitamente deny ante entradas sospechosas.",
      useCase: {
        title: "Aprobar solo lecturas dentro de src/",
        scenario: "Validar dinámicamente el input de la herramienta antes de permitir su ejecución.",
        codeLang: "typescript",
        code: "options: {\n  canUseTool: async (toolName, input) => {\n    if (toolName === \"Edit\" && String(input.file_path).startsWith(\"src/\")) {\n      return { behavior: \"allow\", updatedInput: input };\n    }\n    return { behavior: \"deny\", message: \"Solo se permite editar archivos en src/\" };\n  },\n}"
      },
      officialSource: {
        title: "Claude Agent SDK — TypeScript",
        url: "https://code.claude.com/docs/en/agent-sdk/typescript"
      }
    },
    {
      id: "permission-prompts",
      name: "Control de prompts de permiso en host",
      category: "permissions",
      surface: ["CLI", "TypeScript SDK"],
      cliFlag: "--permission-prompts <mode>",
      sdkPython: null,
      sdkTs: "permissionPrompts?: \"host\" | \"none\"",
      values: "host | none",
      summary: "Indica si las solicitudes de permiso se reenvían al host o se suprimen por completo.",
      didacticExplanation:
        "En integraciones embebidas o pipelines sin operador humano, configurar permissionPrompts en \"none\" evita que el agente se quede esperando indefinidamente una aprobación del host. Con \"host\", las solicitudes interactivas se delegan a la interfaz anfitriona que ejecuta Claude Code.",
      gotcha:
        "No habilita herramientas por sí solo: con \"none\", las acciones que requieran permiso y no estén pre-aprobadas no podrán confirmarse de forma interactiva.",
      useCase: {
        title: "Evitar bloqueos en runner sin operador",
        scenario: "Ejecutar un agente headless impidiendo que espere respuestas interactivas del host.",
        codeLang: "bash",
        code: "claude -p \"Genera reporte de cobertura\" \\\n  --permission-prompts none \\\n  --allowedTools \"Read\" \"Bash(npm test)\""
      },
      officialSource: {
        title: "Claude Code CLI Reference",
        url: "https://code.claude.com/docs/en/cli-reference"
      }
    },
    {
      id: "sandbox-settings",
      name: "Configuración de aislamiento (Sandbox)",
      category: "permissions",
      surface: ["Python SDK", "TypeScript SDK"],
      cliFlag: null,
      sdkPython: "sandbox: SandboxSettings | None = None",
      sdkTs: "sandbox?: SandboxSettings",
      values: "Objeto con enabled, autoAllowBashIfSandboxed, network, excludedCommands y failIfUnavailable.",
      summary: "Ejecuta comandos Bash dentro de un sandbox de sistema operativo con reglas de red y archivos.",
      didacticExplanation:
        "El sandboxing añade defensa en profundidad a nivel de SO (restringiendo acceso al sistema de archivos y destinos de red salientes) más allá de los permisos de herramientas. Permite incluso auto-aprobar comandos Bash cuando están efectivamente confinados dentro del sandbox.",
      gotcha:
        "Diferencia crítica entre SDKs: el valor por defecto de sandbox.failIfUnavailable es False en Python SDK (continúa sin sandbox si no está disponible) pero true en TypeScript SDK (falla cerrado para evitar ejecución sin aislamiento). Revísalo siempre explícitamente.",
      useCase: {
        title: "Sandbox estricto fail-closed en Python",
        scenario: "Forzar que la ejecución falle si el sandbox del SO no está disponible.",
        codeLang: "python",
        code: "from claude_agent_sdk import ClaudeAgentOptions\n\noptions = ClaudeAgentOptions(\n    sandbox={\n        \"enabled\": True,\n        \"autoAllowBashIfSandboxed\": True,\n        \"failIfUnavailable\": True,\n    }\n)"
      },
      officialSource: {
        title: "Claude Agent SDK — Python",
        url: "https://code.claude.com/docs/en/agent-sdk/python"
      }
    },

    /* ------------------------------------------------------------------------
     * CATEGORÍA: sessions (9)
     * ------------------------------------------------------------------------ */
    {
      id: "continue-session",
      name: "Continuar la sesión más reciente",
      category: "sessions",
      surface: ["CLI", "Python SDK", "TypeScript SDK"],
      cliFlag: "-c, --continue",
      sdkPython: "continue_conversation: bool = False",
      sdkTs: "continue?: boolean",
      values: "Booleano.",
      summary: "Reanuda automáticamente la última conversación del directorio de trabajo actual.",
      didacticExplanation:
        "Evita tener que recordar o copiar UUIDs de sesión cuando encadenas pasos rápidos en el mismo proyecto. Conserva todo el historial previo, decisiones arquitectónicas y contexto de archivos leídos durante la sesión más reciente del directorio actual.",
      gotcha:
        "En scripts concurrentes o CI paralelo, --continue es riesgoso porque puede engancharse a la sesión de otro job que terminó justo antes en el mismo cwd. Prefiere siempre --resume con un session_id explícito en automatizaciones.",
      useCase: {
        title: "Encadenar un segundo paso sobre la última sesión",
        scenario: "Pedir los tests tras haber implementado un feature en la invocación anterior.",
        codeLang: "bash",
        code: "claude -c -p \"Ahora escribe los tests unitarios para los cambios que acabas de hacer\""
      },
      officialSource: {
        title: "Claude Code CLI Reference",
        url: "https://code.claude.com/docs/en/cli-reference"
      }
    },
    {
      id: "resume-session",
      name: "Reanudar sesión específica por ID o mensaje",
      category: "sessions",
      surface: ["CLI", "Python SDK", "TypeScript SDK"],
      cliFlag: "-r, --resume [session-id]",
      sdkPython: "resume: str | None = None",
      sdkTs: "resume?: string  // + resumeSessionAt?: string",
      values: "ID de sesión (UUID), nombre opcional o vacío en CLI para selector interactivo.",
      summary: "Retoma exactamente una sesión anterior por su identificador o punto de mensaje.",
      didacticExplanation:
        "Es el mecanismo determinista para conversaciones de larga duración, flujos multi-etapa con aprobación humana y agentes que persisten estado entre ejecuciones. En TypeScript SDK también dispones de resumeSessionAt para reanudar exactamente desde el UUID de un mensaje específico.",
      gotcha:
        "Reanudar una sesión muy larga arrastra su contexto acumulado; si el problema cambió por completo, gastarás tokens innecesarios y contaminarás la atención del modelo. Usa /clear o inicia una sesión nueva en ese caso.",
      useCase: {
        title: "Reanudar un flujo tras aprobación humana",
        scenario: "Continuar exactamente la sesión guardada después de revisar el plan.",
        codeLang: "typescript",
        code: "import { query } from \"@anthropic-ai/claude-agent-sdk\";\n\nconst q = query({\n  prompt: \"Plan aprobado. Procede con la implementación.\",\n  options: {\n    resume: savedSessionId,\n    maxTurns: 15,\n  },\n});"
      },
      officialSource: {
        title: "Claude Agent SDK — TypeScript",
        url: "https://code.claude.com/docs/en/agent-sdk/typescript"
      }
    },
    {
      id: "fork-session",
      name: "Bifurcar sesión (Fork)",
      category: "sessions",
      surface: ["CLI", "Python SDK", "TypeScript SDK"],
      cliFlag: "--fork-session",
      sdkPython: "fork_session: bool = False",
      sdkTs: "forkSession?: boolean",
      values: "Booleano (se usa combinado con --resume o --continue / resume).",
      summary: "Crea un nuevo ID de sesión copiando el historial previo sin mutar la sesión original.",
      didacticExplanation:
        "Muy útil para explorar dos estrategias de diseño o dos posibles parches partiendo del mismo punto de investigación. Al bifurcar, Claude conserva el análisis ya hecho pero escribe los nuevos turnos en un historial independiente, manteniendo intacta la rama base.",
      gotcha:
        "Solo clona el historial de conversación de la sesión, no crea una copia de tus archivos en disco. Si vas a editar código en paralelo entre dos forks, combínalo con --worktree.",
      useCase: {
        title: "Comparar dos enfoques arquitectónicos",
        scenario: "Partir de la sesión de investigación para probar una solución alternativa.",
        codeLang: "bash",
        code: "claude --resume 9f8e7d6c --fork-session \\\n  -p \"Explora una alternativa usando SQLite en lugar de Redis\""
      },
      officialSource: {
        title: "Claude Code CLI Reference",
        url: "https://code.claude.com/docs/en/cli-reference"
      }
    },
    {
      id: "session-id-persistence",
      name: "ID de sesión y persistencia",
      category: "sessions",
      surface: ["CLI", "TypeScript SDK"],
      cliFlag: "--session-id <uuid> | --no-session-persistence",
      sdkPython: null,
      sdkTs: "persistSession?: boolean",
      values: "UUID válido para --session-id; booleano para persistencia (default: true en interactivo).",
      summary: "Fija un identificador explícito de sesión o desactiva su escritura en disco.",
      didacticExplanation:
        "--session-id te permite asignar un UUID conocido desde el arranque (útil para correlacionar logs, trazas OpenTelemetry o tickets). Por su parte, --no-session-persistence / persistSession: false evita guardar el transcript en disco en ejecuciones efímeras, sensibles o de alto volumen.",
      gotcha:
        "En modo print sin persistencia no podrás ejecutar --resume después sobre esa llamada. Si manejas datos regulados o secretos transitorios, desactivar la persistencia reduce la superficie de exposición local.",
      useCase: {
        title: "Ejecución efímera sin rastro en disco",
        scenario: "Procesar una consulta sensible en CI sin persistir el historial de sesión.",
        codeLang: "bash",
        code: "claude -p \"Valida este reporte de incidentes\" \\\n  --no-session-persistence \\\n  --output-format json"
      },
      officialSource: {
        title: "Claude Code CLI Reference",
        url: "https://code.claude.com/docs/en/cli-reference"
      }
    },
    {
      id: "cwd-option",
      name: "Directorio de trabajo (cwd)",
      category: "sessions",
      surface: ["Python SDK", "TypeScript SDK"],
      cliFlag: null,
      sdkPython: "cwd: str | Path | None = None",
      sdkTs: "cwd?: string",
      values: "Ruta absoluta o relativa al directorio raíz del proyecto (default: cwd del proceso).",
      summary: "Establece el directorio base donde opera el agente, sus herramientas y la búsqueda de CLAUDE.md.",
      didacticExplanation:
        "En aplicaciones servidor o monorepos que lanzan múltiples agentes sobre distintos paquetes o clones temporales, fijar cwd garantiza que las rutas relativas, comandos git, descubrimiento de CLAUDE.md y sesiones se resuelvan en el repositorio exacto y no en la carpeta donde arrancó el servidor.",
      gotcha:
        "Si el directorio indicado no existe o el proceso carece de permisos de lectura/escritura, la sesión fallará al iniciarse o al intentar ejecutar herramientas de archivo.",
      useCase: {
        title: "Ejecutar un agente sobre un paquete específico",
        scenario: "Apuntar el SDK a un subproyecto clonado temporalmente.",
        codeLang: "python",
        code: "from pathlib import Path\nfrom claude_agent_sdk import ClaudeAgentOptions\n\noptions = ClaudeAgentOptions(\n    cwd=Path(\"/workspaces/checkout-service\"),\n    allowed_tools=[\"Read\", \"Grep\"],\n)"
      },
      officialSource: {
        title: "Claude Agent SDK — Python",
        url: "https://code.claude.com/docs/en/agent-sdk/python"
      }
    },
    {
      id: "add-dir",
      name: "Directorios adicionales permitidos",
      category: "sessions",
      surface: ["CLI", "Python SDK", "TypeScript SDK"],
      cliFlag: "--add-dir <directories...>",
      sdkPython: "add_dirs: list[str | Path] = field(default_factory=list)",
      sdkTs: "additionalDirectories?: string[]",
      values: "Lista de rutas de directorios adicionales fuera del cwd principal.",
      summary: "Concede acceso a directorios extra fuera de la raíz del proyecto actual.",
      didacticExplanation:
        "Es la solución limpia para arquitecturas multi-repo o monorepos donde el backend necesita consultar contratos OpenAPI, librerías compartidas o documentación ubicada en otra carpeta. Expande explícitamente el alcance de trabajo sin tener que abrir la sesión en el directorio padre de todo tu disco.",
      gotcha:
        "Añadir un directorio muy amplio (como el home completo) aumenta el riesgo de leer o modificar archivos no deseados. Incluye únicamente las carpetas específicas requeridas por la tarea.",
      useCase: {
        title: "Compartir esquemas de otro repositorio",
        scenario: "Implementar un cliente consumiendo los contratos en ../shared-contracts.",
        codeLang: "bash",
        code: "claude --add-dir ../shared-contracts \\\n  -p \"Actualiza el cliente TypeScript según el OpenAPI compartido\""
      },
      officialSource: {
        title: "Claude Code CLI Reference",
        url: "https://code.claude.com/docs/en/cli-reference"
      }
    },
    {
      id: "worktree-flag",
      name: "Aislamiento con Git Worktree",
      category: "sessions",
      surface: ["CLI"],
      cliFlag: "-w, --worktree [name]",
      sdkPython: null,
      sdkTs: null,
      values: "Nombre opcional del worktree (si se omite, se genera uno único).",
      summary: "Arranca la sesión dentro de un git worktree aislado sin alterar tu rama actual.",
      didacticExplanation:
        "Permite ejecutar agentes en paralelo sobre el mismo repositorio sin conflictos de archivos ni cambios sin commitear pisándose entre sí. Cada sesión obtiene su propio árbol de trabajo y rama dedicada, ideal para delegar fixes, pruebas experimentales o refactorizaciones largas mientras sigues programando en tu rama principal.",
      gotcha:
        "Requiere estar dentro de un repositorio git inicializado y que los archivos necesarios no dependan de artefactos ignorados no replicados (como node_modules si el entorno no los instala o enlaza).",
      useCase: {
        title: "Lanzar un fix en paralelo en su propio worktree",
        scenario: "Corregir un bug urgente sin interrumpir tu rama de trabajo actual.",
        codeLang: "bash",
        code: "claude -w fix-auth-timeout \\\n  \"Investiga y corrige el timeout en refreshToken()\""
      },
      officialSource: {
        title: "Claude Code CLI Reference",
        url: "https://code.claude.com/docs/en/cli-reference"
      }
    },
    {
      id: "settings-sources",
      name: "Fuentes y archivo de configuración",
      category: "sessions",
      surface: ["CLI", "Python SDK", "TypeScript SDK"],
      cliFlag: "--settings <file-or-json> | --setting-sources <sources>",
      sdkPython: "setting_sources: list[SettingSource] | None = None",
      sdkTs: "settingSources?: SettingSource[]",
      values: "user | project | local (y en CLI ruta a archivo JSON o string JSON para --settings).",
      summary: "Controla qué capas de configuración (usuario, proyecto, local) se cargan en la sesión.",
      didacticExplanation:
        "El SDK y el CLI separan la configuración en tres niveles: user (~/.claude/), project (.claude/ en repo) y local (.claude/settings.local.json). Elegir explícitamente setting_sources te da control total: en CI o productos embebidos puedes omitir user para garantizar comportamiento idéntico en cualquier máquina, o cargar solo project.",
      gotcha:
        "Si en el Agent SDK omites setting_sources (o pasas lista vacía), no se cargará automáticamente CLAUDE.md ni hooks de proyecto desde el filesystem según los valores por defecto del SDK. Declara [\"project\"] cuando dependas de ellos.",
      useCase: {
        title: "Cargar solo configuración del repositorio en SDK",
        scenario: "Aislar un servicio de preferencias personales del usuario del host.",
        codeLang: "typescript",
        code: "options: {\n  settingSources: [\"project\"],\n  cwd: \"/app/repo\",\n}"
      },
      officialSource: {
        title: "Claude Agent SDK — TypeScript",
        url: "https://code.claude.com/docs/en/agent-sdk/typescript"
      }
    },
    {
      id: "env-vars",
      name: "Variables de entorno del agente (diff Py vs TS)",
      category: "sessions",
      surface: ["Python SDK", "TypeScript SDK"],
      cliFlag: null,
      sdkPython: "env: dict[str, str] = field(default_factory=dict)",
      sdkTs: "env?: Record<string, string | undefined>",
      values: "Mapa clave-valor de variables de entorno para el subproceso de Claude Code.",
      summary: "Inyecta variables de entorno en la ejecución del SDK con comportamiento distinto en Py y TS.",
      didacticExplanation:
        "Sirve para pasar tokens de API, flags de telemetría, rutas de herramientas o configuración específica del subproceso sin mutar el entorno global del proceso padre. Es especialmente importante cuando un mismo servidor atiende varios tenants o entornos con credenciales diferentes.",
      gotcha:
        "Diferencia crítica entre SDKs: en Python SDK, `env` se FUSIONA sobre `os.environ` (hereda el entorno existente). En TypeScript SDK, pasar `env` REEMPLAZA `process.env` por completo, por lo que debes propagar `{ ...process.env, MI_VAR: \"valor\" }` si necesitas PATH, HOME o credenciales del sistema.",
      useCase: {
        title: "Propagar process.env correctamente en TypeScript",
        scenario: "Añadir una variable propia sin perder PATH ni claves existentes.",
        codeLang: "typescript",
        code: "options: {\n  env: {\n    ...process.env,\n    CLAUDE_CODE_USE_BEDROCK: \"1\",\n    APP_ENV: \"staging\",\n  },\n}"
      },
      officialSource: {
        title: "Claude Agent SDK — TypeScript",
        url: "https://code.claude.com/docs/en/agent-sdk/typescript"
      }
    },

    /* ------------------------------------------------------------------------
     * CATEGORÍA: extensibility (7)
     * ------------------------------------------------------------------------ */
    {
      id: "system-prompt-flags",
      name: "System prompt personalizado o extendido",
      category: "extensibility",
      surface: ["CLI", "Python SDK", "TypeScript SDK"],
      cliFlag: "--system-prompt <text> | --append-system-prompt <text>",
      sdkPython: "system_prompt: str | SystemPromptPreset | None = None",
      sdkTs: "systemPrompt?: string | { type: \"preset\"; preset: \"claude_code\"; append?: string }",
      values: "Texto plano, archivo (variantes *-file en CLI) o preset claude_code con campo append.",
      summary: "Reemplaza o amplía las instrucciones del sistema de Claude Code.",
      didacticExplanation:
        "Usar append (--append-system-prompt o preset con append) es casi siempre la mejor opción: conserva todas las instrucciones optimizadas de Claude Code para edición y uso de herramientas y solo agrega las reglas de tu dominio. Reemplazarlo por completo solo se recomienda cuando construyes un agente especializado totalmente distinto.",
      gotcha:
        "Si pasas un string plano en system_prompt / systemPrompt (o usas --system-prompt), pierdes las instrucciones integradas del preset claude_code. Usa el objeto preset con append para evitar degradar el uso de herramientas.",
      useCase: {
        title: "Extender el preset oficial en Python",
        scenario: "Añadir convenciones de revisión sin perder las capacidades nativas de Claude Code.",
        codeLang: "python",
        code: "options = ClaudeAgentOptions(\n    system_prompt={\n        \"type\": \"preset\",\n        \"preset\": \"claude_code\",\n        \"append\": \"Responde siempre en español y cita archivo:línea en cada hallazgo.\",\n    }\n)"
      },
      officialSource: {
        title: "Claude Agent SDK — Python",
        url: "https://code.claude.com/docs/en/agent-sdk/python"
      }
    },
    {
      id: "mcp-config-flags",
      name: "Configuración de servidores MCP en ejecución",
      category: "extensibility",
      surface: ["CLI", "Python SDK", "TypeScript SDK"],
      cliFlag: "--mcp-config <file-or-json> | --strict-mcp-config",
      sdkPython: "mcp_servers: dict[str, McpServerConfig] | str | Path",
      sdkTs: "mcpServers?: Record<string, McpServerConfig>",
      values: "Ruta a archivo JSON, JSON inline o diccionario de servidores (stdio, sse, http, sdk).",
      summary: "Conecta servidores MCP externos o in-process para la sesión actual.",
      didacticExplanation:
        "Permite inyectar herramientas externas (bases de datos, trackers, navegadores, APIs internas) únicamente para un comando o servicio concreto, sin ensuciar la configuración global. Añadir --strict-mcp-config en CLI garantiza que se ignoren los MCP configurados fuera de ese archivo.",
      gotcha:
        "Cargar demasiados servidores MCP innecesarios infla el prompt con decenas de esquemas de herramientas, elevando latencia y costo. Usa --strict-mcp-config en CI para mantener un conjunto mínimo y determinista.",
      useCase: {
        title: "Ejecutar solo con el MCP de este pipeline",
        scenario: "Ignorar MCP locales del desarrollador y usar únicamente ./mcp-ci.json.",
        codeLang: "bash",
        code: "claude -p \"Consulta el ticket ENG-42 y resume el contexto\" \\\n  --mcp-config ./mcp-ci.json \\\n  --strict-mcp-config"
      },
      officialSource: {
        title: "Connect Claude Code to tools via MCP",
        url: "https://code.claude.com/docs/en/mcp"
      }
    },
    {
      id: "claude-mcp-cli",
      name: "Subcomandos de gestión `claude mcp`",
      category: "extensibility",
      surface: ["CLI"],
      cliFlag: "claude mcp add | add-json | list | get | remove | login",
      sdkPython: null,
      sdkTs: null,
      values: "Scopes típicos: local, project (.mcp.json) o user.",
      summary: "Administra servidores MCP registrados, su scope, configuración JSON y autenticación OAuth.",
      didacticExplanation:
        "Es la interfaz CLI oficial para dar de alta, inspeccionar y depurar servidores MCP sin editar archivos JSON a mano. add permite registrar servidores HTTP/SSE o stdio, add-json importa definiciones complejas directamente, list/get verifican estado y configuración, remove limpia entradas y login gestiona flujos OAuth.",
      gotcha:
        "Verifica siempre el scope (--scope project vs local vs user): los servidores con credenciales personales no deben guardarse en .mcp.json del repositorio compartido.",
      useCase: {
        title: "Registrar e inspeccionar un servidor MCP HTTP",
        scenario: "Conectar un servidor MCP de documentación para todo el equipo.",
        codeLang: "bash",
        code: "claude mcp add --transport http docs https://mcp.ejemplo.com/mcp\nclaude mcp list\nclaude mcp get docs"
      },
      officialSource: {
        title: "Connect Claude Code to tools via MCP",
        url: "https://code.claude.com/docs/en/mcp"
      }
    },
    {
      id: "agents-definition",
      name: "Definición de subagentes especializados",
      category: "extensibility",
      surface: ["CLI", "Python SDK", "TypeScript SDK"],
      cliFlag: "--agents '<json>'",
      sdkPython: "agents: dict[str, AgentDefinition] | None = None",
      sdkTs: "agents?: Record<string, AgentDefinition>",
      values: "Mapa de nombre -> { description, prompt, tools?, model? }.",
      summary: "Declara subagentes invocables con prompt, modelo y herramientas propias.",
      didacticExplanation:
        "Permite delegar subtareas acotadas (por ejemplo, un investigador de solo lectura o un revisor de seguridad) en un contexto limpio e independiente. Cada subagente puede usar un modelo más rápido/económico y un subconjunto estricto de herramientas, evitando contaminar la ventana de contexto del orquestador principal.",
      gotcha:
        "La description del subagente es crucial: el agente principal decide cuándo invocarlo leyendo ese campo. Si es vaga o se solapa con otros subagentes, no delegará correctamente.",
      useCase: {
        title: "Declarar un subagente revisor en TypeScript SDK",
        scenario: "Definir un subagente especializado únicamente en lectura y auditoría de código.",
        codeLang: "typescript",
        code: "options: {\n  agents: {\n    \"code-reviewer\": {\n      description: \"Revisa diffs buscando bugs y riesgos de seguridad\",\n      prompt: \"Eres un revisor senior. No edites archivos; reporta hallazgos con línea exacta.\",\n      tools: [\"Read\", \"Grep\", \"Glob\"],\n      model: \"sonnet\",\n    },\n  },\n}"
      },
      officialSource: {
        title: "Claude Agent SDK — TypeScript",
        url: "https://code.claude.com/docs/en/agent-sdk/typescript"
      }
    },
    {
      id: "sdk-hooks",
      name: "Hooks programáticos del ciclo de vida",
      category: "extensibility",
      surface: ["Python SDK", "TypeScript SDK"],
      cliFlag: null,
      sdkPython: "hooks: dict[HookEvent, list[HookMatcher]] | None = None",
      sdkTs: "hooks?: Partial<Record<HookEvent, HookCallbackMatcher[]>>",
      values: "Eventos de ciclo de vida + matchers opcionales de herramienta (10 eventos Py / 33 eventos TS en referencia).",
      summary: "Ejecuta callbacks deterministas antes o después de eventos clave del agente.",
      didacticExplanation:
        "Los hooks permiten imponer políticas obligatorias que no dependen de que el modelo 'recuerde' seguir el prompt: bloquear comandos peligrosos en PreToolUse, registrar auditoría en PostToolUse, inyectar contexto al iniciar sesión o validar criterios antes de detenerse (Stop).",
      gotcha:
        "El catálogo de eventos soportados difiere ampliamente entre SDKs: el SDK de Python expone un subconjunto enfocado (10 eventos en la referencia verificada), mientras que TypeScript SDK cubre un conjunto mucho más amplio (33 eventos). Comprueba siempre qué eventos soporta tu SDK antes de diseñar el flujo.",
      useCase: {
        title: "Bloquear comandos destructivos con PreToolUse",
        scenario: "Impedir cualquier invocación de Bash que contenga 'rm -rf' en Python.",
        codeLang: "python",
        code: "from claude_agent_sdk import ClaudeAgentOptions, HookMatcher\n\nasync def block_rm(input_data, tool_use_id, context):\n    cmd = input_data.get(\"tool_input\", {}).get(\"command\", \"\")\n    if \"rm -rf\" in cmd:\n        return {\"decision\": \"block\", \"reason\": \"Comando destructivo prohibido\"}\n    return {}\n\noptions = ClaudeAgentOptions(\n    hooks={\"PreToolUse\": [HookMatcher(matcher=\"Bash\", hooks=[block_rm])]}\n)"
      },
      officialSource: {
        title: "Claude Agent SDK — Python",
        url: "https://code.claude.com/docs/en/agent-sdk/python"
      }
    },
    {
      id: "plugins-and-skills",
      name: "Plugins y Skills por directorio",
      category: "extensibility",
      surface: ["CLI", "Python SDK", "TypeScript SDK"],
      cliFlag: "--plugin-dir <path>",
      sdkPython: "plugins: list[SdkPluginConfig]",
      sdkTs: "plugins?: SdkPluginConfig[]",
      values: "Rutas locales a plugins (type: \"local\", path: ...) y configuración de skills/comandos.",
      summary: "Carga plugins locales que agrupan comandos, agentes, hooks y skills reutilizables.",
      didacticExplanation:
        "Los plugins permiten empaquetar y versionar flujos completos de equipo (skills especializadas, hooks de calidad y subagentes) para cargarlos tanto en pruebas locales con --plugin-dir como de forma programática en el Agent SDK. Es ideal para probar un plugin antes de distribuirlo.",
      gotcha:
        "Si el plugin aporta hooks o herramientas MCP, verifica que sean seguros y compatibles con el entorno headless donde los cargues, ya que se ejecutarán con los privilegios de la sesión.",
      useCase: {
        title: "Probar un plugin local antes de publicarlo",
        scenario: "Arrancar Claude Code cargando únicamente un plugin en desarrollo.",
        codeLang: "bash",
        code: "claude --plugin-dir ./plugins/qa-assistant"
      },
      officialSource: {
        title: "Claude Code CLI Reference",
        url: "https://code.claude.com/docs/en/cli-reference"
      }
    },
    {
      id: "betas-flag",
      name: "Cabeceras de funciones Beta",
      category: "extensibility",
      surface: ["CLI", "Python SDK", "TypeScript SDK"],
      cliFlag: "--betas <betas...>",
      sdkPython: "betas: list[SdkBeta] = field(default_factory=list)",
      sdkTs: "betas?: SdkBeta[]",
      values: "Lista de identificadores beta oficiales de la API de Anthropic.",
      summary: "Activa capacidades experimentales beta de la API de Anthropic en la sesión.",
      didacticExplanation:
        "Permite habilitar de forma opt-in funciones que aún están en fase beta (por ejemplo, ventanas de contexto extendidas cuando tu cuenta y modelo lo soportan) sin esperar a que se conviertan en comportamiento por defecto. Solo afecta a las solicitudes de esa invocación.",
      gotcha:
        "Las betas requieren compatibilidad explícita del modelo, del proveedor (API directa vs cloud) y de tu plan. Una beta no soportada provoca errores de validación HTTP 400 en la primera llamada.",
      useCase: {
        title: "Activar una beta específica en sesión CLI",
        scenario: "Probar una funcionalidad beta documentada sobre un modelo compatible.",
        codeLang: "bash",
        code: "claude --model sonnet --betas context-1m-2025-08-07 \\\n  -p \"Analiza el conjunto completo de especificaciones en docs/\""
      },
      officialSource: {
        title: "Claude Code CLI Reference",
        url: "https://code.claude.com/docs/en/cli-reference"
      }
    },

    /* ------------------------------------------------------------------------
     * CATEGORÍA: slash (8)
     * ------------------------------------------------------------------------ */
    {
      id: "slash-compact-clear",
      name: "/compact y /clear",
      category: "slash",
      surface: ["Slash"],
      cliFlag: null,
      sdkPython: null,
      sdkTs: null,
      values: "/compact [instrucciones opcionales] | /clear [nombre opcional]",
      summary: "Comprime el historial preservando lo esencial (/compact) o reinicia la sesión en cero (/clear).",
      didacticExplanation:
        "La gestión de contexto es el factor más determinante en calidad y costo dentro de Claude Code. Usa /compact (opcionalmente indicando qué conservar, ej. 'preserva el plan de migración y los archivos modificados') cuando sigues en la misma tarea pero el contexto está creciendo. Usa /clear al cambiar de tarea para evitar ruido y pagar tokens por historial irrelevante.",
      gotcha:
        "Muchos usuarios siguen conversando en la misma sesión para tres tareas distintas. Pasar a una nueva feature sin /clear degrada la precisión del modelo y dispara el consumo de tokens.",
      useCase: {
        title: "Compactar preservando decisiones clave",
        scenario: "Liberar ventana de contexto antes de comenzar la fase de implementación.",
        codeLang: "text",
        code: "/compact Conserva únicamente el diseño acordado, las rutas editadas y los tests pendientes\n\n# Al cambiar a una tarea nueva e independiente:\n/clear"
      },
      officialSource: {
        title: "Claude Code Commands",
        url: "https://code.claude.com/docs/en/commands"
      }
    },
    {
      id: "slash-init-memory",
      name: "/init y /memory",
      category: "slash",
      surface: ["Slash"],
      cliFlag: null,
      sdkPython: null,
      sdkTs: null,
      values: "Sin argumentos obligatorios.",
      summary: "Inicializa CLAUDE.md con la arquitectura del proyecto (/init) y abre/edita memorias (/memory).",
      didacticExplanation:
        "/init analiza el repositorio y genera un archivo CLAUDE.md inicial con comandos de build, tests y convenciones clave para que todas las sesiones futuras arranquen con contexto útil. /memory permite inspeccionar y editar los archivos de memoria cargados en la sesión.",
      gotcha:
        "Un CLAUDE.md inflado con cientos de líneas obvias consume tokens en cada turno y diluye las reglas importantes. Manténlo conciso, enfocado en comandos exactos, convenciones no obvias y trampas del repo.",
      useCase: {
        title: "Preparar un repositorio nuevo para Claude Code",
        scenario: "Generar la guía base y luego depurar qué reglas se cargan.",
        codeLang: "text",
        code: "/init\n/memory"
      },
      officialSource: {
        title: "Claude Code Commands",
        url: "https://code.claude.com/docs/en/commands"
      }
    },
    {
      id: "slash-context-cost",
      name: "/context y /cost",
      category: "slash",
      surface: ["Slash"],
      cliFlag: null,
      sdkPython: null,
      sdkTs: null,
      values: "/context [all] | /cost",
      summary: "Muestra el uso detallado de la ventana de contexto y el costo acumulado de la sesión.",
      didacticExplanation:
        "/context desglosa qué está consumiendo tu ventana de tokens (system prompt, CLAUDE.md, herramientas MCP, mensajes, etc.) para detectar bloat de inmediato. /cost muestra tokens consumidos y gasto acumulado de la sesión actual.",
      gotcha:
        "Si ves que las definiciones de herramientas MCP ocupan demasiado espacio incluso antes de escribir tu primer prompt, desactiva servidores MCP que no uses en este proyecto.",
      useCase: {
        title: "Auditar por qué una sesión se volvió cara o lenta",
        scenario: "Revisar el desglose de contexto y el gasto antes de decidir si compactar.",
        codeLang: "text",
        code: "/context all\n/cost"
      },
      officialSource: {
        title: "Claude Code Commands",
        url: "https://code.claude.com/docs/en/commands"
      }
    },
    {
      id: "slash-permissions-hooks",
      name: "/permissions y /hooks",
      category: "slash",
      surface: ["Slash"],
      cliFlag: null,
      sdkPython: null,
      sdkTs: null,
      values: "Sin argumentos (abren paneles interactivos de gestión).",
      summary: "Inspecciona y ajusta reglas de permisos y hooks activos dentro de la sesión.",
      didacticExplanation:
        "/permissions te permite revisar qué reglas allow/deny están vigentes y actualizarlas sin reiniciar ni editar JSON manualmente. /hooks muestra todos los hooks configurados por evento (PreToolUse, PostToolUse, Stop, etc.) para confirmar cuáles se ejecutarán realmente.",
      gotcha:
        "Si un comando se bloquea inesperadamente o se auto-aprueba cuando no debería, revisa ambos paneles: los hooks de PreToolUse pueden denegar una herramienta incluso si aparece en /permissions.",
      useCase: {
        title: "Verificar guardrails activos antes de un refactor grande",
        scenario: "Confirmar permisos concedidos y hooks de verificación registrados.",
        codeLang: "text",
        code: "/permissions\n/hooks"
      },
      officialSource: {
        title: "Claude Code Commands",
        url: "https://code.claude.com/docs/en/commands"
      }
    },
    {
      id: "slash-mcp-agents",
      name: "/mcp y /agents",
      category: "slash",
      surface: ["Slash"],
      cliFlag: null,
      sdkPython: null,
      sdkTs: null,
      values: "Sin argumentos (paneles interactivos).",
      summary: "Gestiona conexiones y autenticación MCP (/mcp) y administra subagentes (/agents).",
      didacticExplanation:
        "/mcp muestra el estado de salud de cada servidor MCP conectado, sus herramientas expuestas y permite autenticar o reconectar servidores OAuth. /agents lista, crea o edita subagentes personalizados para delegar tareas especializadas.",
      gotcha:
        "Cuando un servidor MCP falla al arrancar, sus herramientas desaparecen silenciosamente para el modelo; revisar /mcp es el primer paso de diagnóstico.",
      useCase: {
        title: "Comprobar servidores MCP y subagentes disponibles",
        scenario: "Validar conectividad antes de pedir una tarea que dependa de herramientas externas.",
        codeLang: "text",
        code: "/mcp\n/agents"
      },
      officialSource: {
        title: "Claude Code Commands",
        url: "https://code.claude.com/docs/en/commands"
      }
    },
    {
      id: "slash-model-effort",
      name: "/model y /effort",
      category: "slash",
      surface: ["Slash"],
      cliFlag: null,
      sdkPython: null,
      sdkTs: null,
      values: "/model [alias-or-id] | /effort [low|medium|high|max]",
      summary: "Cambia en caliente el modelo activo y el nivel de esfuerzo sin perder la sesión.",
      didacticExplanation:
        "Permite adaptar potencia y costo sobre la marcha: por ejemplo, arrancar con opus y esfuerzo high para diseñar la arquitectura de un cambio crítico, y bajar luego a sonnet con esfuerzo medium para implementar los ajustes repetitivos y los tests.",
      gotcha:
        "Cambiar de modelo a mitad de sesión conserva todo el historial previo; en tareas largas puede resultar más limpio ejecutar /compact antes o después del cambio.",
      useCase: {
        title: "Alternar de diseño profundo a ejecución rápida",
        scenario: "Cambiar el modelo activo una vez que el plan técnico está cerrado.",
        codeLang: "text",
        code: "/model sonnet\n/effort medium"
      },
      officialSource: {
        title: "Claude Code Commands",
        url: "https://code.claude.com/docs/en/commands"
      }
    },
    {
      id: "slash-plan-review",
      name: "/plan y /review",
      category: "slash",
      surface: ["Slash"],
      cliFlag: null,
      sdkPython: null,
      sdkTs: null,
      values: "/plan | /review (también referenciado como /code-review según entorno).",
      summary: "Activa planificación sin ediciones (/plan) y solicita revisión de cambios o PR (/review).",
      didacticExplanation:
        "/plan cambia al modo de solo lectura y diseño para explorar el código y acordar un plan de implementación antes de tocar un solo archivo. /review inspecciona los cambios pendientes o el pull request actual buscando bugs, regresiones y problemas de mantenibilidad.",
      gotcha:
        "Aprobar un refactor grande sin pasar primero por /plan suele producir cambios dispersos difíciles de revertir. Usa /plan antes de editar y /review antes de commitear.",
      useCase: {
        title: "Flujo disciplinado de planificar y revisar",
        scenario: "Acordar la arquitectura del cambio y auditar el diff final.",
        codeLang: "text",
        code: "/plan Migra el middleware de autenticación a tokens rotativos\n# ... tras implementar y correr tests ...\n/review"
      },
      officialSource: {
        title: "Claude Code Commands",
        url: "https://code.claude.com/docs/en/commands"
      }
    },
    {
      id: "slash-rewind-doctor",
      name: "/rewind y /doctor",
      category: "slash",
      surface: ["Slash", "CLI"],
      cliFlag: "claude doctor",
      sdkPython: null,
      sdkTs: null,
      values: "Sin argumentos.",
      summary: "Revierte conversación/código a un checkpoint previo (/rewind) o diagnostica la instalación (/doctor).",
      didacticExplanation:
        "/rewind funciona como red de seguridad cuando una exploración o refactor toma un camino equivocado: permite volver a un punto anterior del historial y/o restaurar archivos modificados. /doctor (y `claude doctor` fuera de la sesión) valida versión, autenticación, permisos, configuración y salud del entorno.",
      gotcha:
        "Úsalo rápido: cuando notes que Claude entró en un callejón sin salida intentando arreglar un parche defectuoso, es mejor hacer /rewind al estado limpio que seguir acumulando parches contradictorios.",
      useCase: {
        title: "Recuperarse de un intento fallido y validar el entorno",
        scenario: "Revertir al último estado estable y comprobar la salud de la instalación.",
        codeLang: "text",
        code: "/rewind\n/doctor\n# Desde la terminal:\nclaude doctor"
      },
      officialSource: {
        title: "Claude Code Commands",
        url: "https://code.claude.com/docs/en/commands"
      }
    }
  ]
};
