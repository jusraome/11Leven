const db = require('../config/db');

// Helper: convierte un arreglo de objetos { id_jugador, dorsal, rol, posicion_cancha, minuto_cambio }
// en arreglos de dorsales de la selección titular y suplente para CALL pr_guardar_alineacion,
// detectando también jugadores de otra selección o minutos de cambio adicionales.
async function resolveLineupPlayers(client, idSeleccion, body) {
  if (Array.isArray(body.titulares)) {
    return {
      titularesDorsales: body.titulares.map(Number),
      suplentesDorsales: Array.isArray(body.suplentes) ? body.suplentes.map(Number) : [],
      foreignPlayers: [],
      extraAttributes: []
    };
  }

  const jugadores = Array.isArray(body.jugadores) ? body.jugadores : [];
  if (!jugadores.length) {
    return { titularesDorsales: [], suplentesDorsales: [], foreignPlayers: [], extraAttributes: [] };
  }

  for (const item of jugadores) {
    if (!['Titular', 'Suplente'].includes(item.rol)) {
      throw Object.assign(new Error('El rol de cada jugador debe ser Titular o Suplente.'), { status: 400 });
    }
  }

  const ids = jugadores.map((j) => Number(j.id_jugador)).filter((n) => Number.isInteger(n) && n > 0);
  const { rows: dbPlayers } = ids.length
    ? await client.query('SELECT id_jugador, dorsal, id_seleccion, posicion FROM jugador WHERE id_jugador = ANY($1::int[])', [ids])
    : { rows: [] };

  const byId = new Map(dbPlayers.map((p) => [p.id_jugador, p]));
  const titularesDorsales = [];
  const suplentesDorsales = [];
  const foreignPlayers = [];
  const extraAttributes = [];

  for (const item of jugadores) {
    const idJugador = Number(item.id_jugador);
    const found = byId.get(idJugador);

    if (!found) {
      // Si se envió id_jugador inexistente, se delega a alineacion_jugador para que actúe la FK (409)
      foreignPlayers.push(item);
      continue;
    }

    if (Number(found.id_seleccion) !== Number(idSeleccion)) {
      // Jugador de otra selección: se insertará en alineacion_jugador para disparar el trigger BEFORE RN-08
      foreignPlayers.push(item);
      continue;
    }

    if (item.rol === 'Titular') titularesDorsales.push(found.dorsal);
    else suplentesDorsales.push(found.dorsal);

    if (
      (item.minuto_cambio !== undefined && item.minuto_cambio !== null && item.minuto_cambio !== '') ||
      (item.posicion_cancha && item.posicion_cancha !== found.posicion)
    ) {
      extraAttributes.push({
        id_jugador: idJugador,
        posicion_cancha: item.posicion_cancha || null,
        minuto_cambio: item.minuto_cambio === '' || item.minuto_cambio === undefined ? null : Number(item.minuto_cambio)
      });
    }
  }

  return { titularesDorsales, suplentesDorsales, foreignPlayers, extraAttributes };
}

// GET /api/alineaciones -> Usa la VISTA vista_resumen_alineaciones (Requerimiento R6)
exports.list = async (req, res, next) => {
  try {
    const params = [];
    const conditions = [];

    if (req.query.id_partido) {
      params.push(req.query.id_partido);
      conditions.push(`id_partido = $${params.length}`);
    }
    if (req.query.id_torneo) {
      params.push(req.query.id_torneo);
      conditions.push(`id_torneo = $${params.length}`);
    }
    if (req.query.anio) {
      params.push(req.query.anio);
      conditions.push(`anio_torneo = $${params.length}`);
    }
    if (req.query.estado) {
      params.push(req.query.estado);
      conditions.push(`estado = $${params.length}`);
    }

    const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await db.query(
      `SELECT * FROM vista_resumen_alineaciones${where}
       ORDER BY fecha ASC, hora ASC, id_alineacion ASC`,
      params
    );
    res.json(rows);
  } catch (error) { next(error); }
};

// GET /api/alineaciones/vista-detalle -> Usa la VISTA vista_detalle_plantilla_partido (Requerimiento R6)
exports.listDetailedView = async (req, res, next) => {
  try {
    const params = [];
    const conditions = [];

    if (req.query.id_partido) {
      params.push(req.query.id_partido);
      conditions.push(`id_partido = $${params.length}`);
    }
    if (req.query.anio) {
      params.push(req.query.anio);
      conditions.push(`anio_torneo = $${params.length}`);
    }

    const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await db.query(
      `SELECT * FROM vista_detalle_plantilla_partido${where}
       ORDER BY fecha_partido ASC, id_alineacion ASC, rol ASC, dorsal ASC`,
      params
    );
    res.json(rows);
  } catch (error) { next(error); }
};

