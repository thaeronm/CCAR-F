/* ============================================================================
 * CCARF — Arquitecturas Oficiales de Anthropic
 * Cobertura de las 17 arquitecturas y patrones oficiales de producción.
 * JS clásico (sin export/import) compatible con file:// y defer.
 * ============================================================================ */

window.CCARF_ARCHITECTURES = {
  categories: [
    {
      id: "workflows",
      label: "Workflows Deterministas",
      description:
        "Flujos orquestados mediante código predecible donde el orden, las compuertas y los límites de ejecución están definidos de antemano."
    },
    {
      id: "agents",
      label: "Agentes y Multi-Agente",
      description:
        "Sistemas donde Claude dirige dinámicamente su proceso, selecciona herramientas, delega subtareas y persiste estado entre turnos o sesiones."
    },
    {
      id: "infra",
      label: "Infraestructura y Producción",
      description:
        "Mecanismos de control determinista, integración de herramientas, gestión de contexto, optimización de costes y ejecución headless en CI/CD."
    }
  ],
  items: [
    {
      id: "augmented-llm",
      name: "Augmented LLM",
      nameEs: "LLM Aumentado",
      category: "workflows",
      domains: ["D1", "D2"],
      summary:
        "Bloque fundamental de todo sistema agéntico: un único modelo Claude potenciado con recuperación de contexto (retrieval), herramientas externas y memoria, capaz de resolver tareas acotadas sin orquestación multi-agente.",
      flowSteps: [
        "Input del usuario",
        "Retrieval / Memoria",
        "Claude + Tools (MCP)",
        "Respuesta verificada"
      ],
      whenToUse: [
        "Cuando una sola llamada o un bucle corto con herramientas y búsqueda cubre la tarea con alta precisión.",
        "Al iniciar un prototipo o sistema en producción, antes de introducir complejidad multi-agente o frameworks pesados.",
        "Cuando la latencia baja y el presupuesto controlado de tokens son prioritarios."
      ],
      whenNotToUse: [
        "Cuando la tarea exige exploración abierta en paralelo sobre múltiples fuentes independientes (~15× tokens justificados).",
        "Cuando el flujo requiere múltiples compuertas de validación determinista o enrutamiento a modelos distintos por clase de input.",
        "Cuando el horizonte de trabajo supera una sola ventana de contexto o múltiples sesiones."
      ],
      keyComponents: [
        "Modelo Claude ajustado al nivel de complejidad",
        "Recuperación selectiva (RAG / búsqueda en docs)",
        "Herramientas acotadas con esquemas claros (p. ej. MCP)",
        "Memoria de sesión o estado mínimo persistido"
      ],
      useCase: {
        scenario: "Customer Support Resolution Agent",
        title: "Consulta de estado de pedido y política de envíos",
        problem:
          "Un equipo proponía una arquitectura multi-agente con cuatro especialistas para responder preguntas de seguimiento de envíos, disparando latencia y consumo de tokens (~15×) sin mejorar la precisión.",
        solution:
          "Sustituir la jerarquía multi-agente por un único Augmented LLM conectado a una herramienta MCP de consulta de pedidos y retrieval de políticas actualizadas.",
        outcome:
          "Reducción drástica de coste y latencia, trazabilidad simple en un único trazo y resolución en 1–2 turnos para la mayoría de tickets operativos."
      },
      relatedQuestions: ["Q61", "Q12", "Q13"],
      officialSource: {
        title: "Building Effective Agents — Anthropic Engineering",
        url: "https://www.anthropic.com/engineering/building-effective-agents"
      }
    },
    {
      id: "prompt-chaining",
      name: "Prompt Chaining with Gates",
      nameEs: "Encadenamiento de Prompts con Compuertas",
      category: "workflows",
      domains: ["D1", "D4"],
      summary:
        "Descompone una tarea en pasos secuenciales fijos donde la salida de cada llamada se valida mediante una compuerta programática determinista (JSON schema, regex, reglas de negocio) antes de avanzar.",
      flowSteps: [
        "Input crudo",
        "LLM Paso 1 (Extracción)",
        "Gate programático",
        "LLM Paso 2 (Síntesis)"
      ],
      whenToUse: [
        "Cuando el proceso puede descomponerse de forma limpia y fija en subtareas ordenadas.",
        "Cuando conviene intercambiar algo de latencia por mayor precisión al dedicar cada prompt a un objetivo único.",
        "Cuando un paso intermedio debe validarse con código determinista antes de generar la salida final."
      ],
      whenNotToUse: [
        "Cuando el número o el orden de los pasos depende dinámicamente de lo que se descubra durante la ejecución.",
        "Cuando la tarea cabe con exactitud en una sola llamada con structured output sin pérdidas de calidad.",
        "Cuando las entradas pertenecen a categorías heterogéneas que requieren rutas distintas (mejor Routing)."
      ],
      keyComponents: [
        "Secuencia fija de prompts especializados",
        "Compuerta determinista (JSON Schema / reglas de negocio)",
        "Reintento o aborto controlado ante fallo de validación",
        "Registro de salida intermedia para auditoría"
      ],
      useCase: {
        scenario: "Structured Data Extraction",
        title: "Extracción validada de facturas y resumen ejecutivo",
        problem:
          "Pedir extracción numérica y resumen ejecutivo en un solo prompt provocaba alucinaciones aritméticas y omisiones silenciosas en facturas complejas.",
        solution:
          "Separar en Paso 1 (extracción JSON estricta), compuerta programática en código que verifica suma de líneas + impuestos y campos obligatorios, y Paso 2 (resumen ejecutivo desde JSON validado).",
        outcome:
          "Detección determinista de discrepancias antes de redactar resúmenes, reduciendo errores financieros y facilitando reprocesos aislados."
      },
      relatedQuestions: ["Q62", "Q32", "Q23"],
      officialSource: {
        title: "Building Effective Agents — Anthropic Engineering",
        url: "https://www.anthropic.com/engineering/building-effective-agents"
      }
    },
    {
      id: "routing",
      name: "Routing",
      nameEs: "Enrutamiento Especializado",
      category: "workflows",
      domains: ["D1", "D4"],
      summary:
        "Clasifica la entrada y la dirige a un flujo, prompt o modelo especializado (p. ej., Haiku para consultas simples vs Sonnet con herramientas para disputas complejas), evitando mezclar instrucciones contradictorias.",
      flowSteps: [
        "Input entrante",
        "Clasificador ligero",
        "Ruta A / B / C",
        "Modelo y prompt óptimos"
      ],
      whenToUse: [
        "Cuando existen categorías distintas de consultas que conviene manejar con prompts, herramientas o modelos separados.",
        "Cuando optimizar un prompt para una categoría degrada el desempeño en las demás.",
        "Cuando se busca ahorrar costes enrutando casos sencillos a modelos rápidos y económicos (Haiku)."
      ],
      whenNotToUse: [
        "Cuando todas las solicitudes siguen el mismo procedimiento y comparten un único conjunto coherente de instrucciones.",
        "Cuando el clasificador tiene baja precisión y genera errores frecuentes de asignación difíciles de corregir.",
        "Cuando las subtareas deben resolverse todas a la vez sobre el mismo input (mejor Parallelization)."
      ],
      keyComponents: [
        "Clasificador con salida estructurada (LLM ligero o reglas)",
        "Ramas independientes con system prompts dedicados",
        "Asignación de modelo por complejidad (Haiku vs Sonnet/Opus)",
        "Ruta de fallback o escalamiento para casos ambiguos"
      ],
      useCase: {
        scenario: "Customer Support Resolution Agent",
        title: "Separación entre FAQ y disputas de reembolso",
        problem:
          "Un único prompt masivo que mezclaba respuestas rápidas de FAQ, políticas de reembolso y soporte técnico resultaba lento, caro y propenso a invocar herramientas de pago en consultas triviales.",
        solution:
          "Añadir un enrutador de clasificación que envía preguntas frecuentes a Haiku sin herramientas de escritura, y disputas o reembolsos a Sonnet con herramientas verificadas y reglas estrictas.",
        outcome:
          "Menor coste medio por ticket, latencia mínima en FAQ y mayor precisión operativa al mantener prompts limpios y sin interferencias."
      },
      relatedQuestions: ["Q63", "Q21", "Q32"],
      officialSource: {
        title: "Building Effective Agents — Anthropic Engineering",
        url: "https://www.anthropic.com/engineering/building-effective-agents"
      }
    },
    {
      id: "parallelization",
      name: "Parallelization: Sectioning & Voting",
      nameEs: "Paralelización: Seccionamiento y Votación",
      category: "workflows",
      domains: ["D1", "D4"],
      summary:
        "Ejecuta múltiples llamadas LLM de forma concurrente y agrega sus resultados en código. Incluye Sectioning (subtareas independientes para velocidad) y Voting (evaluadores múltiples independientes para consenso y confianza).",
      flowSteps: [
        "Input / Diff",
        "Llamadas LLM paralelas",
        "Agregador determinista",
        "Decisión o consenso"
      ],
      whenToUse: [
        "Sectioning: cuando las subtareas no dependen entre sí y correrlas en paralelo reduce significativamente la latencia.",
        "Voting: cuando decisiones de alto riesgo (seguridad, moderación, compliance) requieren consenso entre evaluadores independientes.",
        "Cuando se desea separar guardrails de generación principal para mejorar la cobertura de revisión."
      ],
      whenNotToUse: [
        "Cuando el paso B requiere obligatoriamente el resultado del paso A para ejecutarse (mejor Prompt Chaining).",
        "Cuando el coste adicional de ejecutar N evaluadores no está justificado por el riesgo del error.",
        "Cuando un único prompt bien enfocado alcanza la calidad y latencia objetivo."
      ],
      keyComponents: [
        "Despacho asíncrono / concurrente de llamadas independientes",
        "Prompts especializados (Sectioning) o perspectivas diversas (Voting)",
        "Regla determinista de agregación o umbral de consenso",
        "Política clara para empates o alertas de baja unanimidad"
      ],
      useCase: {
        scenario: "Claude Code in CI/CD",
        title: "Revisión de seguridad multi-evaluador por votación",
        problem:
          "Un único pase de revisión automática en PRs críticos dejaba escapar vulnerabilidades sutiles de autorización o inyección, generando confianza falsa en cambios sensibles.",
        solution:
          "Ejecutar múltiples evaluadores independientes en paralelo sobre el diff (Voting) con prompts enfocados en vectores distintos y bloquear el merge si se alcanza el umbral de riesgo.",
        outcome:
          "Mayor tasa de detección de fallos críticos y reducción de falsos negativos sin multiplicar la latencia total del pipeline."
      },
      relatedQuestions: ["Q48", "Q64", "Q01"],
      officialSource: {
        title: "Building Effective Agents — Anthropic Engineering",
        url: "https://www.anthropic.com/engineering/building-effective-agents"
      }
    },
    {
      id: "orchestrator-workers",
      name: "Orchestrator-Workers",
      nameEs: "Orquestador-Trabajadores",
      category: "workflows",
      domains: ["D1", "D3"],
      summary:
        "Un LLM central descompone dinámicamente una tarea compleja en subtareas no predecibles, las delega a LLMs trabajadores especializados y sintetiza todos los resultados en una entrega coherente.",
      flowSteps: [
        "Objetivo complejo",
        "Orchestrator planifica",
        "Workers ejecutan subtareas",
        "Síntesis final unificada"
      ],
      whenToUse: [
        "Cuando no se puede saber de antemano cuántas ni cuáles subtareas harán falta hasta inspeccionar la entrada.",
        "En refactorizaciones o cambios de código que afectan un número dinámico de archivos y módulos.",
        "Cuando cada subtarea se beneficia de un contexto acotado y limpio en su propio worker."
      ],
      whenNotToUse: [
        "Cuando las subtareas son fijas y conocidas antes de ejecutar (mejor Parallelization: Sectioning).",
        "Cuando basta una secuencia lineal de 2–3 pasos con validación (mejor Prompt Chaining).",
        "Cuando cada worker necesita autonomía prolongada e iteración sin supervisión central."
      ],
      keyComponents: [
        "LLM Orquestador con capacidad de planificación dinámica",
        "Workers acotados con herramientas y contexto mínimo necesario",
        "Contrato explícito de entrada/salida entre orquestador y workers",
        "Fase de síntesis y verificación de consistencia global"
      ],
      useCase: {
        scenario: "Code Generation with Claude Code",
        title: "Migración coordinada de API entre múltiples archivos",
        problem:
          "Actualizar una interfaz compartida en un monorepo exigía editar un número variable de consumidores, tests y documentación que superaban el contexto efectivo de un único paso.",
        solution:
          "Un orquestador analiza el impacto del cambio, asigna workers en paralelo para actualizar grupos de archivos independientes y luego integra y verifica el resultado conjunto.",
        outcome:
          "Cambios consistentes en múltiples módulos con menor contaminación de contexto y trazabilidad por subtarea."
      },
      relatedQuestions: ["Q32", "Q06", "Q31"],
      officialSource: {
        title: "Building Effective Agents — Anthropic Engineering",
        url: "https://www.anthropic.com/engineering/building-effective-agents"
      }
    },
    {
      id: "evaluator-optimizer",
      name: "Evaluator-Optimizer",
      nameEs: "Evaluador-Optimizador",
      category: "workflows",
      domains: ["D1", "D4", "D5"],
      summary:
        "Un LLM genera una respuesta y otro (o el mismo en una llamada independiente) la evalúa frente a criterios explícitos, devolviendo feedback accionable en un bucle acotado hasta cumplir la rúbrica o alcanzar el límite.",
      flowSteps: [
        "Generator crea borrador",
        "Evaluator aplica rúbrica",
        "¿Cumple criterios?",
        "Refina o entrega final"
      ],
      whenToUse: [
        "Cuando existen criterios claros de evaluación y una segunda pasada con crítica mejora de forma medible la salida.",
        "Cuando la separación de roles evita el sesgo de autocomplacencia de un modelo revisando su propio borrador en el mismo turno.",
        "En investigación, redacción técnica, traducción con matices o generación de código verificable."
      ],
      whenNotToUse: [
        "Cuando no hay criterios objetivos ni rúbrica clara para evaluar la calidad del resultado.",
        "Cuando el coste y la latencia de múltiples iteraciones superan el beneficio marginal.",
        "Cuando una verificación determinista (compilador, linter, tests) puede reemplazar la evaluación por LLM."
      ],
      keyComponents: [
        "Generador enfocado en producir el artefacto",
        "Evaluador independiente con rúbrica estructurada",
        "Límite máximo de iteraciones para evitar bucles infinitos",
        "Criterio de parada claro (aprobación o escalamiento)"
      ],
      useCase: {
        scenario: "Multi-Agent Research System",
        title: "Auditoría de citas y rigor en informes de investigación",
        problem:
          "Los informes extensos generados en una sola pasada incluían afirmaciones sin respaldo directo o fuentes mal atribuidas.",
        solution:
          "Incorporar un evaluador dedicado que contrasta cada afirmación clave contra los fragmentos fuente, devolviendo una lista de correcciones al generador en un máximo de 2 iteraciones.",
        outcome:
          "Mayor precisión factual, citas verificables y reducción sostenida de alucinaciones antes de publicar el informe."
      },
      relatedQuestions: ["Q33", "Q18", "Q28"],
      officialSource: {
        title: "Building Effective Agents — Anthropic Engineering",
        url: "https://www.anthropic.com/engineering/building-effective-agents"
      }
    },
    {
      id: "autonomous-agent",
      name: "Autonomous Agent / Agentic Loop",
      nameEs: "Agente Autónomo / Bucle Agéntico",
      category: "agents",
      domains: ["D1", "D2"],
      summary:
        "Claude opera en un bucle iterativo (razonar → invocar herramienta → observar resultado → decidir siguiente acción) usando retroalimentación real del entorno hasta cumplir la condición de parada o alcanzar un límite seguro.",
      flowSteps: [
        "Meta del usuario",
        "Claude decide acción",
        "Ejecuta tool / entorno",
        "Evalúa feedback o termina"
      ],
      whenToUse: [
        "En problemas abiertos donde es imposible predecir el número de pasos ni codificar una ruta fija.",
        "Cuando existe retroalimentación verificable del entorno (salidas de API, tests, errores de compilación).",
        "Cuando se acompaña de límites de pasos, permisos mínimos y checkpoints de supervisión."
      ],
      whenNotToUse: [
        "En flujos predecibles y repetitivos donde un workflow determinista ofrece menor coste y mayor fiabilidad.",
        "Cuando el costo de un error irreversible es alto y no hay guardrails ni aprobación humana.",
        "Cuando el bucle no cuenta con condición explícita de parada ni tope de iteraciones."
      ],
      keyComponents: [
        "Bucle controlado por stop_reason (tool_use vs end_turn)",
        "Herramientas claras con descripciones y errores accionables",
        "Límite de turnos/presupuesto y timeout",
        "Observabilidad del estado y posibilidad de intervención humana"
      ],
      useCase: {
        scenario: "Customer Support Resolution Agent",
        title: "Diagnóstico interactivo de incidencias de cuenta",
        problem:
          "Las incidencias técnicas de clientes combinaban múltiples causas (suscripción, facturación, permisos) imposibles de enumerar en un árbol rígido de pasos.",
        solution:
          "Desplegar un bucle agéntico acotado con herramientas de lectura para inspeccionar el estado real de la cuenta, verificar logs recientes y detenerse cuando resuelve o necesita escalar.",
        outcome:
          "Resolución autónoma de casos multi-paso con trazabilidad completa y respeto estricto a los límites de acción permitidos."
      },
      relatedQuestions: ["Q04", "Q08", "Q47"],
      officialSource: {
        title: "Building Effective Agents — Anthropic Engineering",
        url: "https://www.anthropic.com/engineering/building-effective-agents"
      }
    },
    {
      id: "hub-and-spoke",
      name: "Hub-and-Spoke / Coordinator-Subagent",
      nameEs: "Coordinador-Subagente (Hub-and-Spoke)",
      category: "agents",
      domains: ["D1", "D5"],
      summary:
        "Un agente coordinador central (hub) mantiene la estrategia y el estado global, delegando investigaciones o tareas en paralelo a subagentes especializados (spokes) con ventanas de contexto aisladas y reportando síntesis compactas.",
      flowSteps: [
        "Coordinator planifica",
        "Spokes en paralelo",
        "Subagentes sintetizan",
        "Coordinator integra"
      ],
      whenToUse: [
        "En tareas amplias de investigación o análisis donde explorar múltiples líneas en paralelo supera el alcance de un solo contexto.",
        "Cuando se requiere evitar que el ruido intermedio de las búsquedas sature al coordinador principal.",
        "Cuando el valor del resultado compensa el mayor consumo de tokens de múltiples agentes."
      ],
      whenNotToUse: [
        "En tareas simples o altamente secuenciales donde los subagentes comparten estado fino en cada paso.",
        "Cuando un único Augmented LLM o un Prompt Chaining resuelve el problema con calidad equivalente.",
        "Cuando los spokes no tienen objetivos claramente delimitados y duplican trabajo."
      ],
      keyComponents: [
        "Agente coordinador con memoria del plan y criterios de parada",
        "Subagentes con contexto limpio, herramientas mínimas y mandato claro",
        "Reglas de escalamiento del esfuerzo según complejidad",
        "Formato compacto de retorno para evitar desbordamiento de contexto"
      ],
      useCase: {
        scenario: "Multi-Agent Research System",
        title: "Investigación comparativa con subagentes paralelos",
        problem:
          "Un único agente de investigación agotaba su ventana de contexto al leer decenas de fuentes, perdiendo el hilo de la pregunta original y omitiendo perspectivas clave.",
        solution:
          "Implementar un coordinador que descompone la pregunta en subtemas, lanza subagentes con instrucciones explícitas de alcance y formato de cita, y consolida únicamente hallazgos verificados.",
        outcome:
          "Cobertura significativamente más amplia y citas mejor verificadas sin degradar el contexto del agente principal."
      },
      relatedQuestions: ["Q05", "Q07", "Q10", "Q34"],
      officialSource: {
        title: "How we built our multi-agent research system — Anthropic",
        url: "https://www.anthropic.com/engineering/multi-agent-research-system"
      }
    },
    {
      id: "long-running-harness",
      name: "Long-Running Agent Harness",
      nameEs: "Arnés para Agentes de Larga Duración",
      category: "agents",
      domains: ["D1", "D3", "D5"],
      summary:
        "Arquitectura en dos fases para tareas que cruzan múltiples ventanas de contexto y sesiones: un Initializer Agent prepara el entorno reproducible y la lista de features, y un Incremental Agent avanza paso a paso dejando estado limpio en Git.",
      flowSteps: [
        "Initializer crea entorno",
        "feature_list.json + init.sh",
        "Incremental implementa 1 ítem",
        "Test + commit Git limpio"
      ],
      whenToUse: [
        "En proyectos de ingeniería que exceden una sola sesión y requieren continuidad confiable entre reinicios de contexto.",
        "Cuando los agentes tienden a declarar victoria prematuramente o intentar implementar todo de golpe en un solo turno.",
        "Cuando se necesita verificación real (smoke test / E2E) antes de marcar un requisito como completado."
      ],
      whenNotToUse: [
        "En correcciones puntuales o features pequeñas que caben cómodamente dentro de una sola sesión.",
        "Cuando no existe un repositorio ni artefactos persistentes donde registrar progreso verificable.",
        "En flujos sin entorno ejecutable para validar el avance incremental."
      ],
      keyComponents: [
        "Initializer Agent (genera init.sh, feature_list.json y commit base)",
        "Archivo de progreso estructurado y estado en Git (claude-progress.txt / JSON)",
        "Incremental Agent orientado a completar exactamente 1 feature por ciclo",
        "Verificación automatizada / smoke test antes de cerrar la sesión"
      ],
      useCase: {
        scenario: "Long-Running Multi-Session Engineering Agent",
        title: "Construcción multi-sesión de una aplicación web completa",
        problem:
          "Sin un arnés entre sesiones, los agentes perdían el historial de decisiones, rompían funcionalidad previa o marcaban tareas como completas sin ejecutar pruebas reales.",
        solution:
          "Dividir el flujo en un Initializer Agent que crea `init.sh` y `feature_list.json` (JSON estricto con estado passing/failing) y sesiones incrementales que corren tests, implementan un solo ítem y hacen commit limpio.",
        outcome:
          "Progreso continuo y verificable a través de decenas de sesiones sin regresiones silenciosas ni falsos cierres."
      },
      relatedQuestions: ["Q65", "Q07", "Q45"],
      officialSource: {
        title: "Effective harnesses for long-running agents — Anthropic",
        url: "https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents"
      }
    },
    {
      id: "forked-sessions",
      name: "Forked Sessions & Context Isolation",
      nameEs: "Sesiones Bifurcadas y Aislamiento de Contexto",
      category: "agents",
      domains: ["D1", "D3", "D5"],
      summary:
        "Ejecuta subtareas exploratorias o paralelas en subagentes o sesiones bifurcadas con contexto aislado, protegiendo el hilo principal del ruido, de intentos fallidos y del consumo excesivo de ventana.",
      flowSteps: [
        "Hilo principal limpio",
        "Fork / Subagent aislado",
        "Exploración y pruebas locales",
        "Retorno de resumen conciso"
      ],
      whenToUse: [
        "Cuando una investigación, depuración o prueba genera grandes volúmenes de logs o lectura de archivos que no deben contaminar la sesión principal.",
        "Cuando se quiere explorar dos enfoques técnicos en paralelo sin mezclar cambios ni decisiones.",
        "Cuando se delegan tareas especializadas (revisión, tests, docs) con permisos y prompts propios."
      ],
      whenNotToUse: [
        "Cuando la subtarea depende de múltiples idas y vueltas con el usuario en el hilo principal.",
        "Cuando el coste de reestablecer contexto en el fork supera lo que ahorra aislarlo.",
        "Cuando una edición mínima y conocida puede hacerse directamente en 1 turno."
      ],
      keyComponents: [
        "Subagentes con ventana de contexto independiente",
        "Restricción explícita de herramientas por subagente",
        "Prompt de delegación con objetivos y criterios de salida claros",
        "Mecanismo de retorno resumido al hilo padre"
      ],
      useCase: {
        scenario: "Code Generation with Claude Code",
        title: "Auditoría de regresiones y búsqueda profunda sin saturar el hilo",
        problem:
          "Leer decenas de archivos y salidas extensas de tests dentro de la sesión principal provocaba compactaciones frecuentes y pérdida de detalles críticos del diseño original.",
        solution:
          "Delegar la exploración y ejecución de pruebas en subagentes con contexto aislado que devuelven únicamente los archivos relevantes, causa raíz y propuesta concreta.",
        outcome:
          "Sesión principal enfocada, mayor precisión al editar y mejor aprovechamiento de la ventana de contexto."
      },
      relatedQuestions: ["Q31", "Q49", "Q26"],
      officialSource: {
        title: "Subagents — Claude Code Docs",
        url: "https://code.claude.com/docs/en/agents-and-parallel-work/subagents"
      }
    },
    {
      id: "confidence-escalation",
      name: "Confidence-Based Escalation & Stratified HITL",
      nameEs: "Escalamiento por Confianza y HITL Estratificado",
      category: "agents",
      domains: ["D1", "D5"],
      summary:
        "Aplica supervisión humana (Human-in-the-Loop) proporcional al riesgo y a la confianza real del caso: automatiza acciones seguras de alta confianza y escala a revisión humana cuando hay ambigüedad, impacto financiero o incertidumbre.",
      flowSteps: [
        "Agente evalúa caso y riesgo",
        "¿Alta confianza + bajo riesgo?",
        "Ejecución autónoma",
        "Escalamiento HITL con contexto"
      ],
      whenToUse: [
        "En operaciones con impacto real (reembolsos, cambios de cuenta, decisiones regulatorias) donde no todos los casos tienen el mismo riesgo.",
        "Cuando el coste de revisar manualmente el 100% de los casos es inviable, pero los errores graves son inaceptables.",
        "Cuando existen señales verificables de incertidumbre o discrepancia entre fuentes."
      ],
      whenNotToUse: [
        "En acciones completamente reversibles y sin riesgo externo que no requieren fricción humana.",
        "Cuando se confía únicamente en una autoevaluación de confianza verbal del modelo sin señales objetivas ni umbrales calibrados.",
        "En operaciones prohibidas que siempre deben bloquearse por política."
      ],
      keyComponents: [
        "Matriz de riesgo por tipo de acción (bajo / medio / crítico)",
        "Criterios objetivos de escalamiento (montos, políticas, evidencia incompleta)",
        "Paquete de contexto estructurado para el revisor humano",
        "Registro de decisiones humanas para recalibrar umbrales"
      ],
      useCase: {
        scenario: "Customer Support Resolution Agent",
        title: "Reembolsos automáticos con escalamiento estratificado",
        problem:
          "El equipo dudaba entre automatizar todos los reembolsos (riesgo de fraude y pérdidas) o exigir aprobación humana en el 100% de los tickets (cuello de botella operativo).",
        solution:
          "Definir escalamiento estratificado: reembolsos pequeños con evidencia verificada se resuelven automáticamente; montos altos, clientes en disputa o datos contradictorios escalan a un agente humano con resumen y evidencia.",
        outcome:
          "Alta tasa de automatización segura y control humano enfocado exactamente donde el riesgo y la ambigüedad son mayores."
      },
      relatedQuestions: ["Q29", "Q30", "Q47"],
      officialSource: {
        title: "Building Effective Agents — Anthropic Engineering",
        url: "https://www.anthropic.com/engineering/building-effective-agents"
      }
    },
    {
      id: "deterministic-hooks",
      name: "Deterministic Hooks vs Probabilistic CLAUDE.md",
      nameEs: "Hooks Deterministas vs CLAUDE.md Probabilístico",
      category: "infra",
      domains: ["D3"],
      summary:
        "Separa claramente las guías de estilo y contexto en CLAUDE.md (cumplimiento probabilístico) de las reglas obligatorias ejecutadas mediante Hooks deterministas del ciclo de vida (PreToolUse, PostToolUse, etc.) que garantizan bloqueo o formato.",
      flowSteps: [
        "Evento del ciclo de vida",
        "Hook determinista ejecuta script",
        "Exit code / JSON control",
        "Bloquea, formatea o continúa"
      ],
      whenToUse: [
        "Cuando una regla DEBE cumplirse el 100% de las veces (seguridad, impedir comandos destructivos, validar secretos, formatear código).",
        "Para automatizar linters, typechecks o registro de auditoría tras cada edición.",
        "Al complementar instrucciones de arquitectura en CLAUDE.md con barreras técnicas reales."
      ],
      whenNotToUse: [
        "Para preferencias subjetivas de diseño o convenciones narrativas que no pueden verificarse en un script.",
        "Cuando un hook lento bloquea innecesariamente cada interacción menor del usuario.",
        "Para reemplazar el criterio arquitectónico del prompt cuando se requiere razonamiento semántico."
      ],
      keyComponents: [
        "CLAUDE.md para contexto, convenciones y preferencias probabilísticas",
        "Hooks deterministas (PreToolUse / PostToolUse / Stop) con exit codes claros",
        "Validadores rápidos y locales (regex, linter, policy checks)",
        "Mensajes de error accionables devueltos al agente cuando se bloquea"
      ],
      useCase: {
        scenario: "Claude Code in CI/CD",
        title: "Bloqueo garantizado de commits con secretos o comandos peligrosos",
        problem:
          "Aunque CLAUDE.md prohibía explícitamente ejecutar comandos destructivos y exponer claves API, bajo contextos largos el cumplimiento probabilístico ocasionalmente fallaba.",
        solution:
          "Mantener las convenciones de estilo en CLAUDE.md y mover las invariantes críticas a hooks PreToolUse/PostToolUse que interceptan y bloquean acciones prohibidas con código de salida determinista.",
        outcome:
          "Cumplimiento del 100% en políticas de seguridad y formato consistente sin depender de la obediencia probabilística del prompt."
      },
      relatedQuestions: ["Q17", "Q18", "Q19", "Q40"],
      officialSource: {
        title: "Hooks — Claude Code Docs",
        url: "https://code.claude.com/docs/en/automation/hooks"
      }
    },
    {
      id: "mcp-integration",
      name: "Model Context Protocol (MCP)",
      nameEs: "Integración con Model Context Protocol (MCP)",
      category: "infra",
      domains: ["D2", "D3"],
      summary:
        "Estandariza la conexión entre Claude y fuentes de datos, APIs o herramientas externas mediante servidores MCP con descubrimiento dinámico, esquemas tipados, control de permisos y transporte seguro.",
      flowSteps: [
        "Cliente Claude / Host",
        "Conector MCP estándar",
        "Servidores MCP (Tools/Resources)",
        "Resultados tipados y controlados"
      ],
      whenToUse: [
        "Cuando múltiples agentes o flujos necesitan consumir las mismas integraciones externas (GitHub, Jira, bases de datos, docs).",
        "Cuando se requiere separar la lógica de integración, autenticación y permisos del código del agente.",
        "Al exponer tools, resources y prompts reutilizables con contratos bien documentados."
      ],
      whenNotToUse: [
        "Para una función local trivial de un solo uso donde una herramienta inline es más simple y rápida.",
        "Cuando se exponen decenas de herramientas redundantes que inflan el contexto y confunden la selección.",
        "Sin validación de permisos, scope mínimo o manejo claro de errores en el servidor."
      ],
      keyComponents: [
        "Servidores MCP (locales stdio o remotos HTTP/SSE)",
        "Esquemas de entrada/salida y descripciones claras orientadas al modelo",
        "Control de acceso, autenticación y listas de herramientas permitidas",
        "Manejo estructurado de errores y respuestas acotadas en tamaño"
      ],
      useCase: {
        scenario: "Developer Productivity & Agent Skills",
        title: "Integración unificada de tickets, repositorio y documentación",
        problem:
          "Cada herramienta interna requería conectores ad-hoc distintos para Claude Code, CI y asistentes del equipo, duplicando lógica de autenticación y generando contratos inconsistentes.",
        solution:
          "Consolidar el acceso tras servidores MCP estandarizados con herramientas de alto nivel, permisos mínimos y respuestas estructuradas compartidas por todo el equipo.",
        outcome:
          "Onboarding más rápido de nuevas capacidades, menor mantenimiento y mayor precisión en la selección de herramientas por parte del agente."
      },
      relatedQuestions: ["Q11", "Q12", "Q35", "Q51", "Q52", "Q53", "Q55"],
      officialSource: {
        title: "MCP Connector — Anthropic Docs",
        url: "https://docs.anthropic.com/en/docs/agents-and-tools/mcp-connector"
      }
    },
    {
      id: "client-vs-server-tools",
      name: "Client Tools vs Server Tools (pause_turn)",
      nameEs: "Herramientas de Cliente vs Servidor (pause_turn)",
      category: "infra",
      domains: ["D1", "D2"],
      summary:
        "Distingue entre herramientas ejecutadas por tu aplicación (client tools, vía tool_use/tool_result) y herramientas ejecutadas en la infraestructura de Anthropic (server tools), manejando correctamente el ciclo pause_turn en operaciones largas.",
      flowSteps: [
        "Solicitud con tools mixtas",
        "Client tool → tu app ejecuta",
        "Server tool → pausa con pause_turn",
        "Reanuda hasta end_turn"
      ],
      whenToUse: [
        "Client tools: cuando la herramienta accede a datos privados, infraestructura local o acciones internas que tu backend debe controlar.",
        "Server tools: cuando aprovechas capacidades gestionadas por Anthropic (p. ej. búsqueda web o ejecución remota administrada).",
        "Cuando un flujo agéntico con server tools puede devolver stop_reason: pause_turn y requiere continuación idempotente."
      ],
      whenNotToUse: [
        "Cuando el cliente asume que toda respuesta sin tool_use significa tarea terminada e ignora pause_turn.",
        "Cuando se diseñan herramientas de grano demasiado fino que obligan al agente a encadenar llamadas redundantes.",
        "Cuando no se devuelven mensajes de error claros en tool_result (is_error: true)."
      ],
      keyComponents: [
        "Bucle que inspecciona stop_reason (tool_use, pause_turn, end_turn)",
        "Ejecución local controlada para client tools con validación",
        "Continuación del turno sin mutaciones indebidas ante pause_turn",
        "Diseño de herramientas de alto nivel orientadas a tokens eficientes"
      ],
      useCase: {
        scenario: "Multi-Agent Research System",
        title: "Búsqueda web gestionada combinada con herramientas internas",
        problem:
          "El backend cortaba las investigaciones largas a mitad de camino porque solo manejaba stop_reason === 'tool_use' y 'end_turn', descartando respuestas con 'pause_turn'.",
        solution:
          "Separar explícitamente la ejecución de client tools (base de conocimiento interna) y server tools (búsqueda web), reenviando el estado de conversación al recibir pause_turn hasta completar el turno.",
        outcome:
          "Ejecuciones estables de investigación profunda sin truncamientos prematuros ni pérdida de contexto intermedio."
      },
      relatedQuestions: ["Q02", "Q03", "Q46"],
      officialSource: {
        title: "Writing effective tools for agents — Anthropic",
        url: "https://www.anthropic.com/engineering/writing-tools-for-agents"
      }
    },
    {
      id: "context-engineering",
      name: "Context Engineering",
      nameEs: "Ingeniería de Contexto",
      category: "infra",
      domains: ["D3", "D5"],
      summary:
        "Trata la ventana de contexto como un recurso finito sujeto a degradación de atención (context rot): prioriza el conjunto mínimo de tokens de alta señal mediante compactación, notas estructuradas, carga just-in-time y subagentes.",
      flowSteps: [
        "Contexto justo a tiempo",
        "Elimina ruido / tool outputs",
        "Compacta o externa notas",
        "Preserva señal crítica"
      ],
      whenToUse: [
        "En tareas largas con múltiples llamadas a herramientas, archivos extensos o conversaciones extensas.",
        "Cuando las respuestas empiezan a ignorar instrucciones iniciales o perder precisión pese a no alcanzar el límite físico de tokens.",
        "Al diseñar system prompts, descripciones de tools y políticas de recuperación eficiente."
      ],
      whenNotToUse: [
        "En prompts cortos de un solo turno donde el tamaño total nunca se acerca a zonas de ruido.",
        "Como excusa para eliminar invariantes críticas de negocio o seguridad al compactar.",
        "Cuando se trunca ciegamente sin preservar estado estructurado ni decisiones clave."
      ],
      keyComponents: [
        "Recuperación just-in-time en vez de volcar todo al inicio",
        "Compactación de historial preservando decisiones y archivos clave",
        "Notas estructuradas fuera de la ventana (archivos / scratchpad)",
        "Aislamiento de tareas ruidosas en subagentes"
      ],
      useCase: {
        scenario: "Code Generation with Claude Code",
        title: "Mantenimiento de precisión en sesiones extensas de desarrollo",
        problem:
          "Tras decenas de llamadas a herramientas y logs completos de compilación, el agente perdía coherencia con las decisiones de arquitectura tomadas al inicio de la sesión.",
        solution:
          "Aplicar ingeniería de contexto: cargar solo rangos puntuales de archivo, resumir salidas largas de herramientas, mantener notas estructuradas en disco y compactar en hitos limpios.",
        outcome:
          "Menor consumo de tokens, menor frecuencia de errores por contexto ruidoso y adherencia sostenida a la arquitectura."
      },
      relatedQuestions: ["Q26", "Q27", "Q28", "Q38", "Q45"],
      officialSource: {
        title: "Effective context engineering for AI agents — Anthropic",
        url: "https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents"
      }
    },
    {
      id: "caching-and-batches",
      name: "Prompt Caching + Message Batches API",
      nameEs: "Prompt Caching y Message Batches API",
      category: "infra",
      domains: ["D4", "D5"],
      summary:
        "Combina Prompt Caching (reutilización de prefijos estáticos repetidos para bajar latencia y coste) con Message Batches API (procesamiento asíncrono con descuento para cargas masivas no urgentes).",
      flowSteps: [
        "Prefijo estático cacheable",
        "Encola lote en Batches API",
        "Reutiliza cache entre ítems",
        "Recolecta resultados asíncronos"
      ],
      whenToUse: [
        "Prompt Caching: siempre que múltiples llamadas compartan un prefijo estable largo (system prompt, docs, tools).",
        "Message Batches API: en tareas offline o nocturnas sin requisito de respuesta síncrona en tiempo real.",
        "Juntos: en pipelines masivos de extracción, evaluación o clasificación donde los descuentos se acumulan."
      ],
      whenNotToUse: [
        "Message Batches API está contraindicado en flujos síncronos interactivos donde el usuario espera respuesta inmediata.",
        "Prompt Caching es ineficaz si colocas datos altamente dinámicos (timestamps, IDs) al inicio del prefijo.",
        "Cuando el volumen total es demasiado bajo para amortizar la complejidad de orquestar trabajos por lotes."
      ],
      keyComponents: [
        "Orden estable del prompt (contenido estático antes que variable)",
        "Breakpoints de cache_control ubicados estratégicamente",
        "Orquestación asíncrona de Batches (envío, polling y recolección)",
        "Manejo idempotente de resultados parciales o fallidos del lote"
      ],
      useCase: {
        scenario: "Structured Data Extraction",
        title: "Procesamiento nocturno masivo de documentos con doble ahorro",
        problem:
          "Un pipeline nocturno procesaba miles de contratos compartiendo un manual extenso de reglas de extracción mediante llamadas síncronas individuales, generando un coste elevado e innecesario.",
        solution:
          "Ordenar el prompt para fijar reglas y ejemplos en un prefijo cacheado y migrar la ejecución nocturna a Message Batches API, manteniendo la API síncrona únicamente para cargas interactivas puntuales.",
        outcome:
          "Reducción sustancial de costes por acumulación de descuentos de caching y batch sin afectar los SLA interactivos."
      },
      relatedQuestions: ["Q56", "Q24", "Q59", "Q66"],
      officialSource: {
        title: "Prompt Caching — Anthropic Docs",
        url: "https://docs.anthropic.com/en/docs/build-with-claude/prompt-caching"
      }
    },
    {
      id: "headless-structured",
      name: "Headless CI/CD & Guaranteed Structured Output",
      nameEs: "Ejecución Headless en CI/CD y Salida Estructurada Garantizada",
      category: "infra",
      domains: ["D3", "D4"],
      summary:
        "Integra Claude Code y la API de Claude en pipelines no interactivos (CI/CD) mediante modo headless (`-p`), permisos acotados y salidas estructuradas garantizadas (`json-schema` / tool forcing) consumibles por pasos posteriores.",
      flowSteps: [
        "Trigger de CI/CD (PR / cron)",
        "Ejecución headless (-p)",
        "Salida JSON schema garantizada",
        "Acción determinista en pipeline"
      ],
      whenToUse: [
        "En pipelines automatizados (GitHub Actions, GitLab CI) sin intervención humana en terminal.",
        "Cuando scripts posteriores necesitan parsear resultados con garantía estricta de esquema (sin markdown accidental).",
        "Para revisiones de PR, generación de reportes de auditoría o triaje automatizado."
      ],
      whenNotToUse: [
        "En sesiones exploratorias donde un desarrollador necesita dialogar y aprobar acciones paso a paso.",
        "Sin restricciones de herramientas permitidas ni límites de presupuesto/turnos en entornos de CI.",
        "Confiando únicamente en pedir 'devuelve solo JSON' en texto libre cuando el downstream requiere rigor de contrato."
      ],
      keyComponents: [
        "Modo headless no interactivo (`claude -p`) con flags explícitos",
        "Contrato de salida garantizado (JSON Schema / output_format)",
        "Lista mínima de herramientas permitidas y timeouts de pipeline",
        "Códigos de salida deterministas para aprobar o fallar el job"
      ],
      useCase: {
        scenario: "Claude Code in CI/CD",
        title: "Auditoría automatizada de PRs con salida parseable",
        problem:
          "Los scripts de CI fallaban de forma intermitente al intentar parsear respuestas de revisión en texto libre que incluían explicaciones o bloques markdown inesperados.",
        solution:
          "Ejecutar Claude Code en modo headless dentro del pipeline con permisos restringidos de solo lectura y salida estructurada regida por un esquema JSON estricto.",
        outcome:
          "Integración estable con comentarios automáticos de PR y gates de CI deterministas sin fallos de parseo."
      },
      relatedQuestions: ["Q54", "Q16", "Q23", "Q58"],
      officialSource: {
        title: "Headless mode — Claude Code Docs",
        url: "https://code.claude.com/docs/en/automation/headless"
      }
    }
  ]
};
