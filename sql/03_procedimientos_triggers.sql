-- =============================================================================
-- 11LEVEN - ALINEACIONES HISTÓRICAS Y DEL MUNDIAL 2026
-- Archivo: 03_procedimientos_triggers.sql (PostgreSQL 18)
-- Propósito: Implementar los triggers de integridad/auditoría (RN-08 a RN-12),
--            los 3 procedimientos almacenados transaccionales (RF-05, RF-06,
--            RF-07) y la función de consulta analítica (RF-12).
-- Orden de ejecución: Ejecutar después de 01_create.sql y 02_datos.sql.
-- =============================================================================


-- =============================================================================
-- SECCIÓN 1: TRIGGERS (BEFORE Y AFTER)
-- =============================================================================

-- TRIGGER: trg_aj_validar_seleccion (Función asociada: fn_validar_jugador_seleccion)
-- Se dispara BEFORE INSERT OR UPDATE de (id_alineacion, id_jugador) en alineacion_jugador.
-- Verifica que el jugador convocado pertenezca a la misma selección nacional dueña
-- de la alineación consultando las tablas alineacion, jugador y seleccion.
-- Garantiza la regla RN-08 impidiendo que un futbolista de otro país sea alineado.
create or replace function fn_validar_jugador_seleccion()
returns trigger language plpgsql as $$
declare
  v_sel_alineacion int;
  v_nom_alineacion varchar(80);
  v_sel_jugador int;
  v_nom_jugador varchar(100);
  v_nom_sel_jugador varchar(80);
begin
  -- Bloque 1: Consultar la selección propietaria de la alineación destino.
  select a.id_seleccion, s.nombre into v_sel_alineacion, v_nom_alineacion
   from alineacion a join seleccion s on s.id_seleccion = a.id_seleccion
  where a.id_alineacion = new.id_alineacion;

  -- Bloque 2: Consultar la selección a la cual pertenece el jugador recibido.
  select j.id_seleccion, j.nombre, s.nombre into v_sel_jugador, v_nom_jugador, v_nom_sel_jugador
   from jugador j join seleccion s on s.id_seleccion = j.id_seleccion
  where j.id_jugador = new.id_jugador;

  -- Bloque 3: Rechazar la operación si ambas selecciones no coinciden.
  if v_sel_alineacion <> v_sel_jugador then
    raise exception 'El jugador % (%) pertenece a %; no puede estar en la alineación % de %',
      new.id_jugador, v_nom_jugador, v_nom_sel_jugador, new.id_alineacion, v_nom_alineacion;
  end if;
  return new;
end; $$;

create or replace trigger trg_aj_validar_seleccion
before insert or update of id_alineacion, id_jugador on alineacion_jugador
for each row execute function fn_validar_jugador_seleccion();


-- TRIGGER: trg_alineacion_once_titulares (Función asociada: fn_validar_once_titulares)
-- Se dispara BEFORE INSERT OR UPDATE de estado en alineacion cuando NEW.estado = 'Confirmada'.
-- Cuenta cuántos jugadores con rol 'Titular' tiene registrados esa alineación en alineacion_jugador.
-- Garantiza la regla RN-10 rechazando confirmar cualquier alineación que no tenga exactamente 11 titulares.
create or replace function fn_validar_once_titulares()
returns trigger language plpgsql as $$
declare
  v_titulares int;
begin
  -- Bloque 1: Si ya estaba confirmada previamente en un UPDATE, permitir continuar.
  if tg_op = 'UPDATE' and old.estado = 'Confirmada' then
    return new;
  end if;

  -- Bloque 2: Contar los titulares asociados actualmente en alineacion_jugador.
  select count(*) into v_titulares
   from alineacion_jugador
  where id_alineacion = new.id_alineacion and rol = 'Titular';

  -- Bloque 3: Abortar con excepción si el conteo es distinto de 11.
  if v_titulares <> 11 then
    raise exception 'No se puede confirmar la alineación %: tiene % titulares y debe tener exactamente 11',
      new.id_alineacion, v_titulares;
  end if;
  return new;
end; $$;

