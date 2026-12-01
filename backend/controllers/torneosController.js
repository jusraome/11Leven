const db = require('../config/db');

const fields = ['anio', 'nombre', 'pais_sede', 'logo_url', 'campeon', 'subcampeon', 'cantidad_equipos', 'cantidad_partidos', 'descripcion'];

function valuesFor(body) {
  return fields.map((f) => (body[f] === undefined || body[f] === '' ? null : body[f]));
}

exports.list = async (_req, res, next) => {
  try {
    const { rows } = await db.query('SELECT * FROM torneo ORDER BY anio ASC');
    res.json(rows);
  } catch (error) { next(error); }
};

exports.get = async (req, res, next) => {
  try {
    const param = Number(req.params.id);
    if (!Number.isInteger(param)) return res.status(400).json({ error: 'Identificador de torneo inválido.' });
    const { rows } = await db.query('SELECT * FROM torneo WHERE id_torneo = $1 OR anio::int = $1', [param]);
    if (!rows.length) return res.status(404).json({ error: 'Mundial no encontrado.' });
    res.json(rows[0]);
  } catch (error) { next(error); }
};

exports.create = async (req, res, next) => {
  try {
    if (!req.body.anio || !req.body.nombre || !req.body.pais_sede || req.body.cantidad_equipos === undefined || req.body.cantidad_partidos === undefined) {
      return res.status(400).json({ error: 'Año, nombre, país sede, cantidad de equipos y cantidad de partidos son obligatorios.' });
    }
    const placeholders = fields.map((_, i) => `$${i + 1}`).join(', ');
    const { rows } = await db.query(
      `INSERT INTO torneo (${fields.join(', ')}) VALUES (${placeholders}) RETURNING *`,
      valuesFor(req.body)
    );
    res.status(201).json(rows[0]);
  } catch (error) { next(error); }
};

exports.update = async (req, res, next) => {
  try {
    if (!req.body.anio || !req.body.nombre || !req.body.pais_sede || req.body.cantidad_equipos === undefined || req.body.cantidad_partidos === undefined) {
      return res.status(400).json({ error: 'Año, nombre, país sede, cantidad de equipos y cantidad de partidos son obligatorios.' });
    }
    const set = fields.map((f, i) => `${f} = $${i + 1}`).join(', ');
    const values = [...valuesFor(req.body), req.params.id];
    const { rows } = await db.query(
      `UPDATE torneo SET ${set} WHERE id_torneo = $${fields.length + 1} RETURNING *`,
      values
    );
    if (!rows.length) return res.status(404).json({ error: 'Mundial no encontrado.' });
    res.json(rows[0]);
  } catch (error) { next(error); }
};

exports.remove = async (req, res, next) => {
  try {
    const { rowCount } = await db.query('DELETE FROM torneo WHERE id_torneo = $1', [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: 'Mundial no encontrado.' });
    res.status(204).end();
  } catch (error) { next(error); }
};
