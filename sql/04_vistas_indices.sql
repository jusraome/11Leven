-- =============================================================================
-- 11LEVEN - ALINEACIONES HISTÓRICAS Y DEL MUNDIAL 2026
-- Archivo: 04_vistas_indices.sql (PostgreSQL 18)
-- Propósito: Crear las vistas relacionales que simplifican consultas con JOINs
--            usadas desde la API REST (Requerimiento R6) y crear los índices
--            de rendimiento debidamente justificados (Requerimiento R7).
-- Orden de ejecución: Ejecutar después de 01_create.sql, 02_datos.sql y
--                     03_procedimientos_triggers.sql.
-- =============================================================================


-- =============================================================================
-- SECCIÓN 1: VISTAS RELACIONALES (R6)
-- =============================================================================

-- VISTA 1: vista_resumen_alineaciones
-- Propósito: Simplifica la unión de 7 tablas (alineacion, seleccion, federacion,
--            director_tecnico, partido, estadio y torneo) más el conteo agregado
--            de titulares y suplentes. Es consumida directamente por los endpoints
--            GET /api/alineaciones y GET /api/alineaciones/:id de la API REST.
create or replace view vista_resumen_alineaciones as
select
  a.id_alineacion,
  a.id_partido,
  a.id_seleccion,
  a.formacion_tactica,
  a.tipo,
  a.fuente,
  a.fecha_publicacion,
  a.estado,
  a.goles,
  s.nombre as seleccion_nombre,
  s.bandera,
  s.grupo_fifa,
  f.id_federacion,
  f.sigla as federacion_sigla,
  dt.nombre as director_tecnico,
  p.fecha,
  p.hora,
  p.estadio,
  p.id_estadio,
  e.ciudad as ciudad_estadio,
  e.pais as pais_estadio,
  e.capacidad as capacidad_estadio,
  p.fase_torneo,
  p.estado_partido,
  t.id_torneo,
  t.anio as anio_torneo,
  t.nombre as nombre_torneo,
  count(aj.id_jugador) filter (where aj.rol = 'Titular')::int as total_titulares,
  count(aj.id_jugador) filter (where aj.rol = 'Suplente')::int as total_suplentes
from alineacion a
join seleccion s on s.id_seleccion = a.id_seleccion
join federacion f on f.id_federacion = s.id_federacion
left join director_tecnico dt on dt.id_seleccion = s.id_seleccion
join partido p on p.id_partido = a.id_partido
join estadio e on e.id_estadio = p.id_estadio
join torneo t on t.id_torneo = p.id_torneo
left join alineacion_jugador aj on aj.id_alineacion = a.id_alineacion
group by
  a.id_alineacion, s.id_seleccion, f.id_federacion, dt.id_dt,
  p.id_partido, e.id_estadio, t.id_torneo;


-- VISTA 2: vista_detalle_plantilla_partido
-- Propósito: Desnormaliza para lectura el detalle completo de cada jugador convocado
--            en cada partido uniendo 9 tablas (torneo, partido, estadio, alineacion,
--            seleccion, federacion, director_tecnico, alineacion_jugador y jugador).
--            Usada por el endpoint GET /api/alineaciones/vista-detalle.
create or replace view vista_detalle_plantilla_partido as
select
  t.id_torneo,
  t.anio as anio_torneo,
  t.nombre as nombre_torneo,
  p.id_partido,
  p.fecha as fecha_partido,
  p.hora as hora_partido,
  p.estadio,
  e.ciudad as ciudad_estadio,
  e.pais as pais_estadio,
  p.fase_torneo,
  p.estado_partido,
  a.id_alineacion,
  a.formacion_tactica,
  a.tipo as tipo_alineacion,
  a.estado as estado_alineacion,
  a.goles as goles_equipo,
  s.id_seleccion,
  s.nombre as nombre_seleccion,
  s.grupo_fifa,
  s.bandera,
  f.sigla as federacion_sigla,
  dt.nombre as director_tecnico,
  j.id_jugador,
  j.nombre as nombre_jugador,
  j.dorsal,
  j.posicion as posicion_habitual,
  aj.rol,
  aj.posicion_cancha,
  aj.minuto_cambio,
  aj.goles as goles_jugador,
  aj.asistencias,
  aj.regates