create or replace trigger trg_alineacion_once_titulares
before insert or update of estado on alineacion
for each row
when (new.estado = 'Confirmada')
execute function fn_validar_once_titulares();


-- TRIGGER: trg_alineacion_max_partido (Función asociada: fn_validar_max_alineaciones)
-- Se dispara BEFORE INSERT OR UPDATE de id_partido en la tabla alineacion.
-- Cuenta las alineaciones ya registradas para ese mismo partido excluyendo la fila actual.
-- Garantiza la regla RN-11: un partido de fútbol solo admite como máximo 2 selecciones/alineaciones.
create or replace function fn_validar_max_alineaciones()
returns trigger language plpgsql as $$
declare
  v_total int;
  v_equipos text;
begin
  -- Bloque 1: Contar cuántas alineaciones distintas existen ya para el partido y concatenar sus nombres.
  select count(*), string_agg(s.nombre, ' y ' order by s.nombre)
   into v_total, v_equipos
   from alineacion a join seleccion s on s.id_seleccion = a.id_seleccion
  where a.id_partido = new.id_partido
   and a.id_alineacion <> new.id_alineacion;

  -- Bloque 2: Si ya hay 2 alineaciones registradas, rechazar una tercera inscripción.
  if v_total >= 2 then
    raise exception 'El partido % ya tiene dos alineaciones (%); no admite una tercera',
      new.id_partido, v_equipos;
  end if;
  return new;
end; $$;

create or replace trigger trg_alineacion_max_partido
before insert or update of id_partido on alineacion
for each row execute function fn_validar_max_alineaciones();


-- TRIGGER: trg_alineacion_notificar (Función asociada: fn_generar_notificaciones)
-- Se dispara AFTER INSERT OR UPDATE de estado en alineacion cuando NEW.estado = 'Confirmada'.
-- Inserta automáticamente un aviso con estado 'Pendiente' en la tabla notificacion
-- para cada usuario que tenga habilitada la suscripción de alertas (notificaciones = true).
-- Garantiza la regla RN-09 sin duplicar avisos gracias a ON CONFLICT DO NOTHING.
create or replace function fn_generar_notificaciones()
returns trigger language plpgsql as $$
begin
  -- Bloque 1: Evitar regenerar notificaciones si la alineación ya estaba en estado 'Confirmada'.
  if tg_op = 'UPDATE' and old.estado = 'Confirmada' then
    return new;
  end if;

  -- Bloque 2: Crear una notificación 'Pendiente' por cada usuario suscrito a alertas.
  insert into notificacion (fecha_envio, estado, id_usuario, id_alineacion)
  select now(), 'Pendiente', u.id_usuario, new.id_alineacion
   from usuario u
  where u.notificaciones
  on conflict (id_usuario, id_alineacion) do nothing;
  return new;
end; $$;

create or replace trigger trg_alineacion_notificar
after insert or update of estado on alineacion
for each row
when (new.estado = 'Confirmada')
execute function fn_generar_notificaciones();


-- TRIGGER: trg_alineacion_historial (Función asociada: fn_registrar_historial)
-- Se dispara AFTER UPDATE de (formacion_tactica, estado) en la tabla alineacion
-- únicamente cuando cambia el esquema táctico o el estado de publicación.
-- Inserta un registro de auditoría en historial_alineacion detallando valores previos, nuevos y motivo.
-- Garantiza la trazabilidad completa exigida por la regla de negocio RN-12.
create or replace function fn_registrar_historial()
returns trigger language plpgsql as $$
begin
  -- Bloque único: Insertar la traza de auditoría calculando dinámicamente el motivo del cambio.
  insert into historial_alineacion (id_alineacion, formacion_anterior, formacion_nueva,
                   estado_anterior, estado_nuevo, motivo_cambio)
  values (new.id_alineacion, old.formacion_tactica, new.formacion_tactica,
      old.estado, new.estado,
      case
        when old.formacion_tactica is distinct from new.formacion_tactica
          then 'Ajuste táctico: ' || old.formacion_tactica || ' a ' || new.formacion_tactica
        when new.estado = 'Confirmada'
          then 'Confirmación oficial de alineación'
        else 'Alineación devuelta a estado ' || new.estado
      end);
  return new;
