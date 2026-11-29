-- =============================================================================
-- 11LEVEN - ALINEACIONES HISTÓRICAS Y DEL MUNDIAL 2026
-- Archivo: 01_create.sql - Creación del esquema relacional (PostgreSQL 18)
-- Propósito: Crear las 12 tablas del modelo con sus llaves primarias, llaves
--            foráneas y restricciones declarativas (CHECK, NOT NULL, UNIQUE).
--            Es idempotente: puede ejecutarse múltiples veces sobre una base
--            vacía o existente.
-- =============================================================================

drop view if exists vista_detalle_plantilla_partido, vista_resumen_alineaciones cascade;

drop table if exists historial_alineacion, notificacion, alineacion_jugador,
          alineacion, usuario, director_tecnico, jugador, seleccion,
          partido, estadio, federacion, torneo cascade;

-- 1. federacion: confederaciones continentales afiliadas a la FIFA (RN-13)
create table federacion (
  id_federacion serial primary key,
  sigla varchar(20) not null unique, -- RN-13: sigla única (ej. CONMEBOL, UEFA)
  nombre_completo varchar(120) not null,
  region varchar(60) not null,
  cupos_mundial smallint not null default 1
          check (cupos_mundial > 0) -- RN-13: cupos estrictamente positivos
);

-- 2. estadio: sedes oficiales donde se disputan los partidos (RN-14)
create table estadio (
  id_estadio serial primary key,
  nombre varchar(100) not null unique, -- RN-14: nombre de recinto único
  ciudad varchar(80) not null,
  pais varchar(80) not null,
  capacidad int not null default 45000
          check (capacidad > 0) -- RN-14: aforo mayor a cero
);

-- 3. torneo: cada edición de la Copa Mundial de la FIFA
create table torneo (
  id_torneo serial primary key,
  anio smallint not null unique
           check (anio between 1930 and 2100),
  nombre varchar(100) not null,
  pais_sede varchar(120) not null,
  logo_url varchar(255),
  campeon varchar(80),
  subcampeon varchar(80),
  cantidad_equipos smallint not null check (cantidad_equipos > 0),
  cantidad_partidos smallint not null check (cantidad_partidos > 0),
  descripcion varchar(255)
);

-- 4. partido: encuentros programados. Los equipos participantes se obtienen sin
--    redundancia a través de alineacion (máximo dos por partido, RN-11)
create table partido (
  id_partido serial primary key,
  id_torneo int not null
          references torneo(id_torneo) on delete restrict,
  id_estadio int not null
          references estadio(id_estadio) on delete restrict, -- RN-14
  fecha date not null,
  hora time not null,
  estadio varchar(100) not null,
  fase_torneo varchar(50) not null,
  estado_partido varchar(20) not null default 'Programado'
          check (estado_partido in ('Programado', 'En curso',
                       'Finalizado', 'Suspendido')), -- RN-04
  unique (fecha, hora, estadio)
);

-- 5. seleccion: delegación nacional participante en una edición mundialista
create table seleccion (
  id_seleccion serial primary key,
  id_torneo int not null
         references torneo(id_torneo) on delete restrict,
  id_federacion int not null
         references federacion(id_federacion) on delete restrict, -- RN-13
  nombre varchar(80) not null,
  bandera varchar(255),
  grupo_fifa char(1) not null check (grupo_fifa between 'A' and 'L'),
  unique (nombre, id_torneo)
);

-- 6. director_tecnico: entrenador principal de cada selección (relación 1:1, RN-15)
create table director_tecnico (
  id_dt serial primary key,
  nombre varchar(100) not null,
  nacionalidad varchar(80) not null,
  formacion_preferida varchar(20) not null default '4-3-3'
          check (formacion_preferida ~ '^[1-6](-[1-6]){2,4}$'),
  id_seleccion int not null unique
          references seleccion(id_seleccion) on delete cascade -- RN-15
);

-- 7. jugador: futbolista convocado por una selección
create table jugador (
  id_jugador serial primary key,
  nombre varchar(100) not null,
  dorsal smallint not null check (dorsal between 1 and 99),
  posicion varchar(30) not null
         check (posicion in ('Portero', 'Defensa', 'Mediocampista', 'Delantero')),
  id_seleccion int not null
         references seleccion(id_seleccion) on delete restrict, -- RN-01
  constraint uq_jugador_dorsal_seleccion unique (id_seleccion, dorsal) -- RN-02
);

-- 8. usuario: aficionado registrado con preferencias de idioma y alertas
create table usuario (
  id_usuario serial primary key,
  nombre varchar(100) not null,
  correo varchar(150) not null unique
          check (correo like '_%@_%._%'),
  idioma varchar(30) not null default 'Español'
          check (idioma in ('Español', 'Inglés', 'Portugués', 'Francés')),
  notificaciones boolean not null default true
);

-- 9. alineacion: planteamiento táctico que vincula un partido con una selección
create table alineacion (
  id_alineacion serial primary key,
  id_partido int not null
           references partido(id_partido) on delete cascade,
  id_seleccion int not null
           references seleccion(id_seleccion) on delete restrict,
  formacion_tactica varchar(20) not null
           check (formacion_tactica ~ '^[1-6](-[1-6]){2,4}$'),
  tipo varchar(20) not null default 'Titular'
           check (tipo in ('Titular', 'Alternativa')),
  fuente varchar(150) not null,
  fecha_publicacion timestamp not null default now(),
  estado varchar(20) not null default 'Pendiente'
           check (estado in ('Pendiente', 'Confirmada')),
  goles smallint not null default 0 check (goles >= 0),
  constraint uq_alineacion_partido_seleccion
    unique (id_partido, id_seleccion) -- RN-05
);

-- 10. alineacion_jugador: tabla asociativa N:M entre alineacion y jugador
create table alineacion_jugador (
  id_alineacion int not null
          references alineacion(id_alineacion) on delete cascade,
  id_jugador int not null
          references jugador(id_jugador) on delete restrict,
  rol varchar(15) not null
          check (rol in ('Titular', 'Suplente')), -- RN-03
  posicion_cancha varchar(30),
  minuto_cambio smallint
          check (minuto_cambio between 1 and 130), -- RN-06
  goles smallint not null default 0 check (goles >= 0),
  asistencias smallint not null default 0 check (asistencias >= 0),
  regates smallint not null default 0 check (regates >= 0),
  primary key (id_alineacion, id_jugador), -- RN-07
  constraint chk_aj_minuto_solo_suplente
    check (minuto_cambio is null or rol = 'Suplente') -- RN-06
);

-- 11. notificacion: aviso interno generado para un usuario ante alineación confirmada
create table notificacion (
  id_notificacion serial primary key,
  fecha_envio timestamp not null default now(),
  estado varchar(20) not null default 'Pendiente'
          check (estado in ('Pendiente', 'Enviada', 'Fallida')),
  id_usuario int not null
          references usuario(id_usuario) on delete cascade,
  id_alineacion int not null
          references alineacion(id_alineacion) on delete cascade,
  unique (id_usuario, id_alineacion) -- RN-09
);

-- 12. historial_alineacion: bitácora de auditoría de cambios tácticos y de estado (RN-12)
create table historial_alineacion (
  id_historial serial primary key,
  id_alineacion int not null
            references alineacion(id_alineacion) on delete cascade,
  formacion_anterior varchar(20) not null,
  formacion_nueva varchar(20) not null,
  estado_anterior varchar(20) not null,
  estado_nuevo varchar(20) not null,
  fecha_cambio timestamp not null default now(),
  motivo_cambio varchar(255) not null default 'Actualización de alineación'
);
