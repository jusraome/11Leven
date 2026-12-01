const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const fs = require('fs');
const express = require('express');
const db = require('./config/db');
const torneosRoutes = require('./routes/torneosRoutes');
const crudRoutes = require('./routes/crudRoutes');
const alineacionesRoutes = require('./routes/alineacionesRoutes');
const estadisticasRoutes = require('./routes/estadisticasRoutes');
const notificacionesRoutes = require('./routes/notificacionesRoutes');
const publicNotifications = require('./controllers/publicNotificationsController');
const adminAuth = require('./middleware/adminAuth');

const app = express();
const frontend = path.join(__dirname, '..', 'frontend');
app.use(express.json());

app.use((req, res, next) => {
  if (!req.path.startsWith('/api')) return next();
  const inicio = Date.now();
  res.on('finish', () => {
    const ms = Date.now() - inicio;
    console.log(`[API] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${ms} ms)`);
  });
  next();
});

app.use((req, res, next) => {
  if (!req.path.startsWith('/api')) return next();
  const inicio = Date.now();
  res.on('finish', () => {
    const ms = Date.now() - inicio;
    console.log(`[API] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${ms} ms)`);
  });
  next();
});

app.post('/api/admin/login', adminAuth.login);
app.post('/api/admin/logout', adminAuth.logout);
app.get('/api/admin/session', (req, res) => res.json({ authenticated: Boolean(adminAuth.currentSession(req)) }));

app.use('/api/torneos', protectWrites, torneosRoutes);
app.use('/api/federaciones', protectWrites, crudRoutes('federaciones'));
app.use('/api/estadios', protectWrites, crudRoutes('estadios'));
// Endpoint transaccional para sincronizar plantilla vía procedimiento almacenado (RF-06 / R3)
app.post('/api/selecciones/:id/sincronizar-plantilla', adminAuth.requireAdmin, async (req, res, next) => {
  try {
    const idSeleccion = Number(req.params.id);
    const payload = Array.isArray(req.body) ? req.body : req.body.jugadores;
    await db.query('CALL pr_sincronizar_plantilla($1::int, $2::jsonb)', [
      idSeleccion,
      payload === undefined ? null : JSON.stringify(payload)
    ]);
    const { rows: jugadores } = await db.query(
      'SELECT * FROM jugador WHERE id_seleccion = $1 ORDER BY dorsal ASC',
      [idSeleccion]
    );
    res.json({
      mensaje: 'Plantilla sincronizada exitosamente.',
      total_jugadores: jugadores.length,
      jugadores
    });
  } catch (error) { next(error); }
});

app.use('/api/selecciones', protectWrites, crudRoutes('selecciones'));
app.use('/api/directores_tecnicos', protectWrites, crudRoutes('directores_tecnicos'));
app.use('/api/directores-tecnicos', protectWrites, crudRoutes('directores_tecnicos'));
app.use('/api/jugadores', protectWrites, crudRoutes('jugadores'));
app.use('/api/partidos', protectWrites, crudRoutes('partidos'));
app.use('/api/estadisticas', estadisticasRoutes);
app.get('/api/usuarios-publicos', publicNotifications.users);
app.get('/api/notificaciones-usuario/:id', publicNotifications.forUser);
app.use('/api/alineaciones', protectWrites, alineacionesRoutes);
app.use('/api/usuarios', protectWrites, crudRoutes('usuarios'));
app.use('/api/notificaciones', protectWrites, notificacionesRoutes);

app.get('/api/historial-alineaciones', async (req, res, next) => {
  try {
    const params = [];
    let where = '';
    if (req.query.id_alineacion) {
      params.push(req.query.id_alineacion);
      where = ' WHERE h.id_alineacion = $1';
    }
    const { rows } = await db.query(
      `SELECT h.*, s.nombre AS seleccion_nombre, p.fecha, p.estadio
       FROM historial_alineacion h
       JOIN alineacion a ON a.id_alineacion = h.id_alineacion
       JOIN seleccion s ON s.id_seleccion = a.id_seleccion
       JOIN partido p ON p.id_partido = a.id_partido${where}
       ORDER BY h.fecha_cambio DESC, h.id_historial DESC`,
      params
    );
    res.json(rows);
  } catch (error) { next(error); }
});

