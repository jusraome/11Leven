# 11Leven — Alineaciones Tácticas de la Copa Mundial de la FIFA

## Descripción del sistema

**11Leven** es un sistema de información web con API REST conectada a **PostgreSQL 18** para gestionar y visualizar de manera interactiva **11 ediciones de la Copa Mundial de la FIFA (1986 a 2026)**, integrando federaciones continentales, 132 estadios oficiales, 344 selecciones, directores técnicos, más de 8.000 jugadores reales, 708 partidos y 1.416 alineaciones tácticas sobre la cancha. Está dirigido a **aficionados y analistas deportivos** que consultan formaciones confirmadas, estadísticas y alertas de publicación, así como a **administradores** encargados de operar el catálogo y publicar oficialmente cada once inicial bajo reglas estrictas de integridad transaccional.

---

## Requerimientos funcionales

El sistema implementa **10 funcionalidades propias del dominio futbolístico** respaldadas directamente por el motor PostgreSQL:

1. **Registro transaccional de alineación completa (`R8` + `R3` · Caso de Uso Principal):** Guarda en una sola transacción atómica (*todo o nada*) la formación táctica de una selección en un partido junto con sus **11 titulares** y **suplentes** mediante `CALL pr_guardar_alineacion`, bloqueando pesimistamente el partido (`FOR UPDATE`) y revirtiendo cualquier cambio si falla la distribución por líneas o alguna restricción.
2. **Confirmación oficial de alineación y notificación automática a suscriptores (`R3` + `R4`):** Publica una alineación pendiente ejecutando `CALL pr_confirmar_alineacion`, donde el trigger `BEFORE` (`trg_alineacion_once_titulares`) verifica los 11 titulares y el trigger `AFTER` (`trg_alineacion_notificar`) genera avisos pendientes para los usuarios con alertas activas.
3. **Sincronización atómica de plantilla convocada (`R3`):** Importa o actualiza lotes JSONB de futbolistas para una selección mediante `CALL pr_sincronizar_plantilla`, aplicando `UPSERT` por `(id_seleccion, dorsal)` e impidiendo superar el máximo reglamentario FIFA de **26 convocados**.
4. **Auditoría automática de cambios tácticos y de estado (`R4`):** Registra de forma transparente en `historial_alineacion` cada modificación de esquema táctico (ej. de `4-3-3` a `4-4-2`) o cambio de estado mediante el trigger `AFTER UPDATE` (`trg_alineacion_historial`).
5. **Control de integridad deportiva en convocatorias y partidos (`R4`):** Impide inscribir más de dos selecciones en un mismo encuentro (`trg_alineacion_max_partido`) o convocar en una alineación a un futbolista perteneciente a otra selección nacional (`trg_aj_validar_seleccion`).
6. **Visualización gráfica del once titular sobre la cancha (`R6` + `R9`):** Consulta las vistas relacionales `vista_resumen_alineaciones` y `vista_detalle_plantilla_partido` para ubicar dinámicamente al portero, defensas, mediocampistas y delanteros sobre el campo según la formación táctica, separando la banca de suplentes y sus minutos de ingreso.
7. **Reporte analítico de formaciones tácticas más utilizadas (`R3`):** Calcula por edición mundialista la frecuencia y el porcentaje de uso de cada sistema táctico confirmado invocando la función almacenada `fn_reporte_formaciones`.
8. **Estadísticas de rendimiento y victorias por selección (`R5`):** Calcula partidos disputados, goles totales, promedio goleador y victorias por selección mediante una **subconsulta correlacionada** que compara los goles propios contra los del rival en cada partido sin columnas redundantes de local/visitante.
9. **Ranking individual de goleadores, asistidores y regateadores (`R7`):** Agrega métricas individuales de desempeño registradas en `alineacion_jugador` optimizadas mediante el índice explícito `idx_aj_jugador`.
10. **Búsqueda y filtrado multicriterio del dominio:** Permite buscar jugadores combinando edición mundialista, posición, dorsal máximo y nombre (`ILIKE`), así como filtrar partidos por año, fase eliminatoria/grupo, estadio y estado.
11. **Administración integral del catálogo mundialista y alertas de usuario (`R2` + `R9`):** CRUD completo desde el panel web protegido y la API REST sobre torneos, federaciones FIFA, estadios, selecciones, directores técnicos, jugadores, partidos, alineaciones, usuarios y notificaciones, junto con campana pública de alertas en tiempo real.

---

## Estructura del repositorio

