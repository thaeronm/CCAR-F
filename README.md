# Plataforma Web Interactiva de Estudio — CCAR-F (*Claude Certified Architect – Foundations*)

Aplicación web **100% estática** construida con **HTML5, CSS3 y JavaScript Vanilla** (sin bundler ni paso de compilación requerido) para preparar la certificación **Claude Certified Architect – Foundations (CCAR-F)**.

- Funciona directamente abriendo `index.html` (`file://`) o mediante un servidor HTTP local.
- Persistencia automática del progreso, resultados y tarjetas en **`localStorage`**.
- Soporte de **tema claro y oscuro**.

---

## Funcionalidades principales (8 vistas)

1. **Dashboard**
   - Seguimiento de progreso y maestría por dominio (**D1–D5**).
   - Plan de estudio estructurado en **7 pasos**.

2. **Laboratorios interactivos** (`js/labs.js`, `js/contract-viewer.js`)
   - **5 laboratorios ilustrados** cubriendo los dominios **D1–D5**.
   - **Visor SVG interactivo** de contratos `tool_use` / `tool_result`.
   - **7 escenarios oficiales** (incluyendo `sc-longrunning`).

3. **Radar Anti-Trampas**
   - **6 tácticas anti-trampa** frecuentes en preguntas de examen.
   - **Minijuego detector de distractores** para entrenar la eliminación rápida de opciones incorrectas.

4. **Arquitecturas** (`data/architectures.js`, `js/architectures.js`)
   - **17 soluciones oficiales de Anthropic** organizadas en **3 categorías**.
   - Incluye diagramas de flujo, criterios de **cuándo usar / cuándo no usar**, casos en producción y enlaces directos a las preguntas **`Q01`–`Q66`**.

5. **Comandos & SDK** (`data/cli-commands.js`, `js/cli-commands.js`)
   - **46 comandos y opciones oficiales** de **Claude Code CLI**, **Slash Commands** y **Agent SDK** (Python y TypeScript).
   - Organizados en **6 categorías** con ejemplos listos para copiar.

6. **Simulador de Examen** (`data/questions.js`, `js/app.js`)
   - Banco de **66 preguntas** (`Q01`–`Q66`) con explicación de distractores y **regla clave en 1 línea**.
   - **Modo guiado** y **simulacro cronometrado** con puntuación en **escala 100–1000**.

7. **Memoria Activa y Entrenador Leitner** (`js/memory-coach.js`, `js/leitner.js`)
   - Sistema de repetición espaciada **Leitner de 5 cajas**.
   - **Micro-sprints de 7 tarjetas** con intercalado de dominios.
   - Mazo oficial **`v2.1.0`** de **76 tarjetas** (**66** ancladas a `Q01`–`Q66` + **10** huecos del blueprint) respaldadas con fuentes oficiales de Anthropic.
   - Soporte de **importación y exportación** del progreso y mazos.

8. **Importador / Analizador**
   - Importación y análisis de preguntas desde Chrome.

---

## Cómo ejecutar localmente

### Opción 1: Apertura directa (`file://`)
Abre `index.html` directamente en tu navegador. No requiere instalación ni servidor.

### Opción 2: Servidor HTTP local
Ejecuta cualquiera de estos comandos en la raíz del proyecto y visita **`http://localhost:8000`** (o la URL indicada por `serve`):

```bash
# Con Node.js
npx serve .

# Con Python 3
python -m http.server 8000
```

---

## Estructura del repositorio

```text
.
├── index.html                          # Punto de entrada de la aplicación web
├── styles.css                          # Estilos globales y tema claro/oscuro
├── CCAR-F study guide for the team.pdf # Guía de estudio de referencia
├── data/
│   ├── architectures.js                # 17 arquitecturas oficiales de Anthropic
│   ├── cli-commands.js                 # 46 comandos y opciones CLI / Slash / SDK
│   ├── domains-and-labs.js             # Dominios D1–D5, laboratorios y escenarios
│   ├── leitner-deck.js                 # Mazo Leitner compilado (v2.1.0, 76 tarjetas)
│   ├── questions.js                    # Banco de 66 preguntas (Q01–Q66)
│   └── leitner/                        # Fuentes modulares del mazo Leitner
│       ├── deck.config.json
│       ├── cards-d1.json
│       ├── cards-d2.json
│       ├── cards-d3.json
│       ├── cards-d4.json
│       └── cards-d5.json
├── js/
│   ├── app.js                          # Núcleo de navegación, dashboard y simulador
│   ├── architectures.js                # Vista de arquitecturas y diagramas
│   ├── cli-commands.js                 # Vista de comandos CLI & SDK
│   ├── contract-viewer.js              # Visor SVG de contratos tool_use/tool_result
│   ├── labs.js                         # Laboratorios interactivos D1–D5
│   ├── leitner.js                      # Motor Leitner de 5 cajas y persistencia
│   └── memory-coach.js                 # Vista de Memoria Activa y micro-sprints
└── tools/
    ├── build-leitner-deck.mjs          # Generador/verificador del mazo Leitner
    ├── test-leitner-deck.mjs           # Suite de validación del mazo
    └── validate-leitner-deck/          # Validador en Rust del mazo Leitner
```

---

## Herramientas de mantenimiento y pruebas (opcional)

Solo necesarias si modificas los archivos fuente de `data/leitner/`:

```bash
# Reconstruir data/leitner-deck.js a partir de data/leitner/
node tools/build-leitner-deck.mjs

# Verificar que data/leitner-deck.js está sincronizado sin reescribir
node tools/build-leitner-deck.mjs --check

# Ejecutar pruebas y validaciones del mazo
node tools/test-leitner-deck.mjs

# Ejecutar validación incluyendo el verificador en Rust
node tools/test-leitner-deck.mjs --rust
```