from torneo t
join partido p on p.id_torneo = t.id_torneo
join estadio e on e.id_estadio = p.id_estadio
join alineacion a on a.id_partido = p.id_partido
join seleccion s on s.id_seleccion = a.id_seleccion and s.id_torneo = t.id_torneo
join federacion f on f.id_federacion = s.id_federacion
left join director_tecnico dt on dt.id_seleccion = s.id_seleccion
join alineacion_jugador aj on aj.id_alineacion = a.id_alineacion
join jugador j on j.id_jugador = aj.id_jugador and j.id_seleccion = s.id_seleccion;


-- =============================================================================
-- SECCIÓN 2: ÍNDICES DE RENDIMIENTO JUSTIFICADOS (R7)
-- Nota técnica: PostgreSQL indexa automáticamente columnas PRIMARY KEY y UNIQUE,
-- pero NO crea índices automáticos sobre llaves foráneas (FOREIGN KEY).
-- =============================================================================

-- ÍNDICE 1: idx_partido_torneo
-- Justificación: Acelera el filtrado constante de calendario por edición mundialista
-- en GET /api/partidos?anio=2026, en vista_resumen_alineaciones y en fn_reporte_formaciones,
-- evitando recorridos secuenciales (Seq Scan) sobre partido al unir con torneo.
create index if not exists idx_partido_torneo on partido (id_torneo);

-- ÍNDICE 2: idx_partido_estadio
-- Justificación: Optimiza los JOIN frecuentes entre partido y estadio para obtener ciudad,
-- país y capacidad en el listado de partidos y valida rápidamente ON DELETE RESTRICT al borrar estadios.
create index if not exists idx_partido_estadio on partido (id_estadio);

-- ÍNDICE 3: idx_seleccion_torneo
-- Justificación: Acelera la carga de selecciones participantes de un mundial específico
-- en GET /api/selecciones?anio=2026 y en las consultas de estadísticas por torneo.
create index if not exists idx_seleccion_torneo on seleccion (id_torneo);

-- ÍNDICE 4: idx_seleccion_federacion
-- Justificación: Optimiza la agrupación y el JOIN de selecciones por confederación FIFA
-- (UEFA, CONMEBOL, etc.) en vista_resumen_alineaciones y en el panel de administración.
create index if not exists idx_seleccion_federacion on seleccion (id_federacion);

-- ÍNDICE 5: idx_alineacion_partido
-- Justificación: Acelera la búsqueda de las dos alineaciones de un encuentro en
-- GET /api/alineaciones?id_partido=X, la subconsulta correlacionada de victorias en
-- GET /api/estadisticas/equipos y el conteo del trigger BEFORE trg_alineacion_max_partido (RN-11).
create index if not exists idx_alineacion_partido on alineacion (id_partido);

-- ÍNDICE 6: idx_aj_jugador
-- Justificación: La clave primaria compuesta (id_alineacion, id_jugador) solo cubre búsquedas
-- por id_alineacion; este índice inverso sobre id_jugador acelera la agregación de goles,
-- asistencias y regates por futbolista en GET /api/estadisticas/jugadores.
create index if not exists idx_aj_jugador on alineacion_jugador (id_jugador);

-- ÍNDICE 7: idx_notificacion_alin
-- Justificación: Optimiza el conteo de avisos generados por alineación dentro de
-- pr_confirmar_alineacion y agiliza el borrado en cascada (ON DELETE CASCADE) de alineaciones.
create index if not exists idx_notificacion_alin on notificacion (id_alineacion);

-- ÍNDICE 8: idx_historial_alin
-- Justificación: Acelera la consulta cronológica de auditoría por alineación en
-- GET /api/historial-alineaciones?id_alineacion=X (alimentada por el trigger AFTER RN-12).
create index if not exists idx_historial_alin on historial_alineacion (id_alineacion);