end; $$;

create or replace trigger trg_alineacion_historial
after update of formacion_tactica, estado on alineacion
for each row
when (old.formacion_tactica is distinct from new.formacion_tactica
   or old.estado is distinct from new.estado)
execute function fn_registrar_historial();


-- =============================================================================
-- SECCIÓN 2: PROCEDIMIENTOS ALMACENADOS Y FUNCIÓN DE REPORTE
-- =============================================================================

-- PROCEDIMIENTO: pr_guardar_alineacion (Caso de Uso Principal - RF-05 / R8)
-- Se ejecuta mediante CALL desde la API REST al crear o actualizar una alineación completa.
-- Guarda en una sola unidad transaccional (todo o nada) la cabecera en alineacion y su nómina
-- de titulares y suplentes en alineacion_jugador, aplicando bloqueo pesimista FOR UPDATE sobre
-- el partido para impedir condiciones de carrera cuando dos peticiones concurrentes intentan
-- inscribir selecciones en el mismo encuentro. Si cualquier validación posterior falla a mitad
-- de camino, PostgreSQL revierte todos los cambios realizados en alineacion y alineacion_jugador.
create or replace procedure pr_guardar_alineacion(
  p_id_partido int,
  p_id_seleccion int,
  p_formacion varchar,
  p_titulares int[],
  p_suplentes int[] default '{}',
  p_estado varchar default 'Pendiente',
  p_fuente varchar default 'Panel de administración',
  p_tipo varchar default 'Titular'
)
language plpgsql as $$
declare
  v_torneo_partido int;
  v_estado_partido varchar(20);
  v_torneo_sel int;
  v_nombre_sel varchar(80);
  v_lineas int[];
  v_id_alineacion int;
  v_estado_actual varchar(20);
  v_dorsal int;
  v_faltantes text;
  v_titulares_insertados int;
  v_porteros int;
  v_defensas int;
  v_medios int;
  v_delanteros int;
