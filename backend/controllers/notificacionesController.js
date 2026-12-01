const db = require('../config/db');

exports.list = async (_req, res, next) => {
  try {
    const { rows } = await db.query(
      `SELECT n.*, u.nombre AS usuario_nombre, u.correo,
              a.formacion_tactica, s.nombre AS seleccion_nombre, p.fecha, p.estadio
       FROM notificacion n
       JOIN usuario u ON u.id_usuario = n.id_usuario
       JOIN alineacion a ON a.id_alineacion = n.id_alineacion
       JOIN seleccion s ON s.id_seleccion = a.id_seleccion
       JOIN partido p ON p.id_partido = a.id_partido
       ORDER BY n.id_notificacion DESC`
    );
    res.json(rows);
  } catch (error) { next(error); }
};

exports.get = async (req, res, next) => {
  try {
    const { rows } = await db.query('SELECT * FROM notificacion WHERE id_notificacion = $1', [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Notificación no encontrada.' });
    res.json(rows[0]);
  } catch (error) { next(error); }
};

exports.create = async (req, res, next) => {
  if (!req.body.estado || !req.body.id_usuario || !req.body.id_alineacion) {
    return res.status(400).json({ error: 'Completa estado, usuario y alineación de la notificación.' });
  }
  try {
    const fecha = req.body.fecha_envio ? String(req.body.fecha_envio).replace('T', ' ').replace('Z', '') : new Date().toISOString().replace('T', ' ').slice(0, 19);
    const { rows } = await db.query(
      'INSERT INTO notificacion (fecha_envio, estado, id_usuario, id_alineacion) VALUES ($1, $2, $3, $4) RETURNING *',
      [fecha, req.body.estado, req.body.id_usuario, req.body.id_alineacion]
    );
    res.status(201).json(rows[0]);
  } catch (error) { next(error); }
};

exports.update = async (req, res, next) => {
  if (!req.body.estado || !req.body.id_usuario || !req.body.id_alineacion) {
    return res.status(400).json({ error: 'Completa estado, usuario y alineación de la notificación.' });
  }
  try {
    const fecha = req.body.fecha_envio ? String(req.body.fecha_envio).replace('T', ' ').replace('Z', '') : new Date().toISOString().replace('T', ' ').slice(0, 19);
    const { rows } = await db.query(
      'UPDATE notificacion SET fecha_envio = $1, estado = $2, id_usuario = $3, id_alineacion = $4 WHERE id_notificacion = $5 RETURNING *',
      [fecha, req.body.estado, req.body.id_usuario, req.body.id_alineacion, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Notificación no encontrada.' });
    res.json(rows[0]);
  } catch (error) { next(error); }
};

exports.remove = async (req, res, next) => {
  try {
    const { rowCount } = await db.query('DELETE FROM notificacion WHERE id_notificacion = $1', [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: 'Notificación no encontrada.' });
    res.status(204).end();
  } catch (error) { next(error); }
};
