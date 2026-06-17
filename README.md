# BigQuery Release Hub & Social Share

Una aplicación web interactiva desarrollada con **Python (Flask)**, **HTML5 semántico**, **CSS3 estándar** y **JavaScript moderno**. La aplicación recopila y estructura las notas de la versión oficiales de **Google Cloud BigQuery** (desde su feed Atom XML), permitiendo buscar, filtrar por categorías y publicar de manera pre-formateada y ágil tuits detallados en **X (anteriormente Twitter)**.

---

## Características Principales

- 🔄 **Actualización en Tiempo Real**: Botón de actualización manual con indicador de carga dinámico y animado para refrescar el feed directamente desde Google Cloud.
- 📦 **Sistema de Caché**: Caché automático de 1 hora del feed para mejorar el rendimiento de carga y evitar solicitudes excesivas.
- 🔍 **Búsqueda Dinámica y Filtros**: Buscador en tiempo real por texto y filtros interactivos por tipo de actualización (`Features`, `Anuncios/Deprecations`, `Issues`).
- 🐦 **X/Twitter Composer Integrado (Mockup de Alta Fidelidad)**: 
  - Simula la interfaz oficial de X.
  - Generación inteligente de borradores que ajusta el texto automáticamente al límite de **280 caracteres** (insertando puntos suspensivos y hashtags recomendados).
  - Indicador de progreso circular (SVG) interactivo que cambia de color según los límites establecidos (azul ➡️ amarillo ➡️ rojo).
  - Integración nativa a través de **Twitter Web Intents** (sin necesidad de configurar claves API complejas).
- 📜 **Historial de Publicaciones**: Al publicar, el sistema registra localmente la actualización compartida en `data/tweets.json` para mostrar un historial sidebar y un distintivo de "Tuiteado" en el feed.
- ✨ **Diseño Premium**: Interfaz moderna y oscura con estética de Glassmorphic/SaaS, fuentes elegantes (Outfit e Inter) y micro-interacciones.

---

## Requisitos Previos

- Python 3.10 o superior instalado.
- Conexión a internet (para descargar dependencias y leer el feed XML en vivo).

---

## Guía de Instalación y Ejecución

Sigue estos pasos en tu terminal para arrancar la aplicación localmente:

1. **Clonar o acceder al directorio del proyecto**:
   ```bash
   cd bq-releases-notes
   ```

2. **Crear y activar el entorno virtual de Python**:
   - En macOS / Linux:
     ```bash
     python3 -m venv .venv
     source .venv/bin/activate
     ```
   - En Windows (PowerShell):
     ```powershell
     python -m venv .venv
     .venv\Scripts\Activate.ps1
     ```

3. **Instalar dependencias**:
   ```bash
   pip install -r requirements.txt
   ```

4. **Ejecutar la aplicación**:
   ```bash
   python app.py
   ```

5. **Acceder a la aplicación**:
   Abre tu navegador web e ingresa a la siguiente dirección:
   [http://localhost:5001](http://localhost:5001)

---

## Estructura del Proyecto

```text
bq-releases-notes/
├── app.py                   # Servidor Flask y parseador del feed XML Atom
├── requirements.txt         # Dependencias del proyecto
├── README.md                # Esta guía de documentación
├── data/                    # Base de datos local JSON (creada automáticamente al correr)
│   ├── feed_cache.json      # Almacena caché local del feed
│   └── tweets.json          # Historial de publicaciones enviadas
├── templates/
│   └── index.html           # Estructura e interfaz principal de la página
└── static/
    ├── css/
    │   └── styles.css       # Estilos visuales, animaciones y diseño responsivo
    └── js/
        └── main.js          # Lógica del cliente, filtrado, modal y comunicación API
```