begin
  -- Bloque 1: Validar parámetros de dominio iniciales (estado, tipo y formato de formación).
  if p_estado is null or p_estado not in ('Pendiente', 'Confirmada') then
    raise exception 'Estado de alineación no válido: "%" (use Pendiente o Confirmada)', p_estado;
  end if;
  if p_tipo is null or p_tipo not in ('Titular', 'Alternativa') then
    raise exception 'Tipo de alineación no válido: "%" (use Titular o Alternativa)', p_tipo;
  end if;
  if p_formacion is null or p_formacion !~ '^[1-6](-[1-6]){2,4}$' then
    raise exception 'La formación "%" no tiene un formato válido (ejemplo: 4-3-3)', p_formacion;
  end if;
  v_lineas := string_to_array(p_formacion, '-')::int[];
  if (select sum(x) from unnest(v_lineas) x) <> 10 then
    raise exception 'La formación % suma % jugadores de campo y debe sumar 10',
      p_formacion, (select sum(x) from unnest(v_lineas) x);
  end if;

  -- Bloque 2: Bloquear pesimistamente la fila del partido (FOR UPDATE) para serializar escrituras
  -- concurrentes sobre el mismo encuentro y verificar que partido y selección pertenezcan al mismo torneo.
  select id_torneo, estado_partido into v_torneo_partido, v_estado_partido
   from partido where id_partido = p_id_partido
   for update;
  if not found then
    raise exception 'El partido % no existe', p_id_partido;
  end if;
  if v_estado_partido = 'Suspendido' then
    raise exception 'El partido % está suspendido; no se pueden registrar alineaciones', p_id_partido;
  end if;

  select id_torneo, nombre into v_torneo_sel, v_nombre_sel
   from seleccion where id_seleccion = p_id_seleccion;
  if not found then
    raise exception 'La selección % no existe', p_id_seleccion;
  end if;
  if v_torneo_sel <> v_torneo_partido then
    raise exception 'La selección % (%) no participa en el torneo del partido %',
      p_id_seleccion, v_nombre_sel, p_id_partido;
  end if;

  -- Bloque 3: Crear o actualizar la cabecera en alineacion (bloqueando la fila si ya existe).
  -- Aquí ya se realiza escritura en BD (y se dispara trg_alineacion_max_partido o trg_alineacion_historial).
  select id_alineacion, estado into v_id_alineacion, v_estado_actual
   from alineacion
  where id_partido = p_id_partido and id_seleccion = p_id_seleccion
   for update;

  if not found then
    insert into alineacion (id_partido, id_seleccion, formacion_tactica, tipo, fuente,
                fecha_publicacion, estado)
    values (p_id_partido, p_id_seleccion, p_formacion, p_tipo, p_fuente, now(), 'Pendiente')
    returning id_alineacion, estado into v_id_alineacion, v_estado_actual; -- RN-11
  else
    update alineacion
     set formacion_tactica = p_formacion, tipo = p_tipo, fuente = p_fuente, fecha_publicacion = now()
    where id_alineacion = v_id_alineacion; -- RN-12
  end if;

  -- Bloque 4: Validar unicidad/existencia de dorsales y reemplazar la nómina en alineacion_jugador.
  p_suplentes := coalesce(p_suplentes, '{}');

  select d into v_dorsal
   from unnest(coalesce(p_titulares, '{}') || p_suplentes) d
  group by d having count(*) > 1 limit 1;
  if found then
    raise exception 'El dorsal % aparece más de una vez en la alineación', v_dorsal; -- RN-07
  end if;

  select string_agg(d::text, ', ' order by d) into v_faltantes
   from unnest(coalesce(p_titulares, '{}') || p_suplentes) d
  where not exists (select 1 from jugador j
            where j.id_seleccion = p_id_seleccion and j.dorsal = d);
  if v_faltantes is not null then
    raise exception '% no tiene jugadores con los dorsales: %', v_nombre_sel, v_faltantes;
  end if;

  delete from alineacion_jugador where id_alineacion = v_id_alineacion;

  insert into alineacion_jugador (id_alineacion, id_jugador, rol, posicion_cancha)
  select v_id_alineacion, j.id_jugador,
     case when j.dorsal = any (coalesce(p_titulares, '{}')) then 'Titular' else 'Suplente' end,
     case when j.dorsal = any (coalesce(p_titulares, '{}')) then j.posicion end
   from jugador j
  where j.id_seleccion = p_id_seleccion
   and j.dorsal = any (coalesce(p_titulares, '{}') || p_suplentes); -- Dispara RN-08

  -- Bloque 5: Verificar consistencia táctica sobre los titulares ya insertados en alineacion_jugador.
  -- Si esta validación falla (a mitad de camino tras haber escrito en alineacion y alineacion_jugador),
  -- RAISE EXCEPTION aborta toda la transacción deshaciendo automáticamente los Bloques 3 y 4.
  select count(*) filter (where aj.rol = 'Titular'),
     count(*) filter (where aj.rol = 'Titular' and j.posicion = 'Portero'),
     count(*) filter (where aj.rol = 'Titular' and j.posicion = 'Defensa'),
     count(*) filter (where aj.rol = 'Titular' and j.posicion = 'Mediocampista'),
     count(*) filter (where aj.rol = 'Titular' and j.posicion = 'Delantero')
   into v_titulares_insertados, v_porteros, v_defensas, v_medios, v_delanteros
   from alineacion_jugador aj
   join jugador j on j.id_jugador = aj.id_jugador
  where aj.id_alineacion = v_id_alineacion;

  if v_titulares_insertados <> 11 then
    raise exception 'Se recibieron % titulares; una alineación debe tener exactamente 11',
      v_titulares_insertados;
  end if;

  if v_porteros <> 1 then
    raise exception 'Los titulares deben incluir exactamente 1 portero y se recibieron %', v_porteros;
  end if;

  if v_defensas <> v_lineas[1]
   or v_delanteros <> v_lineas[cardinality(v_lineas)]
   or v_medios <> 10 - v_lineas[1] - v_lineas[cardinality(v_lineas)] then
    raise exception 'La formación % requiere % defensas, % mediocampistas y % delanteros; los titulares tienen %, % y %',
      p_formacion, v_lineas[1], 10 - v_lineas[1] - v_lineas[cardinality(v_lineas)],
      v_lineas[cardinality(v_lineas)], v_defensas, v_medios, v_delanteros;
  end if;

  -- Bloque 6: Actualizar el estado final cuando corresponde (dispara RN-10, RN-09 y RN-12).
  if p_estado <> v_estado_actual then
    update alineacion set estado = p_estado
    where id_alineacion = v_id_alineacion;
  end if;

  raise notice 'Alineación % de % guardada: % (11 titulares, % suplentes, estado %)',
    v_id_alineacion, v_nombre_sel, p_formacion, cardinality(p_suplentes), p_estado;
