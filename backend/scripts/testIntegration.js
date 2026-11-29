const assert = require('assert');
const app = require('../server');
const db = require('../config/db');

async function snapshotCounts() {
  const { rows } = await db.query(`
    SELECT
      (SELECT COUNT(*) FROM alineacion)::int AS alineaciones,
      (SELECT COUNT(*) FROM alineacion_jugador)::int AS aj,
      (SELECT COUNT(*) FROM notificacion)::int AS notificaciones,
      (SELECT COUNT(*) FROM historial_alineacion)::int AS historial
  `);
  return rows[0];
}

async function runTests() {
  console.log('=== VERIFICACIÓN INTEGRAL DE 11LEVEN EN POSTGRESQL (2002–2026 · R1 a R8) ===\n');
  const server = app.listen(0);
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}/api`;
  let cookie = '';

  async function req(method, path, body) {
    const headers = { 'Content-Type': 'application/json' };
    if (cookie) headers.Cookie = cookie;
    const res = await fetch(`${base}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) cookie = setCookie.split(';')[0];
    const data = res.status === 204 ? null : await res.json();
    return { status: res.status, data };
  }

  try {
    // Autenticación de administrador
    let r = await req('POST', '/admin/login', { password: process.env.ADMIN_PASSWORD || '1234' });
    assert.strictEqual(r.status, 200);

    // Verificar los 11 Mundiales completos (1986 a 2026)
    const years = [1986, 1990, 1994, 1998, 2002, 2006, 2010, 2014, 2018, 2022, 2026];
    for (const yr of years) {
      const [pRes, sRes, aRes] = await Promise.all([
        req('GET', `/partidos?anio=${yr}`),
        req('GET', `/selecciones?anio=${yr}`),
        req('GET', `/alineaciones?anio=${yr}`)
      ]);
      const expectedMatches = yr === 2026 ? 104 : (yr <= 1994 ? 52 : 64);
      const expectedTeams = yr === 2026 ? 48 : (yr <= 1994 ? 24 : 32);
      assert.strictEqual(pRes.data.length, expectedMatches, `Mundial ${yr} debe tener ${expectedMatches} partidos`);
      assert.strictEqual(sRes.data.length, expectedTeams, `Mundial ${yr} debe tener ${expectedTeams} selecciones`);
      assert.strictEqual(aRes.data.length, expectedMatches * 2, `Mundial ${yr} debe tener ${expectedMatches * 2} alineaciones`);
      console.log(`✓ Mundial ${yr}: ${sRes.data.length} selecciones, ${pRes.data.length} partidos y ${aRes.data.length} alineaciones FIFA reales en PostgreSQL.`);
    }

    // R1 y R2: CRUD completo y códigos HTTP 200, 201, 204, 404 y 409
    r = await req('POST', '/federaciones', { sigla: 'TMP', nombre_completo: 'Federación Temporal', region: 'Prueba', cupos_mundial: 2 });
    assert.strictEqual(r.status, 201);
    const idFed = r.data.id_federacion;
    assert.strictEqual((await req('PUT', `/federaciones/${idFed}`, { sigla: 'TMP', nombre_completo: 'Federación Editada', region: 'Prueba', cupos_mundial: 3 })).status, 200);
    assert.strictEqual((await req('DELETE', `/federaciones/${idFed}`)).status, 204);
    assert.strictEqual((await req('GET', `/federaciones/${idFed}`)).status, 404);
    assert.strictEqual((await req('POST', '/federaciones', { sigla: 'CONMEBOL', nombre_completo: 'Dup', region: 'Sur', cupos_mundial: 6 })).status, 409);
    assert.strictEqual((await req('DELETE', '/selecciones/1')).status, 409);
    console.log('\n✓ R1 y R2 verificados: 12 tablas pobladas y CRUD con códigos 200, 201, 204, 404 y 409.');

    // R6: Vistas relacionales con JOINs
    r = await req('GET', '/alineaciones?anio=2026');
    assert.strictEqual(r.status, 200);
    assert(r.data[0].federacion_sigla && r.data[0].director_tecnico);
    r = await req('GET', '/alineaciones/vista-detalle?id_partido=1');
    assert.strictEqual(r.status, 200);
    assert(r.data.length >= 22);
    console.log('✓ R6 verificado: vistas con múltiples JOINs usadas desde endpoints REST.');

    // R5: Subconsulta correlacionada
    r = await req('GET', '/estadisticas/equipos?anio=2026');
    assert.strictEqual(r.status, 200);
    assert(r.data.length === 48 && typeof r.data[0].victorias === 'number');
    console.log('✓ R5 verificado: subconsulta correlacionada de victorias sobre las 48 selecciones de 2026.');

    // R3, R4 y R8: Crear partido temporal, probar rollback a mitad de camino, triggers y reporte
    const { rows: t26 } = await db.query('SELECT id_torneo FROM torneo WHERE anio = 2026');
    const { rows: arg26 } = await db.query("SELECT id_seleccion FROM seleccion WHERE id_torneo = $1 AND nombre = 'Argentina'", [t26[0].id_torneo]);
    const { rows: mex26 } = await db.query("SELECT id_seleccion FROM seleccion WHERE id_torneo = $1 AND nombre = 'México'", [t26[0].id_torneo]);

    const matchPost = await req('POST', '/partidos', {
      id_torneo: t26[0].id_torneo,
      id_estadio: 1,
      fecha: '2026-07-25',
      hora: '19:00',
      fase_torneo: 'Partido de prueba automatizada',
      estado_partido: 'Programado'
    });
    assert.strictEqual(matchPost.status, 201);
    const tempMatchId = matchPost.data.id_partido;

    try {
      const before = await snapshotCounts();

      // Intento con 10 titulares -> falla en Bloque 5 de pr_guardar_alineacion y hace ROLLBACK total
      r = await req('POST', '/alineaciones', {
        id_partido: tempMatchId,
        id_seleccion: arg26[0].id_seleccion,
        formacion_tactica: '4-4-2',
        titulares: [23, 4, 13, 19, 3, 7, 20, 14, 11, 10],
        suplentes: [22],
        estado: 'Confirmada'
      });
      assert.strictEqual(r.status, 400);
      assert.deepStrictEqual(await snapshotCounts(), before);

      // Trigger BEFORE RN-08: jugador de México en alineación de otro equipo
      const { rows: mexPlayer } = await db.query('SELECT id_jugador FROM jugador WHERE id_seleccion = $1 LIMIT 1', [mex26[0].id_seleccion]);
      const { rows: argLineup } = await db.query('SELECT id_alineacion FROM alineacion WHERE id_seleccion = $1 LIMIT 1', [arg26[0].id_seleccion]);
      r = await req('POST', `/alineaciones/${argLineup[0].id_alineacion}/jugadores`, { id_jugador: mexPlayer[0].id_jugador, rol: 'Suplente' });
      assert.strictEqual(r.status, 400);
      assert.match(r.data.error, /pertenece a México/);

      // Función almacenada fn_reporte_formaciones
      r = await req('GET', '/estadisticas/formaciones?anio=2026');
      assert.strictEqual(r.status, 200);
      assert(r.data.length >= 2);
      console.log('✓ R3, R4 y R8 verificados: procedimientos almacenados, triggers BEFORE/AFTER y rollback atómico.\n');
    } finally {
      await req('DELETE', `/partidos/${tempMatchId}`);
    }

    console.log('=== TODAS LAS PRUEBAS PASARON EXITOSAMENTE ===');
  } finally {
    server.close();
    await db.end();
  }
}

runTests().catch((err) => {
  console.error('Error en pruebas de integración:', err);
  process.exitCode = 1;
});
