const db = require('../config/db');

const definitions = {
  federaciones: {
    table: 'federacion',
    id: 'id_federacion',
    fields: ['sigla', 'nombre_completo', 'region', 'cupos_mundial'],
    required: ['sigla', 'nombre_completo', 'region', 'cupos_mundial']
  },
  estadios: {
    table: 'estadio',
    id: 'id_estadio',
    fields: ['nombre', 'ciudad', 'pais', 'capacidad'],
    required: ['nombre', 'ciudad', 'pais', 'capacidad']
  },
  selecciones: {
    table: 'seleccion',
    id: 'id_seleccion',
    fields: ['id_torneo', 'id_federacion', 'nombre', 'bandera', 'grupo_fifa'],
    required: ['id_torneo', 'id_federacion', 'nombre', 'grupo_fifa']
  },
  directores_tecnicos: {
    table: 'director_tecnico',
    id: 'id_dt',
    fields: ['nombre', 'nacionalidad', 'formacion_preferida', 'id_seleccion'],
    required: ['nombre', 'nacionalidad', 'formacion_preferida', 'id_seleccion']
  },
  jugadores: {
    table: 'jugador',
    id: 'id_jugador',
    fields: ['nombre', 'dorsal', 'posicion', 'id_seleccion'],
    required: ['nombre', 'dorsal', 'posicion', 'id_seleccion']
  },
  partidos: {
    table: 'partido',
    id: 'id_partido',
    fields: ['id_torneo', 'id_estadio', 'fecha', 'hora', 'estadio', 'fase_torneo', 'estado_partido'],
    required: ['id_torneo', 'id_estadio', 'fecha', 'hora', 'estadio', 'fase_torneo']
  },
  usuarios: {
    table: 'usuario',
    id: 'id_usuario',
    fields: ['nombre', 'correo', 'idioma', 'notificaciones'],
    required: ['nombre', 'correo']
  }
};

function normalizeValue(field, val) {
  if (field === 'notificaciones') {
    if (val === undefined || val === '') return true;
    return val === true || val === 'true' || val === 1 || val === '1';
  }
  if (field === 'idioma' && (val === undefined || val === '')) return 'Español';
  if (field === 'estado_partido' && (val === undefined || val === '')) return 'Programado';
  return val === undefined || val === '' ? null : val;
}

function valuesFor(body, fields) {
  return fields.map((field) => normalizeValue(field, body[field]));
}

function missingFields(body, required) {
  return required.filter((field) => body[field] === undefined || body[field] === '');
}

async function enrichPartidoBody(body) {
  const copy = { ...body };
  if (copy.id_estadio && !copy.estadio) {
    const { rows } = await db.query('SELECT nombre FROM estadio WHERE id_estadio = $1', [copy.id_estadio]);
    if (rows.length) copy.estadio = rows[0].nombre;
    else copy.estadio = 'Estadio por verificar';
  } else if (copy.estadio && !copy.id_estadio) {
    const { rows } = await db.query('SELECT id_estadio FROM estadio WHERE LOWER(nombre) = LOWER($1)', [copy.estadio]);
    if (rows.length) copy.id_estadio = rows[0].id_estadio;
  }
  return copy;
}