end; $$;


-- PROCEDIMIENTO: pr_sincronizar_plantilla (Caso de Uso RF-06)
-- Se ejecuta mediante CALL desde la API REST al importar o actualizar masivamente los convocados
-- de una selección a partir de un arreglo JSONB: [{"dorsal": 24, "nombre": "...", "posicion": "..."}].
-- Inserta jugadores nuevos y actualiza los existentes por (id_seleccion, dorsal) de manera atómica,
-- garantizando que la plantilla oficial nunca supere el tope reglamentario FIFA de 26 convocados.
create or replace procedure pr_sincronizar_plantilla(
  p_id_seleccion int,
  p_jugadores jsonb
)
language plpgsql as $$
declare
  v_nombre_sel varchar(80);
  v_item jsonb;
  v_dorsal int;
  v_nombre text;
  v_posicion text;
  v_es_nuevo boolean;
  v_insertados int := 0;
  v_actualiz int := 0;
  v_total int;
begin
  -- Bloque 1: Bloquear la fila de la selección (FOR UPDATE) para evitar dos sincronizaciones simultáneas.
  select nombre into v_nombre_sel
   from seleccion where id_seleccion = p_id_seleccion
   for update;
  if not found then
    raise exception 'La selección % no existe', p_id_seleccion;
  end if;

  -- Bloque 2: Verificar que la carga JSONB sea un arreglo no vacío y sin dorsales repetidos en el lote.
  if p_jugadores is null or jsonb_typeof(p_jugadores) <> 'array'
   or jsonb_array_length(p_jugadores) = 0 then
    raise exception 'La plantilla recibida para % está vacía o no es una lista JSON', v_nombre_sel;
  end if;

  select (e->>'dorsal')::int into v_dorsal
   from jsonb_array_elements(p_jugadores) e
  group by e->>'dorsal' having count(*) > 1 limit 1;
  if found then
    raise exception 'La plantilla recibida repite el dorsal %', v_dorsal;
  end if;

  -- Bloque 3: Recorrer cada elemento JSONB validando sus campos y aplicando UPSERT (INSERT ... ON CONFLICT).
  for v_item in select * from jsonb_array_elements(p_jugadores) loop
    v_nombre := nullif(trim(v_item->>'nombre'), '');
    v_posicion := v_item->>'posicion';
    if v_item->>'dorsal' is null or v_item->>'dorsal' !~ '^\d{1,2}$' then
      raise exception 'Dorsal no válido en el jugador %', v_item;
    end if;
    v_dorsal := (v_item->>'dorsal')::int;
    if v_dorsal not between 1 and 99 then
      raise exception 'El dorsal % está fuera del rango 1-99', v_dorsal;
    end if;
    if v_nombre is null then
      raise exception 'El jugador con dorsal % no tiene nombre', v_dorsal;
    end if;
    if v_posicion is null or v_posicion not in ('Portero', 'Defensa', 'Mediocampista', 'Delantero') then
      raise exception 'Posición "%" no válida para el dorsal %', v_posicion, v_dorsal;
    end if;

    insert into jugador (nombre, dorsal, posicion, id_seleccion)
    values (v_nombre, v_dorsal, v_posicion, p_id_seleccion)
    on conflict on constraint uq_jugador_dorsal_seleccion
    do update set nombre = excluded.nombre, posicion = excluded.posicion
    returning (xmax = 0) into v_es_nuevo;

    if v_es_nuevo then
      v_insertados := v_insertados + 1;
    else
      v_actualiz := v_actualiz + 1;
    end if;
  end loop;

  -- Bloque 4: Validar al final que el total acumulado en jugador no exceda 26 futbolistas (revierte si supera).
  select count(*) into v_total from jugador where id_seleccion = p_id_seleccion;
  if v_total > 26 then
    raise exception 'La plantilla de % quedaría con % jugadores; el máximo permitido es 26',
      v_nombre_sel, v_total;
  end if;

  raise notice 'Plantilla de % sincronizada: % jugadores nuevos, % actualizados, % en total',
    v_nombre_sel, v_insertados, v_actualiz, v_total;