app.get('/api/resultados', (req, res) => {
  const tournamentsPath = path.join(__dirname, 'data', 'tournamentsResults.json');
  let results = [];

  try {
    if (fs.existsSync(tournamentsPath)) {
      results = JSON.parse(fs.readFileSync(tournamentsPath, 'utf8'));
    }

    if (req.query.anio) {
      const anio = Number(req.query.anio);
      results = results.filter((item) => Number(item.anio || (item.numero_partido && 2026)) === anio);
    } else if (req.query.id_torneo) {
      const idTorneo = Number(req.query.id_torneo);
      results = results.filter((item) => Number(item.id_torneo) === idTorneo);
    }

    res.json(results);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/admin.html', (req, res) => {
  if (!adminAuth.currentSession(req)) return res.redirect('/login.html');
  res.sendFile(path.join(frontend, 'admin.html'));
});

app.use(express.static(frontend));

app.use('/api', (_req, res) => res.status(404).json({ error: 'Ruta no encontrada.' }));

// Manejador global de errores adaptado a códigos SQLSTATE de PostgreSQL (R2, R3, R4, R8)
app.use((error, _req, res, _next) => {
  // 23505: unique_violation (UNIQUE / PRIMARY KEY)
  if (error.code === '23505') {
    return res.status(409).json({
      error: `El registro ya existe o viola una restricción de unicidad (${error.constraint || 'UNIQUE'}).`
    });
  }

  // 23001 (restrict_violation) y 23503 (foreign_key_violation)
  if (error.code === '23001' || error.code === '23503') {
    const isDeleteRestrict = error.code === '23001' || /referenced|referida/i.test(error.detail || '');
    return res.status(409).json({
      error: isDeleteRestrict
        ? `No se puede eliminar porque existen registros asociados (${error.constraint || 'FOREIGN KEY'}).`
        : `Violación de llave foránea (${error.constraint || 'FOREIGN KEY'}): el registro relacionado no existe.`
    });
  }

  // 23514: check_violation (CHECK)
  if (error.code === '23514') {
    return res.status(409).json({
      error: `El valor enviado viola una restricción CHECK de la base de datos (${error.constraint || 'CHECK'}).`
    });
  }

  // 23502: not_null_violation
  if (error.code === '23502') {
    return res.status(400).json({
      error: `El campo obligatorio '${error.column || ''}' no puede ser nulo.`
    });
  }

  // 22P02 / 22003 / 22007 / 22008: formato o rango inválido en tipos de datos
  if (['22P02', '22003', '22007', '22008'].includes(error.code)) {
    return res.status(400).json({
      error: 'Formato o rango de dato inválido en la solicitud.'
    });
  }

  // P0001: RAISE EXCEPTION lanzado desde procedimientos almacenados o triggers en PostgreSQL
  if (error.code === 'P0001') {
    const isConflict = /ya tiene dos alineaciones|ya está confirmada/i.test(error.message || '');
    return res.status(isConflict ? 409 : 400).json({ error: error.message });
  }

  // Errores de conexión a PostgreSQL
  if (['ECONNREFUSED', '3D000', '28P01'].includes(error.code)) {
    return res.status(503).json({
      error: 'No fue posible conectar con PostgreSQL. Revisa la configuración de backend/.env.'
    });
  }

  console.error(error);
  res.status(error.status || 500).json({ error: error.message || 'Error interno del servidor.' });
});

const port = Number(process.env.PORT || 3000);
if (require.main === module) {
  app.listen(port, () => console.log(`11Leven disponible en http://localhost:${port}`));
}

function protectWrites(req, res, next) {
  if (req.method === 'GET') return next();
  adminAuth.requireAdmin(req, res, next);
}

module.exports = app;