```text
11Eleven/
├── sql/
│   ├── 01_create.sql                   # Creación de las 12 tablas y restricciones declarativas
│   ├── 02_datos.sql                    # Población inicial en orden de integridad referencial
│   ├── 03_procedimientos_triggers.sql  # 5 triggers, 3 procedimientos y 1 función comentados
│   ├── 04_vistas_indices.sql           # 2 vistas con JOINs y 8 índices justificados
│   └── 05_pruebas.sql                  # Pruebas de restricciones, triggers y concurrencia en pgAdmin
├── backend/
│   ├── config/                         # Pool PostgreSQL (db.js) y plantilla .env.example
│   ├── controllers/                    # Controladores REST conectados a PostgreSQL
│   ├── middleware/                     # Control de sesión administrativa
│   ├── routes/                         # Definición de endpoints REST
│   ├── scripts/                        # Inicialización SQL (setupDatabase.js) y suite de pruebas
│   ├── package.json
│   └── server.js                       # Servidor Express + mapeo de errores SQLSTATE (400/404/409)
├── frontend/
│   ├── css/                            # Hojas de estilo (cancha, bracket, panel admin)
│   ├── img/                            # Logotipos e iconografía
│   ├── js/                             # Cliente fetch REST y renderizado dinámico
│   ├── index.html                      # Hub de ediciones mundialistas
│   ├── torneo.html                     # Grupos, cuadro eliminatorio y analítica en vivo
│   ├── partido.html                    # Cancha táctica interactiva y suplentes
│   ├── login.html                      # Autenticación administrativa
│   └── admin.html                      # Panel CRUD, procedimientos, auditoría y reportes
├── docs/                               # Documentación del Proyecto Final
└── README.md
```

---

## Instalación y configuración

### Requisitos previos
- **PostgreSQL 18** (o 15+) activo en el puerto `5432` y **pgAdmin 4**.
- **Node.js 18** o superior.

### 1. Crear la base de datos y ejecutar los scripts SQL
Puedes hacerlo manualmente desde **pgAdmin 4** (o `psql`) o de forma automática:

**Opción A — Desde pgAdmin 4 / `psql` (en orden estricto):**
1. Crear una base de datos vacía llamada `11leven` con codificación `UTF8`.
2. Ejecutar en orden sobre `11leven`:
   1. `sql/01_create.sql`
   2. `sql/02_datos.sql`
   3. `sql/03_procedimientos_triggers.sql`
   4. `sql/04_vistas_indices.sql`
   *(Opcional: `sql/05_pruebas.sql` contiene bloques de verificación para pgAdmin).*

**Opción B — Automatizada desde Node.js** *(luego de configurar el paso 2)*:
```bash
cd backend
npm run db:setup
```

### 2. Configurar variables de entorno e instalar dependencias
```bash
cd backend
npm install
```
Copia `backend/config/.env.example` como `backend/.env` y ajusta tus credenciales de PostgreSQL:
```env
PORT=3000
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=tu_password_postgresql
DB_NAME=11leven
ADMIN_PASSWORD=1234
```

### 3. Iniciar la API REST y la interfaz web
```bash
cd backend
npm start
```
- **Interfaz pública:** `http://localhost:3000`
- **Panel administrativo:** `http://localhost:3000/admin.html` *(contraseña configurada en `ADMIN_PASSWORD`)*
- **Ejecutar pruebas de integración (`R1`–`R8`):** `npm run test:integration`

---

## Diagrama ER

El diagrama Entidad-Relación coincide exactamente con las **12 tablas** definidas en `sql/01_create.sql`:

```mermaid
erDiagram
    FEDERACION ||--o{ SELECCION : "afilia (1:N)"
    TORNEO ||--o{ SELECCION : "inscribe (1:N)"
    TORNEO ||--o{ PARTIDO : "programa (1:N)"
    ESTADIO ||--o{ PARTIDO : "alberga (1:N)"
    SELECCION ||--o| DIRECTOR_TECNICO : "dirigida_por (1:1)"
    SELECCION ||--o{ JUGADOR : "convoca (1:N)"
    PARTIDO ||--o{ ALINEACION : "registra_max_2 (1:N)"
    SELECCION ||--o{ ALINEACION : "presenta (1:N)"
    ALINEACION ||--o{ ALINEACION_JUGADOR : "incluye (1:N)"
    JUGADOR ||--o{ ALINEACION_JUGADOR : "participa_en (1:N)"
    USUARIO ||--o{ NOTIFICACION : "recibe (1:N)"
    ALINEACION ||--o{ NOTIFICACION : "genera (1:N)"
    ALINEACION ||--o{ HISTORIAL_ALINEACION : "audita (1:N)"

    FEDERACION {
        serial id_federacion PK
        varchar sigla UK
        varchar nombre_completo
        varchar region
        smallint cupos_mundial
    }
    ESTADIO {
        serial id_estadio PK
        varchar nombre UK
        varchar ciudad
        varchar pais
        int capacidad
    }
    TORNEO {
        serial id_torneo PK
        smallint anio UK
        varchar nombre
        varchar pais_sede
        varchar logo_url
        varchar campeon
        varchar subcampeon
        smallint cantidad_equipos
        smallint cantidad_partidos
        varchar descripcion
    }
    PARTIDO {
        serial id_partido PK
        int id_torneo FK
        int id_estadio FK
        date fecha
        time hora
        varchar estadio
        varchar fase_torneo
        varchar estado_partido
    }
    SELECCION {
        serial id_seleccion PK
        int id_torneo FK
        int id_federacion FK
        varchar nombre
        varchar bandera
        char grupo_fifa
    }
    DIRECTOR_TECNICO {
        serial id_dt PK
        varchar nombre
        varchar nacionalidad
        varchar formacion_preferida
        int id_seleccion FK,UK
    }
    JUGADOR {
        serial id_jugador PK
        varchar nombre
        smallint dorsal
        varchar posicion
        int id_seleccion FK
    }
    USUARIO {
        serial id_usuario PK
        varchar nombre
        varchar correo UK
        varchar idioma
        boolean notificaciones
    }
    ALINEACION {
        serial id_alineacion PK
        int id_partido FK
        int id_seleccion FK
        varchar formacion_tactica
        varchar tipo
        varchar fuente
        timestamp fecha_publicacion
        varchar estado
        smallint goles
    }
    ALINEACION_JUGADOR {
        int id_alineacion PK,FK
        int id_jugador PK,FK
        varchar rol
        varchar posicion_cancha
        smallint minuto_cambio
        smallint goles
        smallint asistencias
        smallint regates
    }
    NOTIFICACION {
        serial id_notificacion PK
        timestamp fecha_envio
        varchar estado
        int id_usuario FK
        int id_alineacion FK
    }
    HISTORIAL_ALINEACION {
        serial id_historial PK
        int id_alineacion FK
        varchar formacion_anterior
        varchar formacion_nueva
        varchar estado_anterior
        varchar estado_nuevo
        timestamp fecha_cambio
        varchar motivo_cambio
    }
```

