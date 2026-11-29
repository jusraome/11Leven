const fs = require('fs');
const path = require('path');
const db = require('../config/db');

async function resolveTorneoId(query) {
  if (query.id_torneo) return Number(query.id_torneo);
  if (query.anio) {
    const { rows } = await db.query('SELECT id_torneo FROM torneo WHERE anio = $1', [query.anio]);
    return rows.length ? rows[0].id_torneo : null;
  }
  return null;
}

// GET /api/estadisticas/jugadores?id_torneo=6 (o ?anio=2026)
// Ranking de jugadores por goles, asistencias o regates desde PostgreSQL
exports.getJugadoresStats = async (req, res, next) => {
  try {
    const idTorneo = await resolveTorneoId(req.query);
    if (!idTorneo) {
      return res.status(400).json({ error: 'Se requiere id_torneo o anio de un mundial existente.' });
    }

    let sortBy = req.query.sortBy || 'goles';
    if (!['goles', 'asistencias', 'regates'].includes(sortBy)) {
      sortBy = 'goles';
    }

    const query = `
      SELECT
        j.id_jugador,
        j.nombre,
        s.nombre AS seleccion,
        s.bandera,
        SUM(aj.goles)::int AS goles,
        SUM(aj.asistencias)::int AS asistencias,
        SUM(aj.regates)::int AS regates,
        COUNT(aj.id_alineacion)::int AS partidos_jugados
      FROM jugador j
      JOIN seleccion s ON j.id_seleccion = s.id_seleccion
      JOIN alineacion_jugador aj ON aj.id_jugador = j.id_jugador
      WHERE s.id_torneo = $1
      GROUP BY j.id_jugador, j.nombre, s.nombre, s.bandera
      HAVING SUM(aj.${sortBy}) > 0
      ORDER BY SUM(aj.${sortBy}) DESC, j.nombre ASC
      LIMIT 15
    `;

    const { rows } = await db.query(query, [idTorneo]);
    res.json(rows);
  } catch (error) { next(error); }
};

// GET /api/estadisticas/equipos?id_torneo=6 (o ?anio=2026) -> Requerimiento R5 (Subconsulta)
exports.getEquiposStats = async (req, res, next) => {
  try {
    const idTorneo = await resolveTorneoId(req.query);
    if (!idTorneo) {
      return res.status(400).json({ error: 'Se requiere id_torneo o anio de un mundial existente.' });
    }

    // SUBCONSULTA: calculo_victorias_por_seleccion (Requerimientos R5 y 3.3)
    // Se ejecuta al consultar GET /api/estadisticas/equipos para un torneo específico.
    // Propósito: Como la tabla partido no tiene columnas redundantes de local/visitante,
    // la consulta externa agrupa las alineaciones por selección calculando partidos y promedio
    // de gol, mientras que la subconsulta correlacionada en el SELECT busca los goles anotados
    // por la otra selección participante en ese mismo partido (a2.id_partido = a.id_partido
    // y a2.id_alineacion <> a.id_alineacion) para determinar si obtuvo la victoria.
    const query = `
      -- Bloque principal: agrupa desempeño ofensivo por selección en el torneo consultado
      SELECT
        s.id_seleccion,
        s.nombre,
        s.bandera,
        f.sigla AS federacion,
        COUNT(a.id_alineacion)::int AS partidos_jugados,
        SUM(a.goles)::int AS total_goles,
        ROUND(1.0 * SUM(a.goles) / COUNT(a.id_alineacion), 2) AS promedio_gol,
        -- Subconsulta correlacionada: compara los goles propios frente al rival del mismo partido
        SUM(
          CASE
            WHEN a.goles > COALESCE((
              SELECT a2.goles
              FROM alineacion a2
              WHERE a2.id_partido = a.id_partido
                AND a2.id_alineacion <> a.id_alineacion
              LIMIT 1
            ), 0) THEN 1
            ELSE 0
          END
        )::int AS victorias
      FROM seleccion s
      JOIN federacion f ON f.id_federacion = s.id_federacion
      JOIN alineacion a ON a.id_seleccion = s.id_seleccion
      WHERE s.id_torneo = $1
      GROUP BY s.id_seleccion, s.nombre, s.bandera, f.sigla
      ORDER BY promedio_gol DESC, victorias DESC, s.nombre ASC
    `;

    const { rows } = await db.query(query, [idTorneo]);
    const equiposStats = rows.map((r) => ({
      ...r,
      win_rate: r.partidos_jugados > 0 ? Number(((r.victorias / r.partidos_jugados) * 100).toFixed(1)) : 0
    }));

    res.json(equiposStats);
  } catch (error) { next(error); }
};

// GET /api/estadisticas/formaciones?anio=2026&limite=5 -> Invoca función almacenada fn_reporte_formaciones (R3 / RF-12)
exports.getFormacionesStats = async (req, res, next) => {
  try {
    const anio = Number(req.query.anio || 2026);
    const limite = req.query.limite !== undefined ? Number(req.query.limite) : 5;
    const { rows } = await db.query('SELECT * FROM fn_reporte_formaciones($1::int, $2::int)', [anio, limite]);
    res.json(rows);
  } catch (error) { next(error); }
};

// GET /api/estadisticas/oficiales?anio=2026
exports.getOfficialStats = async (req, res, next) => {
  try {
    const { anio } = req.query;
    if (!anio) {
      return res.status(400).json({ error: 'Se requiere el año (anio) del torneo.' });
    }

    const officialStatsPath = path.join(__dirname, '..', 'data', 'officialStats.json');
    if (fs.existsSync(officialStatsPath)) {
      const data = JSON.parse(fs.readFileSync(officialStatsPath, 'utf8'));
      const stats = data.find((d) => d.edicion === Number(anio));
      if (stats) return res.json(stats);
    }
    res.status(404).json({ error: 'Estadísticas oficiales no encontradas para este torneo.' });
  } catch (error) { next(error); }
};
