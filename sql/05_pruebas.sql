-- =============================================================================
-- 11LEVEN - ALINEACIONES HISTÓRICAS Y DEL MUNDIAL 2026
-- Archivo: 05_pruebas.sql - Script de verificación integral en PostgreSQL 18
-- Propósito: Comprobar objetos creados (12 tablas con los 7 Mundiales 2002-2026,
--            2 vistas, 8 índices, 3 procedimientos, 6 funciones, 5 triggers),
--            restricciones declarativas, triggers BEFORE/AFTER y casos de uso.
-- =============================================================================


-- ********** c01: filas por tabla y objetos creados **********
select 'tabla federacion' as objeto, count(*) as cantidad from federacion
union all select 'tabla estadio', count(*) from estadio
union all select 'tabla torneo', count(*) from torneo
union all select 'tabla partido', count(*) from partido
union all select 'tabla seleccion', count(*) from seleccion
union all select 'tabla director_tecnico', count(*) from director_tecnico
union all select 'tabla jugador', count(*) from jugador
union all select 'tabla usuario', count(*) from usuario
union all select 'tabla alineacion', count(*) from alineacion
union all select 'tabla alineacion_jugador', count(*) from alineacion_jugador
union all select 'tabla notificacion', count(*) from notificacion
union all select 'tabla historial_alineacion', count(*) from historial_alineacion
union all select 'vistas (R6)', count(*) from information_schema.views
  where table_schema = 'public'
union all select 'indices explicitos idx_* (R7)', count(*) from pg_indexes
  where schemaname = 'public' and indexname like 'idx_%'
union all select 'procedimientos (R3)', count(*) from pg_proc
  where pronamespace = 'public'::regnamespace and prokind = 'p'
union all select 'funciones (reporte y triggers)', count(*) from pg_proc
  where pronamespace = 'public'::regnamespace and prokind = 'f'
union all select 'triggers (R4)', count(*) from pg_trigger where not tgisinternal;


-- ********** c02: pruebas de restricciones declarativas (todas deben fallar) **********
do $$
declare
  v_id_arg int;
  v_id_alin int;
  v_id_jug int;
begin
  select s.id_seleccion into v_id_arg
  from seleccion s join torneo t on t.id_torneo = s.id_torneo
  where t.anio = 2026 and s.nombre = 'Argentina';

  select aj.id_alineacion, aj.id_jugador into v_id_alin, v_id_jug
  from alineacion_jugador aj limit 1;

  begin -- T1 RN-06 check: minuto mayor que 130
    update alineacion_jugador set rol = 'Suplente', minuto_cambio = 135
    where id_alineacion = v_id_alin and id_jugador = v_id_jug;
  exception when others then raise notice 'T1 check RN-06: %', sqlerrm;
  end;

  begin -- T2 RN-04 check: estado de partido que no existe
    update partido set estado_partido = 'Aplazado' where id_partido = 1;
  exception when others then raise notice 'T2 check RN-04: %', sqlerrm;
  end;

  begin -- T3 RN-01 llave foranea: la seleccion 99999 no existe
    insert into jugador (nombre, dorsal, posicion, id_seleccion)
    values ('Enzo Fernández', 24, 'Mediocampista', 99999);
  exception when others then raise notice 'T3 llave foranea RN-01: %', sqlerrm;
  end;

  begin -- T4 RN-02 unique: argentina 2026 ya tiene el dorsal 10
    insert into jugador (nombre, dorsal, posicion, id_seleccion)
    values ('Jugador Duplicado', 10, 'Delantero', v_id_arg);
  exception when others then raise notice 'T4 unique RN-02: %', sqlerrm;
  end;

  begin -- T6 RN-07 primary key compuesta duplicada en alineacion_jugador
    insert into alineacion_jugador (id_alineacion, id_jugador, rol)
    values (v_id_alin, v_id_jug, 'Suplente');
  exception when others then raise notice 'T6 primary key RN-07: %', sqlerrm;
  end;

  begin -- T7 not null: usuario sin nombre
    insert into usuario (nombre, correo) values (null, 'hincha.anonimo@gmail.com');
  exception when others then raise notice 'T7 not null: %', sqlerrm;
  end;

  begin -- T8 RNF-02 on delete restrict: argentina tiene jugadores asociados
    delete from seleccion where id_seleccion = v_id_arg;
  exception when others then raise notice 'T8 restrict RNF-02: %', sqlerrm;
  end;

  begin -- T9 RN-13 check: cupos_mundial de federacion > 0
    insert into federacion (sigla, nombre_completo, region, cupos_mundial)
    values ('TEST', 'Federación de Prueba', 'Antártida', 0);
  exception when others then raise notice 'T9 check RN-13: %', sqlerrm;
  end;

  begin -- T10 RN-14 check: capacidad de estadio > 0
    insert into estadio (nombre, ciudad, pais, capacidad)
    values ('Estadio Fantasma', 'Bogotá', 'Colombia', -5000);
  exception when others then raise notice 'T10 check RN-14: %', sqlerrm;
  end;

  begin -- T11 RN-15 unique: una seleccion solo tiene un director tecnico principal
    insert into director_tecnico (nombre, nacionalidad, formacion_preferida, id_seleccion)
    values ('José Pékerman', 'Argentina', '4-2-3-1', v_id_arg);
  exception when others then raise notice 'T11 unique RN-15: %', sqlerrm;
  end;
end $$;


-- ********** c03: triggers BEFORE (todos deben fallar) **********
do $$
declare
  v_id_arg int;
  v_id_col int;
  v_jug_arg int;
  v_alin_mex int;
begin
  select s.id_seleccion into v_id_arg from seleccion s join torneo t on t.id_torneo = s.id_torneo where t.anio = 2026 and s.nombre = 'Argentina';
  select s.id_seleccion into v_id_col from seleccion s join torneo t on t.id_torneo = s.id_torneo where t.anio = 2026 and s.nombre = 'Colombia';
  select id_jugador into v_jug_arg from jugador where id_seleccion = v_id_arg and dorsal = 10;
  select a.id_alineacion into v_alin_mex from alineacion a join seleccion s on s.id_seleccion = a.id_seleccion join torneo t on t.id_torneo = s.id_torneo where t.anio = 2026 and s.nombre = 'México' limit 1;

  begin -- RN-08: Messi (Argentina) no puede entrar en alineacion de México
    insert into alineacion_jugador (id_alineacion, id_jugador, rol) values (v_alin_mex, v_jug_arg, 'Suplente');
  exception when others then raise notice 'RN-08: %', sqlerrm;
  end;

  begin -- RN-11: un partido con dos alineaciones no admite una tercera
    insert into alineacion (id_partido, id_seleccion, formacion_tactica, fuente)
    values ((select id_partido from alineacion where id_alineacion = v_alin_mex), v_id_col, '4-3-3', 'Panel de administración');
  exception when others then raise notice 'RN-11: %', sqlerrm;
  end;
end $$;


-- ********** c04: consulta de reporte fn_reporte_formaciones y vistas (R3 y R6) **********
select * from fn_reporte_formaciones(2026, 5);
select id_alineacion, seleccion_nombre, federacion_sigla, director_tecnico, formacion_tactica, estado, total_titulares
from vista_resumen_alineaciones
where anio_torneo = 2026
order by id_alineacion desc
limit 5;