---

## Endpoints principales

| Método | URL | Descripción | Requerimiento / Objeto BD |
| :---: | :--- | :--- | :--- |
| `GET` | `/api/alineaciones` | Lista alineaciones filtrables por partido, torneo, año o estado | **Vista** `vista_resumen_alineaciones` (`R6`) |
| `GET` | `/api/alineaciones/vista-detalle` | Lista plantilla convocada detallada con unión de 9 tablas | **Vista** `vista_detalle_plantilla_partido` (`R6`) |
| `GET` | `/api/alineaciones/:id` | Obtiene una alineación y sus titulares/suplentes (`404` si no existe) | `vista_resumen_alineaciones` + `alineacion_jugador` |
| `POST` | `/api/alineaciones` | **Caso principal:** crea alineación + titulares + suplentes en una sola transacción | `CALL pr_guardar_alineacion` (`R8`, `R3`, `R4`) |
| `PUT` | `/api/alineaciones/:id` | Actualiza atómicamente formación, estado y nómina de una alineación | `CALL pr_guardar_alineacion` + Trigger `RN-12` (`R8`) |
| `POST` | `/api/alineaciones/:id/confirmar` | Confirma oficialmente una alineación pendiente y notifica usuarios | `CALL pr_confirmar_alineacion` + Triggers `RN-09/10/12` (`R3`, `R4`) |
| `DELETE` | `/api/alineaciones/:id` | Elimina una alineación (`204` o `404` si no existe) | `DELETE` con cascada controlada (`R2`) |
| `POST` | `/api/selecciones/:id/sincronizar-plantilla` | Inserta/actualiza masivamente jugadores vía JSONB (máx. 26) | `CALL pr_sincronizar_plantilla` (`R3`) |
| `GET` | `/api/estadisticas/formaciones` | Ranking y porcentaje de formaciones tácticas más usadas por año | **Función** `fn_reporte_formaciones` (`R3`) |
| `GET` | `/api/estadisticas/equipos` | Goles, promedio y victorias por selección en un mundial | **Subconsulta correlacionada** (`R5`) |
| `GET` | `/api/estadisticas/jugadores` | Top 15 de jugadores por goles, asistencias o regates | Agregación con `idx_aj_jugador` (`R7`) |
| `GET` | `/api/historial-alineaciones` | Consulta la bitácora de cambios tácticos y confirmaciones | Tabla `historial_alineacion` (`R4`) |
| `GET, POST, PUT, DELETE` | `/api/torneos` · `/api/federaciones` · `/api/estadios` · `/api/selecciones` · `/api/directores_tecnicos` · `/api/jugadores` · `/api/partidos` · `/api/usuarios` · `/api/notificaciones` | CRUD completo sobre todas las entidades principales (`200`, `201`, `204`, `400`, `404`, `409`) | Restricciones `PK`, `FK`, `UNIQUE`, `CHECK` (`R1`, `R2`) |

---

## Integrantes del grupo

| Integrante | Rol en el proyecto |
| :--- | :--- |
| **Iván Felipe Prado Blanco** | Diseño relacional en PostgreSQL, procedimientos almacenados, triggers, control transaccional y API REST |
| **Santiago Ramos Ome** | Vistas, subconsultas, optimización con índices, interfaz web interactiva y pruebas integrales |