// GET /api/alineaciones/:id -> Consulta vista_resumen_alineaciones + jugadores convocados
exports.get = async (req, res, next) => {
  try {
    const { rows } = await db.query(
      'SELECT * FROM vista_resumen_alineaciones WHERE id_alineacion = $1',
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Alineación no encontrada.' });

    const { rows: jugadores } = await db.query(
      `SELECT aj.*, j.nombre, j.dorsal, j.posicion
       FROM alineacion_jugador aj
       JOIN jugador j ON j.id_jugador = aj.id_jugador
       WHERE aj.id_alineacion = $1
       ORDER BY aj.rol ASC, j.dorsal ASC`,
      [req.params.id]
    );
    res.json({ ...rows[0], jugadores });
  } catch (error) { next(error); }
};

// POST /api/alineaciones -> Caso de Uso Principal Transaccional (R8 + R3 + R4)
// Ejecuta CALL pr_guardar_alineacion dentro de una transacción explícita todo-o-nada.
exports.create = async (req, res, next) => {
  const { id_partido, id_seleccion, formacion_tactica } = req.body;
  if (!id_partido || !id_seleccion || !formacion_tactica) {
    return res.status(400).json({ error: 'Faltan campos obligatorios: id_partido, id_seleccion, formacion_tactica.' });
  }

  const estado = req.body.estado || 'Pendiente';
  const fuente = req.body.fuente || 'Panel de administración';
  const tipo = req.body.tipo || 'Titular';

  const client = await db.connect();
  try {
    await client.query('BEGIN');

    // Verificar si ya existe la combinación (id_partido, id_seleccion) para reportar 409 en creación duplicada (RN-05)
    const { rows: dup } = await client.query(
      'SELECT id_alineacion FROM alineacion WHERE id_partido = $1 AND id_seleccion = $2',
      [id_partido, id_seleccion]
    );
    if (dup.length) {
      throw Object.assign(
        new Error('Ya existe una alineación registrada para esta selección en el partido indicado (RN-05).'),
        { status: 409 }
      );
    }

    const { titularesDorsales, suplentesDorsales, foreignPlayers, extraAttributes } =
      await resolveLineupPlayers(client, id_seleccion, req.body);

    // Si se intentó incluir un jugador de otra selección o inexistente, primero creamos la cabecera
    // y tratamos de insertar el jugador para que el trigger BEFORE trg_aj_validar_seleccion (RN-08)
    // o la llave foránea rechace la operación y provoque ROLLBACK total.
    if (foreignPlayers.length) {
      const { rows: created } = await client.query(
        `INSERT INTO alineacion (id_partido, id_seleccion, formacion_tactica, tipo, fuente, estado)
         VALUES ($1, $2, $3, $4, $5, 'Pendiente')
         RETURNING id_alineacion`,
        [id_partido, id_seleccion, formacion_tactica, tipo, fuente]
      );
      const bad = foreignPlayers[0];
      await client.query(
        `INSERT INTO alineacion_jugador (id_alineacion, id_jugador, rol, posicion_cancha, minuto_cambio)
         VALUES ($1, $2, $3, $4, $5)`,
        [created[0].id_alineacion, bad.id_jugador, bad.rol, bad.posicion_cancha || null, bad.minuto_cambio || null]
      );
    }

    // Llamada al procedimiento almacenado principal (bloquea partido FOR UPDATE, inserta alineacion
    // y alineacion_jugador, valida distribución táctica y dispara triggers RN-08, RN-09, RN-10, RN-11, RN-12)
    await client.query(
      'CALL pr_guardar_alineacion($1::int, $2::int, $3::varchar, $4::int[], $5::int[], $6::varchar, $7::varchar, $8::varchar)',
      [id_partido, id_seleccion, formacion_tactica, titularesDorsales, suplentesDorsales, estado, fuente, tipo]
    );

    const { rows: saved } = await client.query(
      'SELECT id_alineacion FROM alineacion WHERE id_partido = $1 AND id_seleccion = $2',
      [id_partido, id_seleccion]
    );
    const idAlineacion = saved[0].id_alineacion;

    // Aplicar atributos adicionales (ej. minuto_cambio), validados por las restricciones CHECK (RN-06)
    for (const attr of extraAttributes) {
      await client.query(
        `UPDATE alineacion_jugador
         SET minuto_cambio = $1, posicion_cancha = COALESCE($2, posicion_cancha)
         WHERE id_alineacion = $3 AND id_jugador = $4`,
        [attr.minuto_cambio, attr.posicion_cancha, idAlineacion, attr.id_jugador]
      );
    }

    await client.query('COMMIT');

    const { rows: summary } = await db.query(
      'SELECT * FROM vista_resumen_alineaciones WHERE id_alineacion = $1',
      [idAlineacion]
    );
    res.status(201).json(summary[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    next(error);
  } finally {
    client.release();
  }
};

// PUT /api/alineaciones/:id -> Actualización atómica mediante CALL pr_guardar_alineacion (R8 + R3 + R4)
exports.update = async (req, res, next) => {
  const { id_partido, id_seleccion, formacion_tactica } = req.body;
  if (!id_partido || !id_seleccion || !formacion_tactica) {
    return res.status(400).json({ error: 'Faltan campos obligatorios: id_partido, id_seleccion, formacion_tactica.' });
  }

  const estado = req.body.estado || 'Pendiente';
  const fuente = req.body.fuente || 'Panel de administración';
  const tipo = req.body.tipo || 'Titular';

  const client = await db.connect();
  try {
    await client.query('BEGIN');

    const { rows: current } = await client.query(
      'SELECT * FROM alineacion WHERE id_alineacion = $1 FOR UPDATE',
      [req.params.id]
    );
    if (!current.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Alineación no encontrada.' });
    }

    if (
      Number(current[0].id_partido) !== Number(id_partido) ||
      Number(current[0].id_seleccion) !== Number(id_seleccion)
    ) {
      await client.query(
        'UPDATE alineacion SET id_partido = $1, id_seleccion = $2 WHERE id_alineacion = $3',
        [id_partido, id_seleccion, req.params.id]
      );
    }

    const { titularesDorsales, suplentesDorsales, foreignPlayers, extraAttributes } =
      await resolveLineupPlayers(client, id_seleccion, req.body);

    if (foreignPlayers.length) {
      const bad = foreignPlayers[0];
      await client.query(
        `INSERT INTO alineacion_jugador (id_alineacion, id_jugador, rol, posicion_cancha, minuto_cambio)
         VALUES ($1, $2, $3, $4, $5)`,
        [req.params.id, bad.id_jugador, bad.rol, bad.posicion_cancha || null, bad.minuto_cambio || null]
      );
    }

    await client.query(
      'CALL pr_guardar_alineacion($1::int, $2::int, $3::varchar, $4::int[], $5::int[], $6::varchar, $7::varchar, $8::varchar)',
      [id_partido, id_seleccion, formacion_tactica, titularesDorsales, suplentesDorsales, estado, fuente, tipo]
    );

    for (const attr of extraAttributes) {
      await client.query(
        `UPDATE alineacion_jugador
         SET minuto_cambio = $1, posicion_cancha = COALESCE($2, posicion_cancha)
         WHERE id_alineacion = $3 AND id_jugador = $4`,
        [attr.minuto_cambio, attr.posicion_cancha, req.params.id, attr.id_jugador]
      );
    }

    await client.query('COMMIT');

    const { rows: summary } = await db.query(
      'SELECT * FROM vista_resumen_alineaciones WHERE id_alineacion = $1',
      [req.params.id]
    );
    res.json(summary[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    next(error);
  } finally {
    client.release();
  }
};

// POST /api/alineaciones/:id/confirmar -> Ejecuta CALL pr_confirmar_alineacion (R3 + R4)
// Dispara trg_alineacion_once_titulares (BEFORE), trg_alineacion_notificar (AFTER) y trg_alineacion_historial (AFTER)
exports.confirm = async (req, res, next) => {
  try {
    await db.query('CALL pr_confirmar_alineacion($1::int)', [req.params.id]);
    const { rows } = await db.query(
      'SELECT * FROM vista_resumen_alineaciones WHERE id_alineacion = $1',
      [req.params.id]
    );
    const { rows: notif } = await db.query(
      'SELECT COUNT(*) AS total FROM notificacion WHERE id_alineacion = $1',
      [req.params.id]
    );
    res.json({
      mensaje: 'Alineación confirmada oficialmente.',
      notificaciones_generadas: notif[0].total,
      alineacion: rows[0]
    });
  } catch (error) { next(error); }
};

// POST /api/alineaciones/:id/jugadores -> Inserta un convocado individual (permite probar trigger BEFORE RN-08)
exports.addPlayer = async (req, res, next) => {
  try {
    const { id_jugador, rol, posicion_cancha, minuto_cambio } = req.body;
    if (!id_jugador || !rol) {
      return res.status(400).json({ error: 'Se requiere id_jugador y rol.' });
    }
    const { rows: exists } = await db.query('SELECT 1 FROM alineacion WHERE id_alineacion = $1', [req.params.id]);
    if (!exists.length) return res.status(404).json({ error: 'Alineación no encontrada.' });

    const { rows } = await db.query(
      `INSERT INTO alineacion_jugador (id_alineacion, id_jugador, rol, posicion_cancha, minuto_cambio)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [req.params.id, id_jugador, rol, posicion_cancha || null, minuto_cambio || null]
    );
    res.status(201).json(rows[0]);
  } catch (error) { next(error); }
};

// DELETE /api/alineaciones/:id/jugadores/:idJugador -> Retira un convocado de una alineación
exports.removePlayer = async (req, res, next) => {
  try {
    const { rowCount } = await db.query(
      'DELETE FROM alineacion_jugador WHERE id_alineacion = $1 AND id_jugador = $2',
      [req.params.id, req.params.idJugador]
    );
    if (!rowCount) return res.status(404).json({ error: 'Jugador no encontrado en esta alineación.' });
    res.status(204).end();
  } catch (error) { next(error); }
};

// DELETE /api/alineaciones/:id -> Elimina alineación (ON DELETE CASCADE limpia alineacion_jugador, notificacion e historial)
exports.remove = async (req, res, next) => {
  try {
    const { rowCount } = await db.query('DELETE FROM alineacion WHERE id_alineacion = $1', [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: 'Alineación no encontrada.' });
    res.status(204).end();
  } catch (error) { next(error); }
};