function controller(resource) {
  const { table, id, fields, required } = definitions[resource];
  return {
    async list(req, res, next) {
      try {
        const conditions = [];
        const params = [];

        if (resource === 'partidos') {
          if (req.query.id_torneo) {
            params.push(req.query.id_torneo);
            conditions.push(`p.id_torneo = $${params.length}`);
          }
          if (req.query.anio) {
            params.push(req.query.anio);
            conditions.push(`t.anio = $${params.length}`);
          }
          if (req.query.estado) {
            params.push(req.query.estado);
            conditions.push(`p.estado_partido = $${params.length}`);
          }
          if (req.query.fase) {
            params.push(`%${req.query.fase}%`);
            conditions.push(`p.fase_torneo ILIKE $${params.length}`);
          }
          if (req.query.estadio) {
            params.push(`%${req.query.estadio}%`);
            conditions.push(`p.estadio ILIKE $${params.length}`);
          }
          if (req.query.q && req.query.q.trim()) {
            params.push(`%${req.query.q.trim()}%`);
            const pIdx = `$${params.length}`;
            conditions.push(`(
              p.estadio ILIKE ${pIdx}
              OR e.ciudad ILIKE ${pIdx}
              OR e.pais ILIKE ${pIdx}
              OR p.fase_torneo ILIKE ${pIdx}
              OR p.estado_partido ILIKE ${pIdx}
              OR EXISTS (
                SELECT 1 FROM alineacion a
                JOIN seleccion s ON s.id_seleccion = a.id_seleccion
                WHERE a.id_partido = p.id_partido AND s.nombre ILIKE ${pIdx}
              )
            )`);
          }
          const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
          const { rows } = await db.query(
            `SELECT p.*, t.anio AS anio_torneo, t.nombre AS nombre_torneo,
                    e.ciudad AS ciudad_estadio, e.pais AS pais_estadio, e.capacidad AS capacidad_estadio
             FROM partido p
             JOIN torneo t ON t.id_torneo = p.id_torneo
             JOIN estadio e ON e.id_estadio = p.id_estadio${where}
             ORDER BY p.fecha ASC, p.hora ASC, p.id_partido ASC`,
            params
          );
          return res.json(rows);
        }

        if (resource === 'estadios') {
          const byTournament = Boolean(req.query.anio || req.query.id_torneo);
          if (req.query.id_torneo) {
            params.push(req.query.id_torneo);
            conditions.push(`p.id_torneo = $${params.length}`);
          }
          if (req.query.anio) {
            params.push(req.query.anio);
            conditions.push(`t.anio = $${params.length}`);
          }
          if (req.query.q && req.query.q.trim()) {
            params.push(`%${req.query.q.trim()}%`);
            const pIdx = `$${params.length}`;
            conditions.push(`(e.nombre ILIKE ${pIdx} OR e.ciudad ILIKE ${pIdx} OR e.pais ILIKE ${pIdx})`);
          }
          const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
          if (byTournament) {
            const { rows } = await db.query(
              `SELECT e.*,
                      COUNT(DISTINCT p.id_partido)::int AS total_partidos,
                      MIN(p.fecha) AS primer_partido,
                      MAX(p.fecha) AS ultimo_partido
               FROM estadio e
               JOIN partido p ON p.id_estadio = e.id_estadio
               JOIN torneo t ON t.id_torneo = p.id_torneo${where}
               GROUP BY e.id_estadio
               ORDER BY total_partidos DESC, e.capacidad DESC, e.nombre ASC`,
              params
            );
            return res.json(rows);
          }
          const { rows } = await db.query(
            `SELECT e.* FROM estadio e${where} ORDER BY e.id_estadio DESC`,
            params
          );
          return res.json(rows);
        }

        if (resource === 'selecciones') {
          if (req.query.id_torneo) {
            params.push(req.query.id_torneo);
            conditions.push(`s.id_torneo = $${params.length}`);
          }
          if (req.query.anio) {
            params.push(req.query.anio);
            conditions.push(`t.anio = $${params.length}`);
          }
          if (req.query.q && req.query.q.trim()) {
            params.push(`%${req.query.q.trim()}%`);
            const pIdx = `$${params.length}`;
            conditions.push(`(
              s.nombre ILIKE ${pIdx}
              OR s.grupo_fifa ILIKE ${pIdx}
              OR f.sigla ILIKE ${pIdx}
              OR f.nombre_completo ILIKE ${pIdx}
              OR COALESCE(dt.nombre, '') ILIKE ${pIdx}
            )`);
          }
          const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
          const { rows } = await db.query(
            `SELECT s.*, t.anio AS anio_torneo, t.nombre AS nombre_torneo,
                    f.sigla AS federacion_sigla, f.nombre_completo AS federacion_nombre,
                    dt.nombre AS director_tecnico, dt.nacionalidad AS dt_nacionalidad,
                    dt.formacion_preferida,
                    (SELECT COUNT(*)::int FROM jugador j WHERE j.id_seleccion = s.id_seleccion) AS total_jugadores,
                    (SELECT COUNT(*)::int FROM alineacion a WHERE a.id_seleccion = s.id_seleccion) AS total_partidos,
                    (SELECT COALESCE(SUM(a.goles), 0)::int FROM alineacion a WHERE a.id_seleccion = s.id_seleccion) AS goles_favor
             FROM seleccion s
             JOIN torneo t ON t.id_torneo = s.id_torneo
             JOIN federacion f ON f.id_federacion = s.id_federacion
             LEFT JOIN director_tecnico dt ON dt.id_seleccion = s.id_seleccion${where}
             ORDER BY s.grupo_fifa ASC, s.nombre ASC`,
            params
          );
          return res.json(rows);
        }

        if (resource === 'directores_tecnicos') {
          if (req.query.id_seleccion) {
            params.push(req.query.id_seleccion);
            conditions.push(`dt.id_seleccion = $${params.length}`);
          }
          if (req.query.id_torneo) {
            params.push(req.query.id_torneo);
            conditions.push(`s.id_torneo = $${params.length}`);
          }
          if (req.query.anio) {
            params.push(req.query.anio);
            conditions.push(`t.anio = $${params.length}`);
          }
          const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
          const { rows } = await db.query(
            `SELECT dt.*, s.nombre AS seleccion_nombre, t.anio AS anio_torneo
             FROM director_tecnico dt
             JOIN seleccion s ON s.id_seleccion = dt.id_seleccion
             JOIN torneo t ON t.id_torneo = s.id_torneo${where}
             ORDER BY t.anio DESC, s.nombre ASC`,
            params
          );
          return res.json(rows);
        }

        if (resource === 'jugadores') {
          if (req.query.id_seleccion) {
            params.push(req.query.id_seleccion);
            conditions.push(`j.id_seleccion = $${params.length}`);
          }
          if (req.query.id_torneo) {
            params.push(req.query.id_torneo);
            conditions.push(`s.id_torneo = $${params.length}`);
          }
          if (req.query.anio) {
            params.push(req.query.anio);
            conditions.push(`t.anio = $${params.length}`);
          }
          if (req.query.posicion) {
            params.push(req.query.posicion);
            conditions.push(`j.posicion = $${params.length}`);
          }
          if (req.query.dorsal_max) {
            params.push(req.query.dorsal_max);
            conditions.push(`j.dorsal <= $${params.length}`);
          }
          if (req.query.nombre) {
            params.push(`%${req.query.nombre}%`);
            conditions.push(`j.nombre ILIKE $${params.length}`);
          }
          if (req.query.q && req.query.q.trim()) {
            params.push(`%${req.query.q.trim()}%`);
            const pIdx = `$${params.length}`;
            conditions.push(`(
              j.nombre ILIKE ${pIdx}
              OR j.posicion ILIKE ${pIdx}
              OR s.nombre ILIKE ${pIdx}
              OR CAST(j.dorsal AS TEXT) ILIKE ${pIdx}
              OR f.sigla ILIKE ${pIdx}
            )`);
          }
          const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
          const orderBy = req.query.q && req.query.q.trim()
            ? 'goles_torneo DESC, asistencias_torneo DESC, s.nombre ASC, j.dorsal ASC'
            : 's.nombre ASC, j.dorsal ASC';
          const { rows } = await db.query(
            `SELECT j.*, s.nombre AS seleccion_nombre, s.bandera AS seleccion_bandera,
                    s.grupo_fifa, f.sigla AS federacion_sigla, t.anio AS anio_torneo,
                    COUNT(DISTINCT aj.id_alineacion)::int AS partidos_convocado,
                    COALESCE(SUM(aj.goles), 0)::int AS goles_torneo,
                    COALESCE(SUM(aj.asistencias), 0)::int AS asistencias_torneo,
                    COALESCE(SUM(aj.regates), 0)::int AS regates_torneo
             FROM jugador j
             JOIN seleccion s ON s.id_seleccion = j.id_seleccion
             JOIN federacion f ON f.id_federacion = s.id_federacion
             JOIN torneo t ON t.id_torneo = s.id_torneo
             LEFT JOIN alineacion_jugador aj ON aj.id_jugador = j.id_jugador${where}
             GROUP BY j.id_jugador, s.id_seleccion, f.id_federacion, t.id_torneo
             ORDER BY ${orderBy}`,
            params
          );
          return res.json(rows);
        }

        const { rows } = await db.query(`SELECT * FROM ${table} ORDER BY ${id} DESC`);
        res.json(rows);
      } catch (error) { next(error); }
    },

    async get(req, res, next) {
      try {
        if (resource === 'partidos') {
          const { rows } = await db.query(
            `SELECT p.*, t.anio AS anio_torneo, t.nombre AS nombre_torneo,
                    e.ciudad AS ciudad_estadio, e.pais AS pais_estadio, e.capacidad AS capacidad_estadio
             FROM partido p
             JOIN torneo t ON t.id_torneo = p.id_torneo
             JOIN estadio e ON e.id_estadio = p.id_estadio
             WHERE p.id_partido = $1`,
            [req.params.id]
          );
          if (!rows.length) return res.status(404).json({ error: 'Registro no encontrado.' });
          return res.json(rows[0]);
        }

        const { rows } = await db.query(`SELECT * FROM ${table} WHERE ${id} = $1`, [req.params.id]);
        if (!rows.length) return res.status(404).json({ error: 'Registro no encontrado.' });
        res.json(rows[0]);
      } catch (error) { next(error); }
    },

    async create(req, res, next) {
      try {
        const payload = resource === 'partidos' ? await enrichPartidoBody(req.body) : req.body;
        const missing = missingFields(payload, required);
        if (missing.length) return res.status(400).json({ error: `Faltan campos obligatorios: ${missing.join(', ')}` });

        const placeholders = fields.map((_, index) => `$${index + 1}`).join(', ');
        const { rows } = await db.query(
          `INSERT INTO ${table} (${fields.join(', ')}) VALUES (${placeholders}) RETURNING *`,
          valuesFor(payload, fields)
        );
        res.status(201).json(rows[0]);
      } catch (error) { next(error); }
    },

    async update(req, res, next) {
      try {
        const payload = resource === 'partidos' ? await enrichPartidoBody(req.body) : req.body;
        const missing = missingFields(payload, required);
        if (missing.length) return res.status(400).json({ error: `Faltan campos obligatorios: ${missing.join(', ')}` });

        const set = fields.map((field, index) => `${field} = $${index + 1}`).join(', ');
        const values = [...valuesFor(payload, fields), req.params.id];
        const { rows } = await db.query(
          `UPDATE ${table} SET ${set} WHERE ${id} = $${fields.length + 1} RETURNING *`,
          values
        );
        if (!rows.length) return res.status(404).json({ error: 'Registro no encontrado.' });
        res.json(rows[0]);
      } catch (error) { next(error); }
    },

    async remove(req, res, next) {
      try {
        const { rowCount } = await db.query(`DELETE FROM ${table} WHERE ${id} = $1`, [req.params.id]);
        if (!rowCount) return res.status(404).json({ error: 'Registro no encontrado.' });
        res.status(204).end();
      } catch (error) { next(error); }
    }
  };
}

module.exports = controller;