end; $$;


-- PROCEDIMIENTO: pr_confirmar_alineacion (Caso de Uso RF-07)
-- Se ejecuta mediante CALL desde la API REST cuando el administrador publica oficialmente
-- una alineación que se encontraba en estado 'Pendiente'.
-- Cambia el estado a 'Confirmada' bloqueando la fila previamente, lo cual dispara en cadena
-- los triggers RN-10 (verifica 11 titulares), RN-09 (crea notificaciones) y RN-12 (registra historial).
create or replace procedure pr_confirmar_alineacion(p_id_alineacion int)
language plpgsql as $$
declare
  v_estado varchar(20);
  v_seleccion varchar(80);
  v_avisos int;
begin
  -- Bloque 1: Bloquear la alineación objetivo (FOR UPDATE) y comprobar que exista y no esté ya confirmada.
  select a.estado, s.nombre into v_estado, v_seleccion
   from alineacion a join seleccion s on s.id_seleccion = a.id_seleccion
  where a.id_alineacion = p_id_alineacion
   for update of a;
  if not found then
    raise exception 'La alineación % no existe', p_id_alineacion;
  end if;
  if v_estado = 'Confirmada' then
    raise exception 'La alineación % de % ya está confirmada', p_id_alineacion, v_seleccion;
  end if;

  -- Bloque 2: Actualizar estado y estampa de publicación (dispara triggers BEFORE y AFTER).
  update alineacion
   set estado = 'Confirmada', fecha_publicacion = now()
  where id_alineacion = p_id_alineacion;

  -- Bloque 3: Consultar notificaciones generadas por el trigger AFTER para informar en bitácora.
  select count(*) into v_avisos from notificacion where id_alineacion = p_id_alineacion;
  raise notice 'Alineación % de % confirmada; % usuarios serán notificados',
    p_id_alineacion, v_seleccion, v_avisos;
end; $$;


-- FUNCIÓN: fn_reporte_formaciones (Caso de Uso Analítico - RF-12)
-- Se ejecuta mediante SELECT desde el endpoint analítico de la API REST recibiendo el año del mundial.
-- Agrupa todas las alineaciones confirmadas del torneo indicado y calcula cuántas veces se empleó
-- cada formación táctica junto con su porcentaje de participación sobre el total usando función ventana.
create or replace function fn_reporte_formaciones(p_anio int, p_limite int default 3)
returns table (formacion varchar, veces bigint, porcentaje numeric)
language plpgsql as $$
declare
  v_id_torneo int;
begin
  -- Bloque 1: Validar que exista el torneo solicitado y que el límite de filas sea positivo.
  select id_torneo into v_id_torneo from torneo where anio = p_anio;
  if not found then
    raise exception 'No hay un torneo registrado para el año %', p_anio;
  end if;
  if p_limite is null or p_limite < 1 then
    raise exception 'El límite del reporte debe ser un entero positivo y se recibió %', p_limite;
  end if;

  -- Bloque 2: Retornar el ranking táctico ordenado por frecuencia descendente.
  return query
  select a.formacion_tactica,
     count(*),
     round(100.0 * count(*) / sum(count(*)) over (), 2)
   from alineacion a
   join partido p on p.id_partido = a.id_partido
  where p.id_torneo = v_id_torneo
   and a.estado = 'Confirmada'
  group by a.formacion_tactica
  order by count(*) desc, a.formacion_tactica
  limit p_limite;
end; $$;
